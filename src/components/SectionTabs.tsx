"use client";

import { useLayoutEffect, useRef, type ComponentPropsWithRef } from "react";
import type { LucideIcon } from "lucide-react";
import { getTabSlideTiming } from "@/lib/bind-tab-swipe";
import { cn } from "@/lib/utils";

export function SectionTabs({ className, ...props }: ComponentPropsWithRef<"div">) {
  return <div {...props} role="tablist" className={cn("hhwx-section-tabs hhwx-tab-weights", className)} />;
}

type SectionTabProps = ComponentPropsWithRef<"button"> & { label: string; icon?: LucideIcon };

export function SectionTab({ label, icon: Icon, children, ...props }: SectionTabProps) {
  return (
    <button type="button" role="tab" {...props} data-with-icon={Icon ? "" : undefined}>
      <span className="hhwx-section-tab-label">
        {Icon && <Icon aria-hidden="true" size={16} />}
        <span data-label={label}>{label}</span>
        {children}
      </span>
    </button>
  );
}

export function measureSectionTab(tab: HTMLElement) {
  return tab.querySelector<HTMLElement>(".hhwx-section-tab-label")!.getBoundingClientRect();
}

export function sectionIndicatorTransform(origin: DOMRect, from: DOMRect, to = from, fraction = 0) {
  const left = from.left + (to.left - from.left) * fraction;
  const width = from.width + (to.width - from.width) * fraction;
  return `translateX(${left - origin.left}px) scaleX(${width / origin.width})`;
}

// A swiping panel can drive the same indicator continuously instead of following discrete selections.
export function SectionTabIndicator({ selection }: { selection?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const line = ref.current;
    const bar = line?.closest('[role="tablist"]');
    if (!line || !bar || selection === undefined) return;
    const first = bar.querySelector<HTMLElement>('[role="tab"]');
    const active = bar.querySelector<HTMLElement>('[aria-selected="true"]');
    if (!first || !active) return;
    const align = () => {
      const origin = measureSectionTab(first);
      if (origin.width) line.style.transform = sectionIndicatorTransform(origin, measureSectionTab(active));
    };
    align();
    const resize = new ResizeObserver(align);
    resize.observe(bar);
    bar.querySelectorAll(".hhwx-section-tab-label").forEach(label => resize.observe(label));
    return () => resize.disconnect();
  }, [selection]);
  const timing = selection === undefined ? undefined : getTabSlideTiming(1);
  return <span ref={ref} aria-hidden="true" data-tab-indicator="" data-follow-selection={timing ? "" : undefined} className="hhwx-section-tab-indicator"
    style={timing && { transitionDuration: `${timing.duration}ms`, transitionTimingFunction: timing.easing }} />;
}
