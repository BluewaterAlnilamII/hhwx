import {
  OURNOTES_MAX_RECORDS, ourNotesInteger, ourNotesMap, ourNotesRecord, ourNotesString,
  ourNotesText, requireOurNotes, type OurNotesText, type OurNotesServer,
} from "./master-contract";

export const OURNOTES_SKILL_KINDS = ["leader", "live", "gekisou", "support", "gekisouSupport"] as const;
export type OurNotesSkillKind = typeof OURNOTES_SKILL_KINDS[number];
export type OurNotesLevelNumber = [number, number, number, number, number];
export type OurNotesSkillTarget = {
  skillTargetType: number;
  bandId?: number;
  cardType?: number;
  judgement?: number;
  liveMusicType?: number;
  gekisouMissionType?: number;
  liveSkillCategories?: number[];
};
export type OurNotesSkillConditionAtLevel = {
  conditionType: number;
  conditionValues: number[];
  conditionTargets: OurNotesSkillTarget[];
  isPositive: boolean;
};
export type OurNotesSkillCondition = Omit<OurNotesSkillConditionAtLevel, "conditionType" | "conditionValues"> & {
  conditionType: OurNotesLevelNumber;
  conditionValues: OurNotesLevelNumber[];
};
type ConditionGroup = OurNotesSkillCondition[][];
export type OurNotesSkillEffect = {
  skillEffectType: number;
  effectValue: OurNotesLevelNumber;
  effectExecuteLimitCount: OurNotesLevelNumber;
  effectExecuteLimitResetConditions: ConditionGroup;
  skillTargets: OurNotesSkillTarget[];
  skillConditions: ConditionGroup | Record<string, OurNotesSkillConditionAtLevel[][]>;
  skillCumulativeCondition: {
    skillCumulativeConditionType: OurNotesLevelNumber;
    conditionValues: OurNotesLevelNumber[];
    conditionTargets: OurNotesSkillTarget[];
    maxCumulativeCount: OurNotesLevelNumber;
  } | null;
  activationTimeSecond?: OurNotesLevelNumber;
  maxEffectValue?: OurNotesLevelNumber;
  effectLimitCount?: OurNotesLevelNumber;
  skillReleaseConditions?: ConditionGroup | Record<string, OurNotesSkillConditionAtLevel[][]>;
  skillTriggerType?: OurNotesLevelNumber;
  skillTriggerConditions?: ConditionGroup;
};
export type OurNotesSkillEffectAtLevel = {
  skillEffectType: number;
  effectValue: number;
  effectExecuteLimitCount: number;
  effectExecuteLimitResetConditions: OurNotesSkillConditionAtLevel[][];
  skillTargets: OurNotesSkillTarget[];
  skillConditions: OurNotesSkillConditionAtLevel[][];
  skillCumulativeCondition: {
    skillCumulativeConditionType: number;
    conditionValues: number[];
    conditionTargets: OurNotesSkillTarget[];
    maxCumulativeCount: number;
  } | null;
  activationTimeSecond?: number;
  maxEffectValue?: number;
  effectLimitCount?: number;
  skillReleaseConditions?: OurNotesSkillConditionAtLevel[][];
  skillTriggerType?: number;
  skillTriggerConditions?: OurNotesSkillConditionAtLevel[][];
};
export type OurNotesSkillEffectByLevel = Record<"1" | "2" | "3" | "4" | "5", OurNotesSkillEffectAtLevel | null>;
type SkillFields = {
  skillIconId: number;
  skillCategories?: number[];
  displaySkillCategories?: number[];
  gekisouMissionType?: number;
  gekisouSupportSkillExecTiming?: number;
  effects: (OurNotesSkillEffect | OurNotesSkillEffectByLevel)[];
};
export type OurNotesSkill = SkillFields & {
  skillName: OurNotesText;
  description: OurNotesText;
  descriptionParameters: string[][];
  serverExtensions?: [Partial<SkillFields> | null, Partial<SkillFields> | null, Partial<SkillFields> | null, Partial<SkillFields> | null, Partial<SkillFields> | null];
};
export type OurNotesSkills = Record<OurNotesSkillKind, Record<string, OurNotesSkill>>;
export function selectOurNotesSkill(skill: OurNotesSkill | undefined, server: OurNotesServer): OurNotesSkill | undefined {
  if (!skill?.serverExtensions) return skill;
  const { serverExtensions, ...base } = skill;
  const extension = serverExtensions[server];
  return extension === null ? undefined : { ...base, ...extension };
}

