import {
  createBandoriSnapshotPointerCache,
  createBandoriSnapshotVerifiedGzipJsonCache,
  createSnapshotObjectSource,
  type BandoriSnapshotObjectSource,
} from "@/lib/bandori-snapshot-api-server";
import {
  OURNOTES_MAX_JSON_BYTES, OURNOTES_MAX_RECORDS, OurNotesDataError,
  ourNotesHash, ourNotesInteger, ourNotesRecord, ourNotesSize, requireOurNotes,
} from "./master-contract";

export function getOurNotesSource(): BandoriSnapshotObjectSource {
  return createSnapshotObjectSource({
    localStoreEnvironmentName: "OURNOTES_MASTER_LOCAL_STORE_ROOT",
    privateR2ReadLabel: "OurNotes private master R2 read",
    localObjectLabel: "OurNotes local master object",
    getR2Config: () => {
      const required = (name: string) => {
        const value = process.env[name]?.trim();
        requireOurNotes(value);
        return value;
      };
      return { endpoint: required("OURNOTES_R2_ENDPOINT"), bucket: required("OURNOTES_PRIVATE_R2_BUCKET"),
        accessKeyId: required("OURNOTES_R2_ACCESS_KEY_ID"), secretAccessKey: required("OURNOTES_R2_SECRET_ACCESS_KEY") };
    },
  });
}

type FinalPack = {
  key: string; compressedSha256: string; compressedSize: number;
  jsonSha256: string; jsonSize: number; recordCount: number;
};

export function createOurNotesReader<K extends string, T>(
  domain: string, names: readonly K[], decode: (raw: unknown, count: number, name: K) => T,
) {
  const prefix = `ournotes/master/${domain}-v1/api`;
  const label = `OurNotes ${domain}`;
  const pointer = createBandoriSnapshotPointerCache({
    pointerKey: `${prefix}/active.json`, pointerTtlMs: 60_000, pointerReadLabel: label,
    parse(value) {
      const raw = ourNotesRecord(value);
      requireOurNotes(raw.schema === `ournotes-${domain}-api-pointer-v2`);
      ourNotesInteger(raw.generation, 1);
      const packs = ourNotesRecord(raw.datasets);
      const result = {} as Record<K, FinalPack>;
      for (const name of names) {
        const d = ourNotesRecord(packs[name]);
        const compressedSha256 = ourNotesHash(d.compressedSha256);
        const key = `${prefix}/packs/${name}/${compressedSha256}.json.gz`;
        requireOurNotes(d.key === key);
        result[name] = {
          key, compressedSha256, compressedSize: ourNotesSize(d.compressedSize),
          jsonSha256: ourNotesHash(d.semanticSha256), jsonSize: ourNotesSize(d.jsonSize),
          recordCount: ourNotesSize(d.recordCount, OURNOTES_MAX_RECORDS),
        };
      }
      return result;
    },
  });
  const pack = createBandoriSnapshotVerifiedGzipJsonCache<T, FinalPack>({
    maxEntries: names.length, maxCacheBytes: names.length * OURNOTES_MAX_JSON_BYTES,
    maxCompressedBytes: OURNOTES_MAX_JSON_BYTES, maxDecompressedBytes: OURNOTES_MAX_JSON_BYTES,
    // Rust hashes the exact sorted JSON bytes. Check those before JS number conversion.
    datasetLabel: label, verifySemanticHash: false,
    parse: (raw, d, name) => decode(raw, d.recordCount, name as K),
  });
  return async (name: K, source?: BandoriSnapshotObjectSource): Promise<T> => {
    try {
      const store = source ?? getOurNotesSource();
      const datasets = await pointer(store);
      return await pack(store, name, datasets[name], { timeoutMs: 15_000 });
    } catch (error) {
      if (error instanceof OurNotesDataError) throw error;
      throw new OurNotesDataError(`${label} source is unavailable`);
    }
  };
}
