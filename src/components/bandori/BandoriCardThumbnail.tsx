"use client";

import type { CSSProperties } from "react";
import { useState } from "react";
import { ImageOff } from "lucide-react";
import { useTranslations } from "next-intl";
import LoadingImage from "@/components/LoadingImage";
import { useBandoriCardsAssetIndex } from "@/hooks/useBandoriPublicAssetIndex";
import {
  buildBandoriRarityStarIconUrl,
  buildBandoriThumbnailAttributeUrl,
  getBandoriThumbnailBandMark,
  buildBandoriThumbnailParameterUrl,
  buildBandoriThumbnailMasterRankUrls,
  buildBandoriThumbnailFrameUrl,
} from "@/lib/bandori-builtin-resources";
import {
  buildBandoriPublicAssetUrl,
  lookupBandoriCardImage,
  resolveBandoriCardAssetVariant,
} from "@/lib/bandori-public-asset-index";
import { isBandoriCardAttribute, type BandoriCardAttribute } from "@/lib/bandori/cards/filter";
import { usesBandoriTrainedStarStyle } from "@/lib/bandori/cards/training";
import { getBandoriPowerDisplayValue } from "@/lib/bandori/power-display";

type TrainType = "normal" | "after_training";

export const BANDORI_MUTED_CARD_CLASS_NAME = "brightness-[0.42] saturate-[0.9] contrast-110";

export type BandoriCardThumbnailCard = {
  cardId: number;
  level: number;
  masterRank: number;
  skillLevel: number;
  isTrained?: boolean;
  illustration?: TrainType;
  hasTrainedArt?: boolean;
};

export type BandoriCardThumbnailMetadata = {
  rarity?: number;
  attribute?: BandoriCardAttribute | string;
  resourceSetName?: string;
  levelLimit?: number;
  releasedAt?: Array<string | number | null>;
  type?: string;
};

function getCardTrainType(card: BandoriCardThumbnailCard): TrainType {
  if (card.illustration) return card.illustration;
  return card.isTrained ? "after_training" : "normal";
}

function formatThumbnailPower(power: number | null | undefined): string | null {
  if (!Number.isFinite(power) || power === null || power === undefined) {
    return null;
  }

  return String(Math.max(0, getBandoriPowerDisplayValue(power)));
}

function BrokenImageFallback({ label }: { label: string }) {
  return (
    <div className="flex h-full w-full flex-col items-center justify-center gap-1 bg-[var(--theme-color-control-background-muted)] text-center text-[10px] font-semibold text-[var(--theme-color-text-muted)]">
      <ImageOff className="h-5 w-5" aria-hidden="true" />
      <span>{label}</span>
    </div>
  );
}

function CardAssetImage({
  src,
  alt,
  className,
  isResolving,
  loadingLabel,
  fallbackLabel,
  loading = "lazy",
}: {
  src: string | null;
  alt: string;
  className?: string;
  isResolving: boolean;
  loadingLabel: string;
  fallbackLabel: string;
  loading?: "eager" | "lazy";
}) {
  const [failedSrcs, setFailedSrcs] = useState<string[]>([]);
  if (src ? failedSrcs.includes(src) : !isResolving) {
    return <BrokenImageFallback label={fallbackLabel} />;
  }

  return (
    <LoadingImage
      src={src}
      alt={alt}
      loadingLabel={loadingLabel}
      loading={loading}
      decoding="async"
      className={className}
      onError={() => { if (src) setFailedSrcs(current => current.includes(src) ? current : [...current, src]); }}
    />
  );
}

