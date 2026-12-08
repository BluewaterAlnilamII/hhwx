"use client";

import { Activity, useId, useLayoutEffect, useRef, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { useHasOpenedTab } from "@/components/RetainedTab";
import { SectionTab } from "@/components/SectionTabs";
import StickyRow from "@/components/StickyRow";
import { useSlidingTabs } from "@/hooks/useSlidingTabs";
import type { EventTrackerView } from "./urlQuery";

const views = ["tracker", "info"] as const;

export const getEventTabsCollapseProgress = (markerTop: number, headerBottom: number, normalHeight: number, compactHeight: number) =>
  Math.max(0, Math.min(1, (headerBottom - markerTop) / (normalHeight - compactHeight)));

function compactScrollOrigin(group: HTMLElement) {
  const marker = group.querySelector<HTMLElement>(".event-view-sentinel")!;
  const strip = group.querySelector<HTMLElement>(".event-view-tabs-bar")!;
  const top = parseFloat(getComputedStyle(strip.parentElement!).top);
  return marker.getBoundingClientRect().bottom + window.scrollY - top - parseFloat(getComputedStyle(strip).minHeight);
}

export function EventViewTabs({ value, onChange, onPreviewChange, plannerOpen, scrollKey, children }: {
  value: EventTrackerView;
  onChange: (view: EventTrackerView) => void;
  onPreviewChange: (view: EventTrackerView | null) => void;
  plannerOpen: boolean;
  scrollKey: string;
  children: (view: EventTrackerView) => ReactNode;
}) {
  const t = useTranslations("bandori.events.view");
  const id = useId();
  const { root: section, selectTab, isVisible } = useSlidingTabs(views, {
    selection: [value, onChange], scrollKey, getScrollOrigin: compactScrollOrigin,
    ignoreSelector: "[data-event-swipe-ignore], #event-pt-calculator",
  });
  const sentinel = useRef<HTMLSpanElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const other = value === "info" ? "tracker" : "info";
  const preview = isVisible(other) ? other : null;
  useLayoutEffect(() => {
    onPreviewChange(preview);
    return () => onPreviewChange(null);
  }, [preview, onPreviewChange]);
  const openedTracker = useHasOpenedTab(isVisible("tracker"));
  const openedInfo = useHasOpenedTab(isVisible("info"));
  useLayoutEffect(() => {
    const root = section.current;
    const marker = sentinel.current;
    const strip = bar.current;
    if (!root || !marker || !strip) return;
    let frame = 0;
    const update = () => {
      frame = 0;
      const style = getComputedStyle(strip);
      const top = parseFloat(getComputedStyle(strip.parentElement!).top);
      const markerBounds = marker.getBoundingClientRect();
      // Keep the shrinking bar's bottom aligned with its original position until fully compact.
      const progress = getEventTabsCollapseProgress(markerBounds.top, top,
        markerBounds.height,
        parseFloat(style.minHeight));
      // Scroll progress must not invalidate styles in the chart and information panels.
      strip.parentElement!.style.setProperty("--event-tabs-progress", String(progress));
      root.toggleAttribute("data-stuck", markerBounds.top <= top);
    };
    const schedule = () => { if (!frame) frame = requestAnimationFrame(update); };
    const resize = new ResizeObserver(schedule);
    resize.observe(marker);
    if (root.parentElement) resize.observe(root.parentElement);
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    update();
    return () => {
      cancelAnimationFrame(frame);
      resize.disconnect();
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
    };
  }, [section]);

  return <div ref={section} data-tab-swipe-surface="" className="event-view-section hhwx-panel border" data-planner-open={plannerOpen || undefined}>
    <span ref={sentinel} className="event-view-sentinel" aria-hidden />
    <StickyRow className="event-tabs-slot"><div ref={bar} role="tablist" aria-label={t("label")} className="hhwx-page-tabs event-view-tabs-bar hhwx-tab-weights">
      <span className="event-view-indicator" data-tab-indicator="" aria-hidden />
      {views.map((view, index) => <SectionTab key={view} label={t(view)} id={`${id}-${view}`}
        aria-selected={value === view} aria-controls={`${id}-${view}-panel`} tabIndex={value === view ? 0 : -1}
        onClick={event => selectTab(view, event.detail === 0)}
        onKeyDown={event => {
          const next = event.key === "ArrowLeft" || event.key === "ArrowRight" ? 1 - index
            : event.key === "Home" ? 0 : event.key === "End" ? 1 : null;
          if (next === null) return;
          event.preventDefault();
          selectTab(views[next], true);
          bar.current?.querySelectorAll<HTMLButtonElement>("button")[next]?.focus({ preventScroll: true });
        }} />)}
    </div></StickyRow>
    <div data-tab-panels="" className="event-view-viewport">
      {/* Keep chart layout/effects intact; the tracker pauses its data work separately. */}
      {views.map(view => <div key={view} id={`${id}-${view}-panel`}
        role="tabpanel" aria-labelledby={`${id}-${view}`} aria-hidden={value !== view} inert={value !== view}
        className="event-view-panel" data-active={value === view}>
        <Activity mode={view === "tracker" || isVisible(view) ? "visible" : "hidden"}>
          {(view === "tracker" ? openedTracker : openedInfo) && children(view)}
        </Activity>
      </div>)}
    </div>
  </div>;
}
