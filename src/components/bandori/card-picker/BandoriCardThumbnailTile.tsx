"use client";

import { Check } from "lucide-react";
import { useTranslations } from "next-intl";
import SharedBandoriCardThumbnail, {
  BANDORI_MUTED_CARD_CLASS_NAME,
  type BandoriCardThumbnailCard,
  type BandoriCardThumbnailMetadata,
} from "@/components/bandori/BandoriCardThumbnail";
import { BandoriCardHoverPopover } from "@/components/bandori/BandoriCardHoverTooltip";
import BandoriFavoriteButton from "@/components/bandori/BandoriFavoriteButton";
import { useBandoriCardHoverTooltip } from "@/hooks/useBandoriCardHoverTooltip";
import {
  getBandoriServerCode,
  type BandoriServer,
  type BandoriServerLanguageTag,
} from "@/lib/bandori-server";
import type { BandoriCardCatalogEntry } from "@/lib/bandori/cards/picker-catalog";
import { cn } from "@/lib/utils";
import type { BandoriCardArtVariant } from "./types";

function buildThumbnailCard(
  card: BandoriCardCatalogEntry,
  trainType: BandoriCardArtVariant,
): BandoriCardThumbnailCard {
  const isTrainedArt = trainType === "after_training" && card.hasTrainedArt;
  return {
    cardId: card.cardId,
    level: Math.max(1, card.levelLimit + (isTrainedArt ? card.trainingLevelLimit : 0)),
    masterRank: 0,
    skillLevel: 1,
    isTrained: isTrainedArt,
    hasTrainedArt: isTrainedArt,
  };
}

function buildThumbnailMetadata(card: BandoriCardCatalogEntry): BandoriCardThumbnailMetadata {
  return {
    rarity: card.rarity,
    attribute: card.attribute ?? undefined,
    resourceSetName: card.resourceSetName,
    levelLimit: card.levelLimit,
    type: card.type,
  };
}

export default function BandoriCardThumbnailTile({
  card,
  trainType,
  isSelected = false,
  isMuted = false,
  skillEffectLabel,
  skillEffectLanguageTag,
  detailServer,
  onSelect,
  className,
}: {
  card: BandoriCardCatalogEntry;
  trainType: BandoriCardArtVariant;
  isSelected?: boolean;
  isMuted?: boolean;
  skillEffectLabel?: string;
  skillEffectLanguageTag?: BandoriServerLanguageTag;
  detailServer: BandoriServer;
  onSelect: () => void;
  className?: string;
}) {
  const cardPickerT = useTranslations("bandori.cardPicker");
  const termsT = useTranslations("bandori.terms");
  const label = `${card.displayName} / ${card.characterName} / ${cardPickerT("cardFallback", { cardId: card.cardId })}`;
  const resolvedSkillEffectLabel = skillEffectLabel || termsT("unknownSkill");
  const {
    anchorRef,
    tooltipId,
    isOpen: isHoverTooltipOpen,
    closeTooltip,
    onPointerEnter,
    onPointerLeave,
    onFocus,
    onBlur,
    tooltipInteractionProps,
  } = useBandoriCardHoverTooltip<HTMLElement>();

  return (
    <article
      ref={anchorRef}
      onPointerEnter={onPointerEnter}
      onPointerLeave={onPointerLeave}
      onFocus={onFocus}
      onBlur={onBlur}
      className={cn(
        "relative h-[56px] w-[56px] overflow-visible rounded-[5px] outline-solid outline-1 outline-white/80 hover:z-40 hover:outline-2 hover:outline-[color:var(--theme-color-focus-ring)] has-[:focus-visible]:z-40 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-[color:var(--theme-color-focus-ring)] sm:h-[76px] sm:w-[76px]",
        isSelected && "z-30 outline-2 outline-[color:var(--theme-color-selection-subtle-ring)] ring-2 ring-[var(--theme-color-selection-subtle-ring)]",
        className,
      )}
    >
      <button
        type="button"
        data-card-id={card.cardId}
        data-card-ref={card.cardRef}
        data-entity-server={card.entityServer ?? undefined}
        onClick={() => {
          closeTooltip();
          onSelect();
        }}
        aria-label={label}
        aria-pressed={isSelected}
        className={cn(
          "hhwx-button relative block h-full w-full overflow-visible rounded-[5px] bg-[var(--theme-color-control-background)] text-left shadow-[0_2px_7px_rgba(15,23,42,0.22)]",
          isMuted && BANDORI_MUTED_CARD_CLASS_NAME,
        )}
      >
        <SharedBandoriCardThumbnail
          card={buildThumbnailCard(card, trainType)}
          metadata={buildThumbnailMetadata(card)}
          bandId={card.bandId}
          alt={card.displayName}
          loading="eager"
          showPower={false}
        />
      </button>

      {isHoverTooltipOpen ? (
        <BandoriCardHoverPopover
          id={tooltipId}
          anchorRef={anchorRef}
          open={isHoverTooltipOpen}
          cardName={card.displayName}
          action={<BandoriFavoriteButton kind="cards" id={card.cardId} server={detailServer} compact />}
          characterName={card.characterName}
          detailLanguageTag={skillEffectLanguageTag}
          detailHref={`/bandori/cards/${card.cardId}?server=${getBandoriServerCode(detailServer)}`}
          {...tooltipInteractionProps}
        >
          <span className="block w-full whitespace-normal wrap-break-word rounded-xl bg-[var(--theme-color-panel-background)] px-2 py-1 text-[var(--theme-color-text-default)]">
            {resolvedSkillEffectLabel}
          </span>
        </BandoriCardHoverPopover>
      ) : null}

      {isSelected ? (
        <span className="pointer-events-none absolute -right-2 -top-2 z-40 inline-flex h-6 w-6 items-center justify-center rounded-full border border-[var(--theme-color-selection-strong-ring)] bg-[var(--theme-color-selection-strong-background)] text-[var(--theme-color-selection-strong-foreground)] shadow-[var(--theme-shadow-selection-subtle)]">
          <Check className="h-4 w-4" aria-hidden="true" />
        </span>
      ) : null}
    </article>
  );
}