function list(value: unknown): unknown[] {
  requireOurNotes(Array.isArray(value) && value.length <= OURNOTES_MAX_RECORDS);
  return value;
}
function number(value: unknown): number {
  requireOurNotes(typeof value === "number" && Number.isFinite(value));
  return value;
}
function levelNumber(value: unknown, parse = number): OurNotesLevelNumber {
  const values = list(value);
  requireOurNotes(values.length === 5);
  return values.map((value) => parse(value)) as OurNotesLevelNumber;
}
function categoryList(value: unknown): number[] {
  return list(value).map((id) => ourNotesInteger(id));
}
function targets(value: unknown): OurNotesSkillTarget[] {
  return list(value).map((value) => {
    const row = ourNotesRecord(value);
    const target: OurNotesSkillTarget = { skillTargetType: ourNotesInteger(row.skillTargetType) };
    requireOurNotes([3, 4, 5].includes(target.skillTargetType));
    for (const key of ["bandId", "cardType", "judgement", "liveMusicType", "gekisouMissionType"] as const)
      if (row[key] !== undefined) target[key] = ourNotesInteger(row[key]);
    if (row.liveSkillCategories !== undefined) target.liveSkillCategories = categoryList(row.liveSkillCategories);
    return target;
  });
}
function conditions(value: unknown): ConditionGroup;
function conditions(value: unknown, atLevel: true): OurNotesSkillConditionAtLevel[][];
function conditions(value: unknown, atLevel = false): ConditionGroup | OurNotesSkillConditionAtLevel[][] {
  return list(value).map((group) => list(group).map((value) => {
    const row = ourNotesRecord(value);
    requireOurNotes(typeof row.isPositive === "boolean");
    const fields = { conditionTargets: targets(row.conditionTargets), isPositive: row.isPositive };
    return atLevel ? {
      ...fields, conditionType: ourNotesInteger(row.conditionType), conditionValues: list(row.conditionValues).map(number),
    } : {
      ...fields, conditionType: levelNumber(row.conditionType, ourNotesInteger), conditionValues: list(row.conditionValues).map((v) => levelNumber(v)),
    };
  })) as ConditionGroup | OurNotesSkillConditionAtLevel[][];
}
function skillConditionGroups(value: unknown): OurNotesSkillEffect["skillConditions"] {
  if (Array.isArray(value)) return conditions(value);
  const row = ourNotesRecord(value);
  requireOurNotes(Object.keys(row).join(",") === "1,2,3,4,5");
  return Object.fromEntries(Object.entries(row).map(([level, value]) => [level, conditions(value, true)]));
}
function effect(value: unknown, kind: OurNotesSkillKind): OurNotesSkillEffect;
function effect(value: unknown, kind: OurNotesSkillKind, atLevel: true): OurNotesSkillEffectAtLevel;
function effect(value: unknown, kind: OurNotesSkillKind, atLevel = false): OurNotesSkillEffect | OurNotesSkillEffectAtLevel {
  const row = ourNotesRecord(value);
  const cumulative = row.skillCumulativeCondition === null ? null : ourNotesRecord(row.skillCumulativeCondition);
  const parseNumber = atLevel ? number : levelNumber;
  const parseInteger = atLevel ? ourNotesInteger : (value: unknown) => levelNumber(value, ourNotesInteger);
  const parseConditions = (value: unknown) => atLevel ? conditions(value, true) : conditions(value);
  const parseSkillConditions = (value: unknown) => atLevel ? conditions(value, true) : skillConditionGroups(value);
  return {
    skillEffectType: ourNotesInteger(row.skillEffectType),
    effectValue: parseNumber(row.effectValue),
    effectExecuteLimitCount: parseNumber(row.effectExecuteLimitCount),
    effectExecuteLimitResetConditions: parseConditions(row.effectExecuteLimitResetConditions),
    skillTargets: targets(row.skillTargets),
    skillConditions: parseSkillConditions(row.skillConditions),
    skillCumulativeCondition: cumulative === null ? null : {
      skillCumulativeConditionType: parseInteger(cumulative.skillCumulativeConditionType),
      conditionValues: list(cumulative.conditionValues).map((value) => parseNumber(value)),
      conditionTargets: targets(cumulative.conditionTargets),
      maxCumulativeCount: parseNumber(cumulative.maxCumulativeCount),
    },
    ...(kind !== "leader" ? {
      activationTimeSecond: parseNumber(row.activationTimeSecond),
      maxEffectValue: parseNumber(row.maxEffectValue),
      effectLimitCount: parseNumber(row.effectLimitCount),
      skillReleaseConditions: parseSkillConditions(row.skillReleaseConditions),
    } : {}),
    ...(kind !== "leader" && kind !== "live" ? {
      skillTriggerType: parseInteger(row.skillTriggerType),
      skillTriggerConditions: parseConditions(row.skillTriggerConditions),
    } : {}),
  } as OurNotesSkillEffect | OurNotesSkillEffectAtLevel;
}
function effectEntry(value: unknown, kind: OurNotesSkillKind): OurNotesSkillEffect | OurNotesSkillEffectByLevel {
  const row = ourNotesRecord(value);
  if (Object.hasOwn(row, "skillEffectType")) return effect(row, kind);
  requireOurNotes(Object.keys(row).join(",") === "1,2,3,4,5");
  const values = Object.values(row);
  requireOurNotes(values.some((value) => value === null) && values.some((value) => value !== null));
  return Object.fromEntries(Object.entries(row).map(([level, value]) => [
    level, value === null ? null : effect(value, kind, true),
  ])) as OurNotesSkillEffectByLevel;
}
function displayString(value: unknown): string {
  const text = ourNotesString(value);
  requireOurNotes(!/[{}<>]/u.test(text));
  return text;
}
function parseSkillFields(row: Record<string, unknown>, kind: OurNotesSkillKind): SkillFields {
  return {
    skillIconId: ourNotesInteger(row.skillIconId),
    ...(kind === "live" || kind === "gekisou" ? { skillCategories: categoryList(row.skillCategories) } : {}),
    ...(kind !== "leader" ? { displaySkillCategories: categoryList(row.displaySkillCategories) } : {}),
    ...(kind === "gekisou" || kind === "gekisouSupport" ? { gekisouMissionType: ourNotesInteger(row.gekisouMissionType) } : {}),
    ...(kind === "gekisouSupport" ? { gekisouSupportSkillExecTiming: ourNotesInteger(row.gekisouSupportSkillExecTiming) } : {}),
    effects: list(row.effects).map((value) => effectEntry(value, kind)),
  };
}

