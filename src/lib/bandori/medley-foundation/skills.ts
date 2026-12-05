import type {
  BandoriServer,
  CalculatedProfileCardV1,
  Five,
  FixedTeamSkillContextV1,
  ResolvedScoreSkillV1,
  SkillBehaviorV1,
} from "./contracts";
import type { BestdoriSkillMaster } from "../team-builder/core/calculator";
import { failInput, MedleyFoundationInputError } from "./errors";

const SCORE_EFFECT_TYPES = new Set([
  "score",
  "score_over_life",
  "score_under_life",
  "score_continued_note_judge",
  "score_under_great_half",
  "score_only_perfect",
]);
const RATE_UP_EFFECT_TYPE = "score_rate_up_with_perfect";

type RawScoreEffect = {
  type: string;
  valuePercent: number;
  condition: string | null;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function finiteNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function regionalNumber(value: unknown, server: BandoriServer): number | null {
  if (Array.isArray(value)) {
    const selected = finiteNumber(value[server]);
    if (selected !== null) return selected;
    return finiteNumber(value[0]);
  }
  return finiteNumber(value);
}

function readSkillLevel(value: number, path: string): number {
  if (!Number.isSafeInteger(value) || value < 1 || value > 5) {
    failInput("INVALID_SKILL", path, "must be an integer from 1 through 5");
  }
  return value;
}

function readDuration(
  skill: Record<string, unknown>,
  skillLevel: number,
  server: BandoriServer,
  path: string,
): number {
  const durationSource = Array.isArray(skill.duration)
    ? skill.duration[skillLevel - 1]
    : skill.duration;
  const duration = regionalNumber(durationSource, server);
  if (duration === null || duration <= 0) {
    failInput("INVALID_SKILL", `${path}.duration[${skillLevel - 1}]`, "must resolve to a positive number");
  }
  return duration;
}

function readRawScoreEffects(
  effectTypes: Record<string, unknown>,
  server: BandoriServer,
  path: string,
): RawScoreEffect[] {
  const effects: RawScoreEffect[] = [];
  for (const [type, rawEffect] of Object.entries(effectTypes)) {
    if (type.startsWith("score") && !SCORE_EFFECT_TYPES.has(type) && type !== RATE_UP_EFFECT_TYPE) {
      failInput("INVALID_SKILL", `${path}.${type}`, "unsupported score effect");
    }
    if (!SCORE_EFFECT_TYPES.has(type)) continue;
    if (!isRecord(rawEffect)) {
      failInput("INVALID_SKILL", `${path}.${type}`, "score effect must be an object");
    }
    const valuePercent = regionalNumber(rawEffect.activateEffectValue, server);
    if (valuePercent === null || valuePercent < 0) {
      failInput("INVALID_SKILL", `${path}.${type}.activateEffectValue`, "must resolve to a non-negative number");
    }
    effects.push({
      type,
      valuePercent,
      condition: typeof rawEffect.activateCondition === "string"
        ? rawEffect.activateCondition.toLowerCase()
        : null,
    });
  }
  return effects;
}

function resolvesUnifiedValue(
  activationEffect: Record<string, unknown>,
  context: FixedTeamSkillContextV1,
): boolean {
  const requiredBandId = finiteNumber(activationEffect.unificationActivateConditionBandId);
  const requiredAttribute = typeof activationEffect.unificationActivateConditionType === "string"
    ? activationEffect.unificationActivateConditionType.toLowerCase()
    : null;
  return (requiredBandId !== null && context.sameBandId === requiredBandId)
    || (requiredAttribute !== null && context.sameAttribute === requiredAttribute);
}

function resolveBehavior(primary: RawScoreEffect, fallback: RawScoreEffect | null): SkillBehaviorV1 {
  switch (primary.type) {
    case "score_continued_note_judge":
      if (fallback === null) {
        failInput(
          "INVALID_SKILL",
          "activationEffect.activateEffectTypes.score_continued_note_judge",
          "continued score effects require an ordinary score fallback effect",
        );
      }
      return {
        kind: "continued_perfect",
        activeScoreUpPercent: primary.valuePercent,
        fallbackScoreUpPercent: fallback.valuePercent,
      };
    case "score_under_great_half":
      return { kind: "great_or_worse_half", scoreUpPercent: primary.valuePercent };
    case "score_only_perfect":
      return { kind: "perfect_only", scoreUpPercent: primary.valuePercent };
    default:
      return primary.condition === "perfect"
        ? { kind: "score_on_perfect", scoreUpPercent: primary.valuePercent }
        : { kind: "score", scoreUpPercent: primary.valuePercent };
  }
}

/** Resolve the only team context that Bestdori conditional score values use. */
export function buildFixedTeamSkillContext(
  cards: Five<CalculatedProfileCardV1>,
): FixedTeamSkillContextV1 {
  const firstBandId = cards[0].bandId;
  const sameBandId = cards.every((card) => card.bandId === firstBandId)
    ? firstBandId
    : null;
  const firstAttribute = cards[0].attribute;
  const sameAttribute = cards.every((card) => card.attribute === firstAttribute)
    ? firstAttribute
    : null;
  return { sameBandId, sameAttribute };
}

/**
 * Normalize one raw skill master to the Bestdori-compatible P/G score model.
 * Life is outside this model; life-named Bestdori keys remain ordinary score rows.
 */
export function resolveBestdoriScoreSkill(options: {
  skillId: number;
  skillLevel: number;
  skillMaster: unknown;
  context: FixedTeamSkillContextV1;
  server: BandoriServer;
  path?: string;
}): ResolvedScoreSkillV1 {
  const path = options.path ?? `skillsById.${options.skillId}`;
  if (!Number.isSafeInteger(options.skillId) || options.skillId <= 0 || options.skillId > 0xffff_ffff) {
    failInput("INVALID_SKILL", path, "skill ID must be a positive unsigned 32-bit integer");
  }
  const skillLevel = readSkillLevel(options.skillLevel, `${path}.skillLevel`);
  const skill = isRecord(options.skillMaster)
    ? options.skillMaster
    : failInput("INVALID_SKILL", path, "skill master is missing");
  const durationSeconds = readDuration(skill, skillLevel, options.server, path);
  const activationEffect = isRecord(skill.activationEffect) ? skill.activationEffect : {};
  const effectTypes = isRecord(activationEffect.activateEffectTypes)
    ? activationEffect.activateEffectTypes
    : {};
  const scoreEffects = readRawScoreEffects(
    effectTypes,
    options.server,
    `${path}.activationEffect.activateEffectTypes`,
  );
  let primary = scoreEffects[0] ?? null;
  let fallback: RawScoreEffect | null = null;
  if (scoreEffects.length > 1) {
    const byType = new Map(scoreEffects.map((effect) => [effect.type, effect]));
    if (scoreEffects.length === 2 && byType.has("score_continued_note_judge") && byType.has("score")) {
      primary = byType.get("score_continued_note_judge")!;
      fallback = byType.get("score")!;
    } else if (scoreEffects.length === 2 && byType.has("score_over_life") && byType.has("score_under_life")) {
      primary = byType.get("score_over_life")!;
    } else {
      failInput("INVALID_SKILL", `${path}.activationEffect.activateEffectTypes`, "unsupported combined score effects");
    }
  }

  const unifiedValue = regionalNumber(activationEffect.unificationActivateEffectValue, options.server);
  if (unifiedValue !== null && unifiedValue < 0) {
    failInput(
      "INVALID_SKILL",
      `${path}.activationEffect.unificationActivateEffectValue`,
      "must be non-negative",
    );
  }
  let behavior: SkillBehaviorV1 = { kind: "neutral" };
  if (primary !== null) {
    const resolvedPrimary = unifiedValue !== null
      && resolvesUnifiedValue(activationEffect, options.context)
      ? { ...primary, valuePercent: unifiedValue }
      : primary;
    behavior = resolveBehavior(resolvedPrimary, fallback);
  }

  const isRateUpWithPerfect = Object.hasOwn(effectTypes, RATE_UP_EFFECT_TYPE);
  if (isRateUpWithPerfect && behavior.kind !== "score") {
    failInput(
      "INVALID_SKILL",
      `${path}.activationEffect.activateEffectTypes.${RATE_UP_EFFECT_TYPE}`,
      "PERFECT rate-up requires an unconditional score effect",
    );
  }
  return {
    masterSkillId: options.skillId,
    skillLevel,
    durationSeconds,
    behavior,
    isRateUpWithPerfect,
  };
}

export function hasExternalSkillScoreCondition(skillId: number, skillLevel: number, skill: BestdoriSkillMaster | undefined, server: BandoriServer): boolean {
  const activation = skill?.activationEffect;
  if (!activation) return false;
  const bandId = finiteNumber(activation.unificationActivateConditionBandId);
  const attribute = String(activation.unificationActivateConditionType ?? "").toLowerCase();
  if (!(bandId !== null && bandId > 0) && !["powerful", "cool", "happy", "pure"].includes(attribute)) return false;
  const conditional = regionalNumber(activation.unificationActivateEffectValue, server);
  if (conditional === null || conditional < 0) return false;

  try {
    const { behavior } = resolveBestdoriScoreSkill({ skillId, skillLevel, skillMaster: skill, server,
      context: { sameBandId: null, sameAttribute: null } });
    if (behavior.kind === "neutral") return false;
    return conditional !== (behavior.kind === "continued_perfect" ? behavior.activeScoreUpPercent : behavior.scoreUpPercent);
  } catch (error) {
    if (error instanceof MedleyFoundationInputError) return false;
    throw error;
  }
}
