"use client";

import { useTranslations } from "next-intl";
import type { CardPickerBrowse } from "@/hooks/useCardPickerBrowse";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { ChevronDown, ListFilter, Search, X } from "lucide-react";
import FilterResultCount from "@/components/FilterResultCount";
import ServerIcon, { type ServerCode } from "@/components/ServerIcon";
import { cn } from "@/lib/utils";

const toolbarColumnGap = "gap-x-1.5 sm:gap-x-2";

export function CatalogSearchToolbar({ searchDraft, query, placeholder, searchLabel, inputLabel = placeholder, clearLabel, resultCountLabel, help, trailingAction, stackedActions, onQueryChange, onClear }: {
  searchDraft?: CardPickerBrowse["search"];
  query: string; placeholder: string; searchLabel: string; clearLabel: string; resultCountLabel: string;
  help: ReactNode; inputLabel?: string; trailingAction?: ReactNode; stackedActions?: boolean; onQueryChange: (query: string) => void; onClear: () => void;
}) {
  const responsive = stackedActions === undefined && !!trailingAction;
  const searchInputRef = useRef<HTMLInputElement>(null);
  const appliedQuery = useRef(query);
  useLayoutEffect(() => {
    const input = searchInputRef.current;
    if (!searchDraft || !input) return;
    if (searchDraft.current !== null) input.value = searchDraft.current;
    return () => { searchDraft.current = input.value; };
  }, [searchDraft]);
  useEffect(() => {
    if (searchInputRef.current && appliedQuery.current !== query) searchInputRef.current.value = query;
    appliedQuery.current = query;
  }, [query]);
  return (
    <div className={cn("hhwx-catalog-search-toolbar flex flex-col gap-2", responsive ? "lg:flex-row lg:items-center lg:gap-3" : !stackedActions && "sm:flex-row sm:items-center sm:gap-3")}>
      <form role="search" className={cn("flex min-w-0 flex-1", toolbarColumnGap)} onSubmit={(event) => {
        event.preventDefault();
        event.stopPropagation();
        const next = searchInputRef.current?.value.trim() ?? "";
        if (next !== query) onQueryChange(next);
      }}>
        <div className="relative min-w-0 flex-1">
          <Search className="hhwx-filter-search-icon pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--theme-color-text-muted)]" aria-hidden="true" />
          <input ref={searchInputRef} type="search" defaultValue={query} enterKeyHint="search" aria-label={inputLabel} placeholder={placeholder}
            className="hhwx-field hhwx-control w-full pl-9"
            onInput={(event) => {
              if (event.currentTarget.value === "" && query !== "" && !(event.nativeEvent as InputEvent).isComposing) onQueryChange("");
            }}
            onKeyDown={(event) => {
              if (event.key !== "Enter") return;
              event.stopPropagation();
              if (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) event.preventDefault();
            }} />
        </div>
        <button type="submit" aria-label={searchLabel} className="hhwx-control inline-flex size-control shrink-0 items-center justify-center rounded-xl border">
          <Search className="h-4 w-4" aria-hidden="true" />
        </button>
        {help}
      </form>
      <div className={cn(toolbarColumnGap, responsive || stackedActions
        ? "grid grid-flow-col auto-cols-auto break-keep *:h-auto *:min-h-control *:justify-center *:gap-1 *:px-0.5"
        : "flex items-center", responsive && "lg:*:px-3 lg:*:gap-2")}>
        <FilterResultCount label={resultCountLabel} />
        <button type="button" onClick={() => {
          if (searchInputRef.current) searchInputRef.current.value = "";
          onClear();
        }} className="hhwx-button hhwx-control inline-flex h-control items-center gap-1.5 rounded-xl border px-2 text-xs font-semibold sm:gap-2 sm:px-3 sm:text-sm">
          <X className="size-4 shrink-0" aria-hidden="true" />{clearLabel}
        </button>
        {trailingAction}
      </div>
    </div>
  );
}

export type CardPickerFilters = ReturnType<typeof useCardPickerFilters>;

export function useCardPickerFilters(browse: CardPickerBrowse, collapsible = true) {
  const t = useTranslations("account.cardPicker");
  const [desktop] = useState(() => typeof window !== "undefined" && window.matchMedia("(min-width: 64rem)").matches);
  const expanded = !collapsible || (browse.view.expanded ?? desktop);
  return {
    search: browse.search,
    expanded,
    toggle: collapsible && <FilterToggle compact className="whitespace-normal leading-4" label={t("show")} expandedLabel={t("hide")}
      expanded={expanded} onToggle={() => browse.update({ expanded: !expanded })} />,
  };
}

