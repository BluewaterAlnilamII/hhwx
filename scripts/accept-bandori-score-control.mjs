// Run from the HHWX checkout with a local, anonymized score-control fixture pack.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { cpus } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { performance } from "node:perf_hooks";
import { runScoreControlJson } from "../src/lib/bandori/medley-wasm/pkg/bandori_medley.js";
import { parsePerfectRatePercent } from "../src/lib/bandori/medley-foundation/numeric.ts";
import { calculateEventPointBeforeMultiplier } from "../src/lib/bandori/team-builder/core/events.ts";
import { referenceAutoScore } from "../tests/helpers/bandori-auto-score.mjs";

const args = process.argv.slice(2);
const [fixturePath, reportPath] = args.filter(arg => arg !== "--sweep");
const root = resolve(fixturePath ?? "temp/score-control-fixtures/2026-11-27");
const read = path => readFileSync(join(root, path));
const hash = bytes => createHash("sha256").update(bytes).digest("hex");
const pack = JSON.parse(read("manifest.json"));
for (const [path, expected] of Object.entries(pack.sha256)) assert.equal(hash(read(path)), expected, path);
const { cases, contexts } = JSON.parse(read("scenarios.json"));
const { loadInput, witness, groupsOf } = await import(pathToFileURL(join(root, "score-reference.mjs")).href);
const records = [];
const maxMs = 30_000;
const boostMultipliers = [1, 5, 10, 15];

function teamInput(single, reference) {
  return {
    memberInstanceIds: reference.memberCardIds.map(id => single.cards.findIndex(card => card.masterCardId === id)),
    configurationIndex: reference.areaConfigurationIndex,
  };
}

function applyCardFilter(single, allowedIds) {
  const allowed = new Set(allowedIds);
  for (const card of single.cards) card.isExcluded ||= !allowed.has(card.masterCardId);
}

function teamKey(team) {
  return team && JSON.stringify([team.configurationIndex, ...team.memberInstanceIds]);
}

function fixedTeamWitness(ctx, cardIds, area) {
  // The archived reference applies its roster filter to support as well. Once
  // the five main cards are fixed, every other owned card can support them.
  if (ctx.input.missionSupport && ctx.input.cards.some(card => card.isExcluded)) {
    assert.ok(cardIds.every(id => ctx.input.cards.some(card => card.masterCardId === id && !card.isExcluded)));
    const cards = ctx.input.cards.map(card => card.isExcluded ? { ...card, isExcluded: false } : card);
    return witness({ ...ctx, input: { ...ctx.input, cards } }, cardIds, area);
  }
  return witness(ctx, cardIds, area);
}

