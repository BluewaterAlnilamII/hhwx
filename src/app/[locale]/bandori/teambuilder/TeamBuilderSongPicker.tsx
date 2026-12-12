"use client";

import { useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { DetailFieldLabel } from "@/components/DetailLayout";
import { FilterToggle, SelectionButton } from "@/components/FilterControls";
import { buildBandoriSongCatalog, filterBandoriSongCatalog, type BandoriSongsPageFilter } from "@/lib/bandori/songs/catalog";
import type { BandoriMusicMasterMap } from "@/lib/bandori-music-api-client";
import type { BandoriServer } from "@/lib/bandori-server";
import BandoriSongFilterControls from "../songs/_components/BandoriSongFilterControls";

function SongOptionList({
  options,
  selectedSongId,
  onSelect,
}: {
  options: Array<{ id: string; title: string }>;
  selectedSongId: string;
  onSelect: (songId: string) => void;
}) {
  const t = useTranslations("bandori.teamBuilder.labels");
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [focusedId, setFocusedId] = useState<string | null>(null);
  const preferredId = focusedId ?? selectedSongId;
  const entryId = options.some(option => option.id === preferredId) ? preferredId : options[0]?.id;

  const lastLayout = useRef<{ options: typeof options; selected: Element | null; height: number } | null>(null);
  useLayoutEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const selectedOption = container.querySelector<HTMLButtonElement>('[aria-selected="true"]');
    const reveal = (option: Element) => {
      const list = container.getBoundingClientRect();
      const row = option.getBoundingClientRect();
      if (row.top < list.top || row.bottom > list.bottom) {
        container.scrollTop += row.top - list.top - (container.clientHeight - row.height) / 2;
      }
    };
    const align = () => {
      const height = container.clientHeight;
      const last = lastLayout.current;
      if (!height || (last?.options === options && last.selected === selectedOption && last.height === height)) return;
      lastLayout.current = { options, selected: selectedOption, height };
      const focused = document.activeElement;
      if (focused && container.contains(focused)) reveal(focused);
      else if (selectedOption) reveal(selectedOption);
      else if (last?.options !== options) container.scrollTop = 0;
    };
    align();
    const observer = new ResizeObserver(align);
    observer.observe(container);
    return () => observer.disconnect();
  }, [selectedSongId, options]);

  if (options.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-[var(--theme-color-border-subtle)] bg-[var(--theme-color-panel-background)] px-4 py-6 text-sm font-semibold text-[var(--theme-color-text-muted)]">
        {t("noMatchingSongs")}
      </div>
    );
  }

  return (
    <div className="team-builder-song-options grid max-h-72 grid-rows-[minmax(0,1fr)] overflow-hidden rounded-2xl border border-[var(--theme-color-border-subtle)] py-1 pe-1">
      <div ref={containerRef} role="listbox" aria-label={t("song")}
        className="overflow-y-auto p-1"
        onFocus={event => {
          if (event.target instanceof HTMLButtonElement) setFocusedId(event.target.value);
        }}
        onBlur={event => {
          if (!event.currentTarget.contains(event.relatedTarget)) setFocusedId(null);
        }}
        onKeyDown={event => {
          const item = event.target;
          if (!(item instanceof HTMLButtonElement)) return;
          let next: Element | null;
          switch (event.key) {
            case "ArrowDown": next = item.nextElementSibling; break;
            case "ArrowUp": next = item.previousElementSibling; break;
            case "Home": next = event.currentTarget.firstElementChild; break;
            case "End": next = event.currentTarget.lastElementChild; break;
            default: return;
          }
          event.preventDefault();
          if (next instanceof HTMLButtonElement) next.focus();
        }}>
        {options.map((option) => {
          const selected = option.id === selectedSongId;
          return (
            <SelectionButton
              key={option.id}
              role="option"
              value={option.id}
              tabIndex={option.id === entryId ? 0 : -1}
              title={option.title === `#${option.id}` ? option.title : `${option.title} #${option.id}`}
              isSelected={selected}
              onClick={() => onSelect(option.id)}
              className="flex h-auto w-full justify-between gap-3 rounded-xl px-3 py-1.5 text-left sm:h-auto sm:px-3"
            >
              <span className="min-w-0 wrap-anywhere font-semibold">{option.title}</span>
              {option.title !== `#${option.id}` && <span className="shrink-0 text-xs font-semibold text-[var(--theme-color-text-muted)]">#{option.id}</span>}
            </SelectionButton>
          );
        })}
      </div>
    </div>
  );
}

