import { createOurNotesReader } from "./master-server";
import { parseOurNotesSkills } from "./skills-contract";
import type { BandoriSnapshotObjectSource } from "@/lib/bandori-snapshot-api-server";

const read = createOurNotesReader("skills", ["skills"], parseOurNotesSkills);
export function readOurNotesSkills(source?: BandoriSnapshotObjectSource) {
  return read("skills", source);
}
