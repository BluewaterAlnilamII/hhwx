import { createHash } from "node:crypto";
import { unstable_cache } from "next/cache";
import { SNAPSHOT_HTTP_CACHE_POLICY } from "@/lib/api-cache";
import { readOurNotesAssetJsonBytes } from "../assets-server";
import { OurNotesDataError, requireOurNotes } from "../master-contract";
import { parseOurNotesSongMeta, type OurNotesSongMeta } from "./meta-contract";

export function verifyOurNotesSongMeta(raw: unknown, indexBytes: Buffer): OurNotesSongMeta {
  const artifact = parseOurNotesSongMeta(raw);
  requireOurNotes(createHash("sha256").update(indexBytes).digest("hex") === artifact.musicIndexSha256);
  return { durations: artifact.durations, songs: artifact.songs };
}

async function fetchSongMeta(): Promise<OurNotesSongMeta> {
  try {
    const [meta, index] = await Promise.all(["meta", "index"].map(name => readOurNotesAssetJsonBytes(`ournotes/music/${name}.json`)));
    return verifyOurNotesSongMeta(JSON.parse(meta.toString("utf8")), index);
  } catch {
    throw new OurNotesDataError("OurNotes song meta is unavailable");
  }
}

export const readOurNotesSongMeta = unstable_cache(fetchSongMeta, ["ournotes-song-meta:v1"], {
  revalidate: SNAPSHOT_HTTP_CACHE_POLICY.nextRevalidateSeconds ?? 1800,
});