export default function TeamBuilderSongPicker({
  music, preferredServer, allowedSongs, filter, onFilterChange, onClearFilter,
  expanded, onExpandedChange, selectedSongId, onSelect, summary, children,
}: {
  music: BandoriMusicMasterMap;
  preferredServer: BandoriServer;
  allowedSongs?: readonly { id: string }[];
  filter: BandoriSongsPageFilter;
  onFilterChange: (patch: Partial<BandoriSongsPageFilter>) => void;
  onClearFilter: () => void;
  expanded: boolean | null;
  onExpandedChange: (next: boolean) => void;
  selectedSongId: string;
  onSelect: (id: string) => void;
  summary: ReactNode;
  children: ReactNode;
}) {
  const songsT = useTranslations("bandori.songs");
  const commonT = useTranslations("common");
  const labelsT = useTranslations("bandori.teamBuilder.labels");
  const preferencesT = useTranslations("bandori.teamBuilder.preferences");
  const searchLabel = labelsT("songSearch");
  const layoutRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLDivElement>(null);
  const [twoColumns, setTwoColumns] = useState(false);
  useLayoutEffect(() => {
    const layout = layoutRef.current;
    const search = searchRef.current;
    if (!layout || !search) return;
    let previousWide = false;
    const measure = () => {
      const wide = getComputedStyle(layout).getPropertyValue("--song-columns").trim() === "2";
      if (previousWide && !wide && layout.querySelector(".team-builder-song-filters:focus-within")) onExpandedChange(true);
      previousWide = wide;
      setTwoColumns(wide);
      layout.style.setProperty("--song-search-height", `${search.getBoundingClientRect().height}px`);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(layout);
    observer.observe(search);
    return () => observer.disconnect();
  }, [onExpandedChange]);

  const catalog = useMemo(() => buildBandoriSongCatalog(music, preferredServer, {
    unknownTitle: id => `#${id}`,
    unknownBand: songsT("unknownBand"),
  }), [music, preferredServer, songsT]);
  const candidates = useMemo(() => {
    if (!allowedSongs) return catalog;
    const ids = new Set(allowedSongs.map(song => Number(song.id)));
    return catalog.filter(song => ids.has(song.songId));
  }, [catalog, allowedSongs]);
  const options = useMemo(() => filterBandoriSongCatalog(candidates, filter)
    .map(song => ({ id: String(song.songId), title: song.title })), [candidates, filter]);
  const open = expanded ?? twoColumns;

  return <div ref={layoutRef} className="team-builder-song-layout">
    <BandoriSongFilterControls filter={filter} resultCountLabel={commonT("filterResultCount.songs", { count: options.length })}
      onFilterChange={onFilterChange} onClearFilter={onClearFilter} renderLayout={(renderSearch, fields) => {
        const toggle = <FilterToggle compact expanded={open} label={preferencesT(open ? "closeFilters" : "openFilters")}
          className="team-builder-song-toggle whitespace-normal leading-4" onToggle={() => onExpandedChange(!open)} />;
        return <>
          <div className="team-builder-song-settings">{summary}</div>
          <div ref={searchRef} className="team-builder-song-search team-builder-content-inset grid gap-1.5">
            <DetailFieldLabel as="div">{searchLabel}</DetailFieldLabel>
            {renderSearch({ inputLabel: searchLabel, trailingAction: toggle, stackedActions: !twoColumns })}
          </div>
          <div hidden={!open} className="team-builder-song-filters team-builder-content-inset">{fields}</div>
          <div className="team-builder-song-picker team-builder-content-inset">
            {children}
            <div className="team-builder-song-results grid gap-1.5">
              <DetailFieldLabel as="div">{labelsT("song")}</DetailFieldLabel>
              <SongOptionList options={options} selectedSongId={selectedSongId} onSelect={onSelect} />
            </div>
          </div>
        </>;
      }} />
  </div>;
}
