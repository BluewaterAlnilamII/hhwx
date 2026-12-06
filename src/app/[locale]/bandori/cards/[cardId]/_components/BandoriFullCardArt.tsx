"use client";

import { useMemo, useState, type CSSProperties } from "react";
import { ImageOff, Maximize2 } from "lucide-react";
import { useTranslations } from "next-intl";
import LoadingImage from "@/components/LoadingImage";
import {
  buildBandoriCardAttributeIconUrl,
  buildBandoriCardBandIconUrl,
  buildBandoriFullCardFrameUrl,
  buildBandoriRarityStarIconUrl,
  type BandoriFullCardFrameName,
} from "@/lib/bandori-builtin-resources";
import {
  buildBandoriPublicAssetUrl,
  lookupBandoriCardImage,
  type BandoriCardAssetVariant,
  type BandoriCardsAssetIndex,
} from "@/lib/bandori-public-asset-index";
import type { BandoriCardAttribute } from "@/lib/bandori/cards/filter";
import { BANDORI_FULL_CARD_LAYOUT } from "@/lib/bandori/cards/full-card-layout";
import { cn } from "@/lib/utils";
import BandoriImageViewer, { type BandoriImageViewerLabels } from "./BandoriImageViewer";

export type BandoriFullCardArtItem = {
  variant: BandoriCardAssetVariant;
  isTrained: boolean;
  label: string;
  alt: string;
};

export type BandoriFullCardArtMetadata = {
  cardId: number;
  resourceSetName: string;
  rarity: number;
  attribute: BandoriCardAttribute | null;
  bandId: number | null;
};

const FULL_CARD_ATTRIBUTE_STYLE = {
  top: `${(BANDORI_FULL_CARD_LAYOUT.attribute.top / BANDORI_FULL_CARD_LAYOUT.surface.height) * 100}%`,
  right: `${(BANDORI_FULL_CARD_LAYOUT.attribute.right / BANDORI_FULL_CARD_LAYOUT.surface.width) * 100}%`,
  width: `${(BANDORI_FULL_CARD_LAYOUT.attribute.width / BANDORI_FULL_CARD_LAYOUT.surface.width) * 100}%`,
  height: `${(BANDORI_FULL_CARD_LAYOUT.attribute.height / BANDORI_FULL_CARD_LAYOUT.surface.height) * 100}%`,
} satisfies CSSProperties;

const FULL_CARD_ARTWORK_VIEWPORT_STYLE = {
  top: `${(BANDORI_FULL_CARD_LAYOUT.artworkViewport.top / BANDORI_FULL_CARD_LAYOUT.surface.height) * 100}%`,
  right: `${(BANDORI_FULL_CARD_LAYOUT.artworkViewport.right / BANDORI_FULL_CARD_LAYOUT.surface.width) * 100}%`,
  bottom: `${(BANDORI_FULL_CARD_LAYOUT.artworkViewport.bottom / BANDORI_FULL_CARD_LAYOUT.surface.height) * 100}%`,
  left: `${(BANDORI_FULL_CARD_LAYOUT.artworkViewport.left / BANDORI_FULL_CARD_LAYOUT.surface.width) * 100}%`,
  borderRadius: `${(BANDORI_FULL_CARD_LAYOUT.artworkViewport.radius / BANDORI_FULL_CARD_LAYOUT.surface.width) * 100}% / ${(BANDORI_FULL_CARD_LAYOUT.artworkViewport.radius / BANDORI_FULL_CARD_LAYOUT.surface.height) * 100}%`,
} satisfies CSSProperties;

const FULL_CARD_BAND_MARK_STYLE = {
  left: `${(BANDORI_FULL_CARD_LAYOUT.bandMark.left / BANDORI_FULL_CARD_LAYOUT.surface.width) * 100}%`,
  top: `${(BANDORI_FULL_CARD_LAYOUT.bandMark.top / BANDORI_FULL_CARD_LAYOUT.surface.height) * 100}%`,
  width: `${(BANDORI_FULL_CARD_LAYOUT.bandMark.width / BANDORI_FULL_CARD_LAYOUT.surface.width) * 100}%`,
  height: `${(BANDORI_FULL_CARD_LAYOUT.bandMark.height / BANDORI_FULL_CARD_LAYOUT.surface.height) * 100}%`,
} satisfies CSSProperties;

