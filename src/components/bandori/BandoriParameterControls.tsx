"use client";

import { createContext, useCallback, useContext, useLayoutEffect, useRef, type ComponentProps } from "react";
import { SELECTION_SLIDE_EASING } from "@/lib/bind-tab-swipe";
import { cn } from "@/lib/utils";

const MoveChoiceIndicator = createContext<((next: HTMLSpanElement) => void) | null>(null);

export function BandoriChoiceGroup({ className, ...props }: ComponentProps<"div">) {
  const activeIndicator = useRef<HTMLSpanElement>(null);
  const moveIndicator = useCallback((next: HTMLSpanElement) => {
    const previous = activeIndicator.current;
    activeIndicator.current = next;
    if (!previous?.isConnected || previous === next) return;

    // Read the visible position before canceling an interrupted slide.
    const from = previous.getBoundingClientRect();
    previous.getAnimations().forEach(animation => animation.cancel());
    const to = next.getBoundingClientRect();
    if (!from.width || !to.width || Math.abs(from.top - to.top) > 1
      || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    next.animate([
      { transform: `translateX(${from.left - to.left}px)`, width: `${from.width}px` },
      { transform: "translateX(0)", width: "100%" },
    ], { duration: 180, easing: SELECTION_SLIDE_EASING });
  }, []);
  return (
    <MoveChoiceIndicator.Provider value={moveIndicator}>
      <div {...props} className={cn(
        "isolate inline-flex w-fit max-w-full flex-wrap items-stretch rounded-full border border-[var(--theme-color-border-subtle)] bg-[var(--theme-color-panel-background)]",
        className,
      )} />
    </MoveChoiceIndicator.Provider>
  );
}

export function BandoriChoiceButton({ className, children, ...props }: ComponentProps<"button">) {
  const pressed = props["aria-pressed"] ?? props["aria-checked"];
  const selected = pressed === true || pressed === "true";
  const moveIndicator = useContext(MoveChoiceIndicator);
  const indicator = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    if (selected && indicator.current) moveIndicator?.(indicator.current);
  }, [moveIndicator, selected]);

  return <button type="button" {...props} className={cn(
    "relative inline-flex min-h-[calc(var(--spacing-control)-2px)] min-w-8 items-center justify-center rounded-full px-2.5 hhwx-compact-choice whitespace-nowrap transition-colors sm:min-w-10 sm:px-3",
    "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--theme-color-focus-ring)] disabled:cursor-not-allowed disabled:opacity-50",
    selected
      ? "text-[var(--theme-color-selection-subtle-foreground)]"
      : "text-[var(--theme-color-text-muted)] before:pointer-events-none before:absolute before:inset-0 before:-z-20 before:rounded-[inherit] before:transition-colors hover:before:bg-[var(--theme-color-control-background-hover)]",
    className,
  )}>
    <span ref={indicator} aria-hidden="true" className={cn(
      "pointer-events-none absolute inset-0 -z-10 rounded-[inherit] bg-[var(--theme-color-selection-subtle-background)] ring-1 ring-inset ring-[var(--theme-color-selection-subtle-ring)]",
      !selected && "invisible",
    )} />
    {children}
  </button>;
}

const fieldClassName = "hhwx-field hhwx-control min-w-0 max-w-full rounded-xl border px-3 text-sm leading-5";

export function BandoriParameterInput({ className, ...props }: ComponentProps<"input">) {
  return <input {...props} className={cn(fieldClassName,"w-full", className)} />;
}

export function BandoriParameterSelect({ className, ...props }: ComponentProps<"select">) {
  return <select {...props} className={cn(fieldClassName, className)} />;
}
