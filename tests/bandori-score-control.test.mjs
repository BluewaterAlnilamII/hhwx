import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { buildSingleSearchInput } from "../src/lib/bandori/team-builder/single-source.ts";
import { calculateEventPointBeforeMultiplier, createEventPointOptions, getEventPointFormula } from "../src/lib/bandori/team-builder/core/events.ts";
import { getGameProfileCards, replaceGameProfileCards } from "../src/lib/user-game-profile-payload.ts";
import { supportsScoreControl } from "../src/lib/bandori/team-builder/score-control.ts";
import { getSkillChordWarning } from "../src/lib/bandori/medley-foundation/chart.ts";
import { initSync, runScoreControlJson, runSingleSearchJson } from "../src/lib/bandori/medley-wasm/pkg/bandori_medley.js";
import { referenceAutoScore } from "./helpers/bandori-auto-score.mjs";

initSync({ module: readFileSync(new URL("../src/lib/bandori/medley-wasm/pkg/bandori_medley_bg.wasm", import.meta.url)) });
const fixture = JSON.parse(readFileSync(new URL("./fixtures/bandori-medley-foundation-source-v1.json", import.meta.url)));
function roster() {
  const { input } = buildSingleSearchInput({
    ...fixture, song: fixture.songs[0], settings: {eventType:"story", liveType:"free", eventFormula:0,target:"eventPoint",resultLimit:1},
  });
  const uniform = input.cards[0].skillContexts;
  input.cards = input.cards.slice(0, 7).map((c, index) => ({
    ...c, skillContexts: uniform, characterParameter: [1370 + index * 995, 1700, 970], eventParameter:[0,0,0],
  }));
  input.supportPowers = input.cards.map(() => 0);
  input.pointBonusRates = input.cards.map((_, i) => i * 0.04);
  input.areaItems = []; input.areaConfigurations = [{selectedAreaItemIds:[]}];
  return input;
}
const idle = () => null;
test("chart notices consider only scoring partners and give ordinary hold releases priority", () => {
  const skill = { type: "Single", beat: 4, skill: true };
  const hold = (tail, type = "Long") => ({ type, connections: [{ beat: 1 }, tail] });
  const tap = { type: "Single", beat: 4 };
  assert.equal(getSkillChordWarning([skill, hold({ beat: 4.001 }), { type: "BPM", beat: 4 }]), null);
  for (const type of ["Long", "Slide"]) {
    const ribbon = { type, connections: [{ beat: 1 }, { beat: 4, hidden: true }, { beat: 8 }] };
    assert.equal(getSkillChordWarning([ribbon, skill]), null);
    delete ribbon.connections[1].hidden;
    assert.equal(getSkillChordWarning([ribbon, skill]), type === "Long" ? null : "manual");
  }
  for (const partner of [tap, hold({ beat: 4, flick: true }), hold({ beat: 4, direction: "Left" }), hold({ beat: 4 }, "Slide")]) {
    assert.equal(getSkillChordWarning([partner, skill]), "manual");
  }
  assert.equal(getSkillChordWarning([hold({ beat: 4, skill: true }), tap]), "manual");
  assert.equal(getSkillChordWarning([skill, hold({ beat: 4 })]), "manualAndAuto");
  const mixed = [tap, skill, hold({ beat: 8 }), { type: "Slide", connections: [{ beat: 8, skill: true }, { beat: 10 }] }];
  assert.equal(getSkillChordWarning(mixed), "manualAndAuto");
  assert.equal(getSkillChordWarning(mixed.reverse()), "manualAndAuto");
});
test("Mission support uses native per-stat integers for selection and Pt in both modes", () => {
  const cardsById = structuredClone(fixture.cardsById);
  for (let id = 1; id <= 5; id++) cardsById[id].skillId = 1;
  cardsById[6].stat[1] = { performance: 8001, technique: 8001, visual: 7998 };
  cardsById[7].stat[1] = { performance: 7000, technique: 7000, visual: 14572 };
  cardsById[7].characterId = cardsById[6].characterId;
  const cards = getGameProfileCards(fixture.profilePayload).slice(0, 7)
    .map(card => ({ ...card, isExcluded: card.cardId >= 6 }));
  const source = {
    ...fixture, cardsById, song: fixture.songs[0],
    profilePayload: replaceGameProfileCards(fixture.profilePayload, cards),
    eventBonus: { members: [{ situationId: 6, percent: 25 }, { situationId: 7, percent: 5 }] },
    settings: { eventType: "mission_live", liveType: "free", eventFormula: 2, target: "eventPoint", resultLimit: 1 },
  };
  // Card 6 sums 10001 + 10001 + 9997. Card 7 sums 7349 + 7349 + 15300 in float32.
  // Scaling totals instead would pick card 7 (30000.6) over card 6 (30000).
  const { input } = buildSingleSearchInput(source);
  const supportIds = [6, 7].map(id => input.cards.find(card => card.masterCardId === id).instanceId);
  assert.deepEqual(supportIds.map(id => input.supportPowers[id]), [29999, 29998]);
  const { best } = JSON.parse(runSingleSearchJson(JSON.stringify(input), 32 * 1024 * 1024, idle, idle, idle)).outcome;
  assert.deepEqual(best.supportInstanceIds, [supportIds[0]]);
  assert.equal(best.supportPower, 29999);
  assert.equal(best.eventPointBase, 120 + Math.floor(best.averageScore / 15000) + 9);

  const single = buildSingleSearchInput({ ...source, scoreControl: true }).input;
  const main = single.cards.filter(card => !card.isExcluded).map(card => card.instanceId);
  const score = referenceAutoScore(single, main, 0, "cn");
  const target = 120 + Math.floor(score / 15000) + 9;
  const options = { autoRemaining: 1, server: "cn" };
  const result = plan(single, target, options);
  assert.equal(result.status, "found");
  assert.equal(result.segments.length, 1);
  const [leg] = result.segments;
  assert.deepEqual(leg.supportInstanceIds, [supportIds[0]]);
  assert.deepEqual([leg.playMode, leg.supportPower, leg.ptPerPlay], ["auto", 29999, target]);
  assert.equal(plan(single, best.eventPointBase + 1, options).status, "impossible");
});

