import { measureSectionTab, sectionIndicatorTransform } from "@/components/SectionTabs";
import { useLayoutEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { getPageTabScrollOrigin, getPageTabScrollTarget, reservePageTabScroll, useReleasePageTabScroll } from "./usePageTabScroll";
import { bindTabSwipe, getTabSlideTiming, lockTabControls, type TabSwipeMotion } from "@/lib/bind-tab-swipe";

function ignoreSwipe(target: Element, root: HTMLElement) {
  if (target.closest("select, input[type=range], [role=slider], [role=dialog], [popover], :read-write:focus, [readonly]:focus")) return true;
  for (let el: Element | null = target; el && el !== root; el = el.parentElement) {
    if (el.scrollWidth > el.clientWidth && /auto|scroll/.test(getComputedStyle(el).overflowX)) return true;
  }
  return false;
}

export function useSlidingTabs<T extends string>(tabs: readonly T[], {
  selection, scrollKey, getScrollOrigin = getPageTabScrollOrigin, ready = true, allowSwipe = true, ignoreSelector,
}: {
  selection?: readonly [T, (tab: T) => void];
  scrollKey?: string;
  getScrollOrigin?: (group: HTMLElement) => number;
  ready?: boolean;
  allowSwipe?: boolean;
  ignoreSelector?: string;
}) {
  const localSelection = useState(tabs[0]);
  const [tab, setTab] = selection ?? localSelection;
  const [tapTarget, setTapTarget] = useState<T | null>(null);
  const [preview, setPreview] = useState<T[]>([]);
  const originTab = tabs.includes(tab) ? tab : tabs[0];
  const selectedTab = tapTarget && tabs.includes(tapTarget) ? tapTarget : originTab;
  const root = useRef<HTMLDivElement>(null);
  useReleasePageTabScroll(root);
  const scrollPositions = useRef(new Map<T, { offset: number; afterPanel: number }>());
  const lastScrollKey = useRef(scrollKey);
  const pendingScroll = useRef<number | null>(null);
  const select = useRef<(name: T, immediate?: boolean) => void>(() => {});
  const swipeMotion = useRef<TabSwipeMotion>(null);
  useLayoutEffect(() => {
    const main = root.current;
    if (!main || !ready || tabs.length < 2) return;
    const viewport = main.querySelector<HTMLElement>("[data-tab-panels]")!;
    const panels = Array.from(viewport.children) as HTMLElement[];
    const strip = main.querySelector<HTMLElement>(".hhwx-page-tabs")!;
    const buttons = Array.from(strip.querySelectorAll<HTMLButtonElement>('[role="tab"]'));
    const indicator = main.querySelector<HTMLElement>("[data-tab-indicator]")!;
    const index = tabs.indexOf(originTab);
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    const scrollOrigin = () => getScrollOrigin(main);
    if (lastScrollKey.current !== scrollKey) {
      lastScrollKey.current = scrollKey;
      scrollPositions.current.clear();
      pendingScroll.current = getPageTabScrollTarget(scrollOrigin(), window.scrollY);
    }
    if (pendingScroll.current !== null) {
      window.scrollTo({ top: pendingScroll.current, behavior: "instant" });
      pendingScroll.current = null;
    }
    let dragScroll: number | null = null;

    const allPages = tabs.map((_, i) => i);
    let pages = allPages;
    let position = index;
    let first = index;
    let last = index;
    let animations: Animation[] = [];
    let unlock: (() => void) | undefined;
    const measureTabs = () => buttons.map(measureSectionTab);
    let bounds = measureTabs();
    const underline = (at: number) => {
      const a = bounds[pages[Math.floor(at)]], b = bounds[pages[Math.ceil(at)]];
      return sectionIndicatorTransform(bounds[0], a, b, at - Math.floor(at));
    };
    const panelTransform = (slot: number, at: number) => `translateX(${(slot - at) * 100}%)`;
    const paint = (at: number) => {
      position = at;
      pages.forEach((page, slot) => { panels[page].style.transform = panelTransform(slot, at); });
      indicator.style.transform = underline(at);
    };
    const stop = () => { animations.forEach(animation => animation.cancel()); animations = []; };
    const reset = () => {
      stop();
      delete viewport.dataset.sliding;
      delete panels[index].dataset.slideOrigin;
      viewport.style.removeProperty("--tab-slide-height");
      dragScroll = null;
      panels.forEach(panel => { panel.style.transform = ""; panel.style.top = ""; panel.style.translate = ""; });
      pages = allPages;
      first = last = position = index;
    };
    const resize = new ResizeObserver(() => {
      bounds = measureTabs();
      if (!animations.length) indicator.style.transform = underline(position);
    });
    buttons.forEach(button => resize.observe(button));
    indicator.style.transform = underline(index);

    const begin = () => {
      if (!viewport.hasAttribute("data-sliding")) {
        const scroll = window.scrollY;
        dragScroll = scroll;
        const bounds = viewport.getBoundingClientRect();
        // A short last panel can preview into the space already reserved for the shared heading.
        // When controls follow the panels, keep them in their normal document position.
        const available = viewport.nextElementSibling ? bounds.height : main.getBoundingClientRect().bottom - bounds.top;
        const height = Math.max(bounds.height, Math.min(available, window.innerHeight - bounds.top));
        viewport.style.setProperty("--tab-slide-height", `${height}px`);
        unlock = lockTabControls(main);
        const origin = scrollOrigin();
        const start = getPageTabScrollTarget(origin, scroll);
        const viewportTop = bounds.top + scroll;
        panels.forEach((panel, i) => {
          if (i === index) return;
          const saved = scrollPositions.current.get(tabs[i]);
          const target = getPageTabScrollTarget(origin, scroll, saved?.offset);
          panel.style.top = `${scroll - target}px`;
          if (saved && target > start) {
            // The page end is the panel's live height (100%) plus its surrounding content.
            // Shift down only as far as needed to fill a taller viewport, keeping the tabs pinned.
            const surroundingHeight = viewportTop + saved.afterPanel - target;
            panel.style.translate = `0 clamp(0px, calc(100dvh - 100% - ${surroundingHeight}px), ${target - start}px)`;
          }
        });
        viewport.dataset.sliding = "true";
        panels[index].dataset.slideOrigin = "";
        paint(pages.indexOf(index));
      }
      return position;
    };
    const expose = (at: number) => {
      if (at >= first && at <= last) return;
      first = Math.min(first, Math.floor(at));
      last = Math.max(last, Math.ceil(at));
      setPreview(pages.slice(first, last + 1).map(page => tabs[page]));
    };
    const commit = (next: number) => {
      if (next !== index) {
        const origin = scrollOrigin();
        const viewportTop = viewport.getBoundingClientRect().top + window.scrollY;
        scrollPositions.current.set(originTab, {
          offset: Math.max(0, (dragScroll ?? window.scrollY) - origin),
          afterPanel: document.documentElement.scrollHeight - viewportTop - panels[index].getBoundingClientRect().height,
        });
        pendingScroll.current = getPageTabScrollTarget(origin, dragScroll ?? window.scrollY, scrollPositions.current.get(tabs[next])?.offset);
        reservePageTabScroll(main, origin, pendingScroll.current);
        if (panels[index].contains(document.activeElement)) buttons[next].focus({ preventScroll: true });
      }
      // Exchange the in-flow panel before releasing the animation's final frame.
      const release = unlock;
      unlock = undefined;
      flushSync(() => {
        if (next !== index) setTab(tabs[next]);
        setTapTarget(null);
        setPreview([]);
      });
      if (next === index) { reset(); indicator.style.transform = underline(index); }
      release?.();
    };
    const settle = (slot: number) => {
      const next = pages[slot];
      if (next === index && !viewport.hasAttribute("data-sliding")) return;
      if (reduced.matches) { commit(next); return; }
      begin();
      const distance = Math.abs(slot - position);
      if (distance < .002) { commit(next); return; }
      expose(slot);
      const timing: KeyframeAnimationOptions = { ...getTabSlideTiming(distance), fill: "forwards" };
      animations = pages.map((page, i) => panels[page].animate([
        { transform: panelTransform(i, position) }, { transform: panelTransform(i, slot) },
      ], timing));
      // Cross each label at its own position, including when localized labels differ in width.
      const stops = [position];
      const step = Math.sign(slot - position);
      for (let i = step > 0 ? Math.floor(position) + 1 : Math.ceil(position) - 1; i !== slot; i += step) stops.push(i);
      stops.push(slot);
      animations.push(indicator.animate(stops.map(at => ({
        transform: underline(at), offset: Math.abs(at - position) / distance,
      })), timing));
      const slide = animations[0];
      void slide.finished.then(() => { if (animations[0] === slide) commit(next); }, () => {});
    };
    select.current = (name, immediate) => {
      const next = tabs.indexOf(name);
      if (next < 0 || next === index || main.hasAttribute("data-tab-switching")) return;
      setTapTarget(name);
      if (immediate || reduced.matches) { commit(next); return; }
      if (Math.abs(next - index) > 1) {
        // A direct tap only needs two neighboring visual slots, regardless of label distance.
        pages = [Math.min(index, next), Math.max(index, next)];
        first = last = position = pages.indexOf(index);
      }
      settle(pages.indexOf(next));
    };
    swipeMotion.current = {
      index,
      onProgress: at => {
        if (reduced.matches) return;
        begin();
        const slot = Math.min(at, pages.length - 1);
        expose(slot);
        paint(slot);
      },
      onEnd: slot => settle(Math.min(slot, pages.length - 1)),
    };
    return () => {
      resize.disconnect();
      reset();
      indicator.style.transform = "";
      if (unlock) {
        unlock();
        setPreview([]);
        setTapTarget(null);
      }
    };
  }, [tabs, originTab, ready, scrollKey, getScrollOrigin, setTab]);
  useLayoutEffect(() => {
    const main = root.current;
    if (!main || !ready || !allowSwipe || tabs.length < 2) return;
    return bindTabSwipe(main.closest<HTMLElement>("[data-tab-swipe-surface], main") ?? main, tabs.length, {
      viewport: main.querySelector<HTMLElement>("[data-tab-panels]")!,
      isLocked: () => main.hasAttribute("data-tab-switching"),
      ignore: (target, bar) => Boolean(ignoreSelector && target.closest(ignoreSelector)) || ignoreSwipe(target, bar),
      motion: () => swipeMotion.current!,
    });
  }, [tabs, ready, allowSwipe, ignoreSelector, scrollKey]);
  return { root, selectedTab, settledTab: originTab, isVisible: (name: T) => name === originTab || preview.includes(name),
    selectTab: (name: T, immediate?: boolean) => select.current(name, immediate) };
}
