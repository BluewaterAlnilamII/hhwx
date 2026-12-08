import assert from "node:assert/strict";
import test from "node:test";
import { getEventTabsCollapseProgress } from "../src/app/[locale]/bandori/events/EventViewTabs.tsx";
import { getPageTabScrollTarget } from "../src/hooks/usePageTabScroll.ts";
import { bindTabSwipe } from "../src/lib/bind-tab-swipe.ts";

function tabs(context, value = "tracker", mobile = true) {
  let timeStamp = 0;
  const listeners = new Map();
  const captures = new Set();
  const changes = [];
  const positions = [];
  const endings = [];
  const bar = {
    ownerDocument: { defaultView: { innerWidth: 390, matchMedia: () => ({ matches: mobile }) } },
    getBoundingClientRect: () => ({ width: 360 }),
    setPointerCapture: id => captures.add(id),
    hasPointerCapture: id => captures.has(id),
    releasePointerCapture: id => captures.delete(id),
    addEventListener: (type, listener) => listeners.set(type, listener),
    removeEventListener: type => listeners.delete(type),
  };
  const motion = {
    index: value === "info" ? 1 : 0,
    onProgress: position => positions.push(position),
    onEnd: index => {
      const view = ["tracker", "info"][index];
      endings.push(view);
      if (view !== value) changes.push(view);
    },
  };
  const cleanup = bindTabSwipe(bar, 2, { isLocked: () => Boolean(bar.locked), ignore: () => false, motion: () => motion });
  context.after(cleanup);
  return { bar, changes, positions, endings, captures, listeners, cleanup,
    emit(type, detail = {}) {
      timeStamp += 100;
      const event = { type, timeStamp, target: bar, pointerId: 1, pointerType: "touch", isPrimary: true, clientX: 200, clientY: 100,
        preventDefault() { this.prevented = true; }, stopPropagation() { this.stopped = true; }, ...detail };
      listeners.get(type)?.(event);
      return event;
    },
  };
}

test("mobile swipe selects the adjacent view once and releases capture", context => {
  const t = tabs(context);
  t.emit("pointerdown", { clientX: 300 });
  t.emit("pointermove", { clientX: 288 });
  t.emit("pointermove", { clientX: 88 });
  assert.equal(t.positions.at(-1), 200 / 360);
  t.emit("pointerup", { clientX: 88 });
  assert.deepEqual(t.changes, ["info"]);
  assert.equal(t.captures.size, 0);
  assert.deepEqual(t.endings, ["info"]);
  assert.equal(t.emit("click", { detail: 1 }).stopped, true);
  assert.equal(t.emit("click", { detail: 1 }).stopped, undefined);
});

test("swiping back selects tracking; swiping past either edge does not wrap", context => {
  for (const [value, start, end, expected] of [["info", 85, 310, ["tracker"]], ["tracker", 85, 310, []], ["info", 300, 85, []]]) {
    const t = tabs(context, value);
    t.emit("pointerdown", { clientX: start });
    t.emit("pointermove", { clientX: start + Math.sign(end - start) * 10 });
    t.emit("pointermove", { clientX: end });
    t.emit("pointerup", { clientX: end });
    assert.deepEqual(t.changes, expected);
    if (!expected.length) {
      assert.deepEqual(t.positions, [], "an outward drag never starts a preview");
      assert.equal(t.emit("click", { detail: 1 }).prevented, true, "dragging over a control does not activate it");
    }
  }
});

test("gestures from the browser's edges leave history navigation available", context => {
  for (const [view, start, end] of [["info", 11, 150], ["tracker", 380, 220]]) {
    const t = tabs(context, view);
    t.emit("pointerdown", { clientX: start });
    t.emit("pointermove", { clientX: end });
    t.emit("pointerup", { clientX: end });
    assert.deepEqual(t.positions, []);
    assert.deepEqual(t.changes, []);
  }
});

test("short drags snap back without selecting a tab or triggering a click", context => {
  const t = tabs(context);
  t.emit("pointerdown"); t.emit("pointermove", { clientX: 170 }); t.emit("pointerup", { clientX: 170 });
  assert.deepEqual(t.changes, []);
  assert.deepEqual(t.endings, ["tracker"]);
  assert.equal(t.emit("click", { detail: 1 }).prevented, true);
});

test("a gesture begun during a transition stays ignored after the panel settles", context => {
  const t = tabs(context);
  t.bar.locked = true;
  t.emit("pointerdown");
  t.bar.locked = false;
  t.emit("pointermove", {clientX: 90}); t.emit("pointerup", {clientX: 90});
  assert.deepEqual(t.positions, []);
  assert.deepEqual(t.endings, []);
  t.emit("pointerdown"); t.emit("pointermove", {clientX: 190}); t.emit("pointerup", {clientX: 5});
  assert.deepEqual(t.changes, ["info"]);
});