test("excluding an owned card from the main band preserves Mission support and reachable AUTO Pt", () => {
  const { input } = buildSingleSearchInput({
    ...fixture, song: fixture.songs[0],
    settings: { eventType: "mission_live", liveType: "free", eventFormula: 2, target: "eventPoint", resultLimit: 1 },
  });
  const template = input.cards[0];
  input.cards = Array.from({ length: 6 }, (_, i) => ({
    ...template, instanceId: i, masterCardId: i + 1, characterId: i + 1,
    skillContexts: Object.fromEntries(Object.entries(template.skillContexts).map(([context, skill]) =>
      [context, { ...skill, masterSkillId: i === 5 ? 99 : 1 }])),
  }));
  input.areaItems = [];
  input.areaConfigurations = [{ selectedAreaItemIds: [] }];
  input.pointBonusRates = Array(6).fill(0);
  input.supportPowers = [0, 0, 0, 0, 0, 30000];
  const options = { autoRemaining: 1, server: "cn" };
  for (const excluded of [false, true]) {
    input.cards[5].isExcluded = excluded;
    assert.equal(plan(input, 123, options).status, "impossible");
    const result = plan(input, 133, options);
    assert.equal(result.status, "found");
    const [leg] = result.segments;
    assert.deepEqual([leg.modelScore, leg.supportPower, leg.ptPerPlay], [53220, 30000, 133]);
    assert.deepEqual(leg.supportInstanceIds, [5]);
    assert.ok(!leg.memberInstanceIds.includes(5));
  }
});
test("Mission member bonus uses the percentage before division in Park, Maximize and displayed Pt", () => {
  const single = roster();
  single.cards.forEach((card, i) => { card.isExcluded = i >= 5; });
  single.missionSupport = true;
  single.pointBonusRates = [0.50, 0.16, 0.56, 0.56, 0.50, 0, 0];
  single.supportPowers = [0, 0, 0, 0, 0, 278141, 0];
  // Hold the pre-bonus total at 150 for either playing method.
  single.eventRule = {kind:"normal", base:150, divisor:0xffffffff, formula:2};
  const options = {autoRemaining:1, server:"cn"};
  const route = plan(single, 584, options);
  assert.equal(route.status, "found");
  assert.deepEqual(route.segments.map(s => [s.playMode, s.ptPerPlay, s.boost]), [["auto", 584, 0]]);
  assert.equal(plan(single, 583, options).status, "impossible");
  const {outcome} = JSON.parse(runSingleSearchJson(JSON.stringify(single), 32 * 1024 * 1024, idle, idle, idle));
  assert.equal(outcome.best.eventPointBase, 584);
  const settings = {eventType:"mission_live", liveType:"free", eventFormula:2};
  assert.equal(calculateEventPointBeforeMultiplier(460180, null, 2.28, settings, 278141), 584);
  // At this boundary the native float32 product rounds up before division.
  assert.equal(calculateEventPointBeforeMultiplier((33701 - 120) * 15000, null, 4.99, settings), 201869);
});

function plan(single, delta, options={}, stop=idle) {
  return JSON.parse(runScoreControlJson(JSON.stringify({
    single, currentPt:10000,targetPt:10000+delta,versusFormula:null,finishOnly:true,...options,
  }),stop));
}
function combinations(n) {
  return Array.from({length:2**n},(_,mask)=>Array.from({length:n},(_,i)=>i).filter(i=>mask & (1<<i)))
    .filter(ids=>ids.length===5);
}

test("a partial roster search can prove a single change is necessary in an unstarted finish", () => {
  const single = roster();
  const card = single.cards[0];
  single.cards = Array.from({ length: 20 }, (_, i) => ({
    ...card, instanceId: i, masterCardId: i + 1, characterId: i + 1,
  }));
  // Each member contributes either zero or two percent. The base is always 50,
  // so 107 Pt can be made with two different teams, but no team alone divides it.
  single.eventRule = { kind: "normal", base: 50, divisor: 1_000_000, formula: 2 };
  single.pointBonusRates = single.cards.map((_, i) => i % 2 ? 0.02 : 0);
  single.supportPowers = single.cards.map(() => 0);
  const result = plan(single, 107);
  assert.equal(result.status, "found");
  assert.equal(result.plays, 2);
  assert.equal(result.changes, 1);
  assert.equal(result.minimumFinishChangesProven, true);
  assert.equal(result.diagnostics.exhaustive, false);
  assert.equal(result.segments.at(-1).endPt, 10_107);
});
function referenceYields(single) {
  const byTeam = new Map();
  for (const ids of combinations(single.cards.length)) {
    const select = values => ids.map(id => values[id]);
    const cards = select(single.cards).map((c,i) => ({...c,instanceId:i}));
    const subset = {...single,cards,supportPowers:select(single.supportPowers),pointBonusRates:select(single.pointBonusRates)};
    const {outcome,details} = JSON.parse(runSingleSearchJson(JSON.stringify(subset),32*1024*1024,idle,idle,idle));
    assert.equal(outcome.status,"exact");
    const team = outcome.best;
    assert.equal(details[0].maximumScore,details[0].minimumScore);
    byTeam.set(ids.join(","),{pt:team.eventPointBase,score:team.averageScore,totalPower:team.totalPower,pointBonusRate:team.pointBonusRate});
  }
  return byTeam;
}
test("small full-roster WASM outcomes agree with independently exhausted single-song teams and unbounded Pt sums", () => {
  const single=roster(), teams=referenceYields(single);
  const yields = new Set([...teams.values()].map(t=>t.pt));
  assert.ok(yields.size >= 5);
  const largest = 3*Math.max(...yields)+1;
  const reachable = Array(largest+1).fill(false);
  reachable[0]=true;
  for (let n=1;n<=largest;n++) reachable[n]=[...yields].some(p=>p<=n&&reachable[n-p]);
  for(let delta=1;delta<=largest;delta++){
    const result=plan(single,delta);
    assert.equal(result.status,reachable[delta]?"found":"impossible","gap "+delta);
    if (!reachable[delta]) continue;
    let pt=10000;
    for (const leg of result.segments){
      const ref=teams.get(leg.memberInstanceIds.toSorted((a,b)=>a-b).join(","));
      assert.equal(leg.boost,0);
      assert.equal(leg.modelScore,ref.score);
      assert.equal(leg.ptPerPlay,ref.pt);
      assert.equal(leg.totalPower,ref.totalPower);
      assert.equal(leg.pointBonusRate,ref.pointBonusRate);
      assert.ok(leg.minScore<=ref.score&&(leg.maxScore===null||leg.maxScore>=ref.score));
      pt+=leg.ptPerPlay*leg.plays;
      assert.equal(leg.endPt,pt);
    }
    assert.equal(pt,10000+delta);
    if([...yields].some(p=>delta % p===0))assert.equal(result.changes,0);
  }
});
test("only the roster's highest-yield team spends boosts, including when a weaker team would fit at three boosts", () => {
  const single = roster();
  const teams = referenceYields(single);
  const yields = [...new Set([...teams.values()].map(team => team.pt))].sort((a, b) => b - a);
  const strongest = yields[0];
  const weakest = yields.at(-1);
  const gaps = [60 * weakest, 45 * strongest + weakest, 15 * strongest - 1, 10 * strongest, 5 * strongest, 5 * weakest];
  const reachable = Array(Math.max(...gaps) + 1).fill(false);
  reachable[0] = true;
  for (let pt = 1; pt < reachable.length; pt++) {
    reachable[pt] = yields.some(yieldPt => yieldPt <= pt && reachable[pt - yieldPt]);
  }
  for (const gap of gaps) {
    assert.ok(reachable[gap]);
    const result = plan(single, gap, { finishOnly: false });
    assert.equal(result.status, "found");
    let remaining = gap;
    for (const segment of result.segments) {
      const team = teams.get(segment.memberInstanceIds.toSorted((a, b) => a - b).join(","));
      for (let play = 0; play < segment.plays; play++) {
        const boost = [3, 2, 1].find(fire => reachable[remaining - strongest * 5 * fire]) ?? 0;
        assert.equal(segment.boost, boost, `gap ${gap}, remaining ${remaining}`);
        if (boost) {
          assert.equal(team.pt, strongest);
        }
        remaining -= segment.ptPerPlay;
      }
    }
    assert.equal(remaining, 0);
  }
});

