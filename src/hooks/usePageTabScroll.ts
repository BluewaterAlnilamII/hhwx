import { useEffect, type RefObject } from "react";

export function useReleasePageTabScroll(group: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const release = () => {
      if (window.scrollY === 0) group.current?.style.removeProperty("min-height");
    };
    window.addEventListener("scrollend", release);
    return () => window.removeEventListener("scrollend", release);
  }, [group]);
}

export function getPageTabScrollOrigin(group: HTMLElement) {
  const strip = group.querySelector<HTMLElement>(".hhwx-page-tabs")!;
  return window.scrollY + group.getBoundingClientRect().top - parseFloat(getComputedStyle(strip).top);
}

export function getPageTabScrollTarget(origin: number, current: number, saved = 0) {
  if (current < Math.round(origin)) return Math.max(0, current);
  // An integer-only scroll position must reach the pinned side of a fractional boundary.
  return Math.max(0, Math.ceil(origin), origin + saved);
}

export function reservePageTabScroll(group: HTMLElement, origin: number, target: number) {
  const headerScroll = Math.min(Math.ceil(origin), target);
  if (headerScroll <= 0) {
    group.style.removeProperty("min-height");
    return;
  }
  // A short panel still needs room for the shared heading to stay scrolled away.
  const groupTop = window.scrollY + group.getBoundingClientRect().top;
  group.style.minHeight = `max(0px, calc(100dvh - ${groupTop - headerScroll}px))`;
}
