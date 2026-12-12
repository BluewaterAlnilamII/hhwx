"use client";

import type { ReactNode } from "react";
import { ArrowDownWideNarrow, ArrowUpNarrowWide } from "lucide-react";
import { useTranslations } from "next-intl";
import { type CardPickerFilters, CatalogSearchToolbar, FilterRow, SelectionButton, ServerFilterRow, ToggleAllButton } from "@/components/FilterControls";
import SearchHelp from "@/components/SearchHelp";
import { OURNOTES_SLOTS, type OurNotesServer } from "@/lib/ournotes/master-contract";
import { pickOurNotesRegionalText } from "@/lib/ournotes/server";
import { ourNotesAttributeIcon, ourNotesBandIcon, ourNotesCharacterIcon } from "@/lib/ournotes/cards/assets";
import { OURNOTES_SERVERS, OURNOTES_ATTRIBUTES, OURNOTES_SORTS, OURNOTES_RARITY_NAMES,
  type OurNotesCardFilter, type OurNotesFilterOptions, type OurNotesBands, type OurNotesCharacters } from "@/lib/ournotes/cards/catalog";

export default function OurNotesCardFilterControls({ picker, filter, options, bands, characters, server, count, onChange, onClear }: {
  picker?: CardPickerFilters;
  filter: OurNotesCardFilter; options: OurNotesFilterOptions; bands: OurNotesBands; characters: OurNotesCharacters;
  server: OurNotesServer; count: number; onChange: (patch: Partial<OurNotesCardFilter>) => void; onClear: () => void;
}) {
  const t = useTranslations("ournotes.cards");
  const commonT = useTranslations("common");
  const icon = (src: string | null, className = "size-pill-icon") => src
    // eslint-disable-next-line @next/next/no-img-element
    ? <img src={src} alt="" className={`${className} object-contain`} loading="lazy" /> : null;
  const serverLabel = t("filters.servers");
  function row(field: "bandIds" | "attributes" | "rarities" | "characterIds", values: readonly number[], label: string, name: (id: number) => string, content: (id: number) => ReactNode) {
    const selected = filter[field];
    const all = values.every((id) => selected.includes(id));
    return <FilterRow label={label}>
      {values.map((id) => <SelectionButton filterOption key={id} title={name(id)} ariaLabel={name(id)} isSelected={selected.includes(id)}
        onClick={() => onChange({ [field]: selected.includes(id) ? selected.filter((value) => value !== id) : [...selected, id] })}>
        {content(id)}
      </SelectionButton>)}
      <ToggleAllButton isSelected={all} allLabel={t("actions.all")} selectAllLabel={t("actions.selectAll", { group: label })}
        clearAllLabel={t("actions.clearAll", { group: label })} onClick={() => onChange({ [field]: all ? [] : [...values] })} />
    </FilterRow>;
  }
  return <div className="hhwx-panel border p-3 sm:p-4">
    <CatalogSearchToolbar searchDraft={picker?.search} trailingAction={picker?.toggle}
      query={filter.query} placeholder={t("searchPlaceholder")} searchLabel={t("actions.search")} clearLabel={t("actions.clear")}
      resultCountLabel={commonT("filterResultCount.cards", { count })} help={<SearchHelp kind="ournotesCards" />} onQueryChange={(query) => onChange({ query })} onClear={onClear} />
    {(!picker || picker.expanded) && <div className="mt-3 space-y-3 sm:mt-4">
      <ServerFilterRow label={serverLabel} servers={OURNOTES_SERVERS} selected={filter.servers}
        getCode={(id) => OURNOTES_SLOTS[id]} getLabel={(id) => t(`servers.${OURNOTES_SLOTS[id]}`)}
        onChange={(servers) => onChange({ servers })} allLabel={t("actions.all")}
        selectAllLabel={t("actions.selectAll", { group: serverLabel })} clearAllLabel={t("actions.clearAll", { group: serverLabel })} />
      {row("bandIds", options.bandIds, t("filters.bands"), (id) => pickOurNotesRegionalText(bands[id]?.bandName, server) || `#${id}`, (id) => icon(ourNotesBandIcon(id)))}
      {row("attributes", OURNOTES_ATTRIBUTES, t("filters.attributes"), (id) => t(`attributes.${id}`), (id) => icon(ourNotesAttributeIcon(id)))}
      {row("rarities", options.rarities, t("filters.rarities"), (id) => OURNOTES_RARITY_NAMES[id] ?? `#${id}`, (id) => <span className="px-1">{OURNOTES_RARITY_NAMES[id] ?? `#${id}`}</span>)}
      {row("characterIds", options.characterIds, t("filters.characters"), (id) => pickOurNotesRegionalText(characters[id]?.characterName, server) || `#${id}`, (id) => icon(ourNotesCharacterIcon(id), "size-pill-icon rounded-full"))}
      <FilterRow label={t("filters.sort")} inlineOnMobile>
        <select aria-label={t("filters.sort")} value={filter.sortBy} onChange={(event) => onChange({ sortBy: event.target.value as OurNotesCardFilter["sortBy"] })} className="hhwx-field hhwx-control min-w-0 flex-1 sm:min-w-64 sm:flex-none">
          {OURNOTES_SORTS.map((sort) => <option value={sort} key={sort}>{t(`sort.${sort}`)}</option>)}
        </select>
        <button type="button" className="hhwx-button hhwx-control inline-flex h-control shrink-0 items-center gap-1.5 rounded-xl border px-2 text-sm font-semibold sm:gap-2 sm:px-3" onClick={() => onChange({ direction: filter.direction === "desc" ? "asc" : "desc" })}>
          {filter.direction === "desc" ? <ArrowDownWideNarrow className="h-4 w-4" aria-hidden="true" /> : <ArrowUpNarrowWide className="h-4 w-4" aria-hidden="true" />}{t(`sort.${filter.direction}`)}
        </button>
      </FilterRow>
    </div>}
  </div>;
}
