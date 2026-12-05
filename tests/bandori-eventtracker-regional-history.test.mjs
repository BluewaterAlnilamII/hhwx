import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

function readSource(path) {
  return readFileSync(new URL(path, import.meta.url), "utf8");
}

const pageSource = readSource("../src/app/[locale]/bandori/events/EventTrackerPage.tsx");
const trackerModelSource = readSource("../src/app/[locale]/bandori/events/_tracker/tracker-model.ts");
const trackerDataSource = readSource("../src/app/[locale]/bandori/events/_tracker/useTrackerData.ts");
const top10DataSource = readSource("../src/app/[locale]/bandori/events/_tracker/useBandoriTop10Data.ts");
const comparisonDataSource = readSource("../src/app/[locale]/bandori/events/_tracker/useComparisonTrackerData.ts");
const comparisonPreferencesSource = readSource("../src/app/[locale]/bandori/events/_tracker/useComparisonPreferences.ts");

test("all servers request cutoff and TOP10 HTTP history", () => {
  assert.match(pageSource, /const trackerVisible = activeView === "tracker" \|\| previewView === "tracker"/u);
  assert.match(
    pageSource,
    /selectedServer,\s+hasAppliedInitialUrlState && !isTop10Selected,\s+!trackerVisible,/u,
  );
  assert.doesNotMatch(
    pageSource,
    /hasAppliedInitialUrlState && selectedServer === 3 && trackerVisible && !isTop10Selected/u,
  );
  assert.match(trackerDataSource, /tracker-\$\{server\}/u);
  assert.match(trackerDataSource, /tracker\/data\?server=\$\{server\}/u);
  assert.match(trackerDataSource, /enabled: !paused/u);
  assert.match(top10DataSource, /const canReadTopDataHistory = enabled && targetId !== null/u);
  assert.match(top10DataSource, /topdata\?server=\$\{server\}/u);
  assert.match(top10DataSource, /type=\$\{type\}/u);
});

test("regional history never creates tracker latest or Broadcast capabilities", () => {
  assert.match(trackerDataSource, /server !== 3 \|\| trackingMode !== "event"/u);
  assert.match(trackerDataSource, /const canUseTrackerLive = server === 3 && liveTarget !== null/u);
  assert.match(top10DataSource, /const canUseTopDataLive = canReadTopDataHistory && server === 3 && type === "event"/u);
  assert.match(top10DataSource, /useTopDataLiveSubscription\(targetId, canUseTopDataLive\)/u);
  assert.doesNotMatch(top10DataSource, /useTopDataLiveSubscription\(targetId, canReadTopDataHistory\)/u);
});

test("regional schedules, comparison requests, and caches use the selected server", () => {
  assert.doesNotMatch(trackerDataSource, /resolveBandoriEventScheduleWindow/u);
  assert.match(trackerDataSource, /useBandoriEventChoices\(eventCatalog, server\)/u);
  const choicesSource = readSource("../src/app/[locale]/bandori/useBandoriEventChoices.ts");
  assert.match(choicesSource, /resolveBandoriEventServerScheduleWindow\(event, server\)/u);
  assert.match(comparisonDataSource, /getBandoriServerCode\(server\).*config\.targetType/su);
  assert.match(comparisonDataSource, /tracker\/data\?server=\$\{server\}/u);
  assert.match(comparisonDataSource, /liveSnapshot\.server !== getBandoriServerCode\(server\)/u);
  assert.match(comparisonPreferencesSource, /serverSuffix = getBandoriServerCode\(server\)/u);
  assert.match(comparisonPreferencesSource, /CONFIG_STORAGE_KEY\}:\$\{serverSuffix\}/u);
  assert.match(
    comparisonPreferencesSource,
    /configsState\.storageKey === configsKey \? configsState\.value : \[\]/u,
  );
  assert.match(
    comparisonPreferencesSource,
    /alignmentState\.storageKey === alignmentKey/u,
  );
});

test("CN-only presentation rules do not leak to regional servers", () => {
  assert.match(trackerModelSource, /return server === 3\s+&& targetId <= CN_T1500_LEGACY_EVENT_ID_LIMIT/u);
  assert.match(pageSource, /selectedServer === 3\s+\? buildNonWorkingDayBands/u);
  assert.match(pageSource, /selectedServer === 3 && trackingMode === "event".*showBestdoriPrediction,\s+paused: !trackerVisible/u);
});
