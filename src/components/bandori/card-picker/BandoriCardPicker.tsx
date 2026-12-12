"use client";
import RetryButton from "@/components/RetryButton";

import { useDeferredValue, useMemo, useState, type ReactNode, type RefObject } from "react";
import type { CardPickerBrowse } from "@/hooks/useCardPickerBrowse";
import { useCardPickerFilters } from "@/components/FilterControls";
import LoadingIndicator from "@/components/LoadingIndicator";
import LoadingError from "@/components/LoadingError";
import { useTranslations } from "next-intl";
import BandoriCardFilterControls from "@/components/bandori/BandoriCardFilterControls";
import { useBandoriCharactersMaster } from "@/hooks/useBandoriCharactersMaster";
import {
  useBandoriCardsMaster,
  type BandoriCardsMissingCardFallback,
} from "@/hooks/useBandoriCardsMaster";
import { useBandoriSkillsMaster } from "@/hooks/useBandoriSkillsMaster";
import { useBandoriCardsAssetIndex } from "@/hooks/useBandoriPublicAssetIndex";
import { useBandoriPreferredServer } from "@/store/useBandoriPreferencesStore";
import { type BandoriCardServer } from "@/lib/bandori/cards/regional-extensions";
import { type BandoriCharacterMaster, type BandoriSkillMaster } from "@/lib/bandori/cards/master";
import { type BandoriCardsMasterMap } from "@/lib/bandori/cards/api-client";
import {
  resolveBandoriSkillLabel,
} from "@/lib/bandori-skill-label";
import {
  pickAvailableBandoriServer,
  type BandoriServerLanguageTag,
} from "@/lib/bandori-server";
import {
  BANDORI_CARD_ATTRIBUTES,
  BANDORI_CARD_RARITIES,
  buildBandoriCardFilterOptions,
  getBandoriCardFilterServers,
  buildBandoriCardSortValues,
  reconcileBandoriCardFilterSelection,
} from "@/lib/bandori/cards/filter";
import { cn } from "@/lib/utils";
import { CardPickerGrid } from "@/components/bandori/VirtualizedBandoriCardGrid";
import {
  buildBandoriCardCatalog,
  filterBandoriCardCatalog,
  resolveBandoriCardCatalogTrainType,
  type BandoriCardCatalogEntry,
  type BandoriCardPickerFilter,
} from "@/lib/bandori/cards/picker-catalog";
import BandoriCardThumbnailTile from "./BandoriCardThumbnailTile";
import type {
  BandoriCardArtVariant,
  BandoriCardAttribute,
  BandoriCardPickerValue,
} from "./types";

const ATTRIBUTE_VALUES: BandoriCardAttribute[] = [...BANDORI_CARD_ATTRIBUTES];
const RARITY_OPTIONS = [...BANDORI_CARD_RARITIES];

const DEFAULT_FILTER: BandoriCardPickerFilter = {
  query: "",
  servers: [],
  bandIds: [],
  attributes: [],
  rarities: [],
  characterIds: [],
  sortBy: "id",
  sortDirection: "desc",
};

function buildDefaultFilter(
  bandIds: number[],
  characterIds: number[],
  servers: BandoriCardServer[],
): BandoriCardPickerFilter {
  return {
    ...DEFAULT_FILTER,
    servers,
    bandIds,
    attributes: ATTRIBUTE_VALUES,
    rarities: RARITY_OPTIONS,
    characterIds,
  };
}

function findSelectedCard(catalog: BandoriCardCatalogEntry[], selection: BandoriCardPickerValue) {
  return catalog.find(card => card.cardId === selection.cardId && card.entityServer === selection.entityServer);
}