test("equal and passed targets, hard eligibility, numeric boundaries and voluntary stop are distinct outcomes",()=>{
  const single=roster();
  assert.equal(plan(single,0).status,"alreadyAtTarget");
  assert.equal(plan(single,-1).status,"pastTarget");
  const stopped=plan(single,1000,{},()=>"timed_out");
  assert.equal(stopped.status,"incomplete"); assert.equal(stopped.reason,"timed_out");
  const failed = opts=>()=>plan(single,50,opts);
  assert.throws(failed({targetPt:2**53}),/safe integer/);
  assert.throws(failed({targetPt:-1}),/DECODE_FAILED/);
  assert.throws(failed({versusFormula:2}),/UNSUPPORTED_RULES/);
  assert.throws(failed({entryTeam:{configurationIndex:0,memberInstanceIds:[0,1,2,3,3]}}),/entryTeam/);
  single.cards.slice(4).forEach(c=>{c.isExcluded=true});
  assert.equal(plan(single,1000).status,"noEligibleTeam");
});

test("event Pt uses each server's start time and inclusive formula cutovers", () => {
  const transitions = [
    ["jp", "2018-08-10T06:00:00Z", "2022-03-18T06:00:00Z"],
    ["en", "2019-03-29T01:00:00Z", "2023-01-18T01:00:00Z"],
    ["tw", "2018-11-23T07:00:00Z", "2022-08-04T07:00:00Z"],
    ["cn", "2019-11-12T05:00:00Z", "2022-12-07T05:00:00Z"],
  ];
  for (const [server, [region, v2, v3]] of transitions.entries()) {
    const event = startAt => ({ timeline: { [region]: { startAt } } });
    for (const [date, previous, next] of [[v2, 0, 1], [v3, 1, 2]]) {
      const boundary = Date.parse(date);
      assert.equal(getEventPointFormula(event(boundary - 1), server), previous);
      assert.equal(getEventPointFormula(event(boundary), server), next);
    }
    assert.equal(getEventPointFormula(event(null), server), 2);
  }
  // Bestdori event 181 reached the JP V3 cutoff but preceded the EN cutoff.
  const event181 = { timeline: {
    jp: { startAt: Date.parse("2022-03-18T06:00:00Z") },
    en: { startAt: Date.parse("2023-01-08T01:00:00Z") },
    tw: { startAt: Date.parse("2022-10-10T07:00:00Z") },
    cn: { startAt: Date.parse("2022-12-13T05:00:00Z") },
  } };
  assert.deepEqual([0, 1, 2, 3].map(server => getEventPointFormula(event181, server)), [2, 1, 2, 2]);
});

test("score control hides unsupported events", () => {
  for (const type of ["story", "challenge", "live_try", "mission_live", "versus", "festival", "medley"]) assert.equal(supportsScoreControl(type), true);
  assert.equal(supportsScoreControl("none"), false);
});

test("teams below the highest yield play at zero boosts even when they could finish in one boosted play", () => {
  const single = roster();
  const template = single.cards[0];
  const yields = [50, 250, 500, 750];
  // Each skill group has exactly five distinct characters. Their combined
  // point bonus gives these four 0-Boost yields from the same base of 50 Pt.
  single.cards = yields.flatMap((_, group) => Array.from({ length: 5 }, (_, slot) => {
    const card = structuredClone(template);
    for (const skill of Object.values(card.skillContexts)) skill.masterSkillId = group + 1;
    const id = group * 5 + slot;
    return { ...card, instanceId: id, masterCardId: id + 1, characterId: slot + 1 };
  }));
  single.pointBonusRates = yields.flatMap(pt => Array(5).fill((pt / 50 - 1) / 5));
  single.supportPowers = single.cards.map(() => 0);
  single.eventRule = { kind: "normal", base: 50, divisor: 1_000_000, formula: 2 };

  for (const gap of [250, 500, 750]) {
    const result = plan(single, gap, { finishOnly: false });
    assert.equal(result.status, "found");
    assert.equal(result.plays, 1);
    assert.equal(result.fireUsed, 0, `a zero-boost team can finish the last ${gap} Pt`);
    assert.equal(result.segments[0].ptPerPlay, gap);
  }
  const smallGap = plan(single, 1_000, { finishOnly: false });
  assert.equal(smallGap.status, "found");
  assert.equal(smallGap.fireUsed, 0);
  assert.equal(smallGap.segments.at(-1).endPt, 11_000);

  // Even if 750 Pt would overshoot on its own, the 50-Pt team stays unboosted.
  for (const card of single.cards) card.isExcluded = card.instanceId >= 5 && card.instanceId < 15;
  const belowStrongest = plan(single, 250, { finishOnly: false });
  assert.equal(belowStrongest.status, "found");
  assert.equal(belowStrongest.fireUsed, 0);
  assert.equal(belowStrongest.plays, 5);
});