function verifyRoute(result, request, ctx) {
  let total = request.currentPt;
  let plays = 0, changes = 0, fireUsed = 0;
  let autoUsed = 0;
  let previous = teamKey(request.entryTeam);
  let finish = request.finishOnly;
  const paidTeams = new Map();
  let autoStarted = false, freeAutoStarted = false;
  for (const leg of result.segments) {
    assert.ok(Number.isSafeInteger(leg.plays) && leg.plays > 0);
    assert.ok([0, 1, 2, 3].includes(leg.boost));
    finish ||= leg.boost === 0;
    const auto = leg.playMode === "auto";
    assert.equal(leg.phase, (auto || (!result.autoUsed && finish)) ? "finish" : "approach");
    if (auto) {
      autoStarted = true;
      if (leg.boost > 0) assert.ok(request.allowAutoFinishBoost && !freeAutoStarted);
      else freeAutoStarted = true;
    } else {
      assert.equal(autoStarted, false);
      if (finish) assert.equal(leg.boost, 0);
    }
    const team = leg.memberInstanceIds.map(id => ctx.input.cards[id]);
    assert.equal(team.length, 5);
    assert.equal(new Set(team.map(c => c.characterId)).size, 5);
    assert.ok(team.every(c => !c.isExcluded));
    // Re-score the five returned cards through the independent, pre-existing single-song entry,
    // then reselect mission support from the entire available profile and check both Pt boundaries.
    const expected = fixedTeamWitness(ctx, team.map(c => c.masterCardId), leg.configurationIndex);
    let basePt = expected.pt0;
    if (leg.playMode === "auto") {
      assert.equal(request.versusFormula, null);
      autoUsed += leg.plays;
      assert.ok(autoUsed <= request.autoRemaining);
      const score = referenceAutoScore(request.single, leg.memberInstanceIds, leg.configurationIndex, request.server);
      const bonus = Math.round(leg.memberInstanceIds.reduce((sum, i) => sum + request.single.pointBonusRates[i], 0) * 100) / 100;
      const pt = s => calculateEventPointBeforeMultiplier(s, null, bonus, ctx.settings, expected.supportPower);
      basePt = pt(score);
      assert.equal(leg.modelScore, score);
      assert.ok(leg.minScore <= score && (leg.maxScore === null || score <= leg.maxScore));
      assert.equal(pt(leg.minScore), basePt);
      if (leg.minScore > 0) assert.ok(pt(leg.minScore - 1) < basePt);
      if (leg.maxScore !== null) {
        assert.equal(pt(leg.maxScore), basePt);
        assert.ok(pt(leg.maxScore + 1) > basePt);
      }
    } else {
      assert.equal(leg.playMode, "manual");
      assert.equal(leg.modelScore, expected.score);
      assert.equal(leg.minScore, expected.scoreWindowInclusive[0]);
      assert.equal(leg.maxScore ?? 2 ** 31 - 1, expected.scoreWindowInclusive[1]);
    }
    assert.deepEqual(leg.supportInstanceIds.map(i => ctx.input.cards[i].masterCardId), expected.supportCardIds);
    assert.equal(leg.supportPower, expected.supportPower);
    assert.equal(leg.ptPerPlay, basePt * boostMultipliers[leg.boost]);
    if (leg.boost > 0) {
      if (!auto) assert.equal(result.diagnostics.maximumTeamPtProven, true);
      assert.equal(basePt, auto ? result.diagnostics.maximumAutoTeamPt : result.diagnostics.maximumTeamPt);
      if (!paidTeams.has(leg.playMode)) paidTeams.set(leg.playMode, teamKey(leg));
      assert.equal(teamKey(leg), paidTeams.get(leg.playMode));
    }
    total += leg.ptPerPlay * leg.plays;
    assert.equal(leg.endPt, total);
    assert.ok(total <= request.targetPt);
    const next = teamKey(leg);
    if (previous && previous !== next) changes++;
    previous = next;
    plays += leg.plays;
    fireUsed += leg.boost * leg.plays;
  }
  assert.equal(total, request.targetPt);
  assert.equal(result.autoUsed, autoUsed);
  assert.deepEqual([result.plays, result.changes, result.fireUsed], [plays, changes, fireUsed]);
}

