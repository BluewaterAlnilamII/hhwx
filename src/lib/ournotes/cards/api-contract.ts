import {
  OURNOTES_MAX_RECORDS, ourNotesInteger, ourNotesMap, ourNotesRecord, ourNotesText, requireOurNotes, type OurNotesText,
} from "../master-contract";

export type OurNotesCardKind = "member" | "support";
export type OurNotesPresence = [Record<string, never> | null, Record<string, never> | null, Record<string, never> | null, Record<string, never> | null, Record<string, never> | null];
export type OurNotesCardSummary = {
  assetId: number; rarity: number; cardType: number;
  powerMax: { performance: number; technic: number; visual: number };
  startAt: OurNotesText; serverExtensions?: OurNotesPresence;
} & ({
  characterId: number; subtitle: OurNotesText; name?: OurNotesText;
  leaderSkillId: number; liveSkillId: number; gekisouSkillId: number;
} | {
  characterIds: number[]; description: OurNotesText; name: OurNotesText;
  supportSkillId01: number; supportSkillId02: number;
  gekisouSupportSkillId01: number; gekisouSupportSkillId02: number;
});
export type OurNotesCardGrowth = {
  level: Record<string, number>[]; rank: Record<string, number>[];
  awake?: Record<string, number>[]; awakeResource?: Record<string, number>[];
};
export type OurNotesCardDetail = OurNotesCardSummary & { growth: OurNotesCardGrowth };
export function isOurNotesCardKind(value: string): value is OurNotesCardKind {
  return value === "member" || value === "support";
}

const LEVEL_FIELDS = ["level", "exp", "performanceRate", "technicRate", "visualRate"];
const MEMBER_GROWTH = {
  level: LEVEL_FIELDS,
  awake: ["awakeCount", "performanceRate", "technicRate", "visualRate"],
  awakeResource: ["awakeCount", "itemId", "count"],
  rank: ["rank", "requiredRankUpItemCount", "performanceRate", "technicRate", "visualRate", "leaderSkillLevel", "musicTypeBonusRate", "musicTagBonusRate"],
};
const SUPPORT_GROWTH = {
  level: LEVEL_FIELDS,
  rank: ["rank", "limitLevel", "requiredRankUpItemCount", "supportSkill01Level", "supportSkill02Level", "gekisouSupportSkill01Level", "gekisouSupportSkill02Level", "cardTypeLinkBonusRate"],
};

export const CARD_DATASETS = ["memberCards", "supportCards", "memberCardDetails", "supportCardDetails"] as const;
export function parseCardMap(value: unknown, count: number, dataset: typeof CARD_DATASETS[number]) {
  const member = dataset.startsWith("member");
  return ourNotesMap<OurNotesCardSummary | OurNotesCardDetail>(value, (raw) => {
    const row = ourNotesRecord(raw);
    const power = ourNotesRecord(row.powerMax);
    const slots = row.serverExtensions;
    requireOurNotes(Array.isArray(slots) && slots.length === 5 && slots.some((v) => v !== null)
      && (slots[2] === null) === (slots[3] === null));
    const serverExtensions = slots.map((slot) => {
      if (slot === null) return null;
      requireOurNotes(Object.keys(ourNotesRecord(slot)).length === 0);
      return {};
    }) as OurNotesPresence;
    const base = {
      assetId: ourNotesInteger(row.assetId, 1), rarity: ourNotesInteger(row.rarity), cardType: ourNotesInteger(row.cardType),
      powerMax: { performance: ourNotesInteger(power.performance), technic: ourNotesInteger(power.technic), visual: ourNotesInteger(power.visual) },
    };
    const startAt = ourNotesText(row.startAt);
    requireOurNotes(startAt[2] === startAt[3] && startAt.every((v, i) => serverExtensions[i] !== null || v === ""));
    let card: OurNotesCardSummary;
    if (member) {
      card = { ...base, leaderSkillId: ourNotesInteger(row.leaderSkillId), liveSkillId: ourNotesInteger(row.liveSkillId),
        gekisouSkillId: ourNotesInteger(row.gekisouSkillId), characterId: ourNotesInteger(row.characterId, 1),
        ...(row.name === undefined ? {} : { name: ourNotesText(row.name) }),
        subtitle: ourNotesText(row.subtitle), startAt, serverExtensions };
    } else {
      requireOurNotes(Array.isArray(row.characterIds) && row.characterIds.length > 0 && row.characterIds.length <= OURNOTES_MAX_RECORDS);
      const characterIds = row.characterIds.map((id) => ourNotesInteger(id, 1));
      requireOurNotes(new Set(characterIds).size === characterIds.length);
      card = { ...base, supportSkillId01: ourNotesInteger(row.supportSkillId01), supportSkillId02: ourNotesInteger(row.supportSkillId02),
        gekisouSupportSkillId01: ourNotesInteger(row.gekisouSupportSkillId01), gekisouSupportSkillId02: ourNotesInteger(row.gekisouSupportSkillId02),
        characterIds, name: ourNotesText(row.name), description: ourNotesText(row.description), startAt, serverExtensions };
    }
    if (dataset.endsWith("Cards")) return card;
    const rawGrowth = ourNotesRecord(row.growth);
    const growth = {} as OurNotesCardGrowth;
    for (const [name, fields] of Object.entries(member ? MEMBER_GROWTH : SUPPORT_GROWTH)) {
      const rows = rawGrowth[name];
      requireOurNotes(Array.isArray(rows) && rows.length <= OURNOTES_MAX_RECORDS);
      growth[name as keyof OurNotesCardGrowth] = rows.map((value) => {
        const entry = ourNotesRecord(value);
        return Object.fromEntries(fields.map((field) => [field, ourNotesInteger(entry[field])]));
      });
    }
    return { ...card, growth };
  }, count);
}
