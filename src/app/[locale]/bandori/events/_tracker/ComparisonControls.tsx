"use client";

import { memo, useLayoutEffect, useMemo, useRef, type CSSProperties, type Dispatch, type SetStateAction } from "react";
import { useTranslations } from "next-intl";
import { AlignEndVertical, AlignStartVertical, Plus, Trash2, X } from "lucide-react";
import { BandoriChoiceButton, BandoriChoiceGroup } from "@/components/bandori/BandoriParameterControls";

import type { BandoriEventStatus } from "@/lib/bandori/events/status";
import {
  BESTDORI_PREDICTION_COLOR,
  COMPARISON_LINE_COLORS,
  MAX_COMPARISON_LINES,
} from "./constants";
import type {
  ComparisonAlignment,
  ComparisonConfig,
  ComparisonLine,
  ComparisonTargetType,
  TrackingMode,
} from "./types";
import type { ComparisonTargetOption } from "./tracker-model";

type ComparisonControlsProps = {
  bestdoriPrediction: {
    status: string;
  };
  canAddComparisonRow: boolean;
  comparisonAlignment: ComparisonAlignment;
  comparisonConfigs: ComparisonConfig[];
  comparisonLineById: Map<string, ComparisonLine>;
  comparisonTargetLabelMap: Map<number, string>;
  comparisonTargetOptions: ComparisonTargetOption[];
  comparisonTargetType: ComparisonTargetType;
  comparisonTierOptions: readonly number[];
  comparisonTierOptionsByConfigId: ReadonlyMap<string, readonly number[]>;
  onAddComparison: () => void;
  onAlignmentChange: (alignment: ComparisonAlignment) => void;
  onRemoveAllComparisons: () => void;
  onRemoveComparison: (id: string) => void;
  onToggleComparison: (id: string) => void;
  onUpdateComparison: (id: string, patch: Partial<ComparisonConfig>) => void;
  resolvedComparisonConfigs: ComparisonConfig[];
  setShowBestdoriPrediction: Dispatch<SetStateAction<boolean>>;
  setShowDayProjection: Dispatch<SetStateAction<boolean>>;
  setShowInstantProjection: Dispatch<SetStateAction<boolean>>;
  showBestdoriPrediction: boolean;
  showDayProjection: boolean;
  showInstantProjection: boolean;
  status: BandoriEventStatus;
  trackingMode: TrackingMode;
};

