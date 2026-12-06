import assert from "node:assert/strict";
import test from "node:test";
import { generateYTicks } from "../src/app/[locale]/bandori/events/_tracker/useChartData.ts";
import { buildNonWorkingDayBands } from "../src/app/[locale]/bandori/events/_tracker/tracker-model.ts";

test("CN rest-day bands use Shanghai midnight in every viewer timezone and clip to the chart", () => {
  const initialTimezone = process.env.TZ;
  const saturday = Date.parse("2026-12-05T00:00:00+08:00");
  const sunday = Date.parse("2026-12-06T00:00:00+08:00");
  const monday = Date.parse("2026-12-07T00:00:00+08:00");
  const end = monday + 3_600_000;
  const holidays = { makeupWorkDays: new Set(["2026-12-06"]), restDays: new Set(["2026-12-07"]) };
  try {
    for (const zone of ["Asia/Shanghai", "UTC", "America/Los_Angeles"]) {
      process.env.TZ = zone;
      const bands = buildNonWorkingDayBands(saturday - 3_600_000, end, holidays);
      assert.deepEqual(bands, [
        { key: "2026-12-05", start: saturday, end: sunday },
        { key: "2026-12-07", start: monday, end },
      ], zone);
      assert.deepEqual(buildNonWorkingDayBands(saturday + 1, sunday, null), [
        { key: "2026-12-05", start: saturday + 1, end: sunday },
      ]);
      assert.deepEqual(buildNonWorkingDayBands(saturday + 1, saturday + 1, null), []);
    }
  } finally {
    if (initialTimezone === undefined) delete process.env.TZ;
    else process.env.TZ = initialTimezone;
  }
});

test("empty tracker data has a finite nonzero domain and grid ticks without adding score records", () => {
  const points = [];
  const { domain, ticks } = generateYTicks(points);
  assert.equal(domain[0], 0);
  assert.ok(Number.isFinite(domain[1]) && domain[1] > 0);
  assert.ok(ticks.length >= 3);
  assert.equal(ticks[0], domain[0]);
  assert.equal(ticks.at(-1), domain[1]);
  assert.ok(ticks.every((value, index) => Number.isFinite(value) && (index === 0 || value > ticks[index - 1])));
  assert.deepEqual(points, []);
});

test("score-based domains still cover actual, projected and comparison scores", () => {
  for (const point of [
    { ep: 2_000_000 },
    { ep: 0, instantEp: 2_000_000 },
    { ep: 0, dayEp: 2_000_000 },
    { ep: 0, bestdoriPredictionEp: 2_000_000 },
    { ep: 0, comparisonPoints: { compare_1_ep: { ep: 2_000_000 } } },
  ]) {
    const { domain, ticks } = generateYTicks([{ time: 1, ...point }]);
    assert.equal(domain[0], 0);
    assert.ok(domain[1] >= 2_000_000);
    assert.equal(ticks.at(-1), domain[1]);
  }
});
