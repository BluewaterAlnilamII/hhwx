import { buildBandoriAssetCdnUrl } from "@/lib/bandori-asset-proxy";

const BUILTIN_RESOURCE_PREFIX = "bandori/resources";
const LEGACY_RES_ICON_PREFIX = "bandori/res/icon";
// MenuAtlas trims these sprites from a 44 × 49 logical image. The left inset is zero for every band.
const THUMBNAIL_BANDS = new Map([
  [1, { name: "bandmark_popipa", width: 41, height: 48, top: 0 }],
  [2, { name: "bandmark_after", width: 36, height: 44, top: 0 }],
  [3, { name: "bandmark_harohapi", width: 38, height: 47, top: 0 }],
  [4, { name: "bandmark_paspale", width: 39, height: 45, top: 0 }],
  [5, { name: "bandmark_roselia", width: 42, height: 41, top: 0 }],
  [18, { name: "bandmark_raiseasuilen", width: 44, height: 36, top: 7 }],
  [21, { name: "bandmark_morfonica", width: 43, height: 40, top: 5 }],
  [45, { name: "bandmark_mygo", width: 44, height: 49, top: 0 }],
]);

export type BandoriBuiltinAttribute = "powerful" | "cool" | "happy" | "pure";

export type BandoriFullCardFrameName =
  | "frame_n_cool"
  | "frame_n_happy"
  | "frame_n_powerful"
  | "frame_n_pure"
  | "frame_r_silver"
  | "frame_s_gold"
  | "frame_ss_rainbow"
  | "frame_ur_orange";

function buildMenuAtlasSpriteUrl(spriteName: string): string | null {
  return buildBandoriAssetCdnUrl(
    `${BUILTIN_RESOURCE_PREFIX}/atlases/menu-atlas/${spriteName}.png`,
  );
}

export function buildBandoriChatStampResources() {
  return {
    voiceBadge: buildMenuAtlasSpriteUrl("icon_voice_stamp"),
    nameplate: buildMenuAtlasSpriteUrl("label_round_white"),
    popSound: buildBandoriAssetCdnUrl(`${BUILTIN_RESOURCE_PREFIX}/audio/common/SE_UI_STUMP.wav`),
  };
}

export function buildBandoriFullCardFrameUrl(
  frameName: BandoriFullCardFrameName,
): string | null {
  return buildBandoriAssetCdnUrl(
    `${BUILTIN_RESOURCE_PREFIX}/images/card-frame/${frameName}.png`,
  );
}

export function buildBandoriThumbnailFrameUrl(
  rarity: number,
  attribute: BandoriBuiltinAttribute | null,
): string | null {
  const normalizedRarity = Math.max(1, Math.min(5, Math.trunc(rarity)));
  const frameName = normalizedRarity === 1
    ? attribute ? `frame_n_${attribute}` : null
    : normalizedRarity === 2
      ? "frame_r_silver"
      : normalizedRarity === 3
        ? "frame_s_gold"
        : normalizedRarity === 4
          ? "frame_ss_rainbow"
          : "frame_ur_orange";
  return frameName ? buildMenuAtlasSpriteUrl(frameName) : null;
}

export function buildBandoriCharacterIconUrl(characterId: number): string | null {
  const normalizedId = Math.trunc(characterId);
  if (normalizedId < 1 || normalizedId > 40) {
    return null;
  }
  return buildMenuAtlasSpriteUrl(`icon_character${normalizedId.toString().padStart(3, "0")}`);
}

export function buildBandoriBandLogoUrl(bandId: number): string | null {
  return THUMBNAIL_BANDS.has(bandId)
    ? buildBandoriAssetCdnUrl(`${BUILTIN_RESOURCE_PREFIX}/images/band-logo/${String(bandId).padStart(3, "0")}/logoS.png`)
    : null;
}

export function buildBandoriPlayerSpriteUrl(name: "label_ribbon_pink" | "icon_stagechallenge"): string | null {
  return buildBandoriAssetCdnUrl(`${BUILTIN_RESOURCE_PREFIX}/atlases/${name === "icon_stagechallenge" ? "spot-atlas" : "menu-atlas"}/${name}.png`);
}

export function buildBandoriDeckRankSpriteUrls(rank: string, level: number | null): { symbol: string | null; digits: (string | null)[] } | null {
  if (rank === "hyphen") return { symbol: buildMenuAtlasSpriteUrl("icon_banddeckrank_hyphen"), digits: [] };
  if (!["c", "b", "a", "s", "ss", "sss"].includes(rank)) return null;
  const digits = level !== null && Number.isSafeInteger(level) && level > 0 ? String(level).split("") : [];
  const maxDigit = rank === "sss" ? 5 : rank === "ss" ? 9 : 3;
  if (digits.some((digit) => Number(digit) > maxDigit || (digit === "0" && rank !== "ss"))) return null;
  return {
    symbol: buildMenuAtlasSpriteUrl(`icon_scorerank_${rank}`),
    digits: digits.map((digit) => buildBandoriAssetCdnUrl(`${BUILTIN_RESOURCE_PREFIX}/atlases/rank-number-atlas/ranknumber_${rank}_${digit}.png`)),
  };
}

export function buildBandoriRarityStarIconUrl(isTrained: boolean): string | null {
  return buildMenuAtlasSpriteUrl(
    isTrained ? "icon_rarity_rainbow" : "icon_rarity_yellow",
  );
}

export function buildBandoriCardAttributeIconUrl(
  attribute: BandoriBuiltinAttribute,
): string | null {
  return buildBandoriAssetCdnUrl(
    `${LEGACY_RES_ICON_PREFIX}/${attribute}.svg`,
  );
}

export function buildBandoriCardBandIconUrl(bandId: number): string | null {
  const normalizedId = Math.trunc(bandId);
  if (!THUMBNAIL_BANDS.has(normalizedId)) {
    return null;
  }
  return buildBandoriAssetCdnUrl(
    `${LEGACY_RES_ICON_PREFIX}/band_${normalizedId}.svg`,
  );
}

export function buildBandoriThumbnailMasterRankUrls(rank: number) {
  if (!Number.isInteger(rank) || rank < 1 || rank > 5) return null;
  const background = buildMenuAtlasSpriteUrl("bg_masterrank");
  const digit = buildBandoriAssetCdnUrl(`${BUILTIN_RESOURCE_PREFIX}/atlases/rank-number-atlas/masterrank_${rank}.png`);
  return background && digit ? { background, digit } : null;
}

export function getBandoriThumbnailBandMark(bandId: number | null) {
  const mark = bandId === null ? undefined : THUMBNAIL_BANDS.get(bandId);
  if (!mark) return null;
  const url = buildMenuAtlasSpriteUrl(mark.name);
  return url ? { ...mark, url } : null;
}

export function buildBandoriThumbnailAttributeUrl(attribute: BandoriBuiltinAttribute) {
  return buildMenuAtlasSpriteUrl(`icon_attribute_${attribute}`);
}

export function buildBandoriThumbnailParameterUrl() {
  return buildMenuAtlasSpriteUrl("bg_thumb_parameter");
}

export function buildBandoriLegacyRarityCompositeUrl(rarity: number): string | null {
  const normalizedRarity = Math.trunc(rarity);
  if (normalizedRarity < 1 || normalizedRarity > 5) {
    return null;
  }
  return buildBandoriAssetCdnUrl(
    `${LEGACY_RES_ICON_PREFIX}/star_${normalizedRarity}.png`,
  );
}