function run(id, variant, options = {}) {
  const start = performance.now();
  const { profile, currentPt, targetPt } = variant;
  const { eventId, songId, formula, witnesses } = contexts[profile];
  const ctx = loadInput(profile, eventId, songId);
  const input = ctx.input;
  if (options.perfectRate) input.perfectRate = parsePerfectRatePercent(options.perfectRate);
  if (options.minLeaderPercent) input.minLeaderScoreUpPercent = options.minLeaderPercent;
  if (options.minPower) input.minTotalPower = options.minPower;
  if (variant.allowedCardIds) applyCardFilter(input, variant.allowedCardIds);
  const request = {
    single: input, currentPt, targetPt, finishOnly: variant.entryPhase === "finish",
    versusFormula: ctx.settings.eventType === "versus" ? ctx.settings.eventFormula : null,
    entryTeam: variant.entryTeam ? teamInput(input, witnesses[variant.entryTeam]) : null,
    ...(options.allowAutoFinishBoost ? {allowAutoFinishBoost:true} : {}),
    ...(options.autoRemaining !== undefined ? { autoRemaining: options.autoRemaining, server: "cn" } : {}),
  };
  if (options.restrictToTeam) {
    const team = witnesses[options.restrictToTeam];
    applyCardFilter(input, team.memberCardIds);
    input.areaConfigurations = [input.areaConfigurations[team.areaConfigurationIndex]];
  }
  if (options.fixedAutoSetup) {
    const { cards, area } = options.fixedAutoSetup;
    applyCardFilter(input, cards);
    input.areaConfigurations = [input.areaConfigurations[area]];
    request.entryTeam = {memberInstanceIds:cards.map(id => input.cards.findIndex(c => c.masterCardId === id)), configurationIndex:0};
  }
  const normalized = performance.now();
  const json = JSON.stringify(request);
  const searchStart = performance.now();
  const result = JSON.parse(runScoreControlJson(json, () => {
    if (options.cancel) return "cancelled";
    return performance.now() - start >= maxMs - 100 ? "timed_out" : null;
  }));
  const end = performance.now();
  const record = {
    id, profile, gap: targetPt - currentPt, currentPt, targetPt,
    eventId, formula, songId, difficulty: input.song.difficulty, perfectRate: input.perfectRate,
    finishOnly: request.finishOnly, allowAutoFinishBoost: request.allowAutoFinishBoost ?? false, inputBytes: Buffer.byteLength(json), normalizedRequestSha256: hash(json),
    status: result.status, reason: result.reason, proof: result.proof,
    normalizationMs: Math.round(normalized - start), wasmMs: Math.round(end - searchStart), totalMs: Math.round(end - start),
    plays: result.plays, changes: result.changes, fireUsed: result.fireUsed, autoRemaining: request.autoRemaining ?? 0,
    autoUsed: result.autoUsed,
    provenFinishChanges: result.minimumFinishChangesProven, ...result.diagnostics, segments: result.segments,
  };
  console.log(JSON.stringify(record));
  records.push(record);
  assert.ok(end - start < maxMs, id + " exceeded 30 seconds");
  if (options.cancel) {
    assert.equal(result.status, "incomplete");
    assert.equal(result.reason, "cancelled");
  } else if (variant.expected || (options.openTarget && result.status === "impossible")) {
    assert.equal(result.status, variant.expected === "noEligibleTeam" ? "noEligibleTeam" : "impossible");
    if (result.status === "impossible") {
      if (result.proof.kind === "belowMinimum") {
        assert.ok(result.proof.minimumPt > targetPt - currentPt);
      } else {
        assert.equal(result.proof.kind, "exhaustive");
        assert.equal(result.diagnostics.exhaustive, true);
      }
    }
    assert.equal(result.segments.length, 0);
  } else {
    assert.equal(result.status, "found");
    verifyRoute(result, request, ctx);
    if (options.witnessedYield) {
      assert.equal(result.diagnostics.maximumTeamPtProven, true, `${profile} maximum not established`);
      assert.ok(result.diagnostics.maximumTeamPt >= options.witnessedYield,
        `${profile} maximum is below an independently scored team`);
      assert.equal(result.segments[0].boost, 3, `${profile} large-gap approach`);
    }
    if (id === "random-large" && profile === "P01") {
      // The original single-song optimizer returned exact maxima for all 13
      // eligible skill groups on this fixture, with a best zero-Boost yield of 189.
      assert.equal(result.diagnostics.maximumTeamPt, 189);
    }
    if (id === "S10") {
      // Same independent calculation for all 75 groups in the 1,946-card roster.
      assert.equal(result.diagnostics.maximumTeamPt, 620);
      assert.equal(result.segments[0].ptPerPlay, 9_300);
    }
    if (id === "S01" || id === "S04") {
      assert.equal(result.changes, 0);
      assert.equal(result.minimumFinishChangesProven, true);
    }
    if (options.restrictToTeam) {
      assert.equal(result.plays, 1);
      assert.equal(result.fireUsed, variant.knownRoute[0].boost);
    }
    if (options.fixedFinish) assert.equal(result.changes, 0);
  }
  return result;
}
// Choose fresh teams and gear independently of the planner's traversal and of the stored routes.
// Only the derived target is passed into the full-roster search.
let seed = 0x2401ab;
function sample(list) {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return list[Math.floor((seed / 2 ** 32) * list.length)];
}
for (const [profile, c] of Object.entries(contexts)) {
  const ctx = loadInput(profile, c.eventId, c.songId);
  const perfectRate = sample(["92.5", "97.75", "99.125", "100"]);
  ctx.input.perfectRate = parsePerfectRatePercent(perfectRate);
  const groups = groupsOf(ctx);
  function randomWitness() {
    let remaining = sample(groups);
    const cards = [];
    for (let i = 0; i < 5; i++) {
      const card = ctx.input.cards[sample(remaining)];
      cards.push(card.masterCardId);
      remaining = remaining.filter(j => ctx.input.cards[j].characterId !== card.characterId);
    }
    return fixedTeamWitness(ctx, cards, sample(ctx.input.areaConfigurations.map((_,index) => index)));
  }
  const a = randomWitness(), b = randomWitness();
  const base = {profile,currentPt:10000};
  run("random-single", {...base, targetPt:10000 + a.pt0, entryPhase:"finish"}, {perfectRate});
  run("random-large", {...base, targetPt:10000 + 15 * 37 * a.pt0 + 2 * b.pt0},
    {perfectRate, witnessedYield:a.pt0});
  if (ctx.settings.eventType !== "versus") {
    const team = teamInput(ctx.input, a);
    const score = referenceAutoScore(ctx.input, team.memberInstanceIds, team.configurationIndex, "cn");
    const bonus = Math.round(team.memberInstanceIds.reduce((sum, i) => sum + ctx.input.pointBonusRates[i], 0) * 100) / 100;
    const autoPt = calculateEventPointBeforeMultiplier(score, null, bonus, ctx.settings, a.supportPower);
    const singleAuto = run("auto-one", {...base, targetPt:10000 + autoPt, entryPhase:"finish"}, {autoRemaining:1, perfectRate});
    assert.equal(singleAuto.autoUsed, 1);
    const mixed = run("auto-approach", {...base, targetPt:10000 + 30 * a.pt0 + 3 * autoPt}, {autoRemaining:10, perfectRate});
    // Thirty unboosted manual plays on A leave three witnessed AUTO plays.
    // Any selected route must cover at least those Pt in its automatic finish.
    const coverage = mixed.segments.filter(s => s.playMode === "auto").reduce((n,s) => n+s.ptPerPlay*s.plays, 0);
    assert.ok(coverage >= 3 * autoPt, profile + " loses a known AUTO finish");
  }
}
// The same roster, chart, quota and 7,722 Pt gap under all four permissions.
for (const approach of [false, true]) {
  for (const allowAutoFinishBoost of [false, true]) {
    const r = run("backward-switches", {profile:"P10", currentPt:10000, targetPt:17722, entryPhase:approach ? "approach" : "finish"},
      {autoRemaining:10, allowAutoFinishBoost});
    const auto = r.segments.filter(s => s.playMode === "auto");
    const coverage = auto.reduce((n,s) => n+s.ptPerPlay*s.plays, 0);
    assert.equal(r.diagnostics.maximumAutoTeamPt, 411);
    assert.equal(coverage, allowAutoFinishBoost ? 7722 : 4110);
    assert.equal(auto.filter(s => !s.boost).reduce((n,s) => n+s.ptPerPlay*s.plays, 0), allowAutoFinishBoost ? 3612 : 4110);
    assert.equal(r.segments.filter(s => s.playMode === "manual" && s.boost > 0).reduce((n,s) => n+s.ptPerPlay*s.plays, 0),
      approach && !allowAutoFinishBoost ? 3100 : 0);
  }
}
for (const scenario of cases) {
  let versusReference;
  for (const v of scenario.variants) {
    const result = run(scenario.id, v);
    if (scenario.id === "S02") run(scenario.id+"-fixed",v,{restrictToTeam:"A"});
    if (scenario.id === "S06") {
      for (const [name, team] of Object.entries(contexts[v.profile].witnesses)) {
        run(scenario.id+"-support-"+name,{...v,entryTeam:name,targetPt:v.currentPt+team.pt0},{fixedFinish:true});
      }
    }
    if (scenario.id === "S07") {
      if (versusReference) assert.deepEqual(result.segments,versusReference);
      versusReference = result.segments;
    }
    if (v.runs?.includes("cancelDuringSearch")) run(scenario.id+"-cancel",v,{cancel:true});
  }
}
// Low positive targets inside or beside the first attainable band were substantially harder
// than large constructed routes. Keep them in the wall-clock gate as independent regressions.
for (const [profile, gap, expected] of [
  ["P01",50,"provenImpossible"], ["P08",190,"provenImpossible"], ["P10",75],
  ["P01",92], ["P01",98], ["P01",103], ["P01",109], ["P08",220,"provenImpossible"],
  ["P06",83,"provenImpossible"], ["P10",83,"provenImpossible"],
]) {
  run("low-pt", {profile,currentPt:0,targetPt:gap,expected});
}
for (const filter of [{minLeaderPercent:1_000_000},{minPower:1_000_000_000}]) {
  run("no-team-after-filter", {profile:"P10",currentPt:0,targetPt:1000,expected:"noEligibleTeam"},filter);
}
// Each yield was independently obtained by scoring a concrete team and gear
// in the fixture. The planner receives only the target, full roster and quota.
for (const [profile, pt, repeats] of [
  ["P03",272,1], ["P06",244,1], ["P10",185,1], ["P10",184,1], ["P10",253,1],
  ["P01",84,7], ["P03",275,2], ["P06",199,7], ["P10",250,7],
]) {
  const route = run("auto-uniform-finish", {profile,currentPt:0,targetPt:pt*repeats,entryPhase:"finish"},
    {autoRemaining:repeats});
  assert.equal(route.plays, route.autoUsed);
  assert.equal(route.changes, 0);
}
for (const [profile, targetPt, autoRemaining] of [["P01",156,2], ["P03",380,2], ["P06",321,3]]) {
  const route = run("auto-direct-finish", {profile,currentPt:0,targetPt,entryPhase:"finish"}, {autoRemaining});
  assert.deepEqual([route.plays, route.autoUsed, route.changes], [1, 1, 0]);
}
for (const targetPt of [295, 315]) {
  const route = run("auto-pair-finish", {profile:"P01",currentPt:0,targetPt,entryPhase:"finish"}, {autoRemaining:2});
  assert.deepEqual([route.plays, route.autoUsed], [2, 2]);
}
// Free LIVE stat accumulation rounds per card, item percentage and stat.
// These two sources cross a Pt boundary if the manual total is reused for AUTO.
for (const [profile, cards, area, score, targetPt] of [
  ["P03",[2208,1780,1877,2011,2018],8,675832,265],
  ["P06",[1940,333,480,528,913],107,570400,128],
]) {
  const route = run("auto-power-rounding", {profile,currentPt:0,targetPt,entryPhase:"finish"},
    {autoRemaining:1, fixedAutoSetup:{cards,area}});
  assert.deepEqual([route.autoUsed, route.changes, route.segments[0].modelScore], [1, 0, score]);
}
// A real 521 Pt team in each pool can repeat 1,009 times. The finish prefers
// that team's zero changes even when switching teams would take fewer plays.
for (const profile of ["P06", "P09", "P10"]) {
  const result = run("large-zero-boost-finish", { profile, currentPt: 0, targetPt: 521 * 1009, entryPhase: "finish" });
  assert.deepEqual([result.changes, result.fireUsed, result.minimumFinishChangesProven], [0, 0, true]);
}
if (args.includes("--sweep")) {
  for (const [profile, c] of Object.entries(contexts)) {
    const ctx = loadInput(profile, c.eventId, c.songId);
    const floor = ctx.settings.eventType === "versus" ? 123 : ctx.input.eventRule.base;
    const gaps = new Set([0,1,5,11,25,33,41,42,53,65,77,91].map(offset => floor+offset));
    for (const extra of [281,521,997,2101,29571,9_999_999_931]) gaps.add(extra);
    for (const targetPt of gaps) run("sweep", {profile,currentPt:0,targetPt}, {openTarget:true});
    if (ctx.settings.eventType !== "versus") {
      for (const [targetPt, autoRemaining] of [[floor - 1, 10], [floor + 33, 1], [521, 2], [29_571, 10]]) {
        run("auto-sweep", {profile,currentPt:0,targetPt}, {autoRemaining, openTarget:true});
      }
    }
  }
  run("safe-integer-finish", { profile: "P06", currentPt: 0, targetPt: 9_007_199_254_740_881, entryPhase: "finish" });
}

