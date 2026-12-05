import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import {
  EVENT_TRACKER_TIERS,
  getEventTrackerTiersForMode,
} from "../src/app/[locale]/bandori/events/_tracker/constants.ts";
import {
  normalizeTrackerRankingForMode,
  TOP10_RANKING_SELECTION,
} from "../src/app/[locale]/bandori/events/_tracker/tracker-tier-preference.ts";
import {
  getComparisonTierOptions,
  getMainTrackerTierOptions,
  isSongRankingDisabledEventType,
  resolveMainTrackerTier,
} from "../src/app/[locale]/bandori/events/_tracker/tracker-model.ts";
import { isSupportedTrackerTier } from "../src/lib/bandori/event-tracker/tiers.ts";

const trackerPageSource = readFileSync(
  new URL("../src/app/[locale]/bandori/events/EventTrackerPage.tsx", import.meta.url),
  "utf8",
);
const modeTierControlsSource = readFileSync(
  new URL("../src/app/[locale]/bandori/events/_tracker/TrackerModeTierControls.tsx", import.meta.url),
  "utf8",
);

test("Event Tracker retires T1/T10 in every mode without changing the compatibility API", () => {
  for (const mode of ["event", "song", "monthly"]) {
    assert.deepEqual(getEventTrackerTiersForMode(mode).slice(0, 3), [20, 30, 40]);
    assert.strictEqual(getEventTrackerTiersForMode(mode), getEventTrackerTiersForMode(mode));
    assert.equal(isSupportedTrackerTier(mode, 1), true);
    assert.equal(isSupportedTrackerTier(mode, 10), true);
  }

  assert.strictEqual(getEventTrackerTiersForMode("event"), EVENT_TRACKER_TIERS);
});

test("all tracker modes accept TOP10 and reject retired UI tiers", () => {
  for (const mode of ["event", "song", "monthly"]) {
    assert.equal(
      normalizeTrackerRankingForMode(mode, TOP10_RANKING_SELECTION),
      TOP10_RANKING_SELECTION,
    );
    assert.equal(normalizeTrackerRankingForMode(mode, "1"), null);
    assert.equal(normalizeTrackerRankingForMode(mode, "10"), null);
    assert.equal(normalizeTrackerRankingForMode(mode, "20"), 20);
  }
});

test("CN T1500 is selectable for backfilled events 310 and 311", () => {
  for (const [eventId, available] of [[309, false], [310, true], [311, true], [312, false], [313, false], [314, true]]) {
    const comparisonConfig = { id: String(eventId), targetType: "event", targetId: eventId, tier: 1500, enabled: true };
    assert.equal(getMainTrackerTierOptions(3, "event", eventId).includes(1500), available);
    assert.equal(getComparisonTierOptions(3, comparisonConfig, EVENT_TRACKER_TIERS).includes(1500), available);
    assert.equal(resolveMainTrackerTier(3, "event", eventId, 1500), available ? 1500 : 1000);
  }

  assert.equal(resolveMainTrackerTier(0, "event", 312, 1500), 1500);
  assert.equal(resolveMainTrackerTier(3, "monthly", 312, 1500), 1500);
});

test("song ranking availability remains event-type driven", () => {
  assert.equal(isSongRankingDisabledEventType("story"), true);
  assert.equal(isSongRankingDisabledEventType("challenge"), false);
  assert.equal(isSongRankingDisabledEventType(null), false);
});

test("mode tabs style the active Radix trigger and position the indicator by the selected mode", () => {
  assert.match(modeTierControlsSource, /data-\[state=active\]:text-/u);
  assert.match(modeTierControlsSource, /className="event-mode-indicator"[^>]*"--mode-index": TRACKING_MODE_OPTIONS\.indexOf\(trackingMode\)/u);
  assert.doesNotMatch(modeTierControlsSource, /modeIndicator|getBoundingClientRect|ResizeObserver|requestAnimationFrame/u);
  assert.doesNotMatch(trackerPageSource, /modeIndicator|modeTabsListRef|modeTriggerRefs|updateModeIndicator/u);
});
