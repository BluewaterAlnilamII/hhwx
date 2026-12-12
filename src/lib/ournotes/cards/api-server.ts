import { createOurNotesReader } from "../master-server";
import type { OurNotesServer } from "../master-contract";
import { CARD_DATASETS, parseCardMap, type OurNotesCardKind, type OurNotesCardSummary, type OurNotesCardDetail } from "./api-contract";

export const readOurNotesCardDataset = createOurNotesReader("cards", CARD_DATASETS, parseCardMap);

function select<T extends OurNotesCardSummary>(card: T, server: OurNotesServer): T | null {
  if (card.serverExtensions![server] === null) return null;
  const copy = { ...card };
  delete copy.serverExtensions;
  return copy;
}

const views = new WeakMap<object, Map<OurNotesServer, Record<string, OurNotesCardSummary>>>();
export async function readOurNotesCards(kind: OurNotesCardKind, server?: OurNotesServer) {
  const records = await readOurNotesCardDataset(`${kind}Cards`);
  if (server === undefined) return records;
  const slot = server === 3 ? 2 : server;
  const cache = views.get(records) ?? new Map<OurNotesServer, Record<string, OurNotesCardSummary>>();
  const hit = cache.get(slot);
  if (hit) return hit;
  const result: Record<string, OurNotesCardSummary> = {};
  for (const [id, card] of Object.entries(records)) {
    const selected = select(card, server);
    if (selected) result[id] = selected;
  }
  cache.set(slot, result);
  views.set(records, cache);
  return result;
}
export async function readOurNotesCard(kind: OurNotesCardKind, id: string, server?: OurNotesServer) {
  const records = await readOurNotesCardDataset(`${kind}CardDetails`) as Record<string, OurNotesCardDetail>;
  if (!Object.hasOwn(records, id)) return null;
  return server === undefined ? records[id] : select(records[id], server);
}