export const ComparisonControls = memo(function ComparisonControls({
  bestdoriPrediction,
  canAddComparisonRow,
  comparisonAlignment,
  comparisonConfigs,
  comparisonLineById,
  comparisonTargetLabelMap,
  comparisonTargetOptions,
  comparisonTargetType,
  comparisonTierOptions,
  comparisonTierOptionsByConfigId,
  onAddComparison,
  onAlignmentChange,
  onRemoveAllComparisons,
  onRemoveComparison,
  onToggleComparison,
  onUpdateComparison,
  resolvedComparisonConfigs,
  setShowBestdoriPrediction,
  setShowDayProjection,
  setShowInstantProjection,
  showBestdoriPrediction,
  showDayProjection,
  showInstantProjection,
  status,
  trackingMode,
}: ComparisonControlsProps) {
  const t = useTranslations("bandori.events.tracker.comparison");
  const editor = useRef<HTMLDivElement>(null);
  const addButton = useRef<HTMLButtonElement>(null);
  const focusRowAfterRemoval = useRef<number | null>(null);
  useLayoutEffect(() => {
    const index = focusRowAfterRemoval.current;
    if (index === null || !editor.current) return;
    focusRowAfterRemoval.current = null;
    const targets = editor.current.querySelectorAll<HTMLSelectElement>(".event-comparison-target select");
    const next = targets[Math.min(index, targets.length - 1)] ?? addButton.current;
    next?.focus({ preventScroll: true });
  }, [comparisonConfigs]);
  const targetOptions = useMemo(() => comparisonTargetOptions.map(option => (
    <option key={option.id} value={option.id}
      className={option.isSameEventType ? "font-semibold text-[var(--theme-color-selection-subtle-foreground)]" : undefined}>
      {option.label}
    </option>
  )), [comparisonTargetOptions]);

  if (trackingMode !== "event" && trackingMode !== "monthly") {
    return null;
  }

  return (
    <div className="event-comparison-controls border-t border-[var(--theme-color-border-subtle)]">
      <div className="event-comparison-stack flex flex-col items-center gap-3">
        {status === "ongoing" && (
          <div className="event-projection-options flex flex-wrap items-center justify-center gap-2 rounded-[18px] bg-[var(--theme-color-panel-background)]/85 px-2 py-1.5 sm:gap-3">
            <button
              type="button"
              aria-pressed={showInstantProjection}
              onClick={() => setShowInstantProjection((prev) => !prev)}
              className="hhwx-button hhwx-toggle inline-flex items-center gap-2 rounded-full border px-3 py-1.5 hhwx-compact-choice aria-pressed:shadow-xs [--toggle-ring:var(--color-red-300)] [--toggle-foreground:var(--color-red-600)] dark:[--toggle-foreground:var(--color-red-300)]"
            >
              <span className={`h-2.5 w-2.5 rounded-full ${showInstantProjection ? "bg-red-500" : "bg-[var(--theme-color-border-subtle)]"}`} />
              {t("instantProjection")}
            </button>

            <button
              type="button"
              aria-pressed={showDayProjection}
              onClick={() => setShowDayProjection((prev) => !prev)}
              className="hhwx-button hhwx-toggle inline-flex items-center gap-2 rounded-full border px-3 py-1.5 hhwx-compact-choice aria-pressed:shadow-xs [--toggle-ring:var(--color-blue-300)] [--toggle-foreground:var(--color-blue-600)] dark:[--toggle-foreground:var(--color-blue-300)]"
            >
              <span className={`h-2.5 w-2.5 rounded-full ${showDayProjection ? "bg-blue-500" : "bg-[var(--theme-color-border-subtle)]"}`} />
              {t("dayProjection")}
            </button>

            {trackingMode === "event" && (
              <button
                type="button"
                aria-pressed={showBestdoriPrediction}
                onClick={() => setShowBestdoriPrediction((prev) => !prev)}
                className="hhwx-button hhwx-toggle inline-flex items-center gap-2 rounded-full border px-3 py-1.5 hhwx-compact-choice aria-pressed:shadow-xs [--toggle-ring:var(--eventtracker-bestdori-color)] [--toggle-foreground:var(--eventtracker-bestdori-color)]"
                title={showBestdoriPrediction && bestdoriPrediction.status === "no-data"
                  ? t("predictionUnavailable")
                  : t("showPrediction")}
              >
                <span
                  className={`h-2.5 w-2.5 rounded-full ${showBestdoriPrediction ? "" : "bg-[var(--theme-color-border-subtle)]"}`}
                  style={showBestdoriPrediction ? { backgroundColor: BESTDORI_PREDICTION_COLOR } : undefined}
                />
                {t("prediction")}
              </button>
            )}
          </div>
        )}

        {resolvedComparisonConfigs.length > 0 && (
          <>
          <div className="event-comparison-legend flex max-w-full flex-wrap items-center justify-center gap-2 rounded-[18px] bg-[var(--theme-color-panel-background)]/85 px-2 py-1.5 sm:gap-3">
            {resolvedComparisonConfigs.map((config) => {
              const line = comparisonLineById.get(config.id);
              const color = line?.color ?? COMPARISON_LINE_COLORS[(config.colorIndex ?? 0) % COMPARISON_LINE_COLORS.length];
              const targetLabel = config.targetId !== null
                ? config.targetType === "monthly"
                  ? comparisonTargetLabelMap.get(config.targetId) ?? t("monthlyTarget", { targetId: config.targetId })
                  : t("eventTarget", { targetId: config.targetId })
                : "-";
              const label = line?.label ?? `${targetLabel} T${config.tier}`;

              return (
                <button
                  key={config.id}
                  type="button"
                  aria-pressed={config.enabled}
                  onClick={() => onToggleComparison(config.id)}
                  className="hhwx-button hhwx-toggle inline-flex items-center gap-2 rounded-full border px-3 py-1.5 hhwx-compact-choice"
                  style={{ "--line-color": color } as CSSProperties}
                  title={label}
                >
                  <span
                    className={`h-2.5 w-2.5 rounded-full ${config.enabled ? "" : "opacity-35"}`}
                    style={{ backgroundColor: color }}
                  />
                  <span>{label}</span>
                </button>
              );
            })}

          </div>
            <BandoriChoiceGroup className="event-comparison-alignment">
              <BandoriChoiceButton
                aria-pressed={comparisonAlignment === "start"}
                onClick={() => onAlignmentChange("start")}
                className="gap-1.5"
              >
                <AlignStartVertical size={16} strokeWidth={1.75} aria-hidden />
                {t("alignLeft")}
              </BandoriChoiceButton>
              <BandoriChoiceButton
                aria-pressed={comparisonAlignment === "end"}
                onClick={() => onAlignmentChange("end")}
                className="gap-1.5"
              >
                <AlignEndVertical size={16} strokeWidth={1.75} aria-hidden />
                {t("alignRight")}
              </BandoriChoiceButton>
            </BandoriChoiceGroup>
          </>
        )}

        <div ref={editor} className="event-comparison-editor flex w-full flex-col items-center gap-2 border-t border-[var(--theme-color-border-subtle)] pt-3 pb-3 sm:pb-4">
          {comparisonConfigs.map((config, index) => {
            const rowTierOptions = comparisonTierOptionsByConfigId.get(config.id) ?? comparisonTierOptions;
            const colorIndex = resolvedComparisonConfigs.find((resolved) => resolved.id === config.id)?.colorIndex ?? 0;

            return (
              <div key={config.id} className="event-comparison-row">
              <span aria-hidden className="h-5 w-1.5 rounded-full" style={{ backgroundColor: COMPARISON_LINE_COLORS[colorIndex % COMPARISON_LINE_COLORS.length] }} />
              <span className="event-comparison-field event-comparison-target">
              <select
                aria-label={t("selectTarget")}
                className={`hhwx-field hhwx-control max-w-full ${
                  comparisonTargetType === "monthly" ? "w-30" : "min-w-52"
                }`}
                value={config.targetId ?? ""}
                onChange={(event) => {
                  const nextTargetId = event.target.value ? Number(event.target.value) : null;
                  onUpdateComparison(config.id, { targetId: nextTargetId });
                }}
              >
                {targetOptions}
              </select>
              </span>

              <span className="event-comparison-field event-comparison-tier">
              <select
                aria-label={t("selectTier")}
                className="hhwx-field hhwx-control"
                value={config.tier ?? ""}
                onChange={(event) => {
                  const nextTier = event.target.value ? Number(event.target.value) : null;
                  onUpdateComparison(config.id, { tier: nextTier });
                }}
              >
                {rowTierOptions.map((tier) => (
                  <option key={tier} value={tier}>
                    T{tier}
                  </option>
                ))}
              </select>
              </span>

              <button
                type="button"
                onClick={event => {
                  if (event.detail === 0) focusRowAfterRemoval.current = index;
                  onRemoveComparison(config.id);
                }}
                data-tone="danger" className="hhwx-button hhwx-control inline-flex h-8 items-center gap-1.5 rounded-full border px-3 hhwx-compact-choice sm:h-9"
                aria-label={t("removeLine")}
              >
                <X size={13} />
                <span>{t("remove")}</span>
              </button>
              </div>
            );
          })}

          <div className="event-comparison-actions flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={onAddComparison}
              ref={addButton}
              disabled={!canAddComparisonRow}
              title={comparisonConfigs.length >= MAX_COMPARISON_LINES
                ? t("maxLines", { count: MAX_COMPARISON_LINES })
                : t("addLine")}
              data-tone="success" className="hhwx-button hhwx-control inline-flex h-8 items-center gap-1.5 rounded-full border px-3 hhwx-compact-choice disabled:opacity-60 sm:h-9"
            >
              <Plus size={15} />
              {t("addComparison")}
            </button>
            {comparisonConfigs.length > 0 && (
              <button
                type="button"
                onClick={event => {
                  if (event.detail === 0) focusRowAfterRemoval.current = 0;
                  onRemoveAllComparisons();
                }}
                className="hhwx-button inline-flex h-8 items-center gap-1.5 rounded-full border border-[var(--theme-color-action-destructive-border)] bg-[var(--theme-color-action-destructive-background)] px-3 hhwx-compact-choice text-[var(--theme-color-action-destructive-foreground)] hover:bg-[var(--theme-color-action-destructive-background-hover)] sm:h-9"
                aria-label={t("removeAllLines")}
                title={t("removeAllLines")}
              >
                <Trash2 size={14} />
                {t("removeAll")}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
});
