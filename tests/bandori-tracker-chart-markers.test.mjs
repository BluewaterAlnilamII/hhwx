import assert from "node:assert/strict";
import test from "node:test";
import { buildChartSampleSeries, selectChartSampleMarkers } from "../src/app/[locale]/bandori/events/_tracker/TrackerActiveMarkerOverlay.tsx";

const points = Array.from({ length: 10001 }, (_, x) => Object.freeze({ key: String(x), x, y: x, color: "blue", radius: 3 }));
const select = (samples, start, end, width) => selectChartSampleMarkers(buildChartSampleSeries(samples), start, end, width);

test("dense dots stay bounded while the true latest sample remains visible", () => {
  assert.deepEqual(select(points, 0, 10000, 300), [points.at(-1)]);
  assert.deepEqual(select(points, 1000, 2000, 300), []);
  assert.deepEqual(select(points, 0, 10000, 0), []);
});

test("zoom reveals real samples without mutating or thinning source data", () => {
  const visible = select(points, 9980, 10000, 300);
  assert.deepEqual(visible, points.slice(-21));
  assert.equal(points.length, 10001);
  assert.ok(visible.every(point => point === points[point.x]));
});

test("dots appear at eight-pixel spacing while tighter clusters stay hidden", () => {
  const samples = points.slice(0, 51);
  assert.deepEqual(select(samples, 0, 50, 400), samples);
  assert.deepEqual(select(samples, 0, 50, 350), [samples.at(-1)]);
});

test("irregular dense clusters do not masquerade as sparse measurements", () => {
  const sparse = [0, 1, 2, 50, 100].map(x => points[x]);
  assert.deepEqual(select(sparse, 0, 100, 300), [points[50], points[100]]);
});

const minute = 60_000;
const hour = 60 * minute;
const start = Date.UTC(2026, 0, 1, 12);
const samplesAt = (...offsets) => offsets.map(offset => ({ ...points[0], key: String(offset), x: start + offset }));

test("only the closest sample per :15/:45 slot survives a crowd, until zoom separates the dots", () => {
  const samples = samplesAt(14 * minute, 15 * minute + 12_000, 16 * minute, 45 * minute - 4_000, 46 * minute, 55 * minute);
  const series = buildChartSampleSeries(samples);
  assert.deepEqual(selectChartSampleMarkers(series, start, start + hour, 360), [samples[1], samples[3], samples[5]]);
  assert.deepEqual(selectChartSampleMarkers(series, start, start + hour / 2, 360), samples.slice(0, 3));
  assert.deepEqual(selectChartSampleMarkers(series, samples[2].x, samples[4].x, 120), [samples[3]]);
});

test("the true latest sample wins even when it crowds a slot winner", () => {
  const samples = samplesAt(15 * minute, 45 * minute, 45 * minute + 30_000);
  assert.deepEqual(select(samples, start, start + hour, 360), [samples[0], samples[2]]);
  assert.deepEqual(select(samples, start, samples[1].x, 360), samples.slice(0, 2));
});

test("equidistant slot candidates hide together and both outrank ordinary samples once they fit", () => {
  const samples = samplesAt(15 * minute - 15_000, 15 * minute - 10_000, 15 * minute + 10_000, 15 * minute + 15_000, hour);
  assert.deepEqual(select(samples, start, start + hour, 360), [samples[4]]);
  assert.deepEqual(select(samples, start, start + hour, 1440), [samples[1], samples[2], samples[4]]);
});

test("slot matching includes either five-minute boundary and uses original time on shifted curves", () => {
  const samples = samplesAt(10 * minute - 1, 10 * minute, 50 * minute, 50 * minute + 1, hour);
  const shift = 15 * minute;
  const shifted = samples.map(point => ({ ...point, originalTime: point.x, x: point.x + shift }));
  assert.deepEqual(select(shifted, start + shift, start + shift + hour, 360), [shifted[1], shifted[2], shifted[4]]);
  const outside = samplesAt(10 * minute - 2, 10 * minute - 1, 50 * minute + 1, 50 * minute + 2, hour);
  assert.deepEqual(select(outside, start, start + hour, 360), [outside[4]]);
});

test("a chain of crowded primary slots leaves only the latest point", () => {
  const samples = samplesAt(15 * minute, 45 * minute, 75 * minute, 105 * minute, 106 * minute);
  assert.deepEqual(select(samples, start, start + 2 * hour, 24), [samples[4]]);
});

test("two primary dots separated by an ordinary sample both hide while an isolated primary survives", () => {
  const samples = samplesAt(15 * minute, 30 * minute, 45 * minute, 105 * minute, 106 * minute, 3 * hour);
  assert.deepEqual(select(samples, start, start + 3 * hour, 36), [samples[3], samples[5]]);
  assert.deepEqual(select(samples, start, start + 3 * hour, 48), [samples[0], samples[2], samples[3], samples[5]]);
});
