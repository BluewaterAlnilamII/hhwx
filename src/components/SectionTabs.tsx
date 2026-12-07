"use client";

import type { ComponentPropsWithRef } from "react";
import type { LucideIcon } from "lucide-react";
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

export function SectionTabIndicator() {
  return <span aria-hidden="true" data-tab-indicator="" className="hhwx-section-tab-indicator" />;
}
