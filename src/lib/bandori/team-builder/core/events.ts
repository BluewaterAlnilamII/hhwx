/*
 * Event, live-type, and target-value helpers shared by team search modes.
 *
 * Search code keeps score as the primary physical calculation, then uses this module to map
 * that score into event points, room score, fever behavior, and final target comparisons.
 */
import { getBandoriServerCode, type BandoriServer } from "@/lib/bandori-server";
import type { BandoriEventSummary } from "@/lib/bandori/events/summary";
import { clamp, toFiniteNumber } from "./utils";
import type { BandoriTeamSearchEventMode, BandoriTeamSearchEventPointOptions, BandoriTeamSearchEventType, BandoriTeamSearchSettings, BandoriTeamSearchLiveType, BandoriTeamSearchTarget } from "./types";
type EventPointInput = Pick<BandoriTeamSearchSettings, "eventType" | "liveType" | "eventFormula" | "challengeCpCost" | "liveBoostCount">;

// Inclusive regional V2/V3 cutovers in Bestdori's ToolTeamBuilder.6367a448.js.
const FORMULA_START_TIMES = {
  jp: [1533880800000, 1647583200000],
  en: [1553821200000, 1674003600000],
  tw: [1542956400000, 1659596400000],
  cn: [1573534800000, 1670389200000],
} as const;

export function getEventPointFormula(event: BandoriEventSummary | null, server: BandoriServer): 0 | 1 | 2 {
  const region = getBandoriServerCode(server);
  const start = event?.timeline[region].startAt;
  const [v2, v3] = FORMULA_START_TIMES[region];
  if (!start || start >= v3) return 2;
  return start >= v2 ? 1 : 0;
}

export function normalizeSearchTarget(value: BandoriTeamSearchTarget | undefined): BandoriTeamSearchTarget {
  return value === "eventPoint" ? value : "score";
}

export function normalizeSearchLiveType(value: BandoriTeamSearchLiveType | undefined): BandoriTeamSearchLiveType {
  if (value === "multi" || value === "challenge" || value === "versus") {
    return value;
  }
  return "free";
}

export function normalizeSearchEventType(value: BandoriTeamSearchEventType | undefined): BandoriTeamSearchEventType {
  if (
    value === "story"
    || value === "challenge"
    || value === "versus"
    || value === "live_try"
    || value === "mission_live"
    || value === "festival"
    || value === "medley"
  ) {
    return value;
  }
  return "none";
}

export function resolveBandoriTeamSearchEventMode(
  eventTypeValue: BandoriTeamSearchEventType | undefined,
  liveTypeValue: BandoriTeamSearchLiveType | undefined,
): BandoriTeamSearchEventMode {
  // Event mode decides which card fields affect the objective:
  // parameterPower changes total power, while pointBonus converts score into event PT.
  const eventType = normalizeSearchEventType(eventTypeValue);
  const liveType = normalizeSearchLiveType(liveTypeValue);

  if (eventType === "none") {
    return "none";
  }
  if (eventType === "challenge") {
    return liveType === "challenge" ? "parameterPower" : "pointBonus";
  }
  if (eventType === "versus" || eventType === "festival" || eventType === "medley") {
    return "parameterPower";
  }
  return "pointBonus";
}

export function resolveBandoriTeamSearchUseFever(input: Pick<BandoriTeamSearchSettings, "eventType" | "liveType" | "useFever">): boolean {
  if (input.eventType === undefined && input.liveType === undefined) {
    return input.useFever === true;
  }

  const eventType = normalizeSearchEventType(input.eventType);
  const liveType = normalizeSearchLiveType(input.liveType);
  return (eventType === "festival" && liveType === "versus") || (liveType === "multi" && eventType !== "versus");
}

// These member bonuses already contribute to the event score through deck power.
export function freeLivePowerRule(input: Pick<EventPointInput, "eventType" | "liveType">) {
  if (input.liveType !== "free") return null;
  if (input.eventType === "versus") return { base: 100, divisor: 9_750 };
  if (input.eventType === "festival") return { base: 80, divisor: 14_000 };
  return null;
}

function calculateWithSoftCap(value: number, divisor: number, caps: readonly number[]): number {
  let remaining = Math.max(0, value);
  let scaled = 0;
  for (let index = 0; index < caps.length; index += 1) {
    const cap = caps[index];
    if (remaining <= cap) {
      scaled += Math.floor((remaining / divisor / (index + 1)) * 100);
      break;
    }
    remaining -= cap;
    scaled += Math.floor((cap / divisor / (index + 1)) * 100);
  }
  return Math.floor(scaled / 100);
}

const LIVE_BOOST_COUNTS = [0, 1, 2, 3] as const;
const CHALLENGE_CP_COSTS = [200, 400, 800, 1600] as const;
const EVENT_PLACEMENTS = [1, 2, 3, 4, 5] as const;

function normalizeLiveBoostCount(liveBoostCount: number | undefined): 0 | 1 | 2 | 3 {
  const normalized = clamp(Math.trunc(toFiniteNumber(liveBoostCount, 3)), 0, 3);
  return normalized as 0 | 1 | 2 | 3;
}

