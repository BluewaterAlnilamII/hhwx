export const SELECTION_SLIDE_EASING = "cubic-bezier(.32,.24,.32,1)";

export function getTabSlideTiming(remainingPages: number) {
  return { duration: Math.round(150 + 190 * Math.sqrt(remainingPages)), easing: SELECTION_SLIDE_EASING };
}

// Keep the outer gesture surface available to the finger that already owns the drag.
export function lockTabControls(root: HTMLElement) {
  const controls = Array.from(root.children).filter((el): el is HTMLElement => el instanceof HTMLElement && !el.inert);
  const focused = document.activeElement instanceof HTMLElement && root.contains(document.activeElement) ? document.activeElement : null;
  const selectedTab = () => root.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]');
  const previousTab = selectedTab();
  // Ignore a new contact for its entire lifetime, even if it lifts after the slide ends.
  const ignoreTouch = (event: TouchEvent) => {
    if (event.touches.length === 1 && event.cancelable) event.preventDefault();
  };
  root.addEventListener("touchstart", ignoreTouch, { passive: false });
  root.dataset.tabSwitching = "";
  controls.forEach(el => { el.inert = true; });
  return () => {
    root.removeEventListener("touchstart", ignoreTouch);
    delete root.dataset.tabSwitching;
    controls.forEach(el => { el.inert = false; });
    if (focused && document.activeElement === document.body && root.isConnected) {
      const tab = selectedTab();
      const target = previousTab === tab && root.contains(focused) && !focused.closest('[inert], [hidden]') ? focused : tab;
      target?.focus({ preventScroll: true });
    }
  };
}

export type TabSwipeMotion = {
  index: number;
  onProgress: (position: number) => void;
  onEnd: (index: number) => void;
};

const SWIPE_SLOP_PX = 8;
const FLICK_WINDOW_MS = 80;
const FLICK_DISTANCE_PX = 48;

function flickDirection(startX: number, recent: PointerEvent[], release: PointerEvent) {
  const travel = release.clientX - startX;
  if (Math.abs(travel) < FLICK_DISTANCE_PX) return 0;
  const direction = Math.sign(travel);
  const since = release.timeStamp - FLICK_WINDOW_MS;
  let later = release;
  let furthest = 0;
  for (let i = recent.length - 1; i >= 0 && later.timeStamp > since; i--) {
    const sample = recent[i];
    // Measure to the edge of the time window even when it falls between two moves.
    const fraction = sample.timeStamp < since ? (later.timeStamp - since) / (later.timeStamp - sample.timeStamp) : 1;
    const x = later.clientX + (sample.clientX - later.clientX) * fraction;
    const distance = (release.clientX - x) * direction;
    if (furthest - distance >= SWIPE_SLOP_PX) break;
    if (distance >= FLICK_DISTANCE_PX) return direction;
    furthest = Math.max(furthest, distance);
    later = sample;
  }
  return 0;
}