function CardGridItem({
  card,
  isSelected,
  isMuted,
  activeTrainType,
  skillEffectLabel,
  skillEffectLanguageTag,
  detailServer,
  onSelect,
}: {
  card: BandoriCardCatalogEntry;
  isSelected: boolean;
  isMuted: boolean;
  activeTrainType: BandoriCardPickerValue["trainType"];
  skillEffectLabel: string;
  skillEffectLanguageTag: BandoriServerLanguageTag;
  detailServer: BandoriCardServer;
  onSelect: () => void;
}) {
  return (
    <BandoriCardThumbnailTile
      card={card}
      isSelected={isSelected}
      isMuted={isMuted}
      trainType={activeTrainType}
      skillEffectLabel={skillEffectLabel}
      skillEffectLanguageTag={skillEffectLanguageTag}
      detailServer={detailServer}
      onSelect={onSelect}
    />
  );
}

export type BandoriCardPickerProps = {
  browse: CardPickerBrowse;
  value: BandoriCardPickerValue | null;
  onValueChange: (value: BandoriCardPickerValue | null) => void;
  server?: BandoriCardServer;
  missingCardFallback?: BandoriCardsMissingCardFallback;
  className?: string;
  renderArtToggle?: (value: BandoriCardArtVariant, onChange: (art: BandoriCardArtVariant) => void) => ReactNode;
  scrollElementRef?: RefObject<HTMLElement | null>;
  cardMetadata?: BandoriCardsMasterMap;
  canonicalCardMetadata?: BandoriCardsMasterMap;
  characters?: Record<string, BandoriCharacterMaster | null | undefined>;
  skills?: Record<string, BandoriSkillMaster | null | undefined>;
  mutedCardIds?: ReadonlySet<number>;
};