test("four regional AUTO paths score the actual notes independently of manual accuracy and respect each available use", () => {
  const single = roster();
  single.cards = single.cards.slice(0, 5);
  single.supportPowers = Array(5).fill(0);
  single.pointBonusRates = Array(5).fill(0);
  single.eventRule = { kind: "normal", base: 50, divisor: 100, formula: 2 };
  const regions = new Map();
  for (const server of ["cn", "jp", "en", "tw"]) {
    const score = referenceAutoScore(single, [0, 1, 2, 3, 4], 0, server);
    const pt = 50 + Math.floor(score / 100);
    regions.set(server, score);
    for (const rate of [0, 1]) {
      single.perfectRate = {numerator: rate, decimalScale: 0};
      const result = plan(single, 2 * pt, {server, autoRemaining: 2});
      assert.equal(result.status, "found", server);
      assert.deepEqual([result.changes, result.plays, result.autoUsed], [0, 2, 2]);
      for (const leg of result.segments) assert.deepEqual([leg.playMode, leg.modelScore, leg.ptPerPlay], ["auto", score, pt]);
      assert.equal(plan(single, 2 * pt, {server, autoRemaining: 1}).status, "impossible");
    }
  }
  assert.ok(regions.get("cn") < regions.get("jp"));
  assert.equal(regions.get("jp"), regions.get("en"));
  assert.equal(regions.get("en"), regions.get("tw"));
});

test("both independent Boost switches maximize the continuous AUTO suffix before the approach", () => {
  const single = roster();
  single.cards = single.cards.slice(0, 5);
  single.supportPowers = single.pointBonusRates = Array(5).fill(0);
  single.eventRule = {kind:"normal", base:50, divisor:2_000_000, formula:2};
  for (const approach of [false, true]) {
    for (const allowAutoFinishBoost of [false, true]) {
      const result = plan(single, 1550, {server:"cn", autoRemaining:1, finishOnly:!approach, allowAutoFinishBoost});
      assert.equal(result.status, "found");
      assert.equal(result.changes, 0);
      assert.equal(result.autoUsed, 1);
      const last = result.segments.at(-1);
      assert.deepEqual([last.phase, last.playMode, last.ptPerPlay, last.boost],
        ["finish", "auto", allowAutoFinishBoost ? 750 : 50, allowAutoFinishBoost ? 3 : 0]);
      const paidManual = result.segments.filter(s => s.playMode === "manual" && s.boost > 0);
      assert.equal(paidManual.reduce((n,s) => n + s.ptPerPlay*s.plays,0), approach ? (allowAutoFinishBoost ? 750 : 1500) : 0);
    }
  }
  const direct = plan(single, 750, {server:"cn", autoRemaining:1, finishOnly:true, allowAutoFinishBoost:true});
  assert.deepEqual([direct.plays, direct.segments[0].phase, direct.segments[0].boost], [1,"finish",3]);
  for (const boost of [0, 3]) {
    const pt = boost === 3 ? 750 : 50;
    const route = plan(single, 100 * pt, {server:"cn", autoRemaining:100, allowAutoFinishBoost:boost === 3});
    assert.equal(route.autoUsed, 100);
    assert.deepEqual(route.segments.map(s => [s.playMode, s.boost, s.plays, s.ptPerPlay]), [["auto", boost, 100, pt]]);
  }
});

test("a paid AUTO-only hit is available before exhausting a large zero-Boost roster", () => {
  const single = roster();
  const originals = single.cards.slice(0, 5);
  single.cards = Array.from({length:60}, (_, i) => ({
    ...originals[i % 5], instanceId:i, masterCardId:i+1, characterId:i%5+1,
  }));
  single.supportPowers = single.pointBonusRates = Array(60).fill(0);
  single.eventRule = {kind:"normal",base:50,divisor:101,formula:2};
  const p = 50 + Math.floor(referenceAutoScore(single,[0,1,2,3,4],0,"cn")/101);
  let polls = 0;
  const route = plan(single,15*p,{server:"cn",autoRemaining:1,finishOnly:true,allowAutoFinishBoost:true},
    () => ++polls > 1500 ? "timed_out" : null);
  assert.equal(route.status,"found");
  assert.deepEqual(route.segments.map(s => [s.phase,s.playMode,s.boost,s.ptPerPlay]), [["finish","auto",3,15*p]]);
});

