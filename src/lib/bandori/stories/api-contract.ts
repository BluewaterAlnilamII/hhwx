import type { BandoriSnapshotPackDescriptor, BandoriSnapshotRecordMap } from "@/lib/bandori-snapshot-api-server";

export const STORIES_PREFIX = "bandori/master/stories-v1/api";
export const STORIES_POINTER_KEY = `${STORIES_PREFIX}/active.json`;
export const MAX_COMPRESSED_BYTES = 4 * 1024 * 1024;
export const MAX_DECOMPRESSED_BYTES = 16 * 1024 * 1024;

const categories = {
  main: ["seq", "scenarioId", "caption", "title", "synopsis", "publishedAt"],
  bands: ["bandId", "bandStoryChapterId", "seq", "scenarioId", "caption", "title", "synopsis", "publishedAt", "voiceAssetBundleName"],
  chapters: ["bandId", "seq", "chapterNumber", "mainTitle", "subTitle", "publishedAt"],
  areas: ["areaName"],
  actions: ["areaId", "actionSetType", "characterIds", "balloonText"],
  afterLive: ["scenarioId", "description"],
  cards: ["characterId", "resourceSetName", "episodes"],
  events: ["eventName", "stories"],
};
const rows = {
  ...categories,
  episodes: ["episodeId", "episodeType", "scenarioId", "title"],
  stories: ["seq", "scenarioId", "caption", "title", "synopsis", "mainStoryId", "bandStoryId", "releasePt", "releaseConditions"],
};
const localized = new Set([
  "caption", "title", "synopsis", "publishedAt", "areaName", "balloonText", "description",
  "mainTitle", "subTitle", "eventName", "releaseConditions",
]);
const strings = new Set(["actionSetType", "episodeType", "scenarioId", "resourceSetName", "voiceAssetBundleName", "releasePt"]);
export type StoryCategory = keyof typeof categories;

export function isStoryCategory(value: string): value is StoryCategory {
  return Object.hasOwn(categories, value);
}

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function integer(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

function hash(value: unknown): value is string {
  return typeof value === "string" && /^[0-9a-f]{64}$/u.test(value);
}

export function parseStoriesPointer(value: unknown) {
  if (!record(value) || value.schemaVersion !== "bandori-stories-api-pointer-v1"
    || !integer(value.generation) || !value.generation || !record(value.datasets)
    || Object.keys(value.datasets).length !== Object.keys(categories).length) {
    throw new Error("Invalid Bandori stories pointer");
  }
  const datasets = {} as Record<StoryCategory, BandoriSnapshotPackDescriptor>;
  for (const [name, pack] of Object.entries(value.datasets)) {
    if (!isStoryCategory(name) || !record(pack) || !hash(pack.compressedSha256) || !hash(pack.semanticSha256)
      || pack.key !== `${STORIES_PREFIX}/packs/${name}/${pack.compressedSha256}.json.gz`
      || !integer(pack.compressedSize) || !pack.compressedSize || pack.compressedSize > MAX_COMPRESSED_BYTES
      || !integer(pack.recordCount)) {
      throw new Error("Invalid Bandori stories pack descriptor");
    }
    datasets[name] = {
      key: pack.key as string, compressedSha256: pack.compressedSha256, semanticSha256: pack.semanticSha256,
      compressedSize: pack.compressedSize, recordCount: pack.recordCount,
    };
  }
  return { generation: value.generation, datasets };
}

function validRow(category: keyof typeof rows, row: unknown, extension = false): boolean {
  if (!record(row) || (!extension && Object.keys(row).length === 0)) return false;
  return Object.entries(row).every(([field, value]) => {
    if (field === "serverExtensions") {
      return !extension && Array.isArray(value) && value.length === 4 && value.some((slot) => slot !== null)
        && value.every((slot) => slot === null || validRow(category, slot, true));
    }
    if (!rows[category].includes(field)) return false;
    if (localized.has(field)) {
      return !extension && Array.isArray(value) && value.length === 4 && value.every((v) => typeof v === "string");
    }
    if (field === "stories" || field === "episodes") {
      const key = field === "episodes" ? "episodeId" : "seq";
      return !extension && Array.isArray(value) && value.every((item, i) => validRow(field, item)
        && integer(item[key]) && (i === 0 || value[i - 1][key] < item[key]));
    }
    if (field === "characterIds") return Array.isArray(value) && value.every(integer);
    return strings.has(field) ? typeof value === "string" : integer(value);
  });
}

export function parseStoryRecords(payload: unknown, descriptor: BandoriSnapshotPackDescriptor, category: string): BandoriSnapshotRecordMap {
  if (!isStoryCategory(category) || !record(payload) || Object.keys(payload).length !== descriptor.recordCount) {
    throw new Error("Invalid Bandori story dataset");
  }
  for (const [id, row] of Object.entries(payload)) {
    if (!/^[1-9]\d*$/u.test(id) || !integer(Number(id)) || !validRow(category, row)) {
      throw new Error(`Invalid Bandori story record ${category}/${id}`);
    }
  }
  return payload as BandoriSnapshotRecordMap;
}
