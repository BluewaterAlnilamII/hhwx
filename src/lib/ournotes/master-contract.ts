export const OURNOTES_SOURCE_SERVERS = ["jp", "en", "tw", "kr"] as const;
export const OURNOTES_SLOTS = ["jp", "en", "tw", "cn_intl", "kr"] as const;
export const OURNOTES_LOCALES = ["ja", "en", "zh-TW", "zh-CN", "ko"] as const;
export type OurNotesSourceServer = typeof OURNOTES_SOURCE_SERVERS[number];
export type OurNotesServer = 0 | 1 | 2 | 3 | 4;
export type OurNotesText = [string, string, string, string, string];
export const OURNOTES_MAX_JSON_BYTES = 16 * 1024 * 1024;
export const OURNOTES_MAX_RECORDS = 10_000;

export class OurNotesDataError extends Error {}
export function requireOurNotes(condition: unknown): asserts condition {
  if (!condition) throw new OurNotesDataError("Invalid OurNotes master data");
}
export function ourNotesRecord(value: unknown): Record<string, unknown> {
  requireOurNotes(value !== null && typeof value === "object" && !Array.isArray(value));
  return value as Record<string, unknown>;
}
export function ourNotesInteger(value: unknown, minimum = 0): number {
  requireOurNotes(typeof value === "number" && Number.isSafeInteger(value) && value >= minimum);
  return value;
}
export function ourNotesString(value: unknown): string {
  requireOurNotes(typeof value === "string" && value.length <= 65_536);
  return value;
}
export function ourNotesTimestamp(value: unknown): string | null {
  const raw = ourNotesString(value);
  if (raw === "" || raw === "null") return null;
  const match = /^(\d{4})([/-])(\d{2})\2(\d{2}) (\d{1,2}):(\d{2}):(\d{2})$/u.exec(raw);
  requireOurNotes(match);
  const [, year, , month, day, hour, minute, second] = match;
  const local = `${year}-${month}-${day}T${hour.padStart(2, "0")}:${minute}:${second}`;
  const milliseconds = Date.parse(`${local}+09:00`);
  requireOurNotes(Number.isSafeInteger(milliseconds)
    && new Date(milliseconds + 9 * 60 * 60 * 1000).toISOString().slice(0, 19) === local);
  return String(milliseconds);
}
export function ourNotesId(value: string): boolean {
  return /^[1-9]\d*$/u.test(value) && Number.isSafeInteger(Number(value));
}
export function ourNotesText(value: unknown): OurNotesText {
  requireOurNotes(Array.isArray(value) && value.length === 5);
  return value.map(ourNotesString) as OurNotesText;
}
export function ourNotesMap<T>(value: unknown, parse: (value: unknown) => T, count?: number): Record<string, T> {
  const entries = Object.entries(ourNotesRecord(value));
  requireOurNotes(entries.length > 0 && entries.length <= OURNOTES_MAX_RECORDS && (count === undefined || entries.length === count));
  return Object.fromEntries(entries.map(([id, raw]) => {
    requireOurNotes(ourNotesId(id));
    return [id, parse(raw)];
  }));
}
export function ourNotesHash(value: unknown): string {
  requireOurNotes(typeof value === "string" && /^[a-f0-9]{64}$/u.test(value));
  return value;
}
export function ourNotesSize(value: unknown, maximum = OURNOTES_MAX_JSON_BYTES): number {
  const result = ourNotesInteger(value, 1);
  requireOurNotes(result <= maximum);
  return result;
}