test("medley first-song settlement uses a single five-card roster, the medley manual score and regional AUTO", () => {
  const cardsById = structuredClone(fixture.cardsById);
  for (const card of Object.values(cardsById)) card.skillId = 1;
  const build = eventBonus => buildSingleSearchInput({
    ...fixture, cardsById, eventBonus, song:fixture.songs[0],
    profilePayload:replaceGameProfileCards(fixture.profilePayload, getGameProfileCards(fixture.profilePayload).slice(0,5)),
    settings:{eventType:"medley", liveType:"free", target:"score", resultLimit:1},
  }).input;
  const single = build(null);
  const options = {medleyFirstSong:true};
  // Slot 0 of the independently scored three-song reference fixture earns 116,940.
  const manual = plan(single, 36, options);
  assert.equal(manual.status, "found");
  const [first] = manual.segments;
  assert.deepEqual([first.modelScore, first.minScore, first.maxScore], [116940, 111000, 129499]);
  assert.equal(first.memberInstanceIds.length, 5);
  assert.equal(plan(single, 29, options).status, "impossible");
  for (const [boost,multiplier] of [[1,5], [2,10], [3,15]]) {
    const boosted = plan(single, 36*multiplier, {...options, finishOnly:false});
    assert.deepEqual(boosted.segments.map(s => [s.plays, s.boost, s.ptPerPlay]), [[1,boost,36*multiplier]]);
  }
  const boostedRoster = build({attributes:[{attribute:"powerful",percent:50}]});
  assert.ok(boostedRoster.cards.every(c => c.eventParameter.some(p => p > 0)));
  assert.deepEqual(boostedRoster.pointBonusRates, [0,0,0,0,0]);
  for (const server of ["cn","jp","en","tw"]) {
    const score = referenceAutoScore(boostedRoster, first.memberInstanceIds, 0, server);
    const pt = 30 + Math.floor(score/18500);
    for (const [credits, multiplier] of [[1,1], [2,2], [1,15]]) {
      const route = plan(boostedRoster, multiplier*pt, {...options, server, autoRemaining:credits, allowAutoFinishBoost:multiplier===15});
      assert.equal(route.status, "found");
      assert.equal(route.plays, credits);
      assert.equal(route.autoUsed, credits);
      assert.ok(route.segments.every(s => s.playMode === "auto" && s.modelScore === score));
      assert.equal(route.fireUsed, multiplier===15 ? 3 : 0);
    }
  }
  assert.throws(() => plan(single, 39, {...options, versusFormula:2}), /UNSUPPORTED_RULES/);
  assert.throws(() => plan(roster(), 39, options), /UNSUPPORTED_RULES/);
});

test("Free Live uses the activity score exactly once, including CN VS and Festival results", () => {
  for (const [eventType, score, pt] of [
    ["versus", 358158, 136], ["versus", 1525763, 256],
    ["festival", 1_681_724, 200], ["festival", 452_390, 112],
    ["versus", 9749, 100], ["versus", 9750, 101],
    ["festival", 13999, 80], ["festival", 14000, 81],
    ["versus", 1950000, 300], ["festival", 2800000, 280],
  ]) {
    for (const eventFormula of [0, 1, 2]) {
      const settings = {eventType, liveType:"free", eventFormula};
      assert.equal(calculateEventPointBeforeMultiplier(score, score * 5, 2.98, settings, 90000), pt);
      const {mode, options} = createEventPointOptions(score, null, settings);
      assert.equal(mode, "liveBoost");
      assert.deepEqual(options.map(o => o.eventPoint), [pt, 5*pt, 10*pt, 15*pt]);
    }
  }
});

test("VS and Festival Free Live restrict manual cards and keep exact AUTO scores and Pt margins", () => {
  const cardsById = structuredClone(fixture.cardsById);
  for (const card of Object.values(cardsById)) card.skillId = 1;
  for (const [eventType, base, divisor] of [["versus",100,9750], ["festival",80,14000]]) {
    const source = {
      ...fixture, cardsById, song:fixture.songs[0], perfectRatePercentText:"100",
      profilePayload: replaceGameProfileCards(fixture.profilePayload, getGameProfileCards(fixture.profilePayload).slice(0,5)),
      settings:{eventType,liveType:"free",eventFormula:0,target:"eventPoint",resultLimit:1},
      eventBonus:{attributes:[{attribute:"powerful",percent:50}]},
    };
    const max = buildSingleSearchInput(source).input;
    const single = buildSingleSearchInput({...source,scoreControl:true}).input;
    assert.deepEqual(max.eventRule, {kind:"none"});
    assert.deepEqual(single.eventRule, {kind:"normal",base,divisor,formula:2});
    assert.ok(single.pointBonusRates.every(p=>p===0));
    assert.equal(single.otherSkills,null);
    assert.ok(single.fever.every(f=>!f));
    single.areaConfigurations = single.areaConfigurations.slice(0,1);
    const normal = {...single, cards:single.cards.map(c=>({...c,eventParameter:[0,0,0]}))};
    const manual = input => [...referenceYields(input).values()][0].score;
    const ids = [0,1,2,3,4];
    assert.equal(plan(single,base + Math.floor(manual(single)/divisor)).status,"noEligibleTeam");
    for (const server of ["cn","jp","en","tw"]) {
      const score = input => referenceAutoScore(input,ids,0,server);
      const activity = score(single), usual = score(normal);
      assert.ok(activity > usual);
      const pt = base + Math.floor(activity / divisor);
      const options = {server,autoRemaining:1,allowAutoFinishBoost:true,finishOnly:false};
      for (const multiplier of [1,15]) {
        const route = plan(single,pt*multiplier,options);
        assert.equal(route.status,"found");
        assert.equal(route.plays,1);
        const [leg] = route.segments;
        assert.equal(leg.playMode,"auto");
        assert.equal(leg.ptPerPlay,pt*multiplier);
        assert.equal(leg.modelScore,activity);
        assert.equal(leg.minScore,(pt-base)*divisor);
        assert.equal(leg.maxScore,(pt-base+1)*divisor-1);
        assert.equal(leg.normalScore.modelScore,usual);
        const [lo,hi] = leg.normalScore.window;
        assert.deepEqual([lo,hi],[Math.max(0,leg.minScore-activity+usual),leg.maxScore-activity+usual]);
        assert.ok(lo <= usual && usual <= hi);
        assert.ok(hi < leg.maxScore);
      }
      assert.equal(plan(single,2*pt,options).status,"impossible", "an AUTO-only team cannot spend two credits with one left");
    }
    for (const multiplier of [1,15]) {
      const noBonus = plan(normal,multiplier*(base+Math.floor(manual(normal)/divisor)),{finishOnly:false});
      assert.equal(noBonus.status,"found");
      const [step] = noBonus.segments;
      assert.equal(step.playMode,"manual");
      assert.equal(step.normalScore,undefined);
      assert.ok(step.minScore <= step.modelScore && step.modelScore <= step.maxScore);
      assert.equal(step.maxScore-step.minScore+1,divisor);
      assert.equal(step.boost,multiplier===1 ? 0 : 3);
    }
  }
});