function getLiveBoostMultiplier(liveBoostCount: number | undefined): number {
  return [1, 5, 10, 15][normalizeLiveBoostCount(liveBoostCount)] ?? 15;
}

function normalizeChallengeCpCost(challengeCpCost: number | undefined): 200 | 400 | 800 | 1600 {
  switch (Math.trunc(toFiniteNumber(challengeCpCost, 1600))) {
    case 200:
      return 200;
    case 400:
      return 400;
    case 800:
      return 800;
    case 1600:
    default:
      return 1600;
  }
}

function getChallengeCpMultiplier(challengeCpCost: number | undefined): number {
  return {
    200: 1,
    400: 2,
    800: 4,
    1600: 8,
  }[normalizeChallengeCpCost(challengeCpCost)];
}

export function getEventPointMultiplier(input: EventPointInput): number {
  return isChallengeLiveEventPointInput(input)
    ? getChallengeCpMultiplier(input.challengeCpCost)
    : getLiveBoostMultiplier(input.liveBoostCount);
}

export function isChallengeLiveEventPointInput(input: Pick<BandoriTeamSearchSettings, "eventType" | "liveType">): boolean {
  return normalizeSearchEventType(input.eventType) === "challenge"
    && normalizeSearchLiveType(input.liveType) === "challenge";
}

export function calculateChallengeLiveEventPointBase(score: number, input: EventPointInput): number {
  const formula = input.eventFormula ?? 0;
  return formula === 2
    ? 3250 + Math.floor(score / 450)
    : 1000 + calculateWithSoftCap(score, 300, [2_100_000, 150_000, 250_000, Number.POSITIVE_INFINITY]);
}

export function calculateChallengeLiveEventPoint(score: number, input: EventPointInput): number {
  return calculateChallengeLiveEventPointBase(score, input) * getChallengeCpMultiplier(input.challengeCpCost);
}

function calculateVersusLiveEventPointBase(
  score: number,
  eventFormula: number,
  placement: 1 | 2 | 3 | 4 | 5,
): number {
  const placementIndex = placement - 1;
  return eventFormula === 2
    ? Math.floor(score / 6500) + ([200, 173, 146, 123, 100][placementIndex] ?? 100)
    : calculateWithSoftCap(score, 5500, [2_100_000, 150_000, 250_000, Number.POSITIVE_INFINITY])
      + ([60, 52, 44, 37, 30][placementIndex] ?? 30);
}

function calculateFestivalEventPointBase(
  score: number,
  eventFormula: number,
  festivalResult: "win" | "lose",
  placement: 1 | 2 | 3 | 4 | 5,
): number {
  const placementIndex = placement - 1;
  if (eventFormula === 2) {
    return Math.floor(score / 6500)
      + 50
      + (festivalResult === "win" ? 125 : 0)
      + ([125, 117, 110, 105, 100][placementIndex] ?? 100);
  }
  return calculateWithSoftCap(score, 5500, [2_625_000, 187_500, 312_500, Number.POSITIVE_INFINITY])
    + 20
    + (festivalResult === "win" ? 50 : 0)
    + ([50, 47, 44, 42, 40][placementIndex] ?? 40);
}

function getEventPointBaseConfig(input: EventPointInput): { base: number; divisor: number } | null {
  const eventType = normalizeSearchEventType(input.eventType);
  const formula = input.eventFormula ?? 0;
  switch (eventType) {
    case "story":
      return { base: 50, divisor: 10_000 };
    case "challenge":
      return formula === 2 ? { base: 70, divisor: 50_000 } : { base: 20, divisor: 25_000 };
    case "live_try":
      return formula === 2 ? { base: 130, divisor: 26_000 } : { base: 40, divisor: 13_000 };
    case "mission_live":
      return formula === 2 ? { base: 120, divisor: 15_000 } : { base: 40, divisor: 10_000 };
    default:
      return null;
  }
}

export function calculateEventPointBase(score: number, roomScore: number | null, input: EventPointInput): number | null {
  const eventType = normalizeSearchEventType(input.eventType);
  if (eventType === "none") {
    return null;
  }

  const free = freeLivePowerRule(input);
  if (free) return free.base + Math.floor(score / free.divisor);
  const config = getEventPointBaseConfig(input);
  const totalRoomScore = roomScore ?? score;
  const cappedOwnScore = Math.min(1_500_000, score);
  const cappedRoomScore = Math.min(7_500_000, totalRoomScore);
  const otherScore = Math.max(0, cappedRoomScore - cappedOwnScore);
  const formula = input.eventFormula ?? 0;
  if (eventType === "versus") {
    return null;
  }
  if (!config) {
    return null;
  }
  if (formula === 1) {
    return config.base
      + calculateWithSoftCap(score, config.divisor, [1_600_000, 150_000, 250_000, 400_000, Number.POSITIVE_INFINITY])
      + calculateWithSoftCap(Math.max(0, totalRoomScore - score), config.divisor * 10, [6_400_000, 600_000, 1_000_000, 1_600_000, Number.POSITIVE_INFINITY]);
  }
  if (formula === 2) {
    return config.base + Math.floor(score / config.divisor) + Math.floor(Math.max(0, totalRoomScore - score) / config.divisor / 10);
  }
  return config.base + Math.floor(cappedOwnScore / config.divisor) + Math.floor(otherScore / config.divisor / 10);
}

