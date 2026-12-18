import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { buildMedleySearchInput } from "../src/lib/bandori/medley-foundation/index.ts";
import { initSync, runMedleySearchJson } from "../src/lib/bandori/medley-wasm/pkg/bandori_medley.js";

initSync({ module: readFileSync(new URL(
  "../src/lib/bandori/medley-wasm/pkg/bandori_medley_bg.wasm", import.meta.url,
)) });
const source = JSON.parse(readFileSync(new URL(
  "./fixtures/bandori-medley-foundation-source-v1.json", import.meta.url,
), "utf8"));
source.schemaVersion = "hhwx-medley-search-source-v1";
delete source.teams;
delete source.selectedAreaItemIds;
const input = buildMedleySearchInput(source);

function run(value = input, {
  budget = 64 * 1024 * 1024, stop = () => undefined,
  incumbent = () => {}, finished = () => {},
} = {}) {
  return JSON.parse(runMedleySearchJson(JSON.stringify(value), budget, stop, incumbent, finished));
}

test("committed WASM returns the public fixture's exact score, tie winner and hydrated orders", () => {
  // Scores are independently retained in bandori-medley-reference/src/scoring.rs.
  // All cards have identical stats/skills, so the canonical smallest legal teams win ties.
  const teams = [
    { slot: 0, memberInstanceIds: [1, 2, 0, 3, 4], averageScore: 116940 },
    { slot: 1, memberInstanceIds: [6, 7, 5, 8, 9], averageScore: 116940 },
    { slot: 2, memberInstanceIds: [11, 12, 10, 13, 14], averageScore: 117134 },
  ];
  for (const budget of [16384, 64 * 1024 * 1024]) {
    const improvements = [];
    let finished = 0;
    const result = run(input, {
      budget,
      incumbent: (json) => {
        assert.equal(finished, 0);
        improvements.push(JSON.parse(json));
      },
      finished: () => { finished += 1; },
    });
    assert.equal(result.outcome.status, "exact");
    assert.deepEqual(result.outcome.best, { selectedAreaItemIds: [], teams, totalAverageScore: 351014 });
    assert.equal(finished, 1);
    assert.ok(improvements.length > 0);
    assert.equal(improvements.at(-1).totalAverageScore, 351014);
    for (let index = 1; index < improvements.length; index += 1) {
      assert.ok(improvements[index].totalAverageScore > improvements[index - 1].totalAverageScore);
    }
    const hydrated = result.hydration.candidates[0];
    assert.deepEqual(hydrated.selectedAreaItemIds, []);
    assert.equal(hydrated.totalMinimumScore, 351014);
    assert.equal(hydrated.totalAverageScore, 351014);
    assert.equal(hydrated.totalMaximumScore, 351014);
    for (const [slot, team] of hydrated.teams.entries()) {
      assert.equal(team.slot, slot);
      assert.deepEqual(team.memberInstanceIds, teams[slot].memberInstanceIds);
      assert.equal(team.parameters.deckTotalParameter, 17250);
      assert.equal(team.minimumScore, teams[slot].averageScore);
      assert.equal(team.averageScore, teams[slot].averageScore);
      assert.equal(team.maximumScore, teams[slot].averageScore);
      // The settled score tie prefers the smallest leader. Peak ties prefer
      // lexicographic members, so even the encore can change.
      const peak = [...team.memberInstanceIds].sort((a, b) => a - b);
      assert.deepEqual(team.peakMemberInstanceIds, peak);
      assert.equal(team.peakAverageScore, team.averageScore);
      assert.deepEqual(team.bestSkillOrderMemberInstanceIds, [0,1,2,4,3,2].map(i => peak[i]));
      assert.equal(team.currentMaximumProbabilityNumerator, 1024);
      assert.equal(team.maximumScoreOrderCount, 1024);
      assert.equal(team.scoreOrderCount, 1024);
    }
  }
});