export function FilterToggle({ expanded, label, expandedLabel, onToggle, compact = false, className }: {
  expanded: boolean;
  label: string;
  expandedLabel?: string;
  onToggle: () => void;
  compact?: boolean;
  className?: string;
}) {
  return (
    <button type="button" aria-expanded={expanded} onClick={onToggle}
      className={cn("hhwx-button hhwx-control inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl border", compact ? "min-h-9 px-2.5 text-[13px] font-semibold" : "h-10 px-3 text-sm font-bold", className)}>
      <ListFilter className="size-4 shrink-0" aria-hidden="true" />
      {expandedLabel ? (
        <span className="inline-grid">
          <span className="col-start-1 row-start-1">{expanded ? expandedLabel : label}</span>
          <span aria-hidden="true" className="invisible col-start-1 row-start-1">{expanded ? label : expandedLabel}</span>
        </span>
      ) : label}
      <ChevronDown className={`size-4 shrink-0 motion-safe:transition-transform ${expanded ? "rotate-180" : ""}`} aria-hidden="true" />
    </button>
  );
}

export function SelectionButton({
  isSelected,
  title,
  ariaLabel,
  disabled,
  filterOption = false,
  children,
  onClick,
  className = "",
  role,
  tabIndex,
  value,
}: {
  isSelected: boolean;
  title: string;
  ariaLabel?: string;
  disabled?: boolean;
  filterOption?: boolean;
  children: ReactNode;
  onClick?: () => void;
  className?: string;
  role?: "option";
  tabIndex?: number;
  value?: string;
}) {
  return (
    <button
      type="button"
      title={title}
      aria-label={ariaLabel ?? title}
      role={role}
      value={value}
      tabIndex={tabIndex}
      aria-pressed={role ? undefined : isSelected}
      aria-selected={role === "option" ? isSelected : undefined}
      disabled={disabled}
      onClick={onClick}
      className={cn("hhwx-button inline-flex items-center justify-center rounded-full border px-1.5 sm:px-2",
        filterOption ? "hhwx-choice-frame hhwx-toggle hhwx-compact-choice h-control min-w-control" : "hhwx-control h-8 min-w-8 text-sm font-semibold sm:h-9 sm:min-w-9", className)}
    >
      {children}
    </button>
  );
}

export function ToggleAllButton({
  isSelected,
  allLabel,
  selectAllLabel,
  clearAllLabel,
  onClick,
}: {
  isSelected: boolean;
  allLabel: string;
  selectAllLabel: string;
  clearAllLabel: string;
  onClick: () => void;
}) {
  return (
    <SelectionButton
      filterOption
      isSelected={isSelected}
      title={isSelected ? clearAllLabel : selectAllLabel}
      ariaLabel={isSelected ? clearAllLabel : selectAllLabel}
      onClick={onClick}
      className="min-w-11 px-2 sm:min-w-13 sm:px-3"
    >
      {allLabel}
    </SelectionButton>
  );
}

export function FilterRow({ label, children, inlineOnMobile = false }: { label: string; children: ReactNode; inlineOnMobile?: boolean }) {
  return (
    <div className={`grid gap-1.5 sm:grid-cols-[var(--filter-label-width,5.5rem)_1fr] sm:items-start sm:gap-2${inlineOnMobile ? " grid-cols-[max-content_minmax(0,1fr)] items-center max-sm:gap-x-3" : ""}`}>
      <div className={cn("hhwx-filter-label self-start text-[13px] leading-5 font-medium text-[var(--theme-color-text-muted)] sm:pt-1.5 sm:text-sm", inlineOnMobile && "pt-1.5")}>{label}</div>
      <div className="flex min-w-0 flex-wrap items-center gap-1.5 sm:gap-2">{children}</div>
    </div>
  );
}

export function ServerFilterRow<T extends number>({ label, servers, selected, getCode, getLabel, onChange, allLabel, selectAllLabel, clearAllLabel }: {
  label: string;
  servers: readonly T[];
  selected: readonly T[];
  getCode: (server: T) => ServerCode;
  getLabel: (server: T) => string;
  onChange: (servers: T[]) => void;
  allLabel: string;
  selectAllLabel: string;
  clearAllLabel: string;
}) {
  const allSelected = servers.length > 0 && servers.every((server) => selected.includes(server));
  return (
    <FilterRow label={label}>
      {servers.map((server) => {
        const isSelected = selected.includes(server);
        return (
          <SelectionButton filterOption key={server} title={getLabel(server)} isSelected={isSelected}
            onClick={() => onChange(isSelected ? selected.filter((value) => value !== server) : [...selected, server])}>
            <ServerIcon code={getCode(server)} size={24} className="size-pill-icon" isDecorative />
          </SelectionButton>
        );
      })}
      <ToggleAllButton isSelected={allSelected} allLabel={allLabel} selectAllLabel={selectAllLabel}
        clearAllLabel={clearAllLabel} onClick={() => onChange(allSelected ? [] : [...servers])} />
    </FilterRow>
  );
}
