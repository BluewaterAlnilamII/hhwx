"use client";

import { useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import * as Tabs from "@radix-ui/react-tabs";
import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { normalizeLocale } from "@/i18n/routing";
import { SectionTab, SectionTabs, SectionTabIndicator } from "@/components/SectionTabs";
import { useCardPickerBrowse } from "@/hooks/useCardPickerBrowse";
import { useBandoriCharactersMaster } from "@/hooks/useBandoriCharactersMaster";
import BandoriCardPicker from "@/components/bandori/card-picker/BandoriCardPicker";
import { CardPickerShell, type CardPickerShellProps } from "@/components/bandori/card-picker/BandoriCardPickerDialog";
import { useBandoriCardsMaster } from "@/hooks/useBandoriCardsMaster";
import { useOurNotesMaster } from "@/hooks/useOurNotesMaster";
import { isOurNotesVariant, ourNotesKind } from "@/lib/account-avatar-defaults";
import { listBandoriCardCatalogAvailableServers } from "@/lib/bandori/cards/catalog";
import { pickGameProfileCardName } from "@/lib/bandori/cards/game-profile-card";
import { pickBandoriCharacterDisplayName } from "@/lib/bandori/cards/master";
import { getBandoriServerCode, pickAvailableBandoriServer } from "@/lib/bandori-server";
import { ourNotesCardName, ourNotesCardTitle } from "@/lib/ournotes/cards/catalog";
import { OURNOTES_SERVERS, pickAvailableOurNotesServer } from "@/lib/ournotes/server";
import type { ProfileCard } from "@/lib/profile-homepage";
import { useBandoriPreferredServer } from "@/store/useBandoriPreferencesStore";
import { useOurNotesPreferredServer } from "@/store/useServerPreferencesStore";
import OurNotesCardPicker from "./OurNotesCardPicker";

type PickerProps = {
  value: ProfileCard | null;
  onValueChange: (card: ProfileCard) => void;
  cover?: boolean;
  footer: ReactNode;
};

function CardPickerSwitch<T extends string>({ slot, options, value, onChange }: {
  slot: HTMLDivElement;
  options: readonly (readonly [T, string])[];
  value: T;
  onChange: (next: T) => void;
}) {
  return createPortal(<div className="hhwx-card-art-toggle flex w-full">
    {options.map(([id, label]) => <button key={id} type="button" aria-pressed={value === id}
      ref={button => { if (button && id === value && document.activeElement === slot) button.focus({ preventScroll: true }); }}
      onClick={() => onChange(id)}
      className="hhwx-button h-9 flex-1 whitespace-nowrap px-3 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-[var(--theme-color-focus-ring)]">
      {label}
    </button>)}
  </div>, slot);
}

function SelectedCardInfo({ value, actions }: { value: ProfileCard; actions: ReactNode }) {
  const t = useTranslations("bandori.cards.common");
  const locale = normalizeLocale(useLocale());
  const preferred = useBandoriPreferredServer();
  const ourPreferred = useOurNotesPreferredServer();
  const { cardId, entityServer, trainType } = value;
  const kind = ourNotesKind(trainType);
  const bandori = useBandoriCardsMaster(entityServer ?? undefined, !kind);
  const cards = useOurNotesMaster(`cards/${kind ?? "member"}`, !!kind);
  const characters = useBandoriCharactersMaster(!kind);
  const ourCharacters = useOurNotesMaster("characters", !!kind);
  const card = cards.data?.[cardId];
  const metadata = bandori.data?.[cardId];
  const server = entityServer ?? (metadata && pickAvailableBandoriServer(listBandoriCardCatalogAvailableServers(metadata, null), preferred)) ?? preferred;
  const slot = pickAvailableOurNotesServer(OURNOTES_SERVERS.filter(id => card?.serverExtensions?.[id]), ourPreferred) ?? ourPreferred;
  const title = kind
    ? card && ourNotesCardTitle(card, slot)
    : metadata && pickGameProfileCardName(cardId, metadata, preferred, locale, entityServer);
  const name = kind
    ? card && ourNotesCardName(card, ourCharacters.data ?? {}, slot)
    : metadata?.characterId && pickBandoriCharacterDisplayName(characters.data?.[metadata.characterId], preferred, entityServer);
  const href = kind ? `/ournotes/cards/${kind}/${cardId}` : `/bandori/cards/${cardId}?server=${getBandoriServerCode(server)}`;
  return <>
    <div aria-live="polite" className="min-w-0">
      <div className="min-h-5 truncate text-sm font-bold" title={title || undefined}>{title}</div>
      <div className="flex items-center gap-2 whitespace-nowrap text-xs text-[var(--theme-color-text-muted)]">
        {name && <span className="truncate" title={name}>{name}</span>}
        <span className="tabular-nums">#{cardId}</span>
      </div>
    </div>
    <div className="hhwx-picker-confirm">
      <Link href={href} target="_blank" rel="noopener noreferrer" className="hhwx-text-link -mx-1 inline-flex min-h-10 shrink-0 items-center rounded-lg px-1 text-xs font-semibold underline focus-visible:outline-2 focus-visible:outline-[var(--theme-color-focus-ring)]">{t("cardDetails")}</Link>
      {actions}
    </div>
  </>;
}

type PickerTab = NonNullable<ReturnType<typeof ourNotesKind>> | "bandori";

function useProfileBrowse() {
  const [tabs, setTabs] = useState<PickerTab[]>([]);
  return {
    tabs, setTabs,
    bandori: useCardPickerBrowse("bandori"),
    member: useCardPickerBrowse("member"),
    support: useCardPickerBrowse("support"),
  };
}

function PickerBody({ value, onValueChange, cover = false, footer, browse }: PickerProps & { browse: ReturnType<typeof useProfileBrowse> }) {
  const t = useTranslations("account.cardPicker");
  const labels = useTranslations("ournotes.cards.kinds");
  const art = useTranslations("bandori.cardPicker.art");
  const [switchSlot, setSwitchSlot] = useState<HTMLDivElement | null>(null);
  const initial = browse.tabs[0] ?? ourNotesKind(value?.trainType) ?? "bandori";
  const [visited, setVisited] = useState([initial]);
  const active = visited[0];
  const scroll = useRef<HTMLDivElement>(null);
  const game = active === "bandori" ? "Bandori" : "OurNotes";
  function show(next: typeof active) {
    setVisited(previous => [next, ...previous.filter(item => item !== next)]);
    const tabs = browse.tabs.length ? browse.tabs : [active];
    browse.setTabs([next, ...tabs.filter(item => item !== next)]);
  }
  const switcher = active !== "bandori" && switchSlot && (
    <CardPickerSwitch slot={switchSlot} options={[["member", labels("member")], ["support", labels("support")]]}
      value={active} onChange={next => {
        if (active === next) return;
        // Keep focus in the footer while the next category loads and mounts its controls.
        if (switchSlot.contains(document.activeElement)) switchSlot.focus({ preventScroll: true });
        show(next);
      }} />
  );
  const actions = <div className="hhwx-picker-actions">{footer}</div>;
  return <>
    <Tabs.Root value={game} onValueChange={next => show(next === "Bandori" ? "bandori" : browse.tabs.find(id => id !== "bandori") ?? "member")}
      className="flex h-dvh min-h-0 flex-col">
      <Tabs.List asChild aria-label={t("game")}>
        <SectionTabs className="shrink-0">
          {["Bandori", "OurNotes"].map(label => <Tabs.Trigger key={label} asChild value={label}>
            <SectionTab label={label} className="h-full! min-h-11 flex-1 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--theme-color-focus-ring)]">
              {game === label && <SectionTabIndicator />}
            </SectionTab>
          </Tabs.Trigger>)}
        </SectionTabs>
      </Tabs.List>
      <Tabs.Content value="Bandori" forceMount hidden={game !== "Bandori"} ref={scroll}
        className="hhwx-picker-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 py-3 sm:p-5">
        {visited.includes("bandori") && <BandoriCardPicker browse={browse.bandori} scrollElementRef={scroll}
          renderArtToggle={(value, onChange) => active === "bandori" && switchSlot && (
            <CardPickerSwitch slot={switchSlot} options={[["normal", art("normal")], ["after_training", art("afterTraining")]]}
              value={value} onChange={onChange} />
          )}
          value={value && !isOurNotesVariant(value.trainType) ? { ...value, trainType: value.trainType } : null}
          onValueChange={next => { if (next) onValueChange(next); }} />}
      </Tabs.Content>
      <Tabs.Content value="OurNotes" forceMount hidden={game !== "OurNotes"} className="min-h-0 flex-1">
        {(["member", "support"] as const).map(kind => visited.includes(kind) && <div className="h-full" hidden={kind !== active} key={kind}>
          <OurNotesCardPicker browse={browse[kind]} kind={kind} cover={cover} value={value} onSelect={onValueChange} switcher={active === kind && switcher} />
        </div>)}
      </Tabs.Content>
    </Tabs.Root>
    <div className="hhwx-picker-footer shrink-0 border-t border-[var(--theme-color-border-subtle)] bg-[var(--theme-color-floating-background)]">
      <div ref={setSwitchSlot} tabIndex={-1} className="hhwx-picker-switch h-9 outline-none" />
      {value ? <SelectedCardInfo value={value} actions={actions} /> : actions}
    </div>
  </>;
}

export default function ProfileCardPicker({ value, onValueChange, cover, footer, ...shell }: CardPickerShellProps & PickerProps) {
  const browse = useProfileBrowse();
  return <CardPickerShell {...shell} className="hhwx-profile-card-picker">
    <PickerBody browse={browse} value={value} onValueChange={onValueChange} cover={cover} footer={footer} />
  </CardPickerShell>;
}
