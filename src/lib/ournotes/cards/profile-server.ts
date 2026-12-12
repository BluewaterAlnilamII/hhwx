import { unstable_cache } from "next/cache";
import { SNAPSHOT_HTTP_CACHE_POLICY } from "@/lib/api-cache";
import { readOurNotesAssetJsonBytes } from "../assets-server";
import { readOurNotesCards } from "./api-server";
import type { OurNotesCardKind } from "./api-contract";
import { parseOurNotesCardsAssetIndex } from "./assets";

const readIndex = unstable_cache(async () => {
  const bytes = await readOurNotesAssetJsonBytes("ournotes/cards/index.json");
  return parseOurNotesCardsAssetIndex(JSON.parse(bytes.toString("utf8")));
}, ["ournotes-profile-cards:v1"], { revalidate: SNAPSHOT_HTTP_CACHE_POLICY.nextRevalidateSeconds ?? 1800 });

export async function hasOurNotesProfileArt(kind: OurNotesCardKind, id: number, role: "square" | "full") {
  const [cards, index] = await Promise.all([readOurNotesCards(kind), readIndex()]);
  const card = cards[id];
  return Boolean(card && index.resources[kind][card.assetId]?.[role]);
}