test("vertical gestures, ordinary taps, and keyboard clicks retain their own behavior", context => {
  const t = tabs(context);
  t.emit("pointerdown"); t.emit("pointermove", { clientY: 180 }); t.emit("pointerup", { clientX: 80 });
  assert.deepEqual(t.changes, []);
  assert.equal(t.captures.size, 0);
  t.emit("pointerdown"); t.emit("pointerup");
  assert.equal(t.emit("click", { detail: 1 }).prevented, undefined);
  assert.equal(t.emit("click", { detail: 0 }).prevented, undefined);
});

test("a second finger, browser cancellation, or lost capture aborts selection", context => {
  for (const cancellation of ["second", "pointercancel", "lostpointercapture"]) {
    const t = tabs(context);
    t.emit("pointerdown"); t.emit("pointermove", { clientX: 190 }); t.emit("pointermove", { clientX: 5 });
    if (cancellation === "second") t.emit("pointerdown", { pointerId: 2, isPrimary: false });
    else t.emit(cancellation, { clientX: 5 });
    t.emit("pointerup", { clientX: 5 });
    assert.deepEqual(t.changes, []);
    assert.equal(t.captures.size, 0);
    assert.deepEqual(t.endings, ["tracker"]);
  }
});

test("desktop, mouse drags, and gestures without a start cannot switch views", context => {
  for (const [mobile, pointerType] of [[false, "touch"], [true, "mouse"]]) {
    const t = tabs(context, "tracker", mobile);
    t.emit("pointerdown", { pointerType }); t.emit("pointermove", { clientX: 90 }); t.emit("pointerup", { clientX: 90 });
    assert.deepEqual(t.changes, []);
  }
  const t = tabs(context);
  t.emit("pointermove", { clientX: 90 }); t.emit("pointerup", { clientX: 90 });
  assert.deepEqual(t.changes, []);
});

test("tab positions keep the shared heading in place and never restore above sticky tabs", () => {
  assert.equal(getPageTabScrollTarget(300, 900), 300);
  assert.equal(getPageTabScrollTarget(300, 100), 100);
  assert.equal(getPageTabScrollTarget(300, 900, 450), 750);
  assert.equal(getPageTabScrollTarget(350, 100, 450), 100);
  assert.equal(getPageTabScrollTarget(150, 600, -250), 150);
  assert.equal(getPageTabScrollTarget(300, 900, 0), 300);
  assert.equal(getPageTabScrollTarget(300, 0, 450), 0);
  assert.equal(getPageTabScrollTarget(300, 299, 450), 299);
  assert.equal(getPageTabScrollTarget(300, 300, 450), 750);
  assert.equal(getPageTabScrollTarget(300.4, 300, 450), 750.4);
  assert.equal(getPageTabScrollTarget(300.4, 299, 450), 299);
  assert.equal(getPageTabScrollTarget(300.375, 900), 301);
});

test("page zoom leaves horizontal panning to the browser", context => {
  const t = tabs(context);
  t.bar.ownerDocument.defaultView.visualViewport = {scale: 2};
  t.emit("pointerdown");
  assert.equal(t.emit("touchmove", {cancelable: true, touches: [{clientX: 90, clientY: 100}]}).prevented, undefined);
  t.emit("pointermove", {clientX: 90}); t.emit("pointerup", {clientX: 90});
  assert.deepEqual(t.changes, []);
  assert.deepEqual(t.positions, []);
});

test("a fresh mouse click is not suppressed after a cancelled touch gesture", context => {
  const t = tabs(context);
  t.emit("pointerdown"); t.emit("pointermove", {clientX: 170}); t.emit("pointercancel");
  t.emit("pointerdown", {pointerType: "mouse"}); t.emit("pointerup", {pointerType: "mouse"});
  assert.equal(t.emit("click", {detail: 1}).prevented, undefined);
  assert.deepEqual(t.changes, []);
});

test("only horizontal single-touch movement claims native scrolling", context => {
  const t = tabs(context);
  t.emit("pointerdown");
  const move = touches => t.emit("touchmove", {cancelable: true, touches});
  assert.equal(move([{clientX: 100, clientY: 102}]).prevented, true);
  assert.equal(move([{clientX: 199, clientY: 200}]).prevented, undefined);
  assert.equal(move([{clientX: 100, clientY: 100}, {clientX: 200, clientY: 100}]).prevented, undefined);
});

test("taking capture from a touched descendant does not cancel the swipe", context => {
  const t = tabs(context);
  t.emit("pointerdown");
  t.emit("pointermove", {clientX: 190});
  t.emit("lostpointercapture", {target: {}});
  assert.deepEqual(t.endings, []);
  t.emit("pointerup", {clientX: 5});
  assert.deepEqual(t.changes, ["info"]);
});

test("unmount removes handlers and capture without committing a pending gesture", context => {
  const t = tabs(context);
  t.emit("pointerdown"); t.emit("pointermove", { clientX: 90 });
  t.cleanup();
  assert.equal(t.listeners.size, 0);
  assert.equal(t.captures.size, 0);
  assert.deepEqual(t.endings, []);
});

