"use client";

import Heading from "@/components/Heading";
import { BandoriParameterSelect } from "@/components/bandori/BandoriParameterControls";
import { useCallback, useMemo, useState } from "react";
import { Plus, Sparkles, Trash2 } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import BandoriCardFilterControls, { BandoriCardFilterToggle } from "@/components/bandori/BandoriCardFilterControls";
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
  const locale = useLocale() as AppLocale;
  const preferredServer = useBandoriPreferredServer();
  const t = useTranslations("bandori.teamBuilder.preferences");
  const filterT = useTranslations("bandori.cardFilters");
  const termsT = useTranslations("bandori.terms");
  const excludedCardIdSet = useMemo(
    () => new Set(preferences.excludedCardIds),
    [preferences.excludedCardIds],
  );
  const [isExcludedFilterPanelOpen, setIsExcludedFilterPanelOpen] = useState(false);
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
  const visibleExcludedProfileCardCount = visibleExcludedProfileCardState.key === excludedCardFilterKey
    ? visibleExcludedProfileCardState.count
    : EXCLUDED_PROFILE_CARD_INITIAL_VISIBLE_COUNT;
  const visibleExcludedProfileCardCountClamped = Math.min(visibleExcludedProfileCardCount, filteredProfileCardEntries.length);
  const hiddenExcludedProfileCardCount = Math.max(0, filteredProfileCardEntries.length - visibleExcludedProfileCardCountClamped);
  const isInitialProfileCardEntryLoad = !isProfileCardEntryCollectionReady && profileCardEntries.length === 0;
  const isProfileCardEntryCollectionRefreshing = !isProfileCardEntryCollectionReady && profileCardEntries.length > 0;

  return (
    <div className="space-y-4">
      <div className="team-builder-content-inset">
        <Heading as="h2" visualRole="section">{t("title")}</Heading>
        <p className="mt-1 text-sm font-semibold text-[var(--theme-color-text-muted)]">
          {t("summary", {
            temporaryCount: preferences.temporaryCards.length,
            excludedCount: preferences.excludedCardIds.length,
          })}
        </p>
      </div>

      <div className="team-builder-owned gap-x-3 gap-y-1 team-builder-inset rounded-2xl border border-[var(--theme-color-border-subtle)] [&_label]:text-setting-label">
        <div>
          <Heading as="h3" visualRole="subsection">{t("ownedNormalization")}</Heading>
          <div className="mt-1 text-sm leading-5 text-[var(--theme-color-text-muted)]">{t("ownedNormalizationDescription")}</div>
        </div>
        <label className="flex w-fit max-w-full items-start gap-2 py-1">
          <input
            type="checkbox"
            checked={preferences.ownedCardParameters.maxLevelEpisodeTraining}
            onChange={(event) => onUpdateOwnedCardParameters({ maxLevelEpisodeTraining: event.target.checked })}
            className="h-4 w-4 rounded-sm border-[var(--theme-color-border-subtle)] accent-[var(--theme-color-selection-strong-background)] focus:ring-[var(--theme-color-focus-ring)]"
          />
          <span className="min-w-0">
            {t("maxOwnedCards")}
          </span>
        </label>
        <div className="flex w-fit max-w-full flex-wrap items-center gap-x-2 gap-y-1 py-1 ps-6">
          <label className="inline-flex items-start gap-2 -ms-6">
            <input
              type="checkbox"
              checked={preferences.ownedCardParameters.maxMasterRank}
              onChange={(event) => onUpdateOwnedCardParameters({ maxMasterRank: event.target.checked })}
              className="h-4 w-4 rounded-sm border-[var(--theme-color-border-subtle)] accent-[var(--theme-color-selection-strong-background)] focus:ring-[var(--theme-color-focus-ring)]"
            />
            <span>{t("maxMasterRank")}</span>
          </label>
          <BandoriParameterSelect
            aria-label={t("maxMasterRank")}
            value={preferences.ownedCardParameters.maxMasterRankRarityThreshold}
            onChange={(event) => onUpdateOwnedCardParameters({
              maxMasterRankRarityThreshold: normalizeRarityThreshold(event.target.value, 4),
            })}
            disabled={!preferences.ownedCardParameters.maxMasterRank}
          >
            {CARD_PARAMETER_RARITY_THRESHOLD_OPTIONS.map((rarity) => (
              <option key={rarity} value={rarity}>{t("rarityAndBelow", { rarity })}</option>
            ))}
          </BandoriParameterSelect>
        </div>
        <div className="flex w-fit max-w-full flex-wrap items-center gap-x-2 gap-y-1 py-1 ps-6">
          <label className="inline-flex items-start gap-2 -ms-6">
            <input
              type="checkbox"
              checked={preferences.ownedCardParameters.maxSkillLevel}
              onChange={(event) => onUpdateOwnedCardParameters({ maxSkillLevel: event.target.checked })}
              className="h-4 w-4 rounded-sm border-[var(--theme-color-border-subtle)] accent-[var(--theme-color-selection-strong-background)] focus:ring-[var(--theme-color-focus-ring)]"
            />
            <span>{t("maxSkillLevel")}</span>
          </label>
          <BandoriParameterSelect
            aria-label={t("maxSkillLevel")}
            value={preferences.ownedCardParameters.maxSkillLevelRarityThreshold}
            onChange={(event) => onUpdateOwnedCardParameters({
              maxSkillLevelRarityThreshold: normalizeRarityThreshold(
                event.target.value,
                DEFAULT_OWNED_CARD_PARAMETER_PREFERENCES.maxSkillLevelRarityThreshold,
              ),
            })}
            disabled={!preferences.ownedCardParameters.maxSkillLevel}
          >
            {CARD_PARAMETER_RARITY_THRESHOLD_OPTIONS.map((rarity) => (
              <option key={rarity} value={rarity}>{t("rarityAndBelow", { rarity })}</option>
            ))}
          </BandoriParameterSelect>
        </div>
        <label className="flex w-fit max-w-full items-start gap-2 py-1">
          <input
            type="checkbox"
            checked={preferences.ownedCardParameters.zeroMasterRankToOne}
            onChange={(event) => onUpdateOwnedCardParameters({ zeroMasterRankToOne: event.target.checked })}
            className="h-4 w-4 rounded-sm border-[var(--theme-color-border-subtle)] accent-[var(--theme-color-selection-strong-background)] focus:ring-[var(--theme-color-focus-ring)]"
          />
          <span className="min-w-0">
            {t("zeroMasterRankToOne")}
          </span>
        </label>
      </div>

      <div className="space-y-2 team-builder-inset rounded-2xl border border-[var(--theme-color-border-subtle)]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Heading as="h3" visualRole="subsection">{t("temporaryCards")}</Heading>
          <div className="flex min-w-0 flex-wrap gap-2">
            <button type="button" onClick={onAddTemporary} className="hhwx-action-accent inline-flex min-h-9 items-center gap-2 rounded-xl px-2.5 text-[13px] font-semibold transition ">
              <Plus className="h-4 w-4" aria-hidden="true" />
              {t("addTemporary")}
            </button>
            <button
              type="button"
              onClick={onAddCurrentEventCards}
              disabled={currentEventBonusCardCount === 0}
              className="inline-flex min-h-9 items-center gap-2 rounded-xl border border-[var(--theme-color-semantic-warning-border)] bg-[var(--theme-color-control-background)] px-2.5 text-[13px] font-semibold text-[var(--theme-color-semantic-warning-foreground)] transition hover:bg-[var(--theme-color-semantic-warning-background)] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              {t("addCurrentEventCards")}
            </button>
            <button type="button" onClick={onClearTemporaryCards} disabled={preferences.temporaryCards.length === 0} className="inline-flex min-h-9 items-center gap-2 rounded-xl border border-[var(--theme-color-semantic-danger-border)] bg-[var(--theme-color-control-background)] px-2.5 text-[13px] font-semibold text-[var(--theme-color-semantic-danger-foreground)] transition hover:bg-[var(--theme-color-semantic-danger-background)] disabled:cursor-not-allowed disabled:opacity-50">
              <Trash2 className="h-4 w-4" aria-hidden="true" />
              {t("clearTemporary")}
            </button>
          </div>
        </div>
        {temporaryCardActionNotice ? (
          <div role="status" aria-live="polite" className="rounded-xl bg-[var(--theme-color-semantic-warning-background)] p-3 text-sm font-semibold text-[var(--theme-color-semantic-warning-foreground)]">{temporaryCardActionNotice}</div>
        ) : null}
        {temporaryCardEntries.length > 0 ? (
          <div className="grid justify-center gap-[6px] grid-cols-[repeat(auto-fill,56px)] sm:grid-cols-[repeat(auto-fill,76px)]">
            {temporaryCardEntries.map((entry) => (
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
            ))}
          </div>
        ) : (
          <div className="py-1 text-sm font-semibold text-[var(--theme-color-text-muted)]">{t("emptyTemporary")}</div>
        )}
      </div>

      <div className="team-builder-exclusions space-y-2 team-builder-inset rounded-2xl border border-[var(--theme-color-border-subtle)]">
        <div className="team-builder-card-toolbar flex flex-wrap items-center gap-2">
          <Heading as="h3" visualRole="subsection" className="me-auto">{t("excludedCards")}</Heading>
          <div className="team-builder-card-bulk contents" style={compactMobileCardGridStyle}>
            <div className="col-span-full grid grid-cols-2 gap-2 sm:contents">
              <button
                type="button"
                onClick={() => onBulkSetExcludedCards(filteredProfileCardIds, false)}
                disabled={filteredProfileCardIds.length === 0}
                className="inline-flex min-h-9 items-center justify-center rounded-xl border border-[var(--theme-color-semantic-success-border)] bg-[var(--theme-color-control-background)] px-2.5 text-[13px] font-semibold text-[var(--theme-color-semantic-success-foreground)] transition hover:bg-[var(--theme-color-semantic-success-background)] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {t("keepAll")}
              </button>
              <button
                type="button"
                onClick={() => onBulkSetExcludedCards(filteredProfileCardIds, true)}
                disabled={filteredProfileCardIds.length === 0}
                className="inline-flex min-h-9 items-center justify-center rounded-xl border border-[var(--theme-color-semantic-danger-border)] bg-[var(--theme-color-control-background)] px-2.5 text-[13px] font-semibold text-[var(--theme-color-semantic-danger-foreground)] transition hover:bg-[var(--theme-color-semantic-danger-background)] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {t("excludeAll")}
              </button>
            </div>
          </div>
          <BandoriCardFilterToggle compact
            expanded={isExcludedFilterPanelOpen}
            label={isExcludedFilterPanelOpen ? t("closeFilters") : t("openFilters")}
            onToggle={() => setIsExcludedFilterPanelOpen((open) => !open)}
          />
        </div>
        {isExcludedFilterPanelOpen ? (
          <BandoriCardFilterControls
            filter={effectiveExcludedCardFilter}
            resultCountLabel={
              isProfileCardEntryCollectionReady
                ? t("count", { count: filteredProfileCardEntries.length })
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
              items={filteredProfileCardEntries}
              visibleLimit={visibleExcludedProfileCardCount}
              layoutKey={isExcludedFilterPanelOpen ? "excluded-filters-open" : "excluded-filters-closed"}
              getKey={(entry) => entry.card.cardId}
              renderItem={(entry) => {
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
      </div>
    </div>
  );
}
