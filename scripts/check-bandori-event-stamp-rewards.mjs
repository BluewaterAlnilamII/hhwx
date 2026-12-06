import assert from "node:assert/strict";

export function checkEventStampRewards(eventId, event, stamps) {
  const servers = ["jp", "en", "tw", "cn"];
  assert.ok(Array.isArray(event.stampRewardId) && event.stampRewardId.length === servers.length,
    `event ${eventId} stampRewardId must use JP/EN/TW/CN slots`);
  let expectedCharacterId = null;
  for (const [slot, stampId] of event.stampRewardId.entries()) {
    if (stampId === null) continue;
    const label = `event ${eventId} ${servers[slot]} stamp ${stampId}`;
    assert.ok(Number.isInteger(stampId) && stampId > 0, `${label} has an invalid ID`);
    const stamp = stamps[stampId];
    assert.ok(stamp && typeof stamp === "object" && !Array.isArray(stamp), `${label} is missing from the Stamps API`);
    assert.ok(Array.isArray(stamp.imageName) && stamp.imageName.length === servers.length, `${label} has invalid image slots`);
    assert.ok(Array.isArray(stamp.characterId) && stamp.characterId.length === servers.length, `${label} has invalid character slots`);
    const imageName = stamp.imageName[slot];
    const characterId = stamp.characterId[slot];
    assert.ok(typeof imageName === "string" && imageName.length > 0, `${label} image is missing`);
    assert.ok(Number.isInteger(characterId) && characterId > 0, `${label} character is missing`);
    expectedCharacterId ??= characterId;
  }
  assert.equal(event.stampCharacterId, expectedCharacterId, `event ${eventId} scalar stamp character changed`);
}