test("mixed Free Live routes reserve bonus cards for AUTO even at entry, peaks and same-team joins", () => {
  for (const [base, divisor] of [[100,9750],[80,14000]]) {
    const single = roster();
    single.eventRule = {kind:"normal", base, divisor, formula:2};
    single.pointBonusRates.fill(0);
    single.cards.forEach((card,i) => {
      card.characterParameter = [5000,1000,1000];
      if (i === 0) card.eventParameter = [0,0,15000];
      if (i === 6) card.eventParameter = [0,25000,0];
    });
    const eligible = [1,2,3,4,5];
    const teams = referenceYields(single);
    const manual = teams.get(eligible.join(",")).pt;
    const auto = ids => base + Math.floor(referenceAutoScore(single,ids,0,"cn") / divisor);
    const bonusIds = [0,1,2,3,6];
    const peak = auto(bonusIds);
    const options = {autoRemaining:1,server:"cn",finishOnly:false};
    const entryTeam = {memberInstanceIds:bonusIds, configurationIndex:0};
    assert.ok(peak > auto(eligible));
    const check = (route, expected) => {
      assert.equal(route.status,"found");
      assert.deepEqual(route.segments.map(s=>[s.playMode,s.ptPerPlay]),expected);
      for (const step of route.segments.filter(s=>s.playMode==="manual")) {
        assert.deepEqual(step.memberInstanceIds.toSorted((a,b)=>a-b),eligible);
        assert.ok(step.minScore<=step.modelScore && step.modelScore<=step.maxScore);
      }
    };
    check(plan(single,manual,{entryTeam}),[["manual",manual]]);
    const shared = plan(single,manual+auto(eligible),options);
    check(shared,[["manual",manual],["auto",auto(eligible)]]);
    assert.equal(shared.changes,0);
    const mixed = plan(single,manual+peak,{...options,entryTeam});
    check(mixed,[["manual",manual],["auto",peak]]);
    assert.equal(mixed.changes,2);
    assert.ok(mixed.segments[1].normalScore);
    const paid = plan(single,15*manual+peak,options);
    check(paid,[["manual",15*manual],["auto",peak]]);
    assert.equal(paid.diagnostics.maximumTeamPt,manual);
    assert.equal(paid.diagnostics.maximumAutoTeamPt,peak);
    assert.equal(paid.fireUsed,3);
    single.cards[2].eventParameter = [0.125,0,0];
    assert.equal(plan(single,manual).status,"noEligibleTeam");
    assert.equal(plan(single,peak,options).autoUsed,1);
  }
});

test("a shared normal score can straddle a VS Pt boundary in manual play but AUTO has a fixed difference", () => {
  // Synthetic Lv.25 chart, 1000 notes, no skill bonus. Swapping GREAT and
  // PERFECT across combo 20/21 changes only the event total.
  const f = Math.fround;
  const play = (power, great) => {
    const base = f(f(f(power * f(1.2)) / 1000) * 3);
    const comboEnds = [20,50,100,150,200,250,300,400,500,600,700,1000];
    let score = 0;
    for (let i=1;i<=1000;i++) {
      const combo = f(1 + comboEnds.findIndex(end => i <= end) / 100);
      const rate = f(i === great || i > 946 ? 0.8 : 1.1);
      score += Math.trunc(f(f(base * rate) * combo));
    }
    return score;
  };
  assert.deepEqual([21,20].map(i => [play(100253,i),play(127778,i)]), [[420351,536248],[420351,536250]]);
  const single = roster();
  single.cards = single.cards.slice(0,5).map((c,i) => ({
    ...c, characterParameter:[20050 + (i===0 ? 3 : 0),0,0], eventParameter:[5505,0,0],
    skillContexts:Object.fromEntries(Object.entries(c.skillContexts).map(([key,s]) =>
      [key,{...s,behavior:{kind:"neutral"},isRateUpWithPerfect:false}])),
  }));
  single.pointBonusRates = single.supportPowers = Array(5).fill(0);
  single.eventRule = {kind:"normal",base:100,divisor:9750,formula:2};
  single.song.playLevel = 25;
  single.song.notes = Array.from({length:1000},(_,i)=>({noteId:i,timeSeconds:i*0.2,isSkillTrigger:i%180===0}));
  single.fever = Array(1000).fill(false);
  for (const [percent,pt] of [[94,154],[95,155]]) {
    single.perfectRate = {numerator:percent,decimalScale:2};
    const route = plan(single,pt);
    assert.equal(route.status,"noEligibleTeam");
  }
  // Even a one-point bin leaves a single definite normal score in AUTO.
  single.eventRule.divisor = 1;
  const ids = [0,1,2,3,4];
  const e = referenceAutoScore(single,ids,0,"cn");
  const n = referenceAutoScore({...single,cards:single.cards.map(c=>({...c,eventParameter:[0,0,0]}))},ids,0,"cn");
  const narrow = plan(single,100+e,{autoRemaining:1,server:"cn"});
  assert.equal(narrow.status,"found");
  assert.deepEqual(narrow.segments[0].normalScore,{modelScore:n,window:[n,n]});
});

