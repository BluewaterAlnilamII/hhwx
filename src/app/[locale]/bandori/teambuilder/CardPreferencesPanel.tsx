"use client";
import { useHasOpenedTab } from "@/components/RetainedTab";

import Heading from "@/components/Heading";
import { BandoriParameterSelect } from "@/components/bandori/BandoriParameterControls";
import { useCallback, useDeferredValue, useId, useMemo, useState } from "react";
import { Plus, Sparkles, Trash2 } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { FilterToggle } from "@/components/FilterControls";
import { BandoriCardFilterContent } from "@/components/bandori/BandoriCardFilterControls";
import BandoriCardTile from "@/components/bandori/BandoriCardTile";
import VirtualizedBandoriCardGrid, { BandoriCardGridActions, compactMobileCardGridStyle } from "@/components/bandori/VirtualizedBandoriCardGrid";
import type { BandoriProfileCardEntryCollection } from "@/hooks/useBandoriProfileCardEntries";
import { useBandoriProfileCardFilter } from "@/hooks/useBandoriProfileCardFilter";
import { type AppLocale } from "@/i18n/routing";
import { type BandoriCharacterMaster, type BandoriSkillMaster } from "@/lib/bandori/cards/master";
import { buildBandoriCardSortValues } from "@/lib/bandori/cards/filter";
import { type GameProfileCardMetadata } from "@/lib/bandori/cards/game-profile-card";
import { type BandoriServer } from "@/lib/bandori-server";
import { type BandoriCharacterBonusState } from "@/lib/bandori-team-calculator";
import { type UserGameProfileCardRecord } from "@/lib/user-game-profile-payload";
import { useBandoriPreferredServer } from "@/store/useBandoriPreferencesStore";
import {
  buildBandoriProfileCardEntry,
} from "@/lib/bandori/cards/profile-card-collection";
import {
  CARD_PARAMETER_RARITY_THRESHOLD_OPTIONS,
  DEFAULT_OWNED_CARD_PARAMETER_PREFERENCES,
  normalizeRarityThreshold,
  type OwnedCardParameterPreferences,
  type TeamBuilderCardPreferences,
} from "./card-preferences";

const EXCLUDED_PROFILE_CARD_INITIAL_VISIBLE_COUNT = 60;
const EXCLUDED_PROFILE_CARD_VISIBLE_INCREMENT = 60;
export type TeamBuilderCardPreferencesPanelProps = {
  isSettled: boolean;
  collection: BandoriProfileCardEntryCollection;
  profileCards: UserGameProfileCardRecord[];
  preferences: TeamBuilderCardPreferences;
  cardMetadata: Record<string, GameProfileCardMetadata | undefined>;
  characters: Record<string, BandoriCharacterMaster | undefined>;
  skills: Record<string, BandoriSkillMaster | undefined>;
  characterBonusesById: Record<string, BandoriCharacterBonusState | undefined>;
  displayServer: BandoriServer;
  currentEventBonusCardCount: number;
  temporaryCardActionNotice: string;
  onAddTemporary: () => void;
  onAddCurrentEventCards: () => void;
  onEditTemporary: (instanceId: string) => void;
  onClearTemporaryCards: () => void;
  onUpdateOwnedCardParameters: (patch: Partial<OwnedCardParameterPreferences>) => void;
  onToggleExcludedCard: (cardId: number) => void;
  onBulkSetExcludedCards: (cardIds: number[], isExcluded: boolean) => void;
};

