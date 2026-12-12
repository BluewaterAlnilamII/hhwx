"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode, type RefObject } from "react";
import { observeWindowOffset, useVirtualizer, useWindowVirtualizer } from "@tanstack/react-virtual";
import type { CardPickerBrowse } from "@/hooks/useCardPickerBrowse";
import { useListReadingPosition } from "@/hooks/useListReadingPosition";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";

type VirtualizedBandoriCardGridProps<T> = {
  items: readonly T[];
  getKey: (item: T) => string | number;
  renderItem: (item: T, index: number) => ReactNode;
  mobileItemSize?: number;
  desktopItemSize?: number;
  gap?: number;
  visibleLimit?: number;
  position?: CardPickerBrowse["position"];
  readingScope?: string;
  scrollElementRef?: RefObject<HTMLElement | null>;
  className?: string;
  overscan?: number;
  layoutKey?: string | number | boolean;
};

const DEFAULT_MOBILE_ITEM_SIZE = 56;
const DEFAULT_DESKTOP_ITEM_SIZE = 76;
const DEFAULT_GAP = 6;
const DEFAULT_OVERSCAN = 5;
const TAILWIND_SM_MEDIA_QUERY = "(min-width: 640px)";

export const compactMobileCardGridStyle = {
  gridTemplateColumns: `repeat(auto-fill, ${DEFAULT_MOBILE_ITEM_SIZE}px)`,
  columnGap: DEFAULT_GAP,
};

export function BandoriCardGridActions({ remainingCount, batchSize, onShowMore, onShowAll, className }: {
  remainingCount: number;
  batchSize: number;
  onShowMore: () => void;
  onShowAll: () => void;
  className?: string;
}) {
  const t = useTranslations("bandori.gameProfiles.cards.actions");
  if (remainingCount <= 0) return null;
  const buttonClass = "hhwx-button hhwx-control inline-flex h-10 items-center justify-center rounded-xl border px-4 text-sm font-bold";
  return (
    <div className={cn("flex flex-wrap justify-center gap-2", className)}>
      <button type="button" className={buttonClass} onClick={onShowMore}>{t("showMore", { count: Math.min(batchSize, remainingCount) })}</button>
      <button type="button" className={buttonClass} onClick={onShowAll}>{t("showAll")}</button>
    </div>
  );
}

const PICKER_PAGE_SIZE = 60;

export function CardPickerGrid<T>({ browse, filterKey, ...grid }: Omit<VirtualizedBandoriCardGridProps<T>, "visibleLimit" | "position"> & {
  browse: CardPickerBrowse;
  filterKey: string;
}) {
  const page = browse.view.page;
  const total = grid.items.length;
  const batch = page?.filterKey === filterKey ? page.limit : PICKER_PAGE_SIZE;
  const limit = batch === "all" ? total : batch;
  const show = (count: number | "all") => browse.update({ page: { filterKey, limit: count } });
  return <>
    <VirtualizedBandoriCardGrid {...grid} visibleLimit={limit} position={browse.position} />
    <BandoriCardGridActions className="mt-4" remainingCount={total - limit} batchSize={PICKER_PAGE_SIZE}
      onShowMore={() => show(limit + PICKER_PAGE_SIZE)}
      onShowAll={() => show("all")} />
  </>;
}

function subscribeToDesktopBreakpoint(listener: () => void) {
  const query = window.matchMedia(TAILWIND_SM_MEDIA_QUERY);
  query.addEventListener("change", listener);
  return () => query.removeEventListener("change", listener);
}

function useDesktopBreakpoint() {
  return useSyncExternalStore(subscribeToDesktopBreakpoint,
    () => window.matchMedia(TAILWIND_SM_MEDIA_QUERY).matches, () => false);
}