export function calculateEventPointBeforeMultiplier(
  score: number,
  roomScore: number | null,
  pointBonusRate: number,
  input: EventPointInput,
  supportBandPower = 0,
): number | null {
  const base = calculateEventPointBase(score, roomScore, input);
  if (base === null) {
    return null;
  }
  if (freeLivePowerRule(input)) return base;
  const percent = Math.fround(pointBonusRate * 100);
  const product = Math.fround(Math.fround(base) * percent);
  const memberBonus = Math.trunc(Math.fround(product / 100));
  return base + memberBonus + Math.floor(Math.max(0, supportBandPower) / 3000);
}

export function calculateEventPoint(
  score: number,
  roomScore: number | null,
  pointBonusRate: number,
  input: EventPointInput,
  supportBandPower = 0,
): number | null {
  const beforeMultiplier = calculateEventPointBeforeMultiplier(score, roomScore, pointBonusRate, input, supportBandPower);
  if (beforeMultiplier === null) {
    return null;
  }
  return Math.floor(beforeMultiplier * getEventPointMultiplier(input));
}

export function createEventPointOptions(
  score: number,
  eventPointBase: number | null,
  input: EventPointInput,
): BandoriTeamSearchEventPointOptions {
  // Live boost, CP, placement, and win/loss only change displayed PT, not team ranking, so UI toggles do not restart search.
  const eventType = normalizeSearchEventType(input.eventType);
  const eventFormula = input.eventFormula ?? 0;
  if (isChallengeLiveEventPointInput(input)) {
    const base = calculateChallengeLiveEventPointBase(score, input);
    const defaultCpCost = normalizeChallengeCpCost(input.challengeCpCost);
    return {
      mode: "challengeCp",
      defaultKey: `cp-${defaultCpCost}`,
      options: CHALLENGE_CP_COSTS.map((challengeCpCost) => {
        const multiplier = getChallengeCpMultiplier(challengeCpCost);
        return {
          key: `cp-${challengeCpCost}`,
          challengeCpCost,
          eventPointBase: base,
          multiplier,
          eventPoint: base * multiplier,
        };
      }),
    };
  }

  if (freeLivePowerRule(input)) {
    // Maximize ranks by score, so the search deliberately returns no rounded Pt.
    eventPointBase = calculateEventPointBase(score, null, input);
  } else if (eventType === "versus") {
    const defaultLiveBoostCount = normalizeLiveBoostCount(input.liveBoostCount);
    return {
      mode: "versus",
      defaultKey: `liveBoost-${defaultLiveBoostCount}-rank-1`,
      options: LIVE_BOOST_COUNTS.flatMap((liveBoostCount) => EVENT_PLACEMENTS.map((placement) => {
        const base = calculateVersusLiveEventPointBase(score, eventFormula, placement);
        const multiplier = getLiveBoostMultiplier(liveBoostCount);
        return {
          key: `liveBoost-${liveBoostCount}-rank-${placement}`,
          liveBoostCount,
          placement,
          eventPointBase: base,
          multiplier,
          eventPoint: base * multiplier,
        };
      })),
    };
  } else if (eventType === "festival") {
    const defaultLiveBoostCount = normalizeLiveBoostCount(input.liveBoostCount);
    return {
      mode: "festival",
      defaultKey: `liveBoost-${defaultLiveBoostCount}-win-rank-1`,
      options: LIVE_BOOST_COUNTS.flatMap((liveBoostCount) => (
        (["win", "lose"] as const).flatMap((festivalResult) => EVENT_PLACEMENTS.map((placement) => {
          const base = calculateFestivalEventPointBase(score, eventFormula, festivalResult, placement);
          const multiplier = getLiveBoostMultiplier(liveBoostCount);
          return {
            key: `liveBoost-${liveBoostCount}-${festivalResult}-rank-${placement}`,
            liveBoostCount,
            festivalResult,
            placement,
            eventPointBase: base,
            multiplier,
            eventPoint: base * multiplier,
          };
        }))
      )),
    };
  }

  if (eventPointBase !== null) {
    const defaultLiveBoostCount = normalizeLiveBoostCount(input.liveBoostCount);
    return {
      mode: "liveBoost",
      defaultKey: `liveBoost-${defaultLiveBoostCount}`,
      options: LIVE_BOOST_COUNTS.map((liveBoostCount) => {
        const multiplier = getLiveBoostMultiplier(liveBoostCount);
        return {
          key: `liveBoost-${liveBoostCount}`,
          liveBoostCount,
          eventPointBase,
          multiplier,
          eventPoint: Math.floor(eventPointBase * multiplier),
        };
      }),
    };
  }

  return {
    mode: "none",
    defaultKey: null,
    options: [],
  };
}