export function bindTabSwipe(bar: HTMLElement, count: number, { viewport = bar, isLocked, ignore, motion }: {
  viewport?: HTMLElement;
  isLocked: () => boolean;
  ignore: (target: Element, root: HTMLElement, event: PointerEvent) => boolean;
  motion: () => TabSwipeMotion;
}) {
  let pointer: { start: PointerEvent; recent: PointerEvent[]; dragX: number; origin: number | null } | null = null;
  let width = 0;
  let suppressClick = false;
  const hasNeighbor = (dx: number) => dx < 0 ? motion().index < count - 1 : motion().index > 0;
  const positionAt = (origin: number, dx: number) => {
    const delta = Math.max(-1, Math.min(1, dx / width));
    return Math.max(0, Math.min(count - 1, origin - delta));
  };
  const clear = () => {
    const id = pointer?.start.pointerId;
    pointer = null;
    if (id !== undefined && bar.hasPointerCapture(id)) bar.releasePointerCapture(id);
  };
  const cancel = () => {
    const gesture = pointer;
    clear();
    if (gesture && gesture.origin !== null) motion().onEnd(Math.round(gesture.origin));
  };
  const lostCapture = (event: PointerEvent) => {
    // Taking capture from the touched child also bubbles its lost-capture event here.
    if (event.target === bar) cancel();
  };
  const down = (event: PointerEvent) => {
    if (!event.isPrimary) { cancel(); suppressClick = true; return; }
    suppressClick = false;
    if (isLocked()) return;
    const view = bar.ownerDocument.defaultView;
    if (event.pointerType === "mouse" || !view?.matchMedia("(max-width: 1279px)").matches
      || event.clientX < 20 || event.clientX > view.innerWidth - 20
      || (view.visualViewport?.scale ?? 1) > 1) return;
    if (typeof Element !== "undefined" && event.target instanceof Element && ignore(event.target, bar, event)) return;
    pointer = { start: event, recent: [event], dragX: event.clientX, origin: null };
  };
  const move = (event: PointerEvent) => {
    if (!pointer || pointer.start.pointerId !== event.pointerId) return;
    const x = event.clientX - pointer.start.clientX;
    const y = event.clientY - pointer.start.clientY;
    if (pointer.origin === null) {
      if (isLocked()) { clear(); return; }
      if (Math.max(Math.abs(x), Math.abs(y)) < SWIPE_SLOP_PX) return;
      if (Math.abs(x) <= Math.abs(y) * 1.2) { clear(); return; }
      suppressClick = true;
      if (!hasNeighbor(x)) { clear(); return; }
      bar.setPointerCapture(event.pointerId);
      width = viewport.getBoundingClientRect().width;
      pointer.origin = motion().index;
      // Start where horizontal intent was confirmed, including when the browser batched the first moves.
      pointer.dragX = event.clientX;
    }
    while (pointer.recent.length > 1 && event.timeStamp - pointer.recent[1].timeStamp >= FLICK_WINDOW_MS) pointer.recent.shift();
    pointer.recent.push(event);
    motion().onProgress(positionAt(pointer.origin, event.clientX - pointer.dragX));
  };
  const end = (event: PointerEvent) => {
    if (!pointer || pointer.start.pointerId !== event.pointerId) return;
    const { origin, dragX, start, recent } = pointer;
    clear();
    if (origin === null) return;
    let next = origin;
    if (event.type === "pointerup") {
      const position = positionAt(origin, event.clientX - dragX);
      if (Math.abs(position - origin) > 0.5) next = Math.round(position);
      else next = Math.max(0, Math.min(count - 1, origin - flickDirection(start.clientX, recent, event)));
    }
    motion().onEnd(next);
  };
  const click = (event: MouseEvent) => {
    if (suppressClick && event.detail > 0) { event.preventDefault(); event.stopPropagation(); }
    suppressClick = false;
  };
  // Cancel only a claimed horizontal gesture; descendants retain native scrolling and pinch zoom.
  const touchMove = (event: TouchEvent) => {
    if (!pointer || event.touches.length !== 1) return;
    const dx = event.touches[0].clientX - pointer.start.clientX;
    const x = Math.abs(dx);
    const y = Math.abs(event.touches[0].clientY - pointer.start.clientY);
    if (event.cancelable && (pointer.origin !== null || (x >= SWIPE_SLOP_PX && x > y * 1.2 && hasNeighbor(dx)))) event.preventDefault();
  };
  bar.addEventListener("pointerdown", down);
  bar.addEventListener("pointermove", move);
  bar.addEventListener("pointerup", end);
  bar.addEventListener("pointercancel", end);
  bar.addEventListener("lostpointercapture", lostCapture);
  bar.addEventListener("click", click, true);
  bar.addEventListener("touchmove", touchMove, { passive: false });
  return () => {
    clear();
    bar.removeEventListener("pointerdown", down);
    bar.removeEventListener("pointermove", move);
    bar.removeEventListener("pointerup", end);
    bar.removeEventListener("pointercancel", end);
    bar.removeEventListener("lostpointercapture", lostCapture);
    bar.removeEventListener("click", click, true);
    bar.removeEventListener("touchmove", touchMove);
  };
}
