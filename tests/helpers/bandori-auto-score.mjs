// Direct note-by-note reference for the normalized single-song input, independent
// of the Rust window aggregation and route search. Use the specified formation.
export function referenceAutoScore(single, ids, configuration, server) {
  const members = ids.map(i => single.cards[i]);
  const sum = values => values.reduce((a, b) => a + b, 0);
  const f = Math.fround;
  const items = single.areaConfigurations[configuration].selectedAreaItemIds.map(id => single.areaItems.find(i => i.areaItemId === id));
  const totals = [0, 0, 0];
  for (const card of members) {
    const matching = items.filter(i => i.targetBandIds.includes(card.bandId) && i.targetAttributes.includes(card.attribute));
    for (const [stat, power] of card.characterParameter.entries()) {
      const percent = matching.reduce((s, item) => f(s + f(item.parameterRates[stat] * 100)), 0);
      const adjusted = f(f(power) * f(1 + f(percent / 100)));
      totals[stat] = f(totals[stat] + f(adjusted + f(card.eventParameter[stat])));
    }
  }
  // The client adds performance and visual before adding technique.
  const songPower = f(f(totals[0] + totals[2]) + totals[1]);
  const sameBand = members.every(c => c.bandId === members[0].bandId);
  const sameAttr = members.every(c => c.attribute === members[0].attribute);
  const context = sameBand ? (sameAttr ? "sameBandAndAttribute" : "sameBand") : (sameAttr ? "sameAttribute" : "mixed");
  const skill = members[0].skillContexts[context];
  const { notes, playLevel } = single.song;
  const levelRate = f(1 + f((playLevel - 5) * f(0.01)));
  const base = f(f(f(songPower * levelRate) / notes.length) * 3);
  const perNote = Math.trunc(f(base * (server === "cn" ? 0.5 : 0.75)));
  const windows = [];
  for (const [i, note] of notes.entries()) {
    if (note.isSkillTrigger) {
      const start = Math.max(note.timeSeconds, (windows.at(-1)?.end ?? -Infinity) + 0.75);
      windows.push({ afterIndex: i, start, end: start + skill.durationSeconds, count: 0 });
    }
  }
  return sum(notes.map((note, index) => {
    const window = windows.find(w => index > w.afterIndex && w.start < note.timeSeconds && note.timeSeconds <= w.end);
    if (!window) return perNote;
    window.count++;
    const percent = skill.behavior.activeScoreUpPercent ?? skill.behavior.scoreUpPercent ?? 0;
    let multiplier = f(1 + f(f(percent) / 100));
    if (skill.isRateUpWithPerfect) multiplier = f(multiplier + f(0.5 * Math.min(window.count, 100) / 100));
    return Math.trunc(f(f(perNote) * multiplier));
  }));
}