test("drag progress follows movement in both directions without committing before release", context => {
  const t = tabs(context);
  t.emit("pointerdown", { clientX: 314 });
  t.emit("pointermove", { clientX: 310 });
  assert.deepEqual(t.positions, []);
  t.emit("pointermove", { clientX: 290 });
  t.emit("pointermove", { clientX: 288 });
  t.emit("pointermove", { clientX: 74 });
  t.emit("pointermove", { clientX: 245 });
  assert.deepEqual(t.positions, [0, 2 / 360, 0.6, 0.125]);
  assert.deepEqual(t.endings, []);
  t.emit("pointerup", { clientX: 245 });
  assert.deepEqual(t.endings, ["tracker"]);
});

test("slow release chooses the nearest page in either direction, with ties staying on the current page", context => {
  for (const start of ["tracker", "info"]) {
    const direction = start === "tracker" ? -1 : 1;
    const other = start === "tracker" ? "info" : "tracker";
    const anchor = direction < 0 ? 290 : 90;
    for (const distance of [54, 179, 180, 181]) {
      const t = tabs(context, start);
      t.emit("pointerdown", { clientX: anchor - direction * 10 });
      t.emit("pointermove", { clientX: anchor });
      const clientX = anchor + direction * distance;
      t.emit("pointermove", { clientX, clientY: 270 });
      t.emit("pointerup", { clientX, clientY: 270 });
      assert.deepEqual(t.endings, [distance > 180 ? other : start]);
    }
  }
});

test("a quick flick switches one tab in either direction even with one batched move and no preview displacement", context => {
  for (const [from, to, sign] of [["tracker", "info", -1], ["info", "tracker", 1]]) {
    const t = tabs(context, from);
    t.emit("pointerdown", {clientX: 200, timeStamp: 0});
    t.emit("pointermove", {clientX: 200 + sign * 90, timeStamp: 42});
    assert.deepEqual(t.positions, [from === "tracker" ? 0 : 1]);
    t.emit("pointerup", {clientX: 200 + sign * 90, timeStamp: 55});
    assert.deepEqual(t.endings, [to]);
  }
});

test("a short drag switches only when it is still moving briskly in the intended direction at release", context => {
  for (const [moves, endTime, expected] of [
    [[[275, 150], [245, 300], [210, 450]], 460, "tracker"], // slow
    [[[280, 12], [210, 48]], 230, "tracker"], // held
    [[[285, 15], [235, 45], [228, 55], [229, 60]], 64, "info"], // slight lift jitter
    [[[285, 15], [235, 45], [228, 55], [232, 60], [236, 65]], 70, "tracker"], // gradual pullback
    [[[280, 12], [190, 40], [210, 52]], 58, "tracker"], // pulled back
    [[[285, 10], [275, 20]], 24, "tracker"], // tiny flick
    [[[280, 250], [270, 500], [210, 545]], 555, "info"], // slow start, quick finish
  ]) {
    const t = tabs(context);
    t.emit("pointerdown", {clientX: 300, timeStamp: 0});
    for (const [clientX, timeStamp] of moves) t.emit("pointermove", {clientX, timeStamp});
    t.emit("pointerup", {clientX: moves.at(-1)[0], timeStamp: endTime});
    assert.deepEqual(t.endings, [expected], JSON.stringify(moves));
  }
});

test("the same trajectory settles on the same tab at different pointer sampling rates", context => {
  for (const interval of [8, 16, 32]) {
    for (const [distance, expected] of [[88, "info"], [72, "tracker"]]) {
      const t = tabs(context);
      t.emit("pointerdown", {clientX: 300, timeStamp: 0});
      for (let time = interval; time < 132; time += interval) {
        t.emit("pointermove", {clientX: 300 - distance * time / 132, timeStamp: time});
      }
      t.emit("pointermove", {clientX: 300 - distance, timeStamp: 132});
      t.emit("pointerup", {clientX: 300 - distance, timeStamp: 134});
      assert.deepEqual(t.endings, [expected], `${distance}px with ${interval}ms between moves`);
    }
  }
});

test("collapse and expansion stay inside the tab bar's own height change", () => {
  for (const [normalHeight, compactHeight] of [[56, 44], [58, 44], [112, 88], [116, 88]]) {
    const headerBottom = 59;
    const distance = normalHeight - compactHeight;
    const offsets = [-20, 0, distance / 4, distance / 2, distance * 3 / 4, distance, distance + 20];
    const progress = offset => getEventTabsCollapseProgress(headerBottom - offset, headerBottom, normalHeight, compactHeight);
    const expected = [0, 0, 0.25, 0.5, 0.75, 1, 1];
    assert.deepEqual(offsets.map(progress), expected);
    assert.deepEqual(offsets.toReversed().map(progress), expected.toReversed());
    for (const offset of offsets.slice(1, -1)) {
      const height = normalHeight - distance * progress(offset);
      assert.equal(headerBottom + height, headerBottom - offset + normalHeight);
    }
    // A reverse scroll must stay compact until the original bottom reaches the sticky bottom.
    assert.equal(progress(distance + 1), 1);
    assert.equal(getEventTabsCollapseProgress(84 - distance / 2, 84, normalHeight, compactHeight), 0.5);
  }
});
