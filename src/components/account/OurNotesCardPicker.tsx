"use client";

import { useDeferredValue, useMemo, useRef, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { Check } from "lucide-react";
import type { CardPickerBrowse } from "@/hooks/useCardPickerBrowse";
import { useCardPickerFilters } from "@/components/FilterControls";
import LoadingIndicator from "@/components/LoadingIndicator";
import LoadingError from "@/components/LoadingError";
import RetryButton from "@/components/RetryButton";
import OurNotesCardFilterControls from "@/components/ournotes/OurNotesCardFilterControls";
import OurNotesCardArt from "@/components/ournotes/OurNotesCardArt";
import { CardPickerGrid } from "@/components/bandori/VirtualizedBandoriCardGrid";
import { useOurNotesCardsAssetIndex, useOurNotesMaster } from "@/hooks/useOurNotesMaster";
import { useOurNotesPreferredServer } from "@/store/useServerPreferencesStore";
import type { OurNotesCardKind } from "@/lib/ournotes/cards/api-contract";
import { ourNotesImageUrl } from "@/lib/ournotes/cards/assets";
import { buildOurNotesCardCatalog, filterOurNotesCards, ourNotesCardRarities, parseOurNotesCardFilter, updateOurNotesCardsQuery } from "@/lib/ournotes/cards/catalog";
import type { ProfileCard } from "@/lib/profile-homepage";

export default function OurNotesCardPicker({ browse, kind, cover, value, onSelect, switcher }: {
  browse: CardPickerBrowse;
  kind: OurNotesCardKind; cover: boolean; value: ProfileCard | null; onSelect: (card: ProfileCard) => void; switcher: ReactNode;
}) {
  const t = useTranslations("ournotes.cards");
  const picker = useTranslations("account.cardPicker");
  const common = useTranslations("common");
  const server = useOurNotesPreferredServer();
  const cards = useOurNotesMaster(`cards/${kind}`);
  const bands = useOurNotesMaster("bands");
  const characters = useOurNotesMaster("characters");
  const skills = useOurNotesMaster("skills");
  const images = useOurNotesCardsAssetIndex();
  const dependencies = [cards, bands, characters, skills, images];
  const controls = useCardPickerFilters(browse);
  const query = browse.view.ourNotesQuery ?? "";
  const deferred = useDeferredValue(query);
  const scroll = useRef<HTMLDivElement>(null);
  const entries = useMemo(() => cards.data && characters.data && bands.data && skills.data && images.value
    ? buildOurNotesCardCatalog(cards.data, kind, characters.data, bands.data, skills.data, server).filter(({ card }) => {
      const art = images.value?.resources[kind][card.assetId];
      return art?.square && (!cover || art.full);
    }) : [], [cards.data, characters.data, bands.data, skills.data, images.value, server, kind, cover]);
  const options = useMemo(() => ({
    bandIds: Object.keys(bands.data ?? {}).map(Number).sort((a, b) => a - b),
    characterIds: Object.keys(characters.data ?? {}).map(Number).sort((a, b) => a - b),
    rarities: ourNotesCardRarities(kind),
  }), [bands.data, characters.data, kind]);
  const filter = useMemo(() => parseOurNotesCardFilter(deferred, options), [deferred, options]);
  const results = useMemo(() => filterOurNotesCards(entries, filter, bands.data ?? {}, characters.data ?? {}),
    [entries, filter, bands.data, characters.data]);
  const trainType = kind === "member" ? "ournotes_member" : "ournotes_support";
  const error = dependencies.some(item => item.error);
  const retry = () => dependencies.forEach(item => { if (item.error) item.refresh(); });
  if (!cards.data || !skills.data || !images.value || !bands.data || !characters.data) {
    return <div className="p-3 sm:p-5">
      {error ? <div className="hhwx-panel min-h-64 border p-3 sm:p-4">
        {switcher}
        <LoadingError onRetry={retry} className="min-h-48" />
      </div> : <LoadingIndicator label={t("states.loading")} className="hhwx-panel min-h-64 border" />}
    </div>;
  }
  return <div ref={scroll} className="hhwx-picker-scroll h-full overflow-y-auto overscroll-contain px-2 py-3 sm:p-5">
    {error && <div role="alert" className="hhwx-catalog-error rounded-2xl border p-5 text-sm font-bold">
      {common("states.refreshFailed")}{" "}<RetryButton onClick={retry} />
    </div>}
    {switcher}
    <OurNotesCardFilterControls filter={filter} options={options} server={server} bands={bands.data} characters={characters.data}
      picker={controls}
      count={results.length} onChange={patch => browse.update({ ourNotesQuery: updateOurNotesCardsQuery(query, patch, options) })}
      onClear={() => browse.update({ ourNotesQuery: undefined })} />
    <div className="hhwx-picker-grid hhwx-panel mt-4 border px-2.5 py-3 sm:px-3">
      {results.length ? <CardPickerGrid items={results} browse={browse} filterKey={query} scrollElementRef={scroll} layoutKey={controls.expanded}
        getKey={entry => entry.id} renderItem={({ id, card, name, title }) => {
          const selected = value?.trainType === trainType && value.cardId === Number(id);
          return <button type="button" data-card-id={id} aria-pressed={selected} aria-label={`${name} / ${title} / #${id}`}
            onClick={() => onSelect({ cardId: Number(id), entityServer: null, trainType })}
            className="hhwx-button relative size-14 rounded-[5px] hover:outline-2 hover:outline-[var(--theme-color-focus-ring)] focus-visible:outline-2 focus-visible:outline-[var(--theme-color-focus-ring)] aria-pressed:z-10 aria-pressed:ring-2 aria-pressed:ring-[var(--theme-color-selection-subtle-ring)] sm:size-[76px]">
            <OurNotesCardArt square kind={kind} card={card} src={ourNotesImageUrl(images.value, kind, card.assetId, "square")} alt="" className="w-full" />
            {selected && <span className="pointer-events-none absolute -top-2 -right-2 inline-flex size-6 items-center justify-center rounded-full border border-[var(--theme-color-selection-strong-ring)] bg-[var(--theme-color-selection-strong-background)] text-[var(--theme-color-selection-strong-foreground)]">
              <Check className="size-4" aria-hidden="true" />
            </span>}
          </button>;
        }} /> : <p className="flex min-h-40 items-center justify-center text-sm font-semibold text-[var(--theme-color-text-muted)]">
        {entries.length ? t("states.empty") : picker("unavailable")}
      </p>}
    </div>
  </div>;
}
