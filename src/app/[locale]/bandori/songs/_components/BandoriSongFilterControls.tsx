"use client";

import { useTranslations } from "next-intl";
import { FilterRow, SelectionButton, ServerFilterRow, ToggleAllButton as SharedToggleAllButton } from "@/components/FilterControls";
import SongFilterControls, { type SongFilterLayout } from "@/components/SongFilterControls";
import BandoriSearchHelp from "@/components/bandori/BandoriSearchHelp";
import { buildBandoriCardBandIconUrl } from "@/lib/bandori-builtin-resources";
import { BANDORI_CHARACTER_GROUPS } from "@/lib/bandori-character-groups";
import {
  BANDORI_SONG_BAND_FILTERS,
  BANDORI_SONG_DIFFICULTY_FILTERS,
  BANDORI_SONG_SORTS,
  BANDORI_SONG_TYPES,
  type BandoriSongBandFilter,
  type BandoriSongType,
  type BandoriSongsPageFilter,
} from "@/lib/bandori/songs/catalog";
import { BANDORI_SERVERS, getBandoriServerCode } from "@/lib/bandori-server";

function toggleSelection<T>(values: readonly T[], value: T): T[] {
  return values.includes(value) ? values.filter((item) => item !== value) : [...values, value];
}
function areAllSelected<T>(selected: readonly T[], available: readonly T[]): boolean {
  return available.length > 0 && available.every((value) => selected.includes(value));
}
function ToggleAllButton({ isSelected, label, onClick }: { isSelected: boolean; label: string; onClick: () => void }) {
  const t = useTranslations("bandori.songs.filters");
  return <SharedToggleAllButton isSelected={isSelected} allLabel={t("actions.all")}
    selectAllLabel={t("actions.selectAll", { group: label })} clearAllLabel={t("actions.clearAll", { group: label })} onClick={onClick} />;
}
export default function BandoriSongFilterControls({ filter, resultCountLabel, showSort = true, onFilterChange, onClearFilter, renderLayout }: {
  filter: BandoriSongsPageFilter; resultCountLabel: string; showSort?: boolean;
  onFilterChange: (patch: Partial<BandoriSongsPageFilter>) => void; onClearFilter: () => void;
  renderLayout?: SongFilterLayout;
}) {
  const t = useTranslations("bandori.songs.filters");
  const searchT = useTranslations("bandori.cardFilters.actions");
  const bandLabel = t("rows.band");
  const typeLabel = t("rows.type");
  const serverLabel = t("rows.serverAvailability");
  return <SongFilterControls filter={filter} resultCountLabel={resultCountLabel} onFilterChange={onFilterChange} onClearFilter={onClearFilter} renderLayout={renderLayout}
    help={<BandoriSearchHelp kind="songs" />} sortOptions={showSort ? BANDORI_SONG_SORTS.map((value) => ({ value, label: t(`sort.${value}`) })) : []}
    labels={{ searchPlaceholder: t("searchPlaceholder"), search: searchT("search"), clear: t("actions.clear"),
      level: t("rows.level"), min: t("levelMin"), max: t("levelMax"), sort: t("rows.sort"), asc: t("sortDirection.asc"), desc: t("sortDirection.desc"),
      directionTitle: t(`sortDirection.${filter.sortDirection}Title`), directionAria: t(`sortDirection.${filter.sortDirection}Aria`) }}>
        <ServerFilterRow label={serverLabel} servers={BANDORI_SERVERS} selected={filter.servers}
          getCode={getBandoriServerCode} getLabel={(server) => t("serverAvailabilityAria", { server: getBandoriServerCode(server).toUpperCase() })}
          onChange={(servers) => onFilterChange({ servers })} allLabel={t("actions.all")}
          selectAllLabel={t("actions.selectAll", { group: serverLabel })} clearAllLabel={t("actions.clearAll", { group: serverLabel })} />

        <FilterRow label={bandLabel}>
          {BANDORI_CHARACTER_GROUPS.map((group) => (
            <SelectionButton
              filterOption
              key={group.bandId}
              title={group.label}
              isSelected={filter.bands.includes(group.bandId)}
              onClick={() => onFilterChange({
                bands: toggleSelection<BandoriSongBandFilter>(filter.bands, group.bandId),
              })}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={buildBandoriCardBandIconUrl(group.bandId) ?? undefined}
                alt={group.label}
                loading="lazy"
                decoding="async"
                className="size-pill-icon object-contain"
              />
            </SelectionButton>
          ))}
          <SelectionButton
            filterOption
            title={t("otherBand")}
            isSelected={filter.bands.includes("other")}
            onClick={() => onFilterChange({
              bands: toggleSelection<BandoriSongBandFilter>(filter.bands, "other"),
            })}
            className="px-2 sm:px-3"
          >
            {t("otherBand")}
          </SelectionButton>
          <ToggleAllButton
            isSelected={areAllSelected(filter.bands, BANDORI_SONG_BAND_FILTERS)}
            label={bandLabel}
            onClick={() => onFilterChange({
              bands: areAllSelected(filter.bands, BANDORI_SONG_BAND_FILTERS)
                ? []
                : [...BANDORI_SONG_BAND_FILTERS],
            })}
          />
        </FilterRow>

        <FilterRow label={typeLabel}>
          {BANDORI_SONG_TYPES.map((type) => (
            <SelectionButton
              filterOption
              key={type}
              title={t(`types.${type}`)}
              isSelected={filter.types.includes(type)}
              onClick={() => onFilterChange({
                types: toggleSelection<BandoriSongType>(filter.types, type),
              })}
              className="px-2 sm:px-3"
            >
              {t(`types.${type}`)}
            </SelectionButton>
          ))}
          <ToggleAllButton
            isSelected={areAllSelected(filter.types, BANDORI_SONG_TYPES)}
            label={typeLabel}
            onClick={() => onFilterChange({
              types: areAllSelected(filter.types, BANDORI_SONG_TYPES)
                ? []
                : [...BANDORI_SONG_TYPES],
            })}
          />
        </FilterRow>

        <FilterRow label={t("rows.difficulty")}>
          {BANDORI_SONG_DIFFICULTY_FILTERS.map((difficulty) => (
            <SelectionButton
              filterOption
              key={difficulty}
              title={t(`difficulties.${difficulty}`)}
              isSelected={filter.difficulties.includes(difficulty)}
              onClick={() => onFilterChange({ difficulties: toggleSelection(filter.difficulties, difficulty) })}
              className="px-2 sm:px-3"
            >
              {t(`difficulties.${difficulty}`)}
            </SelectionButton>
          ))}
          <ToggleAllButton
            isSelected={areAllSelected(filter.difficulties, BANDORI_SONG_DIFFICULTY_FILTERS)}
            label={t("rows.difficulty")}
            onClick={() => onFilterChange({
              difficulties: areAllSelected(filter.difficulties, BANDORI_SONG_DIFFICULTY_FILTERS)
                ? []
                : [...BANDORI_SONG_DIFFICULTY_FILTERS],
            })}
          />
        </FilterRow>

  </SongFilterControls>;
}
