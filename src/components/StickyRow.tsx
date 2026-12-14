"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";
import { cn } from "@/lib/utils";

/** The slot follows native sticky bounds. Its contents use viewport coordinates while fully docked. */
export default function StickyRow({ className, children }: { className?: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const slot = ref.current!;
    const section = slot.parentElement!;
    const row = slot.firstElementChild as HTMLElement;
    let observer: IntersectionObserver | undefined;
    function measure() {
      observer?.disconnect();
      const width = slot.getBoundingClientRect().width;
      if (!width) {
        slot.removeAttribute("data-docked");
        section.style.removeProperty("--sticky-row-bottom");
        return;
      }
      slot.style.setProperty("--row-width", `${width}px`);
      const height = row.getBoundingClientRect().height;
      slot.style.setProperty("--row-height", `${height}px`);
      const top = parseFloat(getComputedStyle(slot).top);
      // Focus can scroll into this section before the docking observer fires. Page tabs
      // share a compact height even when the event tab strip is still shrinking.
      if (!row.classList.contains("hhwx-page-tabs")) {
        section.style.setProperty("--sticky-row-bottom", `${top + height}px`);
      }
      const bottom = Math.ceil(top + height) - document.documentElement.clientHeight;
      // Only the fully pinned slot fits inside this band. At either end the row travels with its section.
      observer = new IntersectionObserver(([entry]) => {
        slot.toggleAttribute("data-docked", entry.intersectionRatio === 1);
      }, { rootMargin: `${-Math.floor(top)}px 0px ${bottom}px 0px`, threshold: 1 });
      observer.observe(slot);
    }
    const resize = new ResizeObserver(measure);
    resize.observe(slot);
    resize.observe(row);
    window.addEventListener("resize", measure);
    measure();
    return () => {
      observer?.disconnect();
      resize.disconnect();
      window.removeEventListener("resize", measure);
      slot.removeAttribute("data-docked");
      section.style.removeProperty("--sticky-row-bottom");
    };
  }, []);
  return <div ref={ref} className={cn("hhwx-sticky-row", className)}>{children}</div>;
}