export default function BandoriCardPicker({
  browse,
  value,
  onValueChange,
  server,
  missingCardFallback = "none",
  className,
  renderArtToggle,
  scrollElementRef,
  cardMetadata: providedCardMetadata,
  canonicalCardMetadata: providedCanonicalCardMetadata,
  characters,
  skills,
  mutedCardIds,
}: BandoriCardPickerProps) {
  const t = useTranslations("bandori.cardPicker");
  const filterT = useTranslations("bandori.cardFilters");
  const termsT = useTranslations("bandori.terms");
  const controls = useCardPickerFilters(browse, !!renderArtToggle);
  const { expanded } = controls;
  const commonT = useTranslations("common");
  const preferredServer = useBandoriPreferredServer();
  const sortValues = useMemo(
    () => buildBandoriCardSortValues({
      shouldIncludePower: false,
      contextServer: server,
    }),
    [server],
  );
  const availableServers = useMemo<BandoriCardServer[]>(
    () => missingCardFallback === "jp" && server !== undefined && server !== 0
      ? [server, 0]
      : getBandoriCardFilterServers(server),
    [missingCardFallback, server],
  );
  const cardsAssetIndex = useBandoriCardsAssetIndex();
  const cardsMaster = useBandoriCardsMaster(
    server,
    providedCardMetadata === undefined,
    missingCardFallback,
  );
  const cardMetadata = providedCardMetadata ?? cardsMaster.data;
  const canonicalCardMetadata = providedCanonicalCardMetadata
    ?? cardsMaster.canonicalData
    ?? cardMetadata;
  const charactersMaster = useBandoriCharactersMaster(characters === undefined);
  const skillsMaster = useBandoriSkillsMaster(skills === undefined);
  const characterMetadata = characters ?? charactersMaster.data;
  const skillMetadata = skills ?? skillsMaster.data;
  const storedFilterState = browse.view.bandori;
  const [openingSelection, setOpeningSelection] = useState(value);
  const hasCatalog = cardMetadata !== null
    && characterMetadata !== null
    && skillMetadata !== null
    && cardsAssetIndex.value !== null;
  const error = cardsMaster.error ?? charactersMaster.error ?? skillsMaster.error ?? cardsAssetIndex.error;
  const sortOptions = useMemo(
    () => sortValues.map((value) => ({ value, label: filterT(`sort.${value}`) })),
    [filterT, sortValues],
  );
  const catalog = useMemo(
    () => {
      const cards = buildBandoriCardCatalog(
        cardMetadata ?? {},
        (characterMetadata ?? {}) as Parameters<typeof buildBandoriCardCatalog>[1],
        preferredServer,
        server === undefined,
        server,
        {
          getCardLabel: (cardId) => t("cardFallback", { cardId }),
          getCharacterLabel: (characterId) => filterT("characterFallback", { characterId }),
        },
        {
          canonicalCards: canonicalCardMetadata ?? {},
          assetIndex: cardsAssetIndex.value,
          availabilityScope: availableServers,
          skills: skillMetadata ?? {},
        },
      );
      return cards;
    },
    [
      cardMetadata,
      canonicalCardMetadata,
      cardsAssetIndex.value,
      availableServers,
      characterMetadata,
      skillMetadata,
      filterT,
      preferredServer,
      server,
      t,
    ],
  );

  const { bandOptions, characterOptions, bandIds, characterIds } = useMemo(
    () => buildBandoriCardFilterOptions(characterMetadata ?? {}, {
      preferredServer,
      contextServer: server,
      getBandLabel: (bandId) => filterT("bandFallback", { bandId }),
      getCharacterLabel: (characterId) => filterT("characterFallback", { characterId }),
    }),
    [characterMetadata, filterT, preferredServer, server],
  );
  const effectiveFilter = useMemo<BandoriCardPickerFilter>(() => {
    const defaultFilter = buildDefaultFilter(bandIds, characterIds, availableServers);
    if (!storedFilterState) return defaultFilter;
    const hasAvailableSort = sortValues.includes(storedFilterState.filter.sortBy);
    return {
      ...storedFilterState.filter,
      servers: reconcileBandoriCardFilterSelection(
        storedFilterState.filter.servers,
        storedFilterState.availableServers,
        availableServers,
      ),
      bandIds: reconcileBandoriCardFilterSelection(
        storedFilterState.filter.bandIds,
        storedFilterState.availableBandIds,
        bandIds,
      ),
      attributes: storedFilterState.filter.attributes.filter(
        (attribute) => BANDORI_CARD_ATTRIBUTES.includes(attribute),
      ),
      rarities: storedFilterState.filter.rarities.filter(
        (rarity) => BANDORI_CARD_RARITIES.includes(rarity),
      ),
      characterIds: reconcileBandoriCardFilterSelection(
        storedFilterState.filter.characterIds,
        storedFilterState.availableCharacterIds,
        characterIds,
      ),
      sortBy: hasAvailableSort ? storedFilterState.filter.sortBy : sortValues[0] ?? "id",
      sortDirection: hasAvailableSort ? storedFilterState.filter.sortDirection : "desc",
    };
  }, [availableServers, bandIds, characterIds, sortValues, storedFilterState]);
  const deferredQuery = useDeferredValue(effectiveFilter.query);
  const deferredFilter = useMemo<BandoriCardPickerFilter>(() => ({
    ...effectiveFilter,
    query: deferredQuery,
  }), [deferredQuery, effectiveFilter]);

  const filteredCards = useMemo(
    () => filterBandoriCardCatalog(catalog, deferredFilter),
    [catalog, deferredFilter],
  );

  // A saved version takes priority until the visitor explicitly changes the switch.
  const previewTrainType = useMemo(() => {
    const remembered = browse.view.art;
    if (!openingSelection) return remembered ?? "after_training";
    if (!remembered || remembered === openingSelection.trainType) return openingSelection.trainType;
    const card = findSelectedCard(catalog, openingSelection);
    return card?.availableArtVariants.length === 2 ? openingSelection.trainType : remembered;
  }, [browse.view.art, catalog, openingSelection]);
  const virtualGridLayoutKey = useMemo(
    () => [
      expanded ? "expanded" : "collapsed",
      value?.cardId ?? "no-card",
      value?.entityServer ?? "no-entity-server",
      value?.trainType ?? "no-train-type",
    ].join(":"),
    [expanded, value?.cardId, value?.entityServer, value?.trainType],
  );

  const updateFilter = (patch: Partial<BandoriCardPickerFilter>) => {
    browse.update({
      bandori: { filter: { ...effectiveFilter, ...patch }, availableBandIds: bandIds, availableCharacterIds: characterIds, availableServers },
    });
  };

  const handlePreviewTrainTypeChange = (nextTrainType: BandoriCardArtVariant) => {
    setOpeningSelection(null);
    browse.update({ art: nextTrainType });
    if (!value) {
      return;
    }

    const selectedCard = findSelectedCard(catalog, value);
    const nextValueTrainType = selectedCard
      ? resolveBandoriCardCatalogTrainType(selectedCard, nextTrainType)
      : nextTrainType;
    onValueChange({ ...value, trainType: nextValueTrainType });
  };

  const handleCardSelect = (card: BandoriCardCatalogEntry) => {
    onValueChange({
      cardId: card.cardId,
      entityServer: card.entityServer,
      trainType: resolveBandoriCardCatalogTrainType(card, previewTrainType),
    });
  };

  const retry = () => {
    if (cardsMaster.error) cardsMaster.refresh();
    if (charactersMaster.error) charactersMaster.refresh();
    if (skillsMaster.error) skillsMaster.refresh();
    if (cardsAssetIndex.error) cardsAssetIndex.refresh();
  };
  if (!hasCatalog) {
    return (
      <div className={className}>
        {error ? <LoadingError onRetry={retry} className="hhwx-panel min-h-64 border" />
          : <LoadingIndicator label={t("states.loadingCards")} className="hhwx-panel min-h-64 border" />}
      </div>
    );
  }

  return (
    <div className={cn("space-y-4", className)}>
      {error && <div role="alert" className="hhwx-catalog-error rounded-2xl border p-5 text-sm font-bold">
        {commonT("states.refreshFailed")}{" "}<RetryButton onClick={retry} />
      </div>}
      {renderArtToggle?.(previewTrainType, handlePreviewTrainTypeChange)}
      <BandoriCardFilterControls
        picker={controls}
        filter={effectiveFilter}
        resultCountLabel={commonT("filterResultCount.cards", { count: filteredCards.length })}
        bandOptions={bandOptions}
        characterOptions={characterOptions}
        availableBandIds={bandIds}
        availableCharacterIds={characterIds}
        availableServers={availableServers}
        sortOptions={sortOptions}
        onFilterChange={updateFilter}
        onClearFilter={() => browse.update({ bandori: undefined })}
      />

      <div className={cn("hhwx-panel border p-3", renderArtToggle && "hhwx-picker-grid max-sm:px-2.5")}>
        {filteredCards.length > 0 ? (
          <CardPickerGrid
            items={filteredCards}
            browse={browse}
            filterKey={JSON.stringify(effectiveFilter)}
            scrollElementRef={scrollElementRef}
            layoutKey={virtualGridLayoutKey}
            getKey={(card) => card.cardRef}
            renderItem={(card) => {
              const isSelected = value?.cardId === card.cardId
                && (value.entityServer ?? null) === card.entityServer;
              const activeTrainType = resolveBandoriCardCatalogTrainType(card, previewTrainType);
              const skillEffect = resolveBandoriSkillLabel(
                card.skillId
                  ? skillMetadata?.[String(card.skillId)] ?? undefined
                  : undefined,
                5,
                5,
                preferredServer,
                server,
                termsT("unknownSkill"),
              );
              const detailServer = card.entityServer
                ?? pickAvailableBandoriServer(card.availableServers, server ?? preferredServer)
                ?? server
                ?? preferredServer;
              return (
                <CardGridItem
                  key={card.cardRef}
                  card={card}
                  isSelected={isSelected}
                  isMuted={mutedCardIds?.has(card.cardId) ?? false}
                  activeTrainType={activeTrainType}
                  skillEffectLabel={skillEffect.label}
                  skillEffectLanguageTag={skillEffect.languageTag}
                  detailServer={detailServer}
                  onSelect={() => handleCardSelect(card)}
                />
              );
            }}
          />
        ) : (
          <div className="flex min-h-56 items-center justify-center text-sm font-semibold text-[var(--theme-color-text-muted)]">
            {t("states.empty")}
          </div>
        )}
      </div>
    </div>
  );
}
