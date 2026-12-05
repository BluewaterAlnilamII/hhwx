"use client";

import { memo, type CSSProperties, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import * as Tabs from "@radix-ui/react-tabs";
import { SectionTab } from "@/components/SectionTabs";
import { getTabSlideTiming } from "@/lib/bind-tab-swipe";

import type { TrackingMode } from "./types";
import type { MonthlyRankingOption } from "./useChartData";

type TrackerModeTierControlsProps = {
  action?: ReactNode;
  availableChallengeSongIds: number[];
  challengeSongGridClassName: string;
  challengeSongTitleMap: Record<string, string> | null | undefined;
  isSongModeDisabled: boolean;
  isTop10Selected: boolean;
  monthlyRankingOptions: MonthlyRankingOption[];
  onMonthlyMonthChange: (monthId: number) => void;
  onSongChange: (songId: number) => void;
  onTierChange: (tier: number) => void;
  onTop10Change: () => void;
  resolvedSelectedSongId: number;
  selectedMonthlyMonthId: number;
  selectedTier: number;
  tierOptions: readonly number[];
  trackingMode: TrackingMode;
};

const TRACKING_MODE_OPTIONS = ["event", "song", "monthly"] as const;
const modeSlide = getTabSlideTiming(1);

export const TrackerModeTierControls = memo(function TrackerModeTierControls({
  action,
  availableChallengeSongIds,
  challengeSongGridClassName,
  challengeSongTitleMap,
  isSongModeDisabled,
  isTop10Selected,
  monthlyRankingOptions,
  onMonthlyMonthChange,
  onSongChange,
  onTierChange,
  onTop10Change,
  resolvedSelectedSongId,
  selectedMonthlyMonthId,
  selectedTier,
  tierOptions,
  trackingMode,
}: TrackerModeTierControlsProps) {
  const t = useTranslations("bandori.events.tracker");

  return (
    <div className="event-mode-controls flex flex-col gap-3.5 items-stretch xl:flex-row xl:items-start xl:gap-4">
      <Tabs.List className="hhwx-tab-weights relative grid w-full grid-cols-3 gap-1 rounded-[20px] border border-[var(--theme-color-panel-border)] bg-[var(--theme-color-panel-background)] p-1 xl:w-[7.1rem] xl:flex-none xl:grid-cols-1 xl:auto-rows-fr xl:self-start">
        <span aria-hidden="true" className="event-mode-indicator" style={{
          "--mode-index": TRACKING_MODE_OPTIONS.indexOf(trackingMode),
          transitionDuration: `${modeSlide.duration}ms`,
          transitionTimingFunction: modeSlide.easing,
        } as CSSProperties} />
        {TRACKING_MODE_OPTIONS.map((mode) => {
          const disabled = mode === "song" && isSongModeDisabled;

          return (
            <Tabs.Trigger
              asChild
              key={mode}
              value={mode}
              disabled={disabled}
              aria-disabled={disabled}
              title={disabled ? t("songRankingUnavailable") : undefined}
              className="relative min-h-[2.85rem] rounded-[16px] px-3 py-1.5 text-center text-[14px] tracking-[0.01em] whitespace-nowrap text-[var(--theme-color-text-muted)] outline-hidden data-[state=active]:text-[var(--theme-color-selection-subtle-foreground)] disabled:cursor-not-allowed disabled:opacity-40 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--theme-color-focus-ring)]"
            >
              <SectionTab label={t(`modes.${mode}`)} />
            </Tabs.Trigger>
          );
        })}
      </Tabs.List>

      <div className="flex-1 min-w-0 flex flex-col gap-3">
        {trackingMode === "song" && availableChallengeSongIds.length > 0 && (
          <div className="overflow-visible rounded-none border border-transparent bg-transparent p-2 sm:p-2.5 shadow-none">
            <div id="tracker-challenge-songs-label" className="hhwx-picker-label mb-2">
              {t("challengeSongs")}
            </div>
            <div role="group" aria-labelledby="tracker-challenge-songs-label" className={`grid w-full gap-2 sm:gap-2.5 ${challengeSongGridClassName}`}>
              {availableChallengeSongIds.map((songId) => {
                const songLabel = challengeSongTitleMap?.[String(songId)] ?? t("songFallback", { songId });

                return (
                  <button
                    key={songId}
                    type="button"
                    onClick={() => onSongChange(songId)}
                    title={t("songFallback", { songId })}
                    className={`group relative flex min-h-[2.75rem] w-full items-center justify-center overflow-hidden rounded-[17px] border px-3 py-1.5 text-center outline-hidden transition-all duration-300 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--theme-color-focus-ring)] sm:min-h-[3.35rem] sm:px-3.5 sm:py-2 ${
                      resolvedSelectedSongId === songId
                        ? "border-transparent bg-[var(--theme-color-selection-strong-background)] text-[var(--theme-color-selection-strong-foreground)] shadow-sm ring-2 ring-[var(--theme-color-selection-strong-ring)] ring-offset-1 ring-offset-[var(--theme-color-panel-background)]"
                        : "border-[var(--theme-color-border-subtle)] bg-[var(--theme-color-control-background)] text-[var(--theme-color-text-muted)] shadow-sm hover:border-[var(--theme-color-action-secondary-border)] hover:bg-[var(--theme-color-control-background-hover)] hover:text-[var(--theme-color-text-default)] hover:shadow-md"
                    }`}
                  >
                    <span className="eventtracker-song-button-label text-[13px] font-semibold tracking-[0.005em] sm:text-sm">
                      {songLabel}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {trackingMode === "monthly" && (
          <div className="overflow-visible rounded-none border border-transparent bg-transparent px-2 pt-1 pb-0 shadow-none sm:px-2.5 sm:pt-1 sm:pb-0">
            <div id="tracker-month-label" className="hhwx-picker-label mb-2">
              {t("selectMonth")}
            </div>
            <select
              aria-labelledby="tracker-month-label"
              className="h-8 w-full max-w-[12rem] rounded-full border border-[var(--theme-color-border-subtle)] bg-[var(--theme-color-control-background)] px-3 text-xs font-semibold text-[var(--theme-color-text-muted)] outline-none transition-colors hover:border-[var(--theme-color-action-secondary-border)] focus:ring-2 focus:ring-inset focus:ring-[var(--theme-color-focus-ring)] sm:h-9 sm:text-sm"
              value={selectedMonthlyMonthId}
              onChange={(event) => onMonthlyMonthChange(Number(event.target.value))}
            >
              {monthlyRankingOptions.map((option) => (
                <option key={option.monthId} value={option.monthId}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="event-ranking-controls overflow-visible rounded-none border border-transparent bg-transparent px-2 pt-1 pb-2 shadow-none sm:px-2.5 sm:pt-1 sm:pb-2.5">
          <div className="event-ranking-toolbar mb-2 flex items-center justify-between gap-2">
            <span id="tracker-ranking-label" className="hhwx-picker-label max-sm:sr-only">{t("selectRanking")}</span>
            <span className="event-ranking-field sm:hidden">
              <select id="tracker-mobile-ranking" aria-labelledby="tracker-ranking-label" className="hhwx-control h-11 w-full rounded-lg border px-3 text-[13px]"
                value={isTop10Selected ? "top10" : selectedTier}
                onChange={event => event.target.value === "top10" ? onTop10Change() : onTierChange(Number(event.target.value))}>
                <option value="top10">TOP10</option>
                {tierOptions.map(tier => <option key={tier} value={tier}>T{tier}</option>)}
              </select>
            </span>
            {action}
          </div>
          <div role="group" aria-labelledby="tracker-ranking-label" className="event-ranking-options hidden flex-wrap gap-1.5 sm:flex sm:gap-2">
            {(
              <button
                type="button"
                onClick={onTop10Change}
                aria-pressed={isTop10Selected}
                className={`h-8 min-w-[3.7rem] rounded-[12px] border px-2 text-[11px] font-semibold tracking-[0.01em] outline-hidden transition-all duration-300 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--theme-color-focus-ring)] sm:h-9 sm:min-w-[4.1rem] sm:rounded-[14px] sm:px-2.5 sm:text-[12px] ${
                  isTop10Selected
                    ? "border-transparent bg-[var(--theme-color-selection-strong-background)] text-[var(--theme-color-selection-strong-foreground)] shadow-sm ring-2 ring-[var(--theme-color-selection-strong-ring)] ring-offset-1 ring-offset-[var(--theme-color-panel-background)]"
                    : "border-[var(--theme-color-border-subtle)] bg-[var(--theme-color-control-background)] text-[var(--theme-color-text-muted)] shadow-sm hover:border-[var(--theme-color-action-secondary-border)] hover:bg-[var(--theme-color-control-background-hover)] hover:text-[var(--theme-color-text-default)] hover:shadow-md"
                }`}
              >
                TOP10
              </button>
            )}
            {tierOptions.map((tier) => (
              <button
                key={tier}
                type="button"
                onClick={() => onTierChange(tier)}
                aria-pressed={!isTop10Selected && selectedTier === tier}
                className={`h-8 min-w-[2.9rem] rounded-[12px] border px-2 text-[11px] font-semibold tracking-[0.01em] outline-hidden transition-all duration-300 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--theme-color-focus-ring)] sm:h-9 sm:min-w-[3.15rem] sm:rounded-[14px] sm:px-2.5 sm:text-[12px] ${
                  !isTop10Selected && selectedTier === tier
                    ? "border-transparent bg-[var(--theme-color-selection-strong-background)] text-[var(--theme-color-selection-strong-foreground)] shadow-sm ring-2 ring-[var(--theme-color-selection-strong-ring)] ring-offset-1 ring-offset-[var(--theme-color-panel-background)]"
                    : "border-[var(--theme-color-border-subtle)] bg-[var(--theme-color-control-background)] text-[var(--theme-color-text-muted)] shadow-sm hover:border-[var(--theme-color-action-secondary-border)] hover:bg-[var(--theme-color-control-background-hover)] hover:text-[var(--theme-color-text-default)] hover:shadow-md"
                }`}
              >
                T{tier}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
});
