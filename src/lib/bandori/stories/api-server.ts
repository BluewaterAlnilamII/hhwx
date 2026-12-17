import {
  createBandoriSnapshotObjectSource,
  createBandoriSnapshotPointerCache,
  createBandoriSnapshotVerifiedGzipJsonCache,
  type BandoriSnapshotPackDescriptor,
  type BandoriSnapshotRecordMap,
} from "@/lib/bandori-snapshot-api-server";
import {
  STORIES_POINTER_KEY, MAX_COMPRESSED_BYTES, MAX_DECOMPRESSED_BYTES,
  parseStoriesPointer, parseStoryRecords, type StoryCategory,
} from "./api-contract";

const readPointer = createBandoriSnapshotPointerCache({
  pointerKey: STORIES_POINTER_KEY, pointerTtlMs: 60_000,
  pointerReadLabel: "Bandori stories API pointer", parse: parseStoriesPointer,
});
const readPack = createBandoriSnapshotVerifiedGzipJsonCache<BandoriSnapshotRecordMap, BandoriSnapshotPackDescriptor>({
  maxEntries: 8, maxCacheBytes: MAX_DECOMPRESSED_BYTES,
  maxCompressedBytes: MAX_COMPRESSED_BYTES, maxDecompressedBytes: MAX_DECOMPRESSED_BYTES,
  datasetLabel: "Bandori stories API", verifySemanticHash: true, parse: parseStoryRecords,
});

export async function readBandoriStories(category: StoryCategory) {
  const source = createBandoriSnapshotObjectSource({
    localStoreEnvironmentName: "BANDORI_STORIES_API_LOCAL_STORE_ROOT",
    privateR2ReadLabel: "Bandori private stories R2 read", localObjectLabel: "Bandori local stories API object",
  });
  const pointer = await readPointer(source);
  return readPack(source, category, pointer.datasets[category], { timeoutMs: 15_000 });
}