// Independent full-roster searches of every possible one-team yield established these minima.
// Keep the expected play counts outside the planner input.
const minimumChangeCases = [["S06", "P08", 1201, 2]];
if (args.includes("--sweep")) {
  for (const profile of ["P05", "P06", "P07", "P09", "P10"]) {
    minimumChangeCases.push(["sweep", profile, 521, 1]);
  }
  for (const [profile, gap] of [["P01", 141], ["P01", 281], ["P02", 281], ["P03", 521], ["P07", 997], ["P08", 997]]) {
    minimumChangeCases.push(["sweep", profile, gap, 2]);
  }
}
for (const [id, profile, gap, expectedPlays] of minimumChangeCases) {
  const record = records.find(item => item.id === id && item.profile === profile && item.gap === gap);
  assert.ok(record, `${profile}/${gap} is missing`);
  assert.deepEqual(
    [record.plays, record.changes, record.fireUsed, record.provenFinishChanges],
    [expectedPlays, expectedPlays - 1, 0, true],
    `${profile}/${gap} minimum-change finish`,
  );
}

if (reportPath) {
  const completed = records.filter(record => record.reason !== "cancelled");
  const timings = completed.map(record => record.totalMs).sort((a, b) => a - b);
  const statusCounts = {};
  for (const { status } of records) statusCounts[status] = (statusCounts[status] ?? 0) + 1;
  const report = {
    recordedAt: new Date().toISOString(),
    baseCommit: execFileSync("git", ["rev-parse", "HEAD"], {encoding:"utf8"}).trim(),
    packSha256: hash(read("manifest.json")), runnerSha256: hash(readFileSync(new URL(import.meta.url))),
    wasmSha256: hash(readFileSync("src/lib/bandori/medley-wasm/pkg/bandori_medley_bg.wasm")),
    platform: process.platform, arch: process.arch, cpu: cpus()[0]?.model, nodeVersion: process.version,
    summary: {
      runs: records.length, statusCounts, completedRequests: completed.length,
      medianMs: timings[Math.ceil(timings.length / 2) - 1],
      p95Ms: timings[Math.ceil(timings.length * 0.95) - 1], maxMs: timings.at(-1),
      foundWithMinimumFinishChangesProven: completed.filter(record => record.status === "found" && record.provenFinishChanges).length,
    },
    records,
  };
  writeFileSync(reportPath, JSON.stringify(report, null, 2) + "\n");
}
