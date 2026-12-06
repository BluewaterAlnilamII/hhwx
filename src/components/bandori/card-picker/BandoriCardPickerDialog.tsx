"use client";

import { type ComponentPropsWithoutRef, type ReactNode, type RefObject, useRef } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import BandoriCardPicker, { type BandoriCardPickerProps } from "@/components/bandori/card-picker/BandoriCardPicker";
import { type BandoriCardPickerValue } from "@/components/bandori/card-picker/types";
import { type BandoriCardsMissingCardFallback } from "@/hooks/useBandoriCardsMaster";
import { type BandoriCardServer } from "@/lib/bandori/cards/regional-extensions";
import { type BandoriCharacterMaster, type BandoriSkillMaster } from "@/lib/bandori/cards/master";
import { type BandoriCardsMasterMap } from "@/lib/bandori/cards/api-client";

export type BandoriCardPickerDialogProps = {
  isOpen: boolean;
  title: string;
  closeLabel: string;
  value: BandoriCardPickerValue | null;
  server: BandoriCardServer;
  missingCardFallback: BandoriCardsMissingCardFallback;
  scrollElementRef: RefObject<HTMLDivElement | null>;
  cardMetadata?: BandoriCardsMasterMap;
  canonicalCardMetadata?: BandoriCardsMasterMap;
  characters?: Record<string, BandoriCharacterMaster | null | undefined>;
  skills?: Record<string, BandoriSkillMaster | null | undefined>;
  mutedCardIds?: ReadonlySet<number>;
  onValueChange: (value: BandoriCardPickerValue | null) => void;
  onClose: () => void;
};

type CardPickerDialogContentProps = Omit<BandoriCardPickerProps, "scrollElementRef"> & {
  title: string;
  closeLabel: string;
  scrollElementRef?: RefObject<HTMLDivElement | null>;
  footer?: ReactNode;
  testId?: string;
  onCloseAutoFocus?: ComponentPropsWithoutRef<typeof Dialog.Content>["onCloseAutoFocus"];
};

export function BandoriCardPickerDialogContent({ title, closeLabel, scrollElementRef, footer, testId, onCloseAutoFocus, ...pickerProps }: CardPickerDialogContentProps) {
  const localScrollRef = useRef<HTMLDivElement | null>(null);
  const scrollRef = scrollElementRef ?? localScrollRef;
  return <Dialog.Portal>
    <Dialog.Overlay className="hhwx-profile-overlay fixed inset-0 z-1000 bg-[var(--theme-color-overlay-background)]" />
    <Dialog.Content data-testid={testId} aria-describedby={undefined} onCloseAutoFocus={onCloseAutoFocus} className="hhwx-profile-dialog hhwx-floating-surface fixed left-1/2 top-1/2 z-1000 flex max-h-[calc(100dvh-1.5rem)] w-[calc(100%-1.5rem)] max-w-6xl -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-2xl focus:outline-hidden sm:max-h-[calc(100dvh-3rem)] sm:w-[calc(100%-3rem)]">
      <div className="flex shrink-0 items-center justify-between gap-3 border-b border-[var(--theme-color-border-subtle)] bg-[var(--theme-color-floating-background)] px-4 py-3 sm:px-5">
        <Dialog.Title className="min-w-0 text-lg font-bold text-[var(--theme-color-text-default)]">{title}</Dialog.Title>
        <Dialog.Close asChild><button type="button" className="hhwx-button hhwx-control inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border" title={closeLabel} aria-label={closeLabel}><X className="h-5 w-5" aria-hidden="true" /></button></Dialog.Close>
      </div>
      <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-3 sm:p-5">
        <BandoriCardPicker {...pickerProps} scrollElementRef={scrollRef} />
      </div>
      {footer && <div className="flex shrink-0 justify-end border-t border-[var(--theme-color-border-subtle)] bg-[var(--theme-color-floating-background)] px-4 py-3 sm:px-5">{footer}</div>}
    </Dialog.Content>
  </Dialog.Portal>;
}

export default function BandoriCardPickerDialog({
  isOpen,
  title,
  closeLabel,
  value,
  server,
  missingCardFallback,
  scrollElementRef,
  cardMetadata,
  canonicalCardMetadata,
  characters,
  skills,
  mutedCardIds,
  onValueChange,
  onClose,
}: BandoriCardPickerDialogProps) {
  return (
    <Dialog.Root open={isOpen} onOpenChange={(nextOpen) => { if (!nextOpen) onClose(); }}>
      <BandoriCardPickerDialogContent
        title={title}
        closeLabel={closeLabel}
        value={value}
        onValueChange={onValueChange}
        server={server}
        missingCardFallback={missingCardFallback}
        showArtToggle={false}
        scrollElementRef={scrollElementRef}
        cardMetadata={cardMetadata}
        canonicalCardMetadata={canonicalCardMetadata}
        characters={characters}
        skills={skills}
        mutedCardIds={mutedCardIds}
      />
    </Dialog.Root>
  );
}