function parseSkill(value: unknown, kind: OurNotesSkillKind): OurNotesSkill {
  const row = ourNotesRecord(value);
  const descriptionParameters = list(row.descriptionParameters).map((value) => {
    const values = list(value);
    requireOurNotes(values.length === 5);
    return values.map(displayString);
  });
  const description = ourNotesText(row.description);
  for (const text of description) {
    const literal = text.replace(/\{(\d+)\}/gu, (_, index: string) => {
      requireOurNotes(Number.isSafeInteger(Number(index)) && Number(index) < descriptionParameters.length);
      return "";
    });
    requireOurNotes(!/[{}<>]/u.test(literal));
  }
  const fields = parseSkillFields(row, kind);
  const { effects, ...headers } = fields;
  const skill: OurNotesSkill = { skillName: ourNotesText(row.skillName), description, descriptionParameters, effects, ...headers };
  if (row.serverExtensions !== undefined) {
    const slots = list(row.serverExtensions);
    requireOurNotes(slots.length === 5 && slots.some((v) => v !== null) && JSON.stringify(slots[2]) === JSON.stringify(slots[3]));
    skill.serverExtensions = slots.map((slot) => {
      if (slot === null) return null;
      const changes = ourNotesRecord(slot);
      const keys = Object.keys(changes);
      if (!keys.length) return {};
      requireOurNotes(keys.every((key) => Object.hasOwn(fields, key)));
      const parsed = parseSkillFields({ ...fields, ...changes }, kind);
      return Object.fromEntries(keys.map((key) => [key, parsed[key as keyof SkillFields]]));
    }) as OurNotesSkill["serverExtensions"];
  }
  return skill;
}

export function parseOurNotesSkills(value: unknown, count: number): OurNotesSkills {
  const row = ourNotesRecord(value);
  requireOurNotes(count === OURNOTES_SKILL_KINDS.length && Object.keys(row).length === count);
  return Object.fromEntries(OURNOTES_SKILL_KINDS.map((kind) => [
    kind, ourNotesMap(row[kind], (v) => parseSkill(v, kind)),
  ])) as OurNotesSkills;
}