test("medley seating and hydration agree with all 1,024 shuffle paths on mixed queued skills", () => {
  const mixed = structuredClone(input);
  mixed.perfectRate = { numerator: 1, decimalScale: 0 };
  for (const card of mixed.cards) {
    // Every legal team uses exactly one copy of each of these five skills.
    const i = card.instanceId % 5;
    card.characterId = i + 1;
    for (const skill of Object.values(card.skillContexts)) {
      skill.durationSeconds = 1 + i / 4;
      skill.behavior.scoreUpPercent = 50 + i * 20;
      skill.isRateUpWithPerfect = i === 1;
    }
  }
  for (const song of mixed.songs) {
    song.notes = Array.from({ length: 32 }, (_, noteId) => ({
      noteId, timeSeconds: noteId / 2, isSkillTrigger: noteId <= 10 && noteId % 2 === 0,
    }));
  }
  const paths = Array.from({ length: 1024 }, (_, path) => {
    const order = [0, 1, 2, 3, 4];
    for (let i = 0; i < 5; ++i) {
      const [actor] = order.splice(i, 1);
      order.splice(path % 4, 0, actor);
      path = Math.floor(path / 4);
    }
    return [...order, 2];
  });
  const permutations = ids => ids.length === 0 ? [[]] : ids.flatMap(
    id => permutations(ids.filter(i => i !== id)).map(tail => [id, ...tail]),
  );
  const result = run(mixed);
  assert.equal(result.outcome.status, "exact");
  for (const team of result.hydration.candidates[0].teams) {
    const song = mixed.songs[team.slot];
    const coefficient = (3 + 0.03 * (song.playLevel - 5)) / 32;
    const bases = song.notes.map(({ noteId }) => {
      const combo = team.slot * 32 + noteId + 1;
      return Math.floor(17250 * coefficient * (combo <= 20 ? 1 : combo <= 50 ? 1.01 : 1.02) * 1.1);
    });
    function replay(actors) {
      let ready = 0;
      let score = bases.reduce((a, b) => a + b, 0);
      for (const [i, id] of actors.entries()) {
        const skill = mixed.cards[id].skillContexts.mixed;
        const start = Math.max(i, ready);
        const end = start + skill.durationSeconds;
        let count = 0;
        for (let j = 2 * i + 1; j < 32 && j / 2 <= end; ++j) {
          if (j / 2 < start) continue;
          const percent = skill.behavior.scoreUpPercent + (skill.isRateUpWithPerfect ? ++count * 0.5 : 0);
          score += Math.floor(bases[j] * (1 + percent / 100)) - bases[j];
        }
        ready = end + 0.75;
      }
      return score;
    }
    const ids = [...team.memberInstanceIds].sort((a, b) => a - b);
    const ranked = permutations(ids).map(formation => {
      const scores = paths.map(order => replay(order.map(p => formation[p])));
      const numerator = scores.reduce((a, b) => a + b, 0);
      const maximum = Math.max(...scores);
      const count = scores.filter(score => score === maximum).length;
      return { formation, scores, numerator, average: Math.floor(numerator / 1024), maximum, count };
    });
    // Stable sorting starts from all 120 formations in ascending ID order.
    const peak = ranked.toSorted((a, b) => b.maximum - a.maximum || b.count - a.count || b.numerator - a.numerator)[0];
    ranked.sort((a, b) => b.average - a.average || a.formation[2] - b.formation[2] || b.numerator - a.numerator);
    const best = ranked[0];
    assert.deepEqual(team.memberInstanceIds, best.formation);
    assert.equal(team.averageScore, best.average);
    assert.equal(team.minimumScore, Math.min(...best.scores));
    assert.equal(team.maximumScore, peak.maximum);
    assert.deepEqual(team.peakMemberInstanceIds, peak.formation);
    assert.equal(team.peakAverageScore, peak.average);
    assert.equal(team.currentMaximumProbabilityNumerator, best.maximum === peak.maximum ? best.count : 0);
    const actual = team.bestSkillOrderMemberInstanceIds;
    assert.equal(actual[5], peak.formation[2]);
    assert.ok(paths.some(path => path.every((position, i) => peak.formation[position] === actual[i])));
    assert.equal(replay(actual), peak.maximum);
    assert.equal(team.maximumScoreOrderCount, peak.count);
    assert.ok(team.maximumScoreOrderCount < 1024);
    assert.equal(team.scoreOrderCount, 1024);
  }
});