export default function TeamBuilderCardPreferencesPanel({
  isSettled,
  collection,
  profileCards,
  preferences,
  cardMetadata,
  characters,
  skills,
  characterBonusesById,
  displayServer,
  currentEventBonusCardCount,
  temporaryCardActionNotice,
  onAddTemporary,
  onAddCurrentEventCards,
  onEditTemporary,
  onClearTemporaryCards,
  onUpdateOwnedCardParameters,
  onToggleExcludedCard,
  onBulkSetExcludedCards,
}: TeamBuilderCardPreferencesPanelProps) {
  // Let the tab finish its synchronous handoff before mounting the incoming card tiles.
  const [filtersExpanded, setFiltersExpanded] = useState(false);
  const showCards = useHasOpenedTab(useDeferredValue(isSettled));
  const locale = useLocale() as AppLocale;
  const preferredServer = useBandoriPreferredServer();
  const t = useTranslations("bandori.teamBuilder.preferences");
  const common = useTranslations("common");
  const preferenceId = useId();
  const filterT = useTranslations("bandori.cardFilters");
  const termsT = useTranslations("bandori.terms");
  const excludedCardIdSet = useMemo(
    () => new Set(preferences.excludedCardIds),
    [preferences.excludedCardIds],
  );
  const [visibleExcludedProfileCardState, setVisibleExcludedProfileCardState] = useState({
    key: "",
    count: EXCLUDED_PROFILE_CARD_INITIAL_VISIBLE_COUNT,
  });
  const excludedSortValues = useMemo(
    () => buildBandoriCardSortValues({ shouldIncludePower: true, contextServer: displayServer }),
    [displayServer],
  );
  const excludedSortOptions = useMemo(
    () => excludedSortValues.map((value) => ({
      value,
      label: filterT(`sort.${value}`),
    })),
    [excludedSortValues, filterT],
  );

  const {
    entries: profileCardEntries,
    isReady: isProfileCardEntryCollectionReady,
    searchContext,
  } = collection;

  const temporaryCardEntries = useMemo(() => preferences.temporaryCards.map((card) => ({
    ...buildBandoriProfileCardEntry(
      card,
      cardMetadata,
      characters,
      skills,
      characterBonusesById,
      locale,
      preferredServer,
      displayServer,
      termsT("unknownSkill"),
      searchContext,
    ),
    card,
  })), [
    cardMetadata,
    characterBonusesById,
    characters,
    displayServer,
    locale,
    preferences.temporaryCards,
    searchContext,
    preferredServer,
    skills,
    termsT,
  ]);

  const getBandFilterLabel = useCallback(
    (bandId: number) => filterT("bandFallback", { bandId }),
    [filterT],
  );
  const getCharacterFilterLabel = useCallback(
    (characterId: number) => filterT("characterFallback", { characterId }),
    [filterT],
  );

  const {
    filter: effectiveExcludedCardFilter,
    filteredEntries: filteredProfileCardEntries,
    filterKey: excludedCardFilterKey,
    bandOptions,
    characterOptions,
    bandIds,
    characterIds,
    updateFilter: updateExcludedCardFilter,
    resetFilter: resetExcludedCardFilter,
  } = useBandoriProfileCardFilter({
    entries: profileCardEntries,
    characters,
    preferredServer,
    contextServer: displayServer,
    unknownMetadataPolicy: "exclude",
    getBandLabel: getBandFilterLabel,
    getCharacterLabel: getCharacterFilterLabel,
    sortValues: excludedSortValues,
  });
  const filteredProfileCardIds = useMemo(
    () => filteredProfileCardEntries.map((entry) => entry.card.cardId),
    [filteredProfileCardEntries],
  );
  const isFilteredSubset = filteredProfileCardIds.length < profileCardEntries.length;
  const visibleExcludedProfileCardCount = visibleExcludedProfileCardState.key === excludedCardFilterKey
    ? visibleExcludedProfileCardState.count
    : EXCLUDED_PROFILE_CARD_INITIAL_VISIBLE_COUNT;
  const visibleExcludedProfileCardCountClamped = Math.min(visibleExcludedProfileCardCount, filteredProfileCardEntries.length);
  const hiddenExcludedProfileCardCount = Math.max(0, filteredProfileCardEntries.length - visibleExcludedProfileCardCountClamped);
  const isInitialProfileCardEntryLoad = !isProfileCardEntryCollectionReady && profileCardEntries.length === 0;
  const isProfileCardEntryCollectionRefreshing = !isProfileCardEntryCollectionReady && profileCardEntries.length > 0;

  return (
    <div className="team-builder-content-inset divide-y divide-[var(--theme-color-border-subtle)]">
      <Heading as="h2" visualRole="section" className="pb-3">{t("title")}</Heading>

      <section className="team-builder-owned gap-x-3 gap-y-1 py-4">
        <Heading as="h3" visualRole="subsection" className="col-span-full">{t("ownedNormalization")}</Heading>
        <label className="team-builder-card-option text-setting-label">
          <input
            type="checkbox"
            checked={preferences.ownedCardParameters.maxLevelEpisodeTraining}
            onChange={(event) => onUpdateOwnedCardParameters({ maxLevelEpisodeTraining: event.target.checked })}
          />
          <span>{t("maxOwnedCards")}</span>
        </label>
        {(["maxMasterRank", "maxSkillLevel"] as const).map((setting) => {
          const threshold = `${setting}RarityThreshold` as const;
          const checkboxId = `${preferenceId}-${setting}`;
          const sentenceId = `${checkboxId}-label`;
          const parameters = preferences.ownedCardParameters;
          return (
            <div key={setting} className="team-builder-card-option text-setting-label">
              <input id={checkboxId} type="checkbox" aria-labelledby={sentenceId}
                checked={parameters[setting]}
                onChange={(event) => onUpdateOwnedCardParameters({ [setting]: event.target.checked })} />
              <span id={sentenceId}>
                {t.rich(setting, {
                  label: (text) => <label className="hhwx-button" htmlFor={checkboxId}>{text}</label>,
                  rarity: () => (
                    <BandoriParameterSelect aria-label={t(threshold)}
                      disabled={!parameters[setting]} value={parameters[threshold]}
                      onChange={(event) => onUpdateOwnedCardParameters({
                        [threshold]: normalizeRarityThreshold(event.target.value, DEFAULT_OWNED_CARD_PARAMETER_PREFERENCES[threshold]),
                      })}>
                      {CARD_PARAMETER_RARITY_THRESHOLD_OPTIONS.map((rarity) => (
                        <option key={rarity} value={rarity}>{t("rarityAndBelow", { rarity })}</option>
                      ))}
                    </BandoriParameterSelect>
                  ),
                })}
              </span>
            </div>
          );
        })}
        <label className="team-builder-card-option text-setting-label">
          <input
            type="checkbox"
            checked={preferences.ownedCardParameters.zeroMasterRankToOne}
            onChange={(event) => onUpdateOwnedCardParameters({ zeroMasterRankToOne: event.target.checked })}
          />
          <span>{t("zeroMasterRankToOne")}</span>
        </label>
      </section>

      <section className="space-y-2 py-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Heading as="h3" visualRole="subsection">{common("collectionTitle", { name: t("temporaryCards"), count: preferences.temporaryCards.length })}</Heading>
          <div className="flex min-w-0 flex-wrap gap-2">
            <button type="button" onClick={onAddTemporary} className="hhwx-action-accent inline-flex min-h-9 items-center gap-2 rounded-xl px-2.5 text-[13px] font-semibold">
              <Plus className="h-4 w-4" aria-hidden="true" />
              {t("addTemporary")}
            </button>
            <button
              type="button"
              onClick={onAddCurrentEventCards}
              disabled={currentEventBonusCardCount === 0}
              className="hhwx-button hhwx-control inline-flex min-h-9 items-center gap-2 rounded-xl border px-2.5 text-[13px] font-semibold disabled:opacity-50"
            >
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              {t("addCurrentEventCards")}
            </button>
            <button type="button" onClick={onClearTemporaryCards} disabled={preferences.temporaryCards.length === 0} data-tone="danger" className="hhwx-button hhwx-control inline-flex min-h-9 items-center gap-2 rounded-xl border px-2.5 text-[13px] font-semibold disabled:opacity-50">
              <Trash2 className="h-4 w-4" aria-hidden="true" />
              {t("clearTemporary")}
            </button>
          </div>
        </div>
        {temporaryCardActionNotice ? (
          <div role="status" aria-live="polite" className="rounded-xl bg-[var(--theme-color-semantic-warning-background)] p-3 text-sm font-semibold text-[var(--theme-color-semantic-warning-foreground)]">{temporaryCardActionNotice}</div>
        ) : null}
        {temporaryCardEntries.length > 0 ? (
          <div className="team-builder-card-grid grid justify-center gap-[6px] grid-cols-[repeat(auto-fill,56px)] sm:grid-cols-[repeat(auto-fill,76px)]">
            {temporaryCardEntries.map((entry) => showCards ? (
              <BandoriCardTile
                interaction={{
                  kind: "action",
                  label: t("editTemporaryCard"),
                  onAction: () => onEditTemporary(entry.card.instanceId),
                }}
                key={entry.card.instanceId}
                card={{ ...entry.card, bandId: entry.bandId, totalPower: entry.totalPower }}
                metadata={entry.metadata}
                cardName={entry.cardName}
                server={displayServer}
                characterName={entry.characterName}
                skillEffectLabel={entry.skillEffectLabel}
                skillEffectLanguageTag={entry.skillEffectLanguageTag}
                size="compact"
              />
            ) : <span key={entry.card.instanceId} className="size-(--bandori-compact-card-size)" aria-hidden="true" />)}
          </div>
        ) : (
          <p className="py-3 text-center text-sm font-normal text-[var(--theme-color-text-muted)]">{t("emptyTemporary")}</p>
        )}
      </section>

      <section className="team-builder-exclusions space-y-2 pt-4">
        <div className="team-builder-card-toolbar flex flex-wrap items-center gap-2">
          <Heading as="h3" visualRole="subsection" className="me-auto">{common("collectionTitle", { name: t("excludedCards"), count: preferences.excludedCardIds.length })}</Heading>
          <div className="team-builder-card-bulk contents" style={compactMobileCardGridStyle}>
            <div className="col-span-full grid grid-cols-2 gap-2 sm:contents">
              <button
                type="button"
                onClick={() => onBulkSetExcludedCards(filteredProfileCardIds, false)}
                disabled={filteredProfileCardIds.length === 0}
                data-tone="success" className="hhwx-button hhwx-control inline-flex min-h-9 items-center justify-center rounded-xl border px-2.5 text-[13px] font-semibold disabled:opacity-50"
              >
                {isFilteredSubset ? t("keepMatched", { count: filteredProfileCardIds.length }) : t("keepAll")}
              </button>
              <button
                type="button"
                onClick={() => onBulkSetExcludedCards(filteredProfileCardIds, true)}
                disabled={filteredProfileCardIds.length === 0}
                data-tone="danger" className="hhwx-button hhwx-control inline-flex min-h-9 items-center justify-center rounded-xl border px-2.5 text-[13px] font-semibold disabled:opacity-50"
              >
                {isFilteredSubset ? t("excludeMatched", { count: filteredProfileCardIds.length }) : t("excludeAll")}
              </button>
            </div>
          </div>
          <FilterToggle compact
            expanded={filtersExpanded}
            label={t("openFilters")}
            expandedLabel={t("closeFilters")}
            onToggle={() => setFiltersExpanded(open => !open)}
          />
        </div>
        {filtersExpanded ? (
          <BandoriCardFilterContent
            filter={effectiveExcludedCardFilter}
            resultCountLabel={
              isProfileCardEntryCollectionReady
                ? common("filterResultCount.cards", { count: filteredProfileCardEntries.length })
                : isProfileCardEntryCollectionRefreshing
                  ? t("countUpdating", { count: filteredProfileCardEntries.length })
                  : t("preparing")
            }
            bandOptions={bandOptions}
            characterOptions={characterOptions}
            availableBandIds={bandIds}
            availableCharacterIds={characterIds}
            availableServers={[displayServer]}
            sortOptions={excludedSortOptions}
            onFilterChange={updateExcludedCardFilter}
            onClearFilter={resetExcludedCardFilter}
          />
        ) : null}
        {profileCards.length > 0 ? (
          isInitialProfileCardEntryLoad ? (
            <div className="py-1 text-sm font-semibold text-[var(--theme-color-text-muted)]">{t("preparingCards")}</div>
          ) : (
          <>
            {isProfileCardEntryCollectionRefreshing ? (
              <div role="status" aria-live="polite" className="py-1 text-sm font-semibold text-[var(--theme-color-text-muted)]">
                {t("updatingCards")}
              </div>
            ) : null}
            <VirtualizedBandoriCardGrid
              className="team-builder-card-grid"
              items={filteredProfileCardEntries}
              visibleLimit={visibleExcludedProfileCardCount}
              layoutKey={`${filtersExpanded}:${isSettled}`}
              getKey={(entry) => entry.card.cardId}
              renderItem={(entry) => {
                if (!showCards) return null;
                const isExcluded = excludedCardIdSet.has(entry.card.cardId);
                return (
                  <BandoriCardTile
                    interaction={{
                      kind: "action",
                      label: isExcluded ? t("restoreCard") : t("excludeCard"),
                      onAction: () => onToggleExcludedCard(entry.card.cardId),
                    }}
                    card={{ ...entry.card, bandId: entry.bandId, totalPower: entry.totalPower }}
                    metadata={entry.metadata}
                    cardName={entry.cardName}
                    server={displayServer}
                    characterName={entry.characterName}
                    skillEffectLabel={entry.skillEffectLabel}
                    skillEffectLanguageTag={entry.skillEffectLanguageTag}
                    size="compact"
                    isMuted={isExcluded}
                  />
                );
              }}
            />
            <BandoriCardGridActions className="pt-2" remainingCount={hiddenExcludedProfileCardCount} batchSize={EXCLUDED_PROFILE_CARD_VISIBLE_INCREMENT}
              onShowMore={() => setVisibleExcludedProfileCardState((current) => ({
                key: excludedCardFilterKey,
                count: Math.min(
                  (current.key === excludedCardFilterKey ? current.count : EXCLUDED_PROFILE_CARD_INITIAL_VISIBLE_COUNT)
                    + EXCLUDED_PROFILE_CARD_VISIBLE_INCREMENT,
                  filteredProfileCardEntries.length,
                ),
              }))}
              onShowAll={() => setVisibleExcludedProfileCardState({ key: excludedCardFilterKey, count: filteredProfileCardEntries.length })} />
            {filteredProfileCardEntries.length === 0 ? (
              <div className="rounded-xl bg-[var(--theme-color-panel-background)] p-3 text-center text-sm font-semibold text-[var(--theme-color-text-muted)]">
                {t("emptyFiltered")}
              </div>
            ) : null}
          </>
          )
        ) : (
          <div className="py-1 text-sm font-semibold text-[var(--theme-color-text-muted)]">{t("profileCardsNotLoaded")}</div>
        )}
      </section>
    </div>
  );
}
