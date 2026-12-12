import { ourNotesInteger, ourNotesMap, ourNotesRecord, ourNotesString, ourNotesText, type OurNotesText } from "./master-contract";

export type OurNotesCatalogName = "characters" | "bands";
export type OurNotesCharacter = { characterName: OurNotesText; shortName: OurNotesText; bandId: number; displayOrder: number; colorCode: string };
export type OurNotesBand = { bandName: OurNotesText; colorCode: string };

export function parseOurNotesCatalog(value: unknown, count: number, dataset: OurNotesCatalogName) {
  return ourNotesMap<OurNotesCharacter | OurNotesBand>(value, (raw) => {
    const row = ourNotesRecord(raw);
    const colorCode = ourNotesString(row.colorCode);
    return dataset === "bands" ? { colorCode, bandName: ourNotesText(row.bandName) } : {
      bandId: ourNotesInteger(row.bandId, 1), displayOrder: ourNotesInteger(row.displayOrder), colorCode,
      characterName: ourNotesText(row.characterName), shortName: ourNotesText(row.shortName),
    };
  }, count);
}