const FULL_CARD_RARITY_STAR_STYLES = Array.from({ length: 5 }, (_, index) => ({
  left: `${(BANDORI_FULL_CARD_LAYOUT.rarityStar.left / BANDORI_FULL_CARD_LAYOUT.surface.width) * 100}%`,
  bottom: `${((BANDORI_FULL_CARD_LAYOUT.rarityStar.bottom + index * BANDORI_FULL_CARD_LAYOUT.rarityStar.verticalStep) / BANDORI_FULL_CARD_LAYOUT.surface.height) * 100}%`,
  width: `${(BANDORI_FULL_CARD_LAYOUT.rarityStar.width / BANDORI_FULL_CARD_LAYOUT.surface.width) * 100}%`,
  height: `${(BANDORI_FULL_CARD_LAYOUT.rarityStar.height / BANDORI_FULL_CARD_LAYOUT.surface.height) * 100}%`,
  // The game paints each lower star over the star immediately above it.
  zIndex: 5 - index,
})) satisfies CSSProperties[];

function getFullCardFrameName(
  rarity: number,
  attribute: BandoriCardAttribute | null,
): BandoriFullCardFrameName | null {
  if (rarity <= 1) return attribute ? `frame_n_${attribute}` : null;
  if (rarity === 2) return "frame_r_silver";
  if (rarity === 3) return "frame_s_gold";
  if (rarity === 4) return "frame_ss_rainbow";
  return "frame_ur_orange";
}

function BandoriFullCardSurface({
  metadata,
  src,
  alt,
  isTrained,
  isResolving = false,
  loadingLabel,
  onImageError,
  priority = false,
  className,
}: {
  metadata: BandoriFullCardArtMetadata;
  src: string | null;
  alt: string;
  isTrained: boolean;
  isResolving?: boolean;
  loadingLabel: string;
  onImageError: () => void;
  priority?: boolean;
  className?: string;
}) {
  const commonT = useTranslations("common");
  const rarity = Math.min(5, Math.max(1, Math.trunc(metadata.rarity)));
  const frameName = getFullCardFrameName(rarity, metadata.attribute);
  const frameUrl = frameName ? buildBandoriFullCardFrameUrl(frameName) : null;
  const attributeIconUrl = metadata.attribute
    ? buildBandoriCardAttributeIconUrl(metadata.attribute)
    : null;
  const bandIconUrl = metadata.bandId ? buildBandoriCardBandIconUrl(metadata.bandId) : null;
  const starIconUrl = buildBandoriRarityStarIconUrl(isTrained);

  return (
    <div className={cn(
      "relative aspect-[127/85] w-full",
      className,
    )} data-bandori-full-card-art data-trained={isTrained ? "true" : "false"}>
      <div
        data-bandori-card-artwork-viewport
        className="absolute overflow-hidden bg-[var(--theme-color-control-background-muted)]"
        style={FULL_CARD_ARTWORK_VIEWPORT_STYLE}
      >
        {src || isResolving ? (
          <LoadingImage
            src={src}
            alt={alt}
            loadingLabel={loadingLabel}
            loading={priority ? "eager" : "lazy"}
            decoding="async"
            className="h-full w-full object-cover"
            onError={onImageError}
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center gap-2 text-sm font-bold text-[var(--theme-color-text-muted)]">
            <ImageOff className="h-8 w-8" aria-hidden="true" />
            <span>{commonT("states.imageUnavailable")}</span>
          </div>
        )}
      </div>
      {frameUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={frameUrl}
          alt=""
          aria-hidden="true"
          data-bandori-card-frame="stretched"
          className="pointer-events-none absolute inset-0 h-full w-full object-fill"
        />
      ) : null}
      {bandIconUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={bandIconUrl}
          alt=""
          aria-hidden="true"
          data-bandori-card-overlay="band"
          className="pointer-events-none absolute object-contain"
          style={FULL_CARD_BAND_MARK_STYLE}
        />
      ) : null}
      {attributeIconUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={attributeIconUrl}
          alt=""
          aria-hidden="true"
          data-bandori-card-overlay="attribute"
          className="pointer-events-none absolute object-contain"
          style={FULL_CARD_ATTRIBUTE_STYLE}
        />
      ) : null}
      {starIconUrl ? Array.from({ length: rarity }, (_, index) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          key={index}
          src={starIconUrl}
          alt=""
          aria-hidden="true"
          data-bandori-card-overlay="rarity-star"
          data-rarity-star-position={index + 1}
          className="pointer-events-none absolute object-contain"
          style={FULL_CARD_RARITY_STAR_STYLES[index]}
        />
      )) : null}
    </div>
  );
}