test("Team Live Festival uses own skills, no FEVER and fifth on the losing team in every Pt window", () => {
  const cardsById = structuredClone(fixture.cardsById);
  for (const card of Object.values(cardsById)) card.skillId = 1;
  const song = fixture.songs[0];
  const source = {
    ...fixture, cardsById,
    profilePayload: replaceGameProfileCards(fixture.profilePayload, getGameProfileCards(fixture.profilePayload).slice(0, 5)),
    song: {...song, chart: [...song.chart, {type:"System", data:"cmd_fever_start.wav", beat:0}, {type:"System", data:"cmd_fever_end.wav", beat:6}]},
    settings: {eventType:"festival", liveType:"versus", target:"score", resultLimit:1},
    eventBonus: {attributes:[{attribute:"powerful", percent:50}]},
  };
  const single = buildSingleSearchInput({...source, scoreControl:true}).input;
  const maximize = buildSingleSearchInput(source).input;
  assert.ok(maximize.fever.every(Boolean));
  assert.ok(single.fever.every(flag => !flag));
  assert.ok(single.cards.every(c => c.eventParameter.some(p => p > 0)));
  assert.equal(single.otherSkills, null);
  assert.ok(single.pointBonusRates.every(p => p === 0));
  single.areaConfigurations = single.areaConfigurations.slice(0, 1);
  for (const scale of [1, 18, 35]) {
    const input = {...single, cards:single.cards.map(c => ({...c, characterParameter:c.characterParameter.map(v => v*scale)}))};
    const {score} = [...referenceYields(input).values()][0];
    for (const formula of [0, 1, 2]) {
      const options = {festivalFormula:formula};
      const points = songScore => createEventPointOptions(songScore, null, {...source.settings, eventFormula:formula})
        .options.find(o => o.placement === 5 && o.festivalResult === "lose" && o.liveBoostCount === 0).eventPoint;
      const pt = points(score);
      assert.equal(points(0), formula === 2 ? 150 : 60);
      assert.equal(plan(input, pt - 1, options).status, "impossible");
      for (const [boost, multiplier] of [[0,1], [1,5], [2,10], [3,15]]) {
        const route = plan(input, pt * multiplier, {...options, finishOnly:boost === 0});
        assert.equal(route.status, "found");
        const [leg] = route.segments;
        assert.deepEqual([route.plays, leg.boost, leg.modelScore, leg.ptPerPlay, leg.playMode], [1, boost, score, pt*multiplier, "manual"]);
        assert.deepEqual([points(leg.minScore-1), points(leg.minScore), points(leg.maxScore), points(leg.maxScore+1)], [pt-1, pt, pt, pt+1]);
      }
    }
  }
  for (const invalid of [{server:"cn", autoRemaining:1}, {versusFormula:2}, {versusPlacement:5}, {medleyFirstSong:true}, {festivalFormula:3}]) {
    assert.throws(() => plan(single, 155, {festivalFormula:2, ...invalid}), /UNSUPPORTED_RULES/);
  }
  assert.throws(() => plan(maximize, 155, {festivalFormula:2}), /UNSUPPORTED_RULES/);
});

test("VS placement selects the historical Pt tier before Boosts, score windows and reachability", () => {
  const single = roster();
  Object.assign(single, {eventRule:{kind:"none"}, target:"score"});
  single.cards = single.cards.slice(0, 5);
  single.pointBonusRates = single.pointBonusRates.slice(0, 5);
  single.supportPowers = single.supportPowers.slice(0, 5);
  const score = [...referenceYields(single).values()][0].score;
  for (const formula of [0, 1, 2]) {
    const points = (s, placement) => createEventPointOptions(s, null, {
      eventType:"versus", liveType:"versus", eventFormula:formula,
    }).options.find(o => o.placement === placement && o.liveBoostCount === 0).eventPoint;
    assert.equal(points(score, 4) - points(score, 5), formula === 2 ? 23 : 7);
    for (const placement of [4, 5]) {
      const base = points(score, placement);
      const options = {versusFormula:formula, versusPlacement:placement};
      const route = plan(single, base, options);
      assert.equal(route.status, "found");
      assert.equal(route.plays, 1);
      const [leg] = route.segments;
      assert.equal(leg.modelScore, score);
      assert.equal(leg.ptPerPlay, base);
      assert.equal(points(leg.minScore, placement), base);
      if (leg.minScore) assert.equal(points(leg.minScore - 1, placement), base - 1);
      assert.equal(points(leg.maxScore, placement), base);
      assert.equal(points(leg.maxScore + 1, placement), base + 1);
      assert.equal(plan(single, base - 1, options).status, "impossible");
      const paid = plan(single, 15 * base, {...options, finishOnly:false});
      assert.deepEqual(paid.segments.map(s => [s.boost, s.plays, s.ptPerPlay]), [[3, 1, 15 * base]]);
      if (placement === 4) assert.deepEqual(plan(single, base, {versusFormula:formula}), route);
    }
  }
  for (const placement of [0, 3, 6]) {
    assert.throws(() => plan(single, 100, {versusFormula:2, versusPlacement:placement}), /versusPlacement/);
  }
  assert.throws(() => plan(roster(), 100, {versusPlacement:5}), /versusPlacement/);
});

test("AUTO inputs are checked at the WASM boundary and omitted quota retains manual play", () => {
  const single = roster();
  for (const invalid of [{autoRemaining:1}, {server:"kr",autoRemaining:1}, {server:"cn",autoRemaining:101},
    {server:"en", autoRemaining:0.5}, {server:"tw",autoRemaining:-1}]) {
    assert.throws(() => plan(single, 1000, invalid));
  }
  Object.assign(single, {eventRule:{kind:"none"}, target:"score"});
  assert.throws(() => plan(single, 1000, {server:"cn", versusFormula:2, autoRemaining:1}), /autoRemaining/);
  const result = plan(single, 1000, {server:"cn", versusFormula:2});
  assert.equal(result.autoUsed, 0);
  assert.ok(result.segments.every(s => s.playMode === "manual"));
});

test("AUTO can reach a Pt bin only by changing the non-leader order on the same five cards", () => {
  const single = roster();
  const stats = [[3286,8489,10757],[8663,7535,9460],[6444,11372,5281],[4812,8716,7472],[5698,8713,2047]];
  single.cards = single.cards.slice(0, 5).map((c, i) => ({
    ...c, characterParameter:stats[i], attribute:"pure", bandId:1,
    skillContexts:Object.fromEntries(Object.entries(c.skillContexts).map(([ctx, s]) =>
      [ctx, {...s, behavior:{kind:"neutral"}, isRateUpWithPerfect:false}])),
  }));
  single.areaItems = [{areaItemId:1,targetBandIds:[1],targetAttributes:["pure"],parameterRates:Array(3).fill(0.075)}];
  single.areaConfigurations = [{selectedAreaItemIds:[1]}];
  single.pointBonusRates = single.supportPowers = Array(5).fill(0);
  single.eventRule = {kind:"normal",base:50,divisor:1,formula:2};
  single.song.playLevel = 18;
  single.song.notes = Array.from({length:257}, (_, i) => ({noteId:i, timeSeconds:i * 0.25, isSkillTrigger:i % 45 === 0}));
  single.fever = Array(257).fill(false);

  const ids = [0,1,2,3,4];
  for (const leader of ids) {
    const canonical = ids.filter(i => i !== leader);
    canonical.splice(2, 0, leader);
    assert.equal(referenceAutoScore(single, canonical, 0, "cn"), 770 * 257);
  }
  const needed = referenceAutoScore(single, [4,1,2,0,3], 0, "cn");
  assert.equal(needed, 771 * 257);
  const route = plan(single, needed + 50, {server:"cn", autoRemaining:1});
  assert.equal(route.status, "found");
  assert.equal(route.autoUsed, 1);
  const [leg] = route.segments;
  assert.equal(leg.modelScore, needed);
  assert.equal(referenceAutoScore(single, leg.memberInstanceIds, 0, "cn"), needed);
});

