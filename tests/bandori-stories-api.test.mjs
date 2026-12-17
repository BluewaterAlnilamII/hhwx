import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { gzipSync } from "node:zlib";
import { test } from "node:test";
import { GET } from "../src/app/api/bandori/master/stories/[category]/route.ts";
import { parseStoriesPointer, parseStoryRecords, STORIES_POINTER_KEY, STORIES_PREFIX } from "../src/lib/bandori/stories/api-contract.ts";
import {
  buildBandoriPublicAssetIndexUrl, parseBandoriStoryAssetIndex, lookupBandoriStoryScript, lookupBandoriStoryVoice,
} from "../src/lib/bandori-public-asset-index.ts";

const categories = ["main", "bands", "chapters", "areas", "afterLive", "actions", "events", "cards"];
const hash = (body) => createHash("sha256").update(body).digest("hex");
const read = (category, query = "") => GET(new Request(`http://localhost/api/bandori/master/stories/${category}${query}`),
  { params: Promise.resolve({ category }) });

test("story categories load only the selected verified pack and preserve empty and regional stories", async () => {
  const root = await mkdtemp(join(tmpdir(), "hhwx-stories-"));
  const records = {
    248: { eventName: ["A", "", "", ""], stories: [] },
    332: { eventName: ["B", "", "B", "B"], serverExtensions: [{}, null, {}, {}], stories: [
      { scenarioId: "event332-01", seq: 0, serverExtensions: [{}, null, {}, { releasePt: "0" }] },
    ] },
  };
  const json = JSON.stringify(records);
  const body = gzipSync(json);
  const datasets = Object.fromEntries(categories.map((name) => [name, {
    key: `${STORIES_PREFIX}/packs/${name}/${hash(body)}.json.gz`, compressedSha256: hash(body),
    semanticSha256: hash(json), compressedSize: body.length, recordCount: 2,
  }]));
  const pointer = { schemaVersion: "bandori-stories-api-pointer-v1", generation: 1, datasets };
  const previous = process.env.BANDORI_STORIES_API_LOCAL_STORE_ROOT;
  try {
    for (const [key, bytes] of [[STORIES_POINTER_KEY, JSON.stringify(pointer)], [datasets.events.key, body]]) {
      const path = join(root, key);
      await mkdir(dirname(path), { recursive: true });
      await writeFile(path, bytes);
    }
    process.env.BANDORI_STORIES_API_LOCAL_STORE_ROOT = root;
    const response = await read("events");
    assert.equal(response.status, 200);
    assert.match(response.headers.get("cache-control"), /public/);
    assert.deepEqual(await response.json(), { success: true, data: records });
    for (const [category, query, status] of [["constructor", "", 404], ["events", "?server=1", 400]]) {
      const error = await read(category, query);
      assert.equal(error.status, status);
      assert.match(error.headers.get("cache-control"), /no-store/);
    }
    datasets.events.key = datasets.cards.key;
    assert.throws(() => parseStoriesPointer(pointer));
    records[332].stories[0].serverExtensions[1] = { userId: "private" };
    assert.throws(() => parseStoryRecords(records, datasets.events, "events"));
  } finally {
    if (previous === undefined) delete process.env.BANDORI_STORIES_API_LOCAL_STORE_ROOT;
    else process.env.BANDORI_STORIES_API_LOCAL_STORE_ROOT = previous;
    await rm(root, { recursive: true, force: true });
  }
});

test("story snapshot rejects invalid rows before returning a category", () => {
  for (const [category, records] of [
    ["areas", { 99999: {} }],
    ["areas", { 1: { title: ["jp", "en", "tw", "cn"] } }],
    ["main", { "01": { seq: 1 } }],
    ["actions", { 1: { characterIds: [true] } }],
    ["cards", { 1: { episodes: [{ episodeId: 2 ** 53 }] } }],
    ["events", { 1: { stories: [{ seq: 0, releasePt: 0 }] } }],
  ]) {
    assert.throws(() => parseStoryRecords(records, { recordCount: 1 }, category), /Invalid Bandori story record/);
  }
});

test("story asset selection uses the requested slot, sequence and exact cue name", () => {
  const index = {
    schemaVersion: 1, updatedAt: "2026-12-15T00:00:00Z",
    stories: { main: {}, bands: {}, actions: {}, cards: {}, afterLive: {}, events: { "332/0": [hash("jp"), "", "", hash("cn")] } },
  };
  const parsed = parseBandoriStoryAssetIndex(index);
  assert.equal(buildBandoriPublicAssetIndexUrl("stories", "https://cdn.example.org"), "https://cdn.example.org/bandori/stories/index.json");
  assert.equal(lookupBandoriStoryScript(parsed, "events", "332/0", "en"), null);
  assert.equal(lookupBandoriStoryScript(parsed, "events", "332/0", "cn").key, `bandori/stories/scripts/${hash("cn")}.json`);
  const script = { schemaVersion: 1, scenario: {}, voices: { cue: hash("audio") } };
  assert.equal(lookupBandoriStoryVoice(script, "cue").key, `bandori/stories/voices/${hash("audio")}.mp3`);
  assert.equal(lookupBandoriStoryVoice(script, "missing"), null);
  index.stories.events["332/0"][0] = "../invalid";
  assert.throws(() => parseBandoriStoryAssetIndex(index));
});
