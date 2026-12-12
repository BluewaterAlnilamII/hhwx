"use client";

import { createRef, useState } from "react";
import type { BandoriCardArtVariant } from "@/components/bandori/card-picker/types";
import type { BandoriCardPickerFilter } from "@/lib/bandori/cards/picker-catalog";
import type { BandoriCardServer } from "@/lib/bandori/cards/regional-extensions";

type BrowseState = {
  expanded?: boolean;
  art?: BandoriCardArtVariant;
  bandori?: {
    filter: BandoriCardPickerFilter;
    availableBandIds: number[];
    availableCharacterIds: number[];
    availableServers: BandoriCardServer[];
  };
  ourNotesQuery?: string;
  page?: { filterKey: string; limit: number | "all" };
};

function initialBrowse(scope: string) {
  return {
    scope,
    view: {} as BrowseState,
    search: createRef<string>(),
    position: createRef<{ top: number; index?: number; offset?: number }>(),
  };
}

// Each owner keeps a separate view. Neither the dialog draft nor a card list belongs here.
export function useCardPickerBrowse(scope: string) {
  const [state, setState] = useState(() => initialBrowse(scope));
  if (state.scope !== scope) setState(initialBrowse(scope));
  function update(patch: Partial<BrowseState>) {
    setState(previous => ({ ...previous, view: { ...previous.view, ...patch } }));
  }
  return { ...state, update };
}

export type CardPickerBrowse = ReturnType<typeof useCardPickerBrowse>;