test("an unrepresentable equipped AUTO percentage cannot produce a route or an impossibility proof", () => {
  const single = roster();
  for (const [i, card] of single.cards.entries()) {
    card.characterParameter = [1e-36, 1e-36, 1e-36];
    card.bandId = 1 + i % 2;
    card.attribute = "pure";
  }
  single.pointBonusRates.fill(0);
  single.areaItems = [1, 2].map(areaItemId => ({
    areaItemId, targetBandIds:[1], targetAttributes:["pure"], parameterRates:[2e36, 0, 0],
  }));
  single.areaConfigurations = [{selectedAreaItemIds:[1, 2]}];
  assert.throws(() => plan(single, 50, {server:"cn", autoRemaining:1}), /equipped percentages/);
  single.areaItems[1].targetBandIds = [2];
  const route = plan(single, 50, {server:"cn", autoRemaining:1});
  assert.deepEqual([route.status, route.autoUsed], ["found", 1]);
});

test("bounded mixed routes agree with an independent full-roster enumeration, including changing teams for AUTO", () => {
  const single = roster();
  const byTeam = referenceYields(single);
  const pairs = [...byTeam].map(([key, manual]) => {
    const ids = key.split(",").map(Number);
    const score = referenceAutoScore(single, ids, 0, "cn");
    const percent = Math.round(ids.reduce((n, i) => n + single.pointBonusRates[i], 0) * 100);
    // This fixture uses story formula 0 below its first cap.
    const base = Math.floor(score / single.eventRule.divisor) + single.eventRule.base;
    const auto = base + Math.floor(base * percent / 100);
    return {ids, manual: manual.pt, auto};
  });
  const limit = 3 * Math.max(...pairs.map(p => Math.max(p.manual, p.auto)));
  const possible = Array.from({length:3}, () => new Uint8Array(limit + 1));
  const allAuto = Array.from({length:3}, () => new Uint8Array(limit + 1));
  for (let budget = 0; budget <= 2; budget++) {
    possible[budget][0] = allAuto[budget][0] = 1;
    for (let gap = 1; gap <= limit; gap++) {
      allAuto[budget][gap] = budget > 0 && pairs.some(p => allAuto[budget-1][gap-p.auto]);
      possible[budget][gap] = pairs.some(p => possible[budget][gap-p.manual] || (budget > 0 && possible[budget-1][gap-p.auto]));
    }
  }
  for (const budget of [1,2]) {
    for (let gap = 1; gap <= limit; gap++) {
      const r = plan(single, gap, {server:"cn", autoRemaining:budget});
      assert.equal(r.status, possible[budget][gap] ? "found" : "impossible", `gap ${gap}, budget ${budget}`);
      if (r.status !== "found") continue;
      assert.ok(r.autoUsed <= budget);
      assert.equal(r.segments.at(-1).endPt, 10_000 + gap);
      if (allAuto[budget][gap]) assert.equal(r.plays, r.autoUsed, `all AUTO allowed at ${gap}`);
    }
  }
  const incoming = pairs.find(a => a.manual !== a.auto && pairs.some(b => b.auto === a.manual));
  assert.ok(incoming, "fixture must allow either staying manual or changing to AUTO");
  const result = plan(single, incoming.manual, {
    server:"cn", autoRemaining:1, entryTeam:{configurationIndex:0, memberInstanceIds:incoming.ids},
  });
  assert.deepEqual([result.plays, result.autoUsed, result.changes], [1, 1, 1]);
});

test("two different AUTO yields can finish an odd gap after the initial roster sample", () => {
  const single = roster();
  const template = single.cards[0];
  single.cards = Array.from({ length: 70 }, (_, id) => {
    const character = id % 5;
    const variant = Math.floor(id / 5);
    const power = 800 + 85 * variant + 12 * variant ** 2
      + ((character + 4) * (variant + 3) * (variant + 11)) % 277;
    return {
      ...template, instanceId: id, masterCardId: id + 1, characterId: character + 1,
      characterParameter: [power, power, power], eventParameter: [0, 0, 0],
    };
  });
  single.perfectRate = { numerator: 1, decimalScale: 0 };
  single.pointBonusRates = single.cards.map(() => 0);
  single.supportPowers = single.cards.map(() => 0);
  single.eventRule = { kind: "normal", base: 50, divisor: 115, formula: 2 };

  // The first gap can reuse the highest-power seed. The second requires two
  // yields outside the initial sample, neither interchangeable with that seed.
  const autoPt = ids => 50 + Math.floor(referenceAutoScore(single, ids, 0, "cn") / 115);
  const [peak, second, third] = [[65, 66, 67, 68, 69], [65, 66, 67, 68, 64], [65, 66, 67, 63, 64]].map(autoPt);
  assert.deepEqual([peak, second, third], [1690, 1679, 1648]);
  for (const gap of [peak + second, second + third]) {
    const result = plan(single, gap, { server: "cn", autoRemaining: 2 });
    assert.equal(result.status, "found");
    assert.equal(result.autoUsed, 2, `two AUTO plays can earn ${gap} Pt`);
    assert.equal(result.plays, 2);
    assert.ok(result.segments.every(leg => leg.playMode === "auto" && leg.boost === 0));
    assert.equal(result.segments.at(-1).endPt, 10_000 + gap);
  }
});