function useElementWidth() {
  const elementRef = useRef<HTMLDivElement | null>(null);
  const [width, setWidth] = useState(0);

  useEffect(() => {
    const element = elementRef.current;
    if (!element) {
      return;
    }

    const updateWidth = () => setWidth(element.clientWidth);
    updateWidth();

    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", updateWidth);
      return () => window.removeEventListener("resize", updateWidth);
    }

    const observer = new ResizeObserver(updateWidth);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return { elementRef, width };
}

function getScrollMargin(
  rootElement: HTMLDivElement,
  scrollElement: HTMLElement | null | undefined,
): number {
  if (scrollElement) {
    const rootRect = rootElement.getBoundingClientRect();
    const scrollRect = scrollElement.getBoundingClientRect();
    return rootRect.top - scrollRect.top + scrollElement.scrollTop;
  }

  if (typeof window === "undefined") {
    return 0;
  }

  return rootElement.getBoundingClientRect().top + window.scrollY;
}

function useVirtualizerScrollMargin(
  rootRef: RefObject<HTMLDivElement | null>,
  updateKey: string,
  scrollElementRef?: RefObject<HTMLElement | null>,
) {
  const [scrollMargin, setScrollMargin] = useState(0);
  const updateScrollMargin = useCallback(() => {
    const element = rootRef.current;
    if (!element) {
      return;
    }

    const nextScrollMargin = getScrollMargin(element, scrollElementRef?.current ?? null);
    setScrollMargin((current) => (
      Math.abs(current - nextScrollMargin) > 0.5 ? nextScrollMargin : current
    ));
  }, [rootRef, scrollElementRef]);

  useLayoutEffect(() => {
    updateScrollMargin();
  }, [updateKey, updateScrollMargin]);

  useEffect(() => {
    updateScrollMargin();
    window.addEventListener("resize", updateScrollMargin);

    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined") {
      observer = new ResizeObserver(updateScrollMargin);
      const rootElement = rootRef.current;
      const scrollElement = scrollElementRef?.current ?? null;
      if (rootElement) {
        observer.observe(rootElement);
      }
      if (scrollElement) {
        observer.observe(scrollElement);
      }
    }

    return () => {
      window.removeEventListener("resize", updateScrollMargin);
      observer?.disconnect();
    };
  }, [rootRef, scrollElementRef, updateKey, updateScrollMargin]);

  return scrollMargin;
}

function calculateColumnCount(containerWidth: number, itemSize: number, gap: number): number {
  if (containerWidth <= 0) {
    return 1;
  }

  return Math.max(1, Math.floor((containerWidth + gap) / (itemSize + gap)));
}

function getVisibleItems<T>(items: readonly T[], visibleLimit: number | undefined): readonly T[] {
  if (visibleLimit === undefined) {
    return items;
  }

  return items.slice(0, Math.max(0, Math.min(items.length, visibleLimit)));
}

function VirtualRows<T>({
  items,
  columns,
  itemSize,
  gap,
  rowVirtualItems,
  getKey,
  renderItem,
  translateOffset = 0,
}: {
  items: readonly T[];
  columns: number;
  itemSize: number;
  gap: number;
  rowVirtualItems: Array<{ index: number; key: string | number | bigint; start: number }>;
  getKey: (item: T) => string | number;
  renderItem: (item: T, index: number) => ReactNode;
  translateOffset?: number;
}) {
  return (
    <>
      {rowVirtualItems.map((virtualRow) => {
        const startIndex = virtualRow.index * columns;
        const rowItems = items.slice(startIndex, startIndex + columns);
        return (
          <div
            key={String(virtualRow.key)}
            className="hhwx-card-grid-row absolute left-0 top-0 grid w-full justify-center overflow-visible"
            style={{
              gap,
              gridTemplateColumns: `repeat(${columns}, ${itemSize}px)`,
              transform: `translateY(${virtualRow.start - translateOffset}px)`,
            }}
          >
            {rowItems.map((item, rowItemIndex) => {
              const itemIndex = startIndex + rowItemIndex;
              return (
                <div key={getKey(item)} data-reading-row={getKey(item)} data-reading-index={itemIndex} className="overflow-visible" style={{ height: itemSize, width: itemSize }}>
                  {renderItem(item, itemIndex)}
                </div>
              );
            })}
          </div>
        );
      })}
    </>
  );
}

function WindowVirtualizedBandoriCardGrid<T>({
  items,
  getKey,
  renderItem,
  mobileItemSize = DEFAULT_MOBILE_ITEM_SIZE,
  desktopItemSize = DEFAULT_DESKTOP_ITEM_SIZE,
  gap = DEFAULT_GAP,
  visibleLimit,
  readingScope,
  className,
  overscan = DEFAULT_OVERSCAN,
  layoutKey = "",
}: VirtualizedBandoriCardGridProps<T>) {
  const isDesktop = useDesktopBreakpoint();
  const itemSize = isDesktop ? desktopItemSize : mobileItemSize;
  const rowHeight = itemSize + gap;
  const { elementRef, width } = useElementWidth();
  const columns = calculateColumnCount(width, itemSize, gap);
  const visibleItems = useMemo(() => getVisibleItems(items, visibleLimit), [items, visibleLimit]);
  const rowCount = Math.ceil(visibleItems.length / columns);
  const scrollMargin = useVirtualizerScrollMargin(elementRef, `${width}:${rowCount}:${itemSize}:${gap}:${layoutKey}`);
  useListReadingPosition(elementRef, readingScope, width > 0, (id, fallbackIndex) => {
    const index = visibleItems.findIndex(item => String(getKey(item)) === id);
    if (!elementRef.current || !visibleItems.length) return undefined;
    const target = index >= 0 ? index : Math.min(fallbackIndex, visibleItems.length - 1);
    return elementRef.current.getBoundingClientRect().top + window.scrollY + Math.floor(target / columns) * rowHeight;
  });
  const rowVirtualizer = useWindowVirtualizer<HTMLDivElement>({
    count: rowCount,
    observeElementOffset: (instance, onChange) => {
      // On tab reveal the shared window may have scrolled while this grid was suspended.
      onChange(window.scrollY, false);
      return observeWindowOffset(instance, onChange);
    },
    estimateSize: () => rowHeight,
    overscan,
    scrollMargin,
    getItemKey: (index) => `row-${index}`,
  });

  return (
    <div ref={elementRef} data-bandori-virtual-grid className={cn("relative w-full overflow-visible", className)}>
      <div className="relative overflow-visible" style={{ height: rowVirtualizer.getTotalSize() }}>
        <VirtualRows
          items={visibleItems}
          columns={columns}
          itemSize={itemSize}
          gap={gap}
          rowVirtualItems={rowVirtualizer.getVirtualItems()}
          getKey={getKey}
          renderItem={renderItem}
          translateOffset={scrollMargin}
        />
      </div>
    </div>
  );
}