export default function BandoriCardThumbnail({
  card,
  metadata,
  metadataLoading = false,
  bandId,
  alt,
  loading = "lazy",
  showPower = true,
  power,
}: {
  card: BandoriCardThumbnailCard;
  metadata?: BandoriCardThumbnailMetadata;
  metadataLoading?: boolean;
  bandId: number | null;
  alt: string;
  loading?: "eager" | "lazy";
  showPower?: boolean;
  power?: number | null;
}) {
  const t = useTranslations("bandori.cards.common");
  const commonT = useTranslations("common");
  const { value: assetIndex, loading: assetIndexLoading } = useBandoriCardsAssetIndex();
  const requestedTrainType = getCardTrainType(card);
  const artVariant = resolveBandoriCardAssetVariant(assetIndex, metadata?.resourceSetName, requestedTrainType) ?? requestedTrainType;
  const thumbnailUrl = buildBandoriPublicAssetUrl(
    lookupBandoriCardImage(assetIndex, metadata?.resourceSetName, artVariant, "thumb"),
  );
  const rarity = Math.min(5, Math.max(1, Math.trunc(Number(metadata?.rarity) || 1)));
  const attribute = isBandoriCardAttribute(metadata?.attribute) ? metadata.attribute : null;
  const frameUrl = buildBandoriThumbnailFrameUrl(rarity, attribute);
  const attributeIconUrl = attribute ? buildBandoriThumbnailAttributeUrl(attribute) : null;
  const band = getBandoriThumbnailBandMark(bandId);
  const isTrained = card.isTrained ?? (artVariant === "after_training");
  const starIconUrl = buildBandoriRarityStarIconUrl(usesBandoriTrainedStarStyle(metadata?.type, isTrained ? "after_training" : "normal"));
  const masterRank = buildBandoriThumbnailMasterRankUrls(card.masterRank);
  const powerLabel = showPower ? formatThumbnailPower(power) : null;
  const parameterUrl = powerLabel && buildBandoriThumbnailParameterUrl();
  const imageProps = { loading, decoding: "async" } as const;

  return (
    <div className="bandori-card-thumbnail relative h-full w-full rounded-[5px] bg-[var(--theme-color-control-background)] @container">
      <div className="absolute inset-0 overflow-hidden rounded-[5px]">
        <CardAssetImage
          src={thumbnailUrl}
          alt={alt}
          loading={loading}
          className="h-full w-full object-fill"
          isResolving={metadataLoading || assetIndexLoading}
          loadingLabel={t("imageLoading")}
          fallbackLabel={commonT("states.imageUnavailable")}
        />
      </div>
      {!metadataLoading && <>
        {/* Fixed game sprites share the thumbnail's design coordinates. */}
        {/* eslint-disable @next/next/no-img-element */}
        {frameUrl && <img {...imageProps} alt="" src={frameUrl} data-bandori-thumbnail-overlay="frame" className="inset-0 size-full" />}
        {powerLabel && <>
          {parameterUrl && <span data-bandori-thumbnail-overlay="parameter" aria-hidden="true"
            style={{ borderImageSource: `url("${parameterUrl}")` }} />}
          <span data-bandori-thumbnail-overlay="power">{powerLabel}</span>
        </>}
        {starIconUrl && Array.from({ length: rarity }, (_, slot) => (
          <img {...imageProps} alt="" key={slot} src={starIconUrl} data-bandori-thumbnail-overlay="star"
            style={{ "--star-slot": slot } as CSSProperties} />
        ))}
        {band && <span data-bandori-thumbnail-overlay="band">
          <img {...imageProps} alt="" src={band.url} className="absolute left-0"
            style={{ top: `${band.top / 49 * 100}%`, width: `${band.width / 44 * 100}%`, height: `${band.height / 49 * 100}%` }} />
        </span>}
        {attributeIconUrl && <img {...imageProps} alt="" src={attributeIconUrl} data-bandori-thumbnail-overlay="attribute" />}
        {card.skillLevel > 1 && (
          <div className="pointer-events-none absolute right-[-1.3%] top-[53.9%] flex h-[19.7%] min-w-[27.6%] items-center justify-center rounded-[3px] border border-white/80 bg-rose-500 px-[3.9%] text-[13cqw] font-black leading-none text-white shadow-[0_1px_2px_rgba(15,23,42,0.5)] [text-shadow:0_1px_1px_rgba(0,0,0,0.55)]">
            {card.skillLevel}
          </div>
        )}
        {masterRank && <>
          <img {...imageProps} alt="" src={masterRank.background} data-bandori-thumbnail-overlay="master" />
          <img {...imageProps} alt={String(card.masterRank)} src={masterRank.digit} data-bandori-thumbnail-overlay="master-digit" />
        </>}
        {/* eslint-enable @next/next/no-img-element */}
      </>}
    </div>
  );
}
