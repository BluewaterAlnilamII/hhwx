import type { ScoringNoteV1 } from "./contracts";
import { failInput, readArray, readFiniteNumber, readRecord } from "./errors";

type SourceNote = { beat: number; isSkillTrigger: boolean; path: string };
type SourceBpm = { beat: number; bpm: number };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readChartNumber(value: unknown, path: string): number {
  const number = typeof value === "string" && value.trim() !== "" ? Number(value) : value;
  return readFiniteNumber(number, path, "INVALID_CHART");
}

function addNote(notes: SourceNote[], value: unknown, path: string): void {
  const note = readRecord(value, path, "INVALID_CHART");
  const beat = readChartNumber(note.beat, `${path}.beat`);
  notes.push({ beat, isSkillTrigger: Object.hasOwn(note, "skill"), path });
}

function isScoringConnection(type: "Long" | "Slide", connections: unknown[], index: number): boolean {
  const point = connections[index];
  return index === 0 || index === connections.length - 1
    || (type === "Slide" && !(isRecord(point) && Object.hasOwn(point, "hidden")));
}

export type SkillChordWarning = "manual" | "manualAndAuto";

export function getSkillChordWarning(chart: readonly unknown[]): SkillChordWarning | null {
  const beats = new Map<number, { count: number; hasSkill: boolean; hasOrdinaryRelease: boolean }>();
  function addPoint(point: unknown, isLongEnd: boolean) {
    if (!isRecord(point)) return;
    const rawBeat = point.beat;
    const beat = typeof rawBeat === "string" && rawBeat.trim() ? Number(rawBeat) : rawBeat;
    if (typeof beat !== "number" || !Number.isFinite(beat)) return;
    const group = beats.get(beat) ?? { count: 0, hasSkill: false, hasOrdinaryRelease: false };
    const isSkill = Object.hasOwn(point, "skill");
    group.count++;
    group.hasSkill ||= isSkill;
    // AUTO can judge an ordinary hold release one update after a simultaneous skill trigger.
    group.hasOrdinaryRelease ||= isLongEnd && !isSkill && !point.flick && !point.direction;
    beats.set(beat, group);
  }
  for (const entity of chart) {
    if (!isRecord(entity)) continue;
    const { type, connections } = entity;
    if (type === "Single" || type === "Directional") {
      addPoint(entity, false);
    } else if ((type === "Long" || type === "Slide") && Array.isArray(connections)) {
      for (const [index, point] of connections.entries()) {
        if (isScoringConnection(type, connections, index)) {
          addPoint(point, type === "Long" && index === connections.length - 1);
        }
      }
    }
  }
  let warning: SkillChordWarning | null = null;
  for (const group of beats.values()) {
    if (group.count < 2 || !group.hasSkill) continue;
    if (group.hasOrdinaryRelease) return "manualAndAuto";
    warning = "manual";
  }
  return warning;
}

/** Normalize only the chart fields used by Bestdori score calculation. */
function normalizeChart(
  value: unknown,
  path = "chart",
): Array<ScoringNoteV1 & { beat: number }> {
  const chart = readArray(value, path, "INVALID_CHART");
  const notes: SourceNote[] = [];
  const bpms: SourceBpm[] = [];

  chart.forEach((rawEntity, entityIndex) => {
    if (!isRecord(rawEntity)) return;
    const entityPath = `${path}[${entityIndex}]`;
    switch (rawEntity.type) {
      case "Single":
      case "Directional":
        addNote(notes, rawEntity, entityPath);
        break;
      case "Long":
      case "Slide": {
        const connectionsPath = `${entityPath}.connections`;
        const connections = readArray(rawEntity.connections, connectionsPath, "INVALID_CHART");
        if (connections.length < 2) {
          failInput("INVALID_CHART", connectionsPath, "must contain at least two endpoints");
        }
        for (const [index, connection] of connections.entries()) {
          if (!isScoringConnection(rawEntity.type, connections, index)) continue;
          addNote(notes, connection, `${connectionsPath}[${index}]`);
        }
        break;
      }
      case "BPM": {
        const beat = readChartNumber(rawEntity.beat, `${entityPath}.beat`);
        const bpm = readChartNumber(rawEntity.bpm, `${entityPath}.bpm`);
        if (bpm <= 0) failInput("INVALID_CHART", `${entityPath}.bpm`, "must be positive");
        bpms.push({ beat, bpm });
        break;
      }
      default:
        break;
    }
  });

  notes.sort((left, right) => left.beat - right.beat || Number(right.isSkillTrigger) - Number(left.isSkillTrigger));
  bpms.sort((left, right) => left.beat - right.beat);
  if (notes.length === 0) failInput("INVALID_CHART", path, "must contain scoring notes");

  let bpmIndex = 0;
  let bpmBeat = 0;
  let bpmTime = 0;
  let timePerBeat = 0;
  const normalized = notes.map((note, noteId) => {
    while (bpmIndex < bpms.length && bpms[bpmIndex].beat <= note.beat) {
      const bpm = bpms[bpmIndex];
      bpmTime += (bpm.beat - bpmBeat) * timePerBeat;
      bpmBeat = bpm.beat;
      timePerBeat = 60 / bpm.bpm;
      bpmIndex += 1;
    }
    if (bpmIndex === 0) {
      failInput("INVALID_CHART", note.path, "scoring notes require a preceding BPM change");
    }
    // Bestdori anchors time at BPM changes; per-note accumulation drifts at skill endpoints.
    const timeSeconds = bpmTime + (note.beat - bpmBeat) * timePerBeat;
    if (!Number.isFinite(timeSeconds) || timeSeconds < 0 || Object.is(timeSeconds, -0)) {
      failInput("INVALID_CHART", note.path, "normalized note time is invalid");
    }
    return { noteId, timeSeconds, isSkillTrigger: note.isSkillTrigger, beat: note.beat };
  });

  if (normalized.filter((note) => note.isSkillTrigger).length !== 6) {
    failInput("INVALID_CHART", path, "must contain exactly six skill-trigger notes");
  }
  return normalized;
}

export function normalizeBestdoriScoringChart(value: unknown, path = "chart"): ScoringNoteV1[] {
  return normalizeChart(value, path).map(({ noteId, timeSeconds, isSkillTrigger }) => ({ noteId, timeSeconds, isSkillTrigger }));
}

/** Fever is metadata on the shared sorted scoring notes, never a scoring entity. */
export function normalizeSingleScoringChart(value: unknown, useFever: boolean, path = "chart") {
  const normalized = normalizeChart(value, path);
  let start: number | null = null;
  let end: number | null = null;
  if (useFever) for (const raw of readArray(value, path, "INVALID_CHART")) {
    if (!isRecord(raw) || raw.type !== "System") continue;
    if (raw.data === "cmd_fever_start.wav") start = readChartNumber(raw.beat, `${path}.feverStart`);
    if (raw.data === "cmd_fever_end.wav") end = readChartNumber(raw.beat, `${path}.feverEnd`);
  }
  return {
    notes: normalized.map(({ noteId, timeSeconds, isSkillTrigger }) => ({ noteId, timeSeconds, isSkillTrigger })),
    fever: normalized.map(({ beat }) => start !== null && end !== null && beat >= start && beat <= end),
  };
}