export type BandoriFullCardArtProps = {
  metadata: BandoriFullCardArtMetadata;
  assetIndex: BandoriCardsAssetIndex | null | undefined;
  assetIndexLoading: boolean;
  item: BandoriFullCardArtItem;
  loadingLabel: string;
  onOpen: () => void;
};

export function BandoriFullCardArt({
  metadata,
  assetIndex,
  assetIndexLoading,
  item,
  loadingLabel,
  onOpen,
}: BandoriFullCardArtProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const src = buildBandoriPublicAssetUrl(
    lookupBandoriCardImage(
      assetIndex,
      metadata.resourceSetName,
      item.variant,
      "full",
    ),
  );

  const imageFailed = src !== null && failedSrc === src;
  const previewSrc = imageFailed ? null : src;

  return (
    <figure className="min-w-0">
      <button
        type="button"
        data-preview-trigger={previewSrc ? "image" : "unavailable"}
        onClick={onOpen}
        aria-label={item.alt}
        className="group relative block w-full rounded-[2.4%] outline-hidden focus-visible:ring-2 focus-visible:ring-[var(--theme-color-focus-ring)] focus-visible:ring-offset-4 focus-visible:ring-offset-[var(--theme-color-panel-background)]"
      >
        <BandoriFullCardSurface
          metadata={metadata}
          src={previewSrc}
          alt={item.alt}
          isTrained={item.isTrained}
          isResolving={assetIndexLoading && !imageFailed}
          onImageError={() => setFailedSrc(src)}
          loadingLabel={loadingLabel}
        />
        <span className="pointer-events-none absolute right-3 top-3 inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/80 bg-slate-950/55 text-white opacity-0 shadow-lg backdrop-blur-sm transition group-hover:opacity-100 group-focus-visible:opacity-100">
          <Maximize2 className="h-4 w-4" aria-hidden="true" />
        </span>
      </button>
      <figcaption className="mt-3 text-center text-sm font-black text-[var(--theme-color-text-default)]">
        {item.label}
      </figcaption>
    </figure>
  );
}

export type BandoriFullCardGalleryProps = {
  metadata: BandoriFullCardArtMetadata;
  assetIndex: BandoriCardsAssetIndex | null | undefined;
  assetIndexLoading?: boolean;
  items: BandoriFullCardArtItem[];
  viewerLabels: BandoriImageViewerLabels;
};

export default function BandoriFullCardGallery({
  metadata,
  assetIndex,
  assetIndexLoading = false,
  items,
  viewerLabels,
}: BandoriFullCardGalleryProps) {
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const activeItem = activeIndex === null ? null : items[activeIndex] ?? null;
  const activeSrc = useMemo(() => activeItem ? buildBandoriPublicAssetUrl(
    lookupBandoriCardImage(
      assetIndex,
      metadata.resourceSetName,
      activeItem.variant,
      "full",
    ),
  ) : null, [activeItem, assetIndex, metadata.resourceSetName]);

  const changeActiveIndex = (nextIndex: number) => {
    setActiveIndex((nextIndex + items.length) % items.length);
  };

  return (
    <>
      <div className={cn(
        "grid gap-6",
        items.length > 1
          ? "lg:grid-cols-2"
          : "mx-auto w-full lg:max-w-[calc(50%-0.75rem)]",
      )}>
        {items.map((item, index) => (
          <BandoriFullCardArt
            key={item.variant}
            metadata={metadata}
            assetIndex={assetIndex}
            assetIndexLoading={assetIndexLoading}
            item={item}
            loadingLabel={viewerLabels.imageLoading}
            onOpen={() => setActiveIndex(index)}
          />
        ))}
      </div>

      {activeItem ? (
        <BandoriImageViewer
          src={activeSrc}
          alt={activeItem.alt}
          label={activeItem.label}
          labels={viewerLabels}
          loading={assetIndexLoading}
          onClose={() => setActiveIndex(null)}
          onPrevious={items.length > 1 ? () => changeActiveIndex((activeIndex ?? 0) - 1) : undefined}
          onNext={items.length > 1 ? () => changeActiveIndex((activeIndex ?? 0) + 1) : undefined}
        />
      ) : null}
    </>
  );
}
