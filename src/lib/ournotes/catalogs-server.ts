import { createOurNotesReader } from "./master-server";
import { parseOurNotesCatalog, type OurNotesCatalogName } from "./catalogs-contract";
import type { BandoriSnapshotObjectSource } from "@/lib/bandori-snapshot-api-server";

const readers = {
  bands: createOurNotesReader("bands", ["bands"], parseOurNotesCatalog),
  characters: createOurNotesReader("characters", ["characters"], parseOurNotesCatalog),
};

export function readOurNotesCatalog(dataset: OurNotesCatalogName, source?: BandoriSnapshotObjectSource) {
  return dataset === "bands" ? readers.bands(dataset, source) : readers.characters(dataset, source);
}