test("a peak requiring another leader is unreachable in the selected medley lineup", () => {
  const changed = structuredClone(input);
  changed.perfectRate = { numerator: 1, decimalScale: 0 };
  const specs = [[1.5, 125], [2, 100], [2.25, 70], [1.75, 120], [0.25, 90]];
  for (const card of changed.cards) {
    const i = card.instanceId % 5;
    card.characterId = i + 1;
    for (const skill of Object.values(card.skillContexts)) {
      [skill.durationSeconds, skill.behavior.scoreUpPercent] = specs[i];
      skill.isRateUpWithPerfect = i === 1;
    }
  }
  for (const song of changed.songs) {
    song.notes = Array.from({ length: 27 }, (_, noteId) => ({
      noteId, timeSeconds: noteId < 12 ? noteId : 12 + (noteId - 12) / 3,
      isSkillTrigger: noteId <= 10 && noteId % 2 === 0,
    }));
  }
  const result = run(changed);
  assert.equal(result.outcome.status, "exact");
  for (const team of result.hydration.candidates[0].teams) {
    assert.notEqual(team.memberInstanceIds[2], team.peakMemberInstanceIds[2]);
    assert.equal(team.bestSkillOrderMemberInstanceIds[5], team.peakMemberInstanceIds[2]);
    assert.equal(team.currentMaximumProbabilityNumerator, 0);
    assert.equal(team.maximumScoreOrderCount, 19);
    assert.ok(team.peakAverageScore < team.averageScore);
  }
});

test("committed WASM preserves controlled stop reasons and an empty result", () => {
  for (const reason of ["timed_out", "cancelled", "memory_exhausted"]) {
    const result = run(input, reason === "memory_exhausted"
      ? { budget: 0 } : { stop: () => reason });
    assert.equal(result.outcome.status, "incomplete");
    assert.equal(result.outcome.reason, reason);
    assert.equal(result.outcome.bestSoFar, null);
    assert.deepEqual(result.hydration.candidates, []);
  }
});

test("committed WASM hydrates a best-so-far result without certifying it", () => {
  let improved = false;
  const result = run(input, {
    stop: () => improved ? "timed_out" : undefined,
    incumbent: () => { improved = true; },
  });
  assert.equal(result.outcome.status, "incomplete");
  assert.equal(result.outcome.reason, "timed_out");
  assert.ok(result.outcome.bestSoFar);
  assert.equal(result.hydration.candidates[0].totalAverageScore, result.outcome.bestSoFar.totalAverageScore);
});

test("committed WASM proves infeasibility when fewer than fifteen cards are eligible", () => {
  const excluded = structuredClone(input);
  excluded.cards[0].isExcluded = true;
  const result = run(excluded);
  assert.equal(result.outcome.status, "exact");
  assert.equal(result.outcome.best, null);
  assert.deepEqual(result.hydration.candidates, []);
});

test("committed WASM rejects obsolete and unknown scoring rules before search", () => {
  for (const scoringRulesVersion of ["hhwx-medley-bestdori-v3", "hhwx-medley-bestdori-v4", "hhwx-medley-bestdori-v5", "unsupported"]) {
    assert.throws(() => run({ ...input, scoringRulesVersion }), (error) => {
      const parsed = JSON.parse(error);
      assert.equal(parsed.code, "UNSUPPORTED_RULES");
      assert.equal(parsed.path, "scoringRulesVersion");
      return true;
    });
  }
});

test("medley search scores continued-PERFECT skills regardless of master effect order", () => {
  const score = { activateEffectValue: 90, activateCondition: "good" };
  const continued = { activateEffectValue: 110, activateCondition: "perfect" };
  const scores = [];
  for (const effects of [
    { score, score_continued_note_judge: continued },
    { score_continued_note_judge: continued, score },
  ]) {
    const variant = structuredClone(source);
    variant.skillsById[1].activationEffect.activateEffectTypes = effects;
    const normalized = buildMedleySearchInput(variant);
    assert.deepEqual(normalized.cards[0].skillContexts.mixed.behavior, {
      kind: "continued_perfect", activeScoreUpPercent: 110, fallbackScoreUpPercent: 90,
    });
    const result = run(normalized);
    assert.equal(result.outcome.status, "exact");
    scores.push(result.outcome.best.totalAverageScore);
  }
  assert.equal(scores[0], scores[1]);
});