function ElementVirtualizedBandoriCardGrid<T>({
  position,
  items,
  getKey,
  renderItem,
  mobileItemSize = DEFAULT_MOBILE_ITEM_SIZE,
  desktopItemSize = DEFAULT_DESKTOP_ITEM_SIZE,
  gap = DEFAULT_GAP,
  visibleLimit,
  scrollElementRef,
  className,
  overscan = DEFAULT_OVERSCAN,
  layoutKey = "",
}: VirtualizedBandoriCardGridProps<T>) {
  "use no memo";
  // TanStack Virtual exposes a mutable instance; its reads must stay outside compiler memoization.
  const isDesktop = useDesktopBreakpoint();
  const itemSize = isDesktop ? desktopItemSize : mobileItemSize;
  const rowHeight = itemSize + gap;
  const { elementRef, width } = useElementWidth();
  const columns = calculateColumnCount(width, itemSize, gap);
  const visibleItems = useMemo(() => getVisibleItems(items, visibleLimit), [items, visibleLimit]);
  const rowCount = Math.ceil(visibleItems.length / columns);
  const scrollMargin = useVirtualizerScrollMargin(
    elementRef,
    `${width}:${rowCount}:${itemSize}:${gap}:${layoutKey}`,
    scrollElementRef,
  );
  // The component opts out above; keep virtualizer reads live instead of memoizing its mutable API.
  // eslint-disable-next-line react-hooks/incompatible-library
  const rowVirtualizer = useVirtualizer<HTMLElement, HTMLDivElement>({
    count: rowCount,
    getScrollElement: () => scrollElementRef?.current ?? null,
    // Empty results can unmount the grid while its scroll container stays mounted.
    initialOffset: () => scrollElementRef?.current?.scrollTop ?? 0,
    estimateSize: () => rowHeight,
    overscan,
    scrollMargin,
    getItemKey: (index) => `row-${index}`,
  });

  useLayoutEffect(() => {
    const container = scrollElementRef?.current;
    const grid = elementRef.current;
    if (!position || !container || !grid || !width) return;
    // Preserve the first visible card when the number of columns changes between openings.
    const saved = position.current;
    if (saved) {
      container.scrollTop = saved.index === undefined ? saved.top
        : getScrollMargin(grid, container) + Math.floor(saved.index / columns) * rowHeight + (saved.offset ?? 0);
    }
    const remember = () => {
      if (!grid.clientWidth) return;
      const top = container.scrollTop;
      const relative = top - getScrollMargin(grid, container);
      position.current = relative < 0 ? { top }
        : { top, index: Math.floor(relative / rowHeight) * columns, offset: relative % rowHeight };
    };
    container.addEventListener("scroll", remember, { passive: true });
    return () => container.removeEventListener("scroll", remember);
  }, [position, scrollElementRef, elementRef, width, columns, rowHeight]);

  return (
    <div ref={elementRef} data-bandori-virtual-grid className={cn("relative w-full overflow-visible", className)}>
      <div className="relative overflow-visible" style={{ height: rowVirtualizer.getTotalSize() }}>
        <VirtualRows
          items={visibleItems}
          columns={columns}
          itemSize={itemSize}
          gap={gap}
          rowVirtualItems={rowVirtualizer.getVirtualItems()}
          getKey={getKey}
          renderItem={renderItem}
          translateOffset={scrollMargin}
        />
      </div>
    </div>
  );
}

export default function VirtualizedBandoriCardGrid<T>(props: VirtualizedBandoriCardGridProps<T>) {
  if (props.scrollElementRef) {
    return <ElementVirtualizedBandoriCardGrid {...props} />;
  }

  return <WindowVirtualizedBandoriCardGrid {...props} />;
}
