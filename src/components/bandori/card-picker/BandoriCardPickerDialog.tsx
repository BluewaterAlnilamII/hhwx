"use client";

import { type ComponentPropsWithoutRef, type ReactNode, type RefObject } from "react";
import { cn } from "@/lib/utils";
import * as Dialog from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import BandoriCardPicker from "@/components/bandori/card-picker/BandoriCardPicker";
import { type BandoriCardPickerValue } from "@/components/bandori/card-picker/types";
import type { CardPickerBrowse } from "@/hooks/useCardPickerBrowse";
import { type BandoriCardsMissingCardFallback } from "@/hooks/useBandoriCardsMaster";
import { type BandoriCardServer } from "@/lib/bandori/cards/regional-extensions";
import { type BandoriCharacterMaster, type BandoriSkillMaster } from "@/lib/bandori/cards/master";
import { type BandoriCardsMasterMap } from "@/lib/bandori/cards/api-client";

export type BandoriCardPickerDialogProps = {
  browse: CardPickerBrowse;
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

export type CardPickerShellProps = {
  title: string;
  closeLabel: string;
  testId?: string;
  className?: string;
  onCloseAutoFocus?: ComponentPropsWithoutRef<typeof Dialog.Content>["onCloseAutoFocus"];
};

export function CardPickerShell({ title, closeLabel, testId, className, onCloseAutoFocus, children }: CardPickerShellProps & { children: ReactNode }) {
  return <Dialog.Portal>
    <Dialog.Overlay className="hhwx-profile-overlay fixed inset-0 z-1000 bg-[var(--theme-color-overlay-background)]" />
    <Dialog.Content data-testid={testId} aria-describedby={undefined} onCloseAutoFocus={onCloseAutoFocus} className={cn("hhwx-profile-dialog hhwx-floating-surface fixed left-1/2 top-1/2 z-1000 flex max-h-[calc(100dvh-1.5rem)] w-[calc(100%-1.5rem)] max-w-6xl -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-2xl focus:outline-hidden sm:max-h-[calc(100dvh-3rem)] sm:w-[calc(100%-3rem)]", className)}>
      <div className="hhwx-card-picker-header flex shrink-0 items-center justify-between gap-3 border-b border-[var(--theme-color-border-subtle)] bg-[var(--theme-color-floating-background)] px-4 py-3 sm:px-5">
        <Dialog.Title className="min-w-0 text-lg font-bold text-[var(--theme-color-text-default)]">{title}</Dialog.Title>
        <Dialog.Close asChild><button type="button" className="hhwx-button hhwx-control inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border" title={closeLabel} aria-label={closeLabel}><X className="h-5 w-5" aria-hidden="true" /></button></Dialog.Close>
      </div>
      {children}
    </Dialog.Content>
  </Dialog.Portal>;
}

export default function BandoriCardPickerDialog({
  browse,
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
      <CardPickerShell title={title} closeLabel={closeLabel}>
        <div ref={scrollElementRef} className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-3 sm:p-5">
          <BandoriCardPicker
            browse={browse}
            value={value}
            onValueChange={onValueChange}
            server={server}
            missingCardFallback={missingCardFallback}
            scrollElementRef={scrollElementRef}
            cardMetadata={cardMetadata}
            canonicalCardMetadata={canonicalCardMetadata}
            characters={characters}
            skills={skills}
            mutedCardIds={mutedCardIds}
          />
        </div>
      </CardPickerShell>
    </Dialog.Root>
  );
}
