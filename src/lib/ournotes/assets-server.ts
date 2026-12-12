import { fetchR2Object } from "@/lib/r2-s3-reader";
import { requireOurNotes } from "./master-contract";

export async function readOurNotesAssetJsonBytes(key: string) {
  const required = (name: string) => {
    const value = process.env[name]?.trim();
    requireOurNotes(value);
    return value;
  };
  const response = await fetchR2Object({
    endpoint: required("OURNOTES_R2_ENDPOINT"), bucket: required("OURNOTES_PUBLIC_R2_BUCKET"),
    accessKeyId: required("OURNOTES_R2_ACCESS_KEY_ID"), secretAccessKey: required("OURNOTES_R2_SECRET_ACCESS_KEY"),
  }, key, undefined, { maxBytes: 8 * 1024 * 1024, timeoutMs: 15_000 });
  requireOurNotes(response.ok);
  return response.buffer();
}
