import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import {
  buildBandoriCardCatalog,
  filterBandoriCardCatalog,
} from "../src/lib/bandori/cards/picker-catalog.ts";
import { expandBandoriCardCatalog } from "../src/lib/bandori/cards/catalog.ts";
import {
  normalizeAccountAvatarCardServer,
  resolveStoredAccountAvatarCardIdentity,
} from "../src/lib/account-avatar-card.ts";
import { pickGameProfileCardName } from "../src/lib/bandori/cards/game-profile-card.ts";
import { bandoriMasterTransforms } from "../src/lib/bandori/cards/master.ts";
import { parseBandoriCardServerQuery } from "../src/lib/bandori/cards/api-query.ts";
import {
  normalizeBandoriSkillLabel,
  resolveBandoriSkillLabel,
} from "../src/lib/bandori-skill-label.ts";
import {
  isKnownBandoriCardEntityCollision,
  materializeBandoriCardForServer,
  materializeBandoriCardMapForServerWithJpFallback,
  normalizeBandoriCardServer,
  resolveBandoriCardForServer,
  resolveBandoriCardForServerWithRegionalFallback,
  resolveBandoriCardMapForServer,
  resolveBandoriCardMapForServerWithJpFallback,
  validateBandoriCardServerExtensions,
} from "../src/lib/bandori/cards/regional-extensions.ts";
import {
  getBandoriRegionalDisplayOrder,
  getBandoriRegionalPreferenceOrder,
  getBandoriServerLanguageTag,
  normalizeBandoriServer,
  pickBandoriRegionalText,
  pickBandoriRegionalTextWithServer,
} from "../src/lib/bandori-server.ts";

const readSource = (path) => readFile(new URL(`../${path}`, import.meta.url), "utf8");

test("Cards Master transform consumes cards directly from the API data envelope", () => {
  const card = {
    characterId: 1,
    rarity: 5,
    resourceSetName: "res001",
  };

  assert.deepEqual(
    bandoriMasterTransforms.cards({ success: true, data: { "10048": card } }),
    { "10048": card },
  );
  assert.throws(
    () => bandoriMasterTransforms.cards({
      success: true,
      data: { payload: { "10048": card } },
    }),
    /invalid card record: payload/u,
  );
  assert.throws(
    () => bandoriMasterTransforms.cards({ success: false }),
    /invalid dataset/u,
  );
});

test("regional display values use preferred server then JP, EN, TW, CN fallback", () => {
  assert.equal(normalizeBandoriServer("0"), 0);
  assert.equal(normalizeBandoriServer("3"), 3);
  assert.equal(normalizeBandoriServer("03"), null);
  assert.equal(normalizeBandoriServer("cn"), null);
  assert.deepEqual(getBandoriRegionalPreferenceOrder(3), [3, 0, 1, 2]);
  assert.deepEqual(getBandoriRegionalPreferenceOrder(2), [2, 0, 1, 3]);
  assert.deepEqual(getBandoriRegionalDisplayOrder(3, 1), [1, 3, 0, 2]);
  assert.deepEqual(getBandoriRegionalDisplayOrder(1, 1), [1, 0, 2, 3]);
  assert.equal(pickBandoriRegionalText(["JP", "EN", "", "CN"], 3), "CN");
  assert.equal(pickBandoriRegionalText(["JP", "EN", "", "CN"], 3, 1), "EN");
  assert.equal(pickBandoriRegionalText(["JP", "EN", "", ""], 3), "JP");
  assert.equal(pickBandoriRegionalText(["", "EN", "", ""], 2), "EN");
  assert.equal(
    pickGameProfileCardName(
      1,
      { prefix: ["JP Card", "EN Card", "TW Card", "CN Card"] },
      3,
      "en",
      1,
    ),
    "EN Card",
  );
  assert.equal(
    normalizeBandoriSkillLabel(
      { description: ["JP skill", "EN skill", "TW skill", "CN skill"] },
      1,
      1,
      3,
      1,
    ),
    "EN skill",
  );
  assert.deepEqual(
    [0, 1, 2, 3].map((server) => getBandoriServerLanguageTag(server)),
    ["ja", "en", "zh-Hant", "zh-Hans"],
  );
  for (const [server, languageTag] of ["ja", "en", "zh-Hant", "zh-Hans"].entries()) {
    assert.deepEqual(
      resolveBandoriSkillLabel(
        { description: ["JP skill", "EN skill", "TW skill", "CN skill"] },
        1,
        1,
        server,
        server,
      ),
      {
        label: ["JP skill", "EN skill", "TW skill", "CN skill"][server],
        languageTag,
      },
    );
  }
  assert.deepEqual(
    pickBandoriRegionalTextWithServer(["JP skill", "EN skill", null, "CN skill"], 3, 2),
    { text: "CN skill", server: 3 },
  );
  assert.deepEqual(
    resolveBandoriSkillLabel(
      { description: ["JP skill", "EN skill", null, "CN skill"] },
      1,
      1,
      3,
      2,
    ),
    { label: "CN skill", languageTag: "zh-Hans" },
  );
});

test("regional skill descriptions keep units from their own templates", () => {
  const singlePlaceholderSkill = {
    duration: [5, 5.6, 6.2, 6.8, 7.5],
    description: [
      "{0}秒間 スコアが110%UPする",
      "Score increased by 110% for {0} secs",
      "{0} 秒內 分數提升110%",
      "{0}秒内 得分提升110%",
    ],
  };

  assert.equal(
    normalizeBandoriSkillLabel(singlePlaceholderSkill, 5, 1, 0, 0),
    "7.5秒間 スコアが110%UPする",
  );
  assert.equal(
    normalizeBandoriSkillLabel(singlePlaceholderSkill, 5, 1, 1, 1),
    "Score increased by 110% for 7.5 secs",
  );
  assert.equal(
    normalizeBandoriSkillLabel(singlePlaceholderSkill, 5, 1, 2, 2),
    "7.5 秒內 分數提升110%",
  );
  assert.equal(
    normalizeBandoriSkillLabel(singlePlaceholderSkill, 5, 1, 3, 3),
    "7.5秒内 得分提升110%",
  );

  const secondaryPlaceholderSkill = {
    duration: [5, 5.6, 6.2, 6.8, 7.5],
    description: [
      "ライフが{0}回復し、{1}秒間 スコアが110%UPする",
      "Life restored by {0} and Score increased by 110% for {1} seconds",
      null,
      "回复{0}生命值，{1}秒内 得分提升110%",
    ],
    onceEffect: {
      onceEffectValue: [200, 250, 300, 350, 450],
    },
  };

  assert.equal(
    normalizeBandoriSkillLabel(secondaryPlaceholderSkill, 5, 1, 0, 0),
    "ライフが450回復し、7.5秒間 スコアが110%UPする",
  );
  assert.equal(
    normalizeBandoriSkillLabel(secondaryPlaceholderSkill, 5, 1, 1, 1),
    "Life restored by 450 and Score increased by 110% for 7.5 seconds",
  );
  assert.equal(
    normalizeBandoriSkillLabel(secondaryPlaceholderSkill, 5, 1, 3, 3),
    "回复450生命值，7.5秒内 得分提升110%",
  );
});

test("missing skill descriptions use the caller-provided localized fallback", () => {
  assert.deepEqual(
    resolveBandoriSkillLabel(undefined, 1, 1, 3, 3, "本地化技能占位"),
    { label: "本地化技能占位", languageTag: "zh-Hans" },
  );
  assert.equal(normalizeBandoriSkillLabel(undefined, 1, 1, 1, 1, "Localized skill fallback"), "Localized skill fallback");
});

test("master cards list and detail routes expose direct data without storage metadata", async () => {
  const listRoute = await readSource("src/app/api/bandori/master/[dataset]/route.ts");
  const detailRoute = await readSource("src/app/api/bandori/master/cards/[cardId]/route.ts");
  const masterApi = await readSource("src/lib/bandori-master-api.ts");

  assert.match(listRoute, /readBandoriCardsApiDatasetForServer/u);
  assert.match(listRoute, /return jsonSuccess\(cards,/u);
  assert.doesNotMatch(listRoute, /jsonSuccess\(\{[^}]*payload/u);
  assert.match(detailRoute, /readBandoriCardApiDetailForServer/u);
  assert.match(detailRoute, /return jsonSuccess\(result,/u);
  assert.doesNotMatch(detailRoute, /jsonSuccess\(\{\s*\.\.\.result,\s*cardId\s*\}/u);
  assert.match(listRoute, /rejectUnsupportedBandoriMasterQuery/u);
  assert.match(detailRoute, /rejectUnsupportedBandoriMasterQuery/u);
  assert.match(masterApi, /"BANDORI_MASTER_QUERY_INVALID"/u);
  assert.doesNotMatch(masterApi, /Response\.redirect/u);
});

test("legacy sparse cards route is deleted", async () => {
  await assert.rejects(
    readSource("src/app/api/bandori/cards/route.ts"),
    /ENOENT/u,
  );
});

test("card consumers share the canonical Cards dataset without the sparse route", async () => {
  const worker = await readSource("src/app/[locale]/bandori/teambuilder/team-search-worker.ts");
  const comments = await readSource("src/lib/comments/comments-server.ts");
  const profile = await readSource("src/app/api/account/profile/route.ts");
  const avatarControl = await readSource("src/app/[locale]/account/AccountAvatarCardControl.tsx");
  const picker = await readSource("src/components/bandori/card-picker/BandoriCardPicker.tsx");
  const cardsHook = await readSource("src/hooks/useBandoriCardsMaster.ts");
  const pickerDialog = await readSource("src/components/bandori/card-picker/BandoriCardPickerDialog.tsx");

  assert.match(worker, /type CardsResponse = Record</u);
  assert.match(worker, /normalizeCachedCardsResponse/u);
  assert.match(worker, /getCalculationCardsForProfileServer/u);
  assert.match(worker, /resolvedCardsBySource/u);
  assert.doesNotMatch(comments, /readBandoriCardsApiDataset\(\)/u);
  assert.doesNotMatch(comments, /fetchBestdoriMasterDataset\("cards"\)/u);
  assert.match(profile, /readBandoriCardApiDetail\(String\(cardId\)\)/u);
  assert.doesNotMatch(profile, /readBandoriCardsApiDataset/u);
  assert.match(profile, /ACCOUNT_AVATAR_CARD_SERVER_REQUIRED/u);
  assert.match(profile, /materializeBandoriCardForServer/u);
  assert.match(profile, /avatar_card_server: avatarCardServer/u);
  assert.doesNotMatch(profile, /fetchBestdoriMasterDataset\("cards"\)/u);
  assert.match(avatarControl, /avatarCardServer: draftValue\?\.entityServer/u);
  assert.doesNotMatch(avatarControl, /excludeEntityCollisions/u);
  assert.match(
    picker,
    /useBandoriCardsMaster\(\s*server,\s*providedCardMetadata === undefined,\s*missingCardFallback,\s*\)/u,
  );
  assert.match(picker, /entityServer: card\.entityServer/u);
  assert.doesNotMatch(picker, /\/api\/bandori\/(?:master\/)?cards\b/u);
  assert.match(cardsHook, /"\/api\/bandori\/master\/cards"/u);
  assert.doesNotMatch(cardsHook, /[?&]server=/u);
  assert.match(pickerDialog, /server=\{server\}/u);
});

test("avatar collision identity is persisted and propagated to public avatar consumers", async () => {
  const [
    migration,
    identityMigration,
    schema,
    comments,
    commentContract,
    commentItem,
    toolbar,
    avatar,
  ] = await Promise.all([
    readSource("supabase/migrations/20260724100812_add_avatar_card_server.sql"),
    readSource("supabase/migrations/20260724185700_enforce_avatar_card_identity.sql"),
    readSource("supabase/schema/auth_schema.sql"),
    readSource("src/lib/comments/comments-server.ts"),
    readSource("src/lib/comments/comment-contract.ts"),
    readSource("src/components/comments/CommentItem.tsx"),
    readSource("src/components/Toolbar.tsx"),
    readSource("src/components/account/AccountCardAvatar.tsx"),
  ]);

  assert.match(migration, /ADD COLUMN IF NOT EXISTS avatar_card_server SMALLINT/u);
  assert.match(migration, /avatar_card_server IN \(1, 3\)/u);
  assert.match(identityMigration, /avatar_card_id BETWEEN 10001 AND 10010/u);
  assert.match(identityMigration, /avatar_card_id NOT BETWEEN 10001 AND 10010/u);
  assert.match(identityMigration, /NOTIFY pgrst, 'reload schema'/u);
  assert.match(schema, /avatar_card_server\s+SMALLINT/u);
  assert.match(comments, /avatar_card_server/u);
  assert.match(commentContract, /entityServer: BandoriServer \| null/u);
  assert.match(commentItem, /entityServer=\{comment\.avatar\.entityServer\}/u);
  assert.match(toolbar, /avatarCardServer/u);
  assert.match(avatar, /useBandoriCardsMaster\(\s*entityServer \?\? undefined/u);
});

test("avatar entity normalization keeps only explicit EN/CN collision identities", () => {
  assert.equal(normalizeAccountAvatarCardServer(10001, 1), 1);
  assert.equal(normalizeAccountAvatarCardServer(10001, "3"), 3);
  assert.equal(normalizeAccountAvatarCardServer(10001, 0), null);
  assert.equal(normalizeAccountAvatarCardServer(9999, 3), null);
  assert.deepEqual(resolveStoredAccountAvatarCardIdentity(10001, null), {
    cardId: 1,
    entityServer: null,
  });
  assert.deepEqual(resolveStoredAccountAvatarCardIdentity(10001, 3), {
    cardId: 10001,
    entityServer: 3,
  });
  assert.deepEqual(resolveStoredAccountAvatarCardIdentity(9999, 3), {
    cardId: 9999,
    entityServer: null,
  });
});

test("profile-bound card displays receive profile server context without changing event bonus cards", async () => {
  const [
    profileCardsPage,
    teamBuilderPage,
    eventBonusPanel,
    preferencesPanel,
    profileEntries,
    pickerDialog,
    picker,
  ] = await Promise.all([
    readSource("src/app/[locale]/bandori/game-profiles/[profileId]/cards/page.tsx"),
    readSource("src/app/[locale]/bandori/teambuilder/page.tsx"),
    readSource("src/components/bandori/BandoriEventBonusPanel.tsx"),
    readSource("src/app/[locale]/bandori/teambuilder/CardPreferencesPanel.tsx"),
    readSource("src/hooks/useBandoriProfileCardEntries.ts"),
    readSource("src/components/bandori/card-picker/BandoriCardPickerDialog.tsx"),
    readSource("src/components/bandori/card-picker/BandoriCardPicker.tsx"),
  ]);

  assert.match(profileCardsPage, /displayServer=\{profileServer\}/u);
  assert.match(profileCardsPage, /displayServer: profileServer/u);
  assert.match(teamBuilderPage, /displayServer=\{selectedProfileCardServer\}/u);
  assert.match(teamBuilderPage, /canonicalData: canonicalCards/u);
  assert.match(teamBuilderPage, /useBandoriCardsMaster\(selectedProfileCardServer, true, "jp"\)/u);
  assert.match(teamBuilderPage, /<BandoriEventBonusPanel\b[^>]*cardMetadata=\{canonicalCardMetadata\}/u);
  assert.match(teamBuilderPage, /<TeamBuilderCardPreferencesPanel[\s\S]*?cardMetadata=\{profileCardMetadata\}/u);
  assert.match(preferencesPanel, /displayServer: BandoriServer/u);
  assert.match(profileEntries, /displayServer: BandoriServer/u);
  assert.match(pickerDialog, /missingCardFallback=\{missingCardFallback\}/u);
  assert.match(pickerDialog, /canonicalCardMetadata=\{canonicalCardMetadata\}/u);
  assert.match(picker, /missingCardFallback === "jp"/u);
  assert.match(picker, /availabilityScope: availableServers/u);
  assert.match(picker, /pickAvailableBandoriServer\(card\.availableServers, server \?\? preferredServer\)/u);
  assert.match(profileCardsPage, /missingCardFallback="none"/u);
  assert.match(teamBuilderPage, /missingCardFallback="jp"/u);
  assert.match(profileCardsPage, /cardMetadata=\{cardMetadata\}/u);
  assert.match(teamBuilderPage, /cardMetadata=\{profileCardMetadata\}/u);
  assert.match(teamBuilderPage, /useBandoriProfileCardEntries\(\{[^}]*cardMetadata: profileCardMetadata,[^}]*canonicalCardMetadata,[^}]*displayServer: selectedProfileCardServer/u);
  assert.match(eventBonusPanel, /<BandoriCardTile[\s\S]*?server=\{preferredServer\}/u);
});

test("team builder includes every JP card missing from another server without using release dates", () => {
  const jpOnlyCard = {
    characterId: 1,
    rarity: 5,
    releasedAt: [100, null, null, null],
    resourceSetName: "res001999",
    skillId: 10,
    serverExtensions: [{}, null, null, null],
  };
  const regionalCard = {
    characterId: 2,
    rarity: 5,
    releasedAt: [200, 300, null, null],
    resourceSetName: "res002999",
    skillId: 20,
    serverExtensions: [{}, { skillId: 21 }, null, null],
  };
  const cnOnlyCard = {
    characterId: 3,
    rarity: 2,
    releasedAt: [null, null, null, 50],
    resourceSetName: "res003999",
    skillId: 30,
    serverExtensions: [null, null, null, {}],
  };
  const cards = {
    "1": jpOnlyCard,
    "2": regionalCard,
    "3": cnOnlyCard,
  };

  assert.deepEqual(resolveBandoriCardMapForServer(cards, 1), {
    "2": {
      characterId: 2,
      rarity: 5,
      releasedAt: [200, 300, null, null],
      resourceSetName: "res002999",
      skillId: 21,
    },
  });
  const enCards = resolveBandoriCardMapForServerWithJpFallback(cards, 1);
  assert.equal(enCards["1"], jpOnlyCard);
  assert.equal(enCards["2"].skillId, 21);
  assert.equal(enCards["3"], undefined);

  assert.deepEqual(materializeBandoriCardMapForServerWithJpFallback(cards, 3), {
    "1": {
      characterId: 1,
      rarity: 5,
      releasedAt: [100, null, null, null],
      resourceSetName: "res001999",
      skillId: 10,
    },
    "2": {
      characterId: 2,
      rarity: 5,
      releasedAt: [200, 300, null, null],
      resourceSetName: "res002999",
      skillId: 20,
    },
    "3": {
      characterId: 3,
      rarity: 2,
      releasedAt: [null, null, null, 50],
      resourceSetName: "res003999",
      skillId: 30,
    },
  });

  const collision = {
    characterId: 21,
    rarity: 2,
    resourceSetName: "res021500",
    type: "campaign",
    serverExtensions: [null, {}, null, {
      characterId: 22,
      resourceSetName: "res022900",
      type: "limited",
    }],
  };
  assert.deepEqual(resolveBandoriCardMapForServerWithJpFallback({ "10001": collision }, 2), {});
  assert.equal(resolveBandoriCardForServerWithRegionalFallback(collision, 2)?.characterId, 21);
  assert.equal(resolveBandoriCardForServerWithRegionalFallback(cnOnlyCard, 1)?.characterId, 3);
});

test("avatar picker expands every registered collision into distinct EN and CN resources", () => {
  const resources = [
    [10001, 21, "res021500", 22, "res022900"],
    [10002, 22, "res022500", 5, "res005900"],
    [10003, 23, "res023500", 7, "res007900"],
    [10004, 24, "res024500", 13, "res013900"],
    [10005, 25, "res025500", 16, "res016900"],
    [10006, 5, "res005501", 24, "res024900"],
    [10007, 24, "res024501", 18, "res018900"],
    [10008, 17, "res017501", 14, "res014900"],
    [10009, 11, "res011501", 18, "res018901"],
    [10010, 13, "res013501", 25, "res025900"],
  ];
  const cards = Object.fromEntries(resources.map(([
    cardId,
    enCharacterId,
    enResourceSetName,
    cnCharacterId,
    cnResourceSetName,
  ]) => [String(cardId), {
    characterId: enCharacterId,
    skillId: 1,
    rarity: 2,
    attribute: "powerful",
    levelLimit: 30,
    resourceSetName: enResourceSetName,
    prefix: ["", `EN ${cardId}`, "", `CN ${cardId}`],
    releasedAt: [null, 1, null, 1],
    stat: {},
    type: "campaign",
    serverExtensions: [
      null,
      {},
      null,
      {
        characterId: cnCharacterId,
        resourceSetName: cnResourceSetName,
        type: "limited",
      },
    ],
  }]));
  const characters = Object.fromEntries(
    Array.from(new Set(resources.flatMap(([, enCharacterId, , cnCharacterId]) => [
      enCharacterId,
      cnCharacterId,
    ]))).map((characterId) => [String(characterId), {
      bandId: 1,
      nickname: ["", `EN Character ${characterId}`, "", `CN Character ${characterId}`],
    }]),
  );

  const catalog = buildBandoriCardCatalog(cards, characters, 3, true);
  assert.equal(catalog.length, 20);
  for (const [cardId, , enResourceSetName, , cnResourceSetName] of resources) {
    const entries = catalog.filter((entry) => entry.cardId === cardId);
    assert.deepEqual(entries.map((entry) => entry.cardRef).sort(), [
      `1:${cardId}`,
      `3:${cardId}`,
    ]);
    assert.deepEqual(entries.map((entry) => entry.resourceSetName).sort(), [
      enResourceSetName,
      cnResourceSetName,
    ].sort());
  }
});

test("server-scoped picker exposes JP fallback alongside the profile server", () => {
  const canonicalCards = {
    "1": {
      characterId: 1,
      rarity: 4,
      attribute: "cool",
      levelLimit: 50,
      resourceSetName: "res001001",
      serverExtensions: [{}, null, null, null],
    },
    "2": {
      characterId: 1,
      rarity: 4,
      attribute: "cool",
      levelLimit: 50,
      resourceSetName: "res001002",
      serverExtensions: [{}, null, null, {}],
    },
    "3": {
      characterId: 1,
      rarity: 4,
      attribute: "cool",
      levelLimit: 50,
      resourceSetName: "res001003",
      serverExtensions: [null, {}, null, null],
    },
  };
  const displayCards = materializeBandoriCardMapForServerWithJpFallback(
    canonicalCards,
    3,
  );
  const catalog = buildBandoriCardCatalog(
    displayCards,
    { "1": { bandId: 1 } },
    3,
    false,
    3,
    undefined,
    { canonicalCards, availabilityScope: [3, 0] },
  );
  const filter = {
    query: "",
    servers: [3, 0],
    bandIds: [1],
    attributes: ["cool"],
    rarities: [4],
    characterIds: [1],
    sortBy: "id",
    sortDirection: "asc",
  };

  assert.deepEqual(Object.keys(displayCards), ["1", "2"]);
  assert.deepEqual(catalog.find((card) => card.cardId === 1).availableServers, [0]);
  assert.deepEqual(catalog.find((card) => card.cardId === 2).availableServers, [0, 3]);
  assert.deepEqual(
    filterBandoriCardCatalog(catalog, filter).map((card) => card.cardId),
    [1, 2],
  );
  assert.deepEqual(
    filterBandoriCardCatalog(catalog, { ...filter, servers: [3] }).map((card) => card.cardId),
    [2],
  );
  assert.deepEqual(
    filterBandoriCardCatalog(catalog, { ...filter, servers: [0] }).map((card) => card.cardId),
    [1, 2],
  );
});

test("all Master consumers reuse the positive-increment training predicate", async () => {
  const paths = [
    "src/lib/bandori/cards/catalog.ts",
    "src/app/api/account/profile/route.ts",
    "src/lib/bandori/cards/game-profile-card.ts",
    "src/app/[locale]/bandori/teambuilder/team-search-worker.ts",
  ];
  const sources = await Promise.all(paths.map(readSource));

  for (const source of sources) {
    assert.match(source, /hasTrainedCardArt/u);
    assert.doesNotMatch(source, /Boolean\([^)]*stat\?\.training/u);
    assert.doesNotMatch(source, /typeof [^\n]*training === "object"/u);
    assert.doesNotMatch(source, /isRecord\([^\n]*stat\.training/u);
  }
});

test("card server extensions use fixed four-slot shallow overrides", () => {
  const canonicalStat = {
    "1": { performance: 1, technique: 2, visual: 3 },
    training: { performance: 0, technique: 0, visual: 0 },
  };
  const enStat = {
    "1": { performance: 1, technique: 3, visual: 2 },
  };
  const card = {
    characterId: 1,
    attribute: "cool",
    skillId: 4,
    type: "limited",
    stat: canonicalStat,
    serverExtensions: [
      {},
      { episodes: null, stat: enStat },
      { attribute: "powerful", skillId: 7 },
      null,
    ],
    episodes: [{ title: "canonical" }],
  };

  validateBandoriCardServerExtensions(card);
  assert.equal(resolveBandoriCardForServer(card, 0), card);
  const enCard = resolveBandoriCardForServer(card, 1);
  assert.deepEqual(enCard?.stat, enStat);
  assert.equal(Object.hasOwn(enCard, "episodes"), false);
  assert.deepEqual(resolveBandoriCardForServer(card, 2), {
    characterId: 1,
    attribute: "powerful",
    skillId: 7,
    type: "limited",
    stat: canonicalStat,
    episodes: [{ title: "canonical" }],
  });
  assert.equal(resolveBandoriCardForServer(card, 3), null);
  assert.deepEqual(resolveBandoriCardMapForServer({ "1": card }, 3), {});
  assert.equal(card.attribute, "cool");
  assert.equal(card.skillId, 4);
  assert.deepEqual(card.episodes, [{ title: "canonical" }]);
});

test("card server extensions reject ambiguous or unsafe shapes", () => {
  assert.throws(
    () => validateBandoriCardServerExtensions({ serverExtensions: [{}, {}, {}] }),
    /exactly four/u,
  );
  assert.throws(
    () => validateBandoriCardServerExtensions({
      serverExtensions: [{}, { type: "permanent" }, {}, {}],
    }),
    /must not override type/u,
  );
  assert.throws(
    () => validateBandoriCardServerExtensions({
      serverExtensions: [{}, { characterId: null }, {}, {}],
    }),
    /unsupported field: characterId/u,
  );
  assert.throws(
    () => validateBandoriCardServerExtensions({
      serverExtensions: [{}, { unknown: 1 }, {}, {}],
    }),
    /unsupported field: unknown/u,
  );
  assert.throws(
    () => validateBandoriCardServerExtensions(
      { serverExtensions: [{}, {}, { skillId: 3 }, {}] },
      "card 1",
      { dataset: "cards", recordId: "1" },
    ),
    /unregistered serverExtensions field: skillId/u,
  );
  assert.doesNotThrow(
    () => validateBandoriCardServerExtensions(
      { serverExtensions: [{}, {}, { episodes: null, stat: {} }, {}] },
      "card 510",
      { dataset: "cardDetails", recordId: "510" },
    ),
  );
  assert.throws(
    () => resolveBandoriCardForServer({ serverExtensions: [{}, {}, {}, {}] }, 4),
    /Unsupported Bandori card server index/u,
  );
  const staleCanonical = { skillId: 4 };
  assert.equal(resolveBandoriCardForServer(staleCanonical, 2), staleCanonical);
});

test("registered same-ID collisions keep numeric card IDs and expand to server-scoped refs", () => {
  const collision = {
    characterId: 21,
    rarity: 2,
    resourceSetName: "res021500",
    type: "campaign",
    serverExtensions: [
      null,
      {},
      null,
      {
        characterId: 22,
        resourceSetName: "res022900",
        type: "limited",
      },
    ],
  };
  const ordinary = {
    characterId: 1,
    rarity: 5,
    resourceSetName: "res000001",
    type: "permanent",
    serverExtensions: [{}, {}, {}, {}],
  };

  assert.equal(normalizeBandoriCardServer("3"), 3);
  assert.equal(normalizeBandoriCardServer("03"), null);
  assert.equal(normalizeBandoriCardServer("cn"), null);
  assert.equal(normalizeBandoriCardServer("kr"), null);
  assert.deepEqual(
    parseBandoriCardServerQuery(new Request("https://example.test/api/cards?server=3")),
    { status: "valid", server: 3 },
  );
  assert.deepEqual(
    parseBandoriCardServerQuery(new Request("https://example.test/api/cards?server=3&server=1")),
    { status: "invalid" },
  );
  assert.deepEqual(
    parseBandoriCardServerQuery(new Request("https://example.test/api/cards?foo=bar")),
    { status: "unsupported" },
  );
  assert.equal(isKnownBandoriCardEntityCollision(10001), true);
  assert.equal(isKnownBandoriCardEntityCollision("10000"), false);
  assert.doesNotThrow(() => validateBandoriCardServerExtensions(
    collision,
    "card 10001",
    { dataset: "cards", recordId: "10001" },
  ));
  assert.doesNotThrow(() => validateBandoriCardServerExtensions(
    {
      ...collision,
      sdResourceName: "sd021500",
      serverExtensions: [
        null,
        {},
        null,
        {
          characterId: 22,
          resourceSetName: "res022900",
          sdResourceName: "sd022002",
          type: "limited",
        },
      ],
    },
    "cardDetails 10001",
    { dataset: "cardDetails", recordId: "10001" },
  ));
  assert.deepEqual(materializeBandoriCardForServer(collision, 3), {
    characterId: 22,
    rarity: 2,
    resourceSetName: "res022900",
    type: "limited",
  });

  const catalog = expandBandoriCardCatalog({
    "10001": collision,
    "1": ordinary,
  });
  assert.deepEqual(catalog.map(({ cardId, cardRef, server }) => ({
    cardId,
    cardRef,
    server,
  })), [
    { cardId: 1, cardRef: "1", server: null },
    { cardId: 10001, cardRef: "1:10001", server: 1 },
    { cardId: 10001, cardRef: "3:10001", server: 3 },
  ]);
  assert.deepEqual(catalog[1].card, {
    characterId: 21,
    rarity: 2,
    resourceSetName: "res021500",
    type: "campaign",
  });
  assert.equal(catalog[2].card.characterId, 22);
});

test("same-ID collision validation stays fail-closed outside its exact EN/CN contract", () => {
  const base = {
    characterId: 21,
    rarity: 2,
    resourceSetName: "res021500",
    type: "campaign",
  };
  assert.throws(
    () => validateBandoriCardServerExtensions(
      {
        ...base,
        serverExtensions: [{}, {}, null, { characterId: 22 }],
      },
      "card 10001",
      { dataset: "cards", recordId: "10001" },
    ),
    /must only exist on EN and CN/u,
  );
  assert.throws(
    () => validateBandoriCardServerExtensions(
      {
        ...base,
        serverExtensions: [null, {}, null, { costumeId: 100 }],
      },
      "card 10001",
      { dataset: "cards", recordId: "10001" },
    ),
    /unsupported entity collision field: costumeId/u,
  );
  assert.throws(
    () => validateBandoriCardServerExtensions(
      {
        ...base,
        serverExtensions: [null, {}, null, { skillId: 3 }],
      },
      "card 10001",
      { dataset: "cards", recordId: "10001" },
    ),
    /must override an identity field/u,
  );
  assert.throws(
    () => validateBandoriCardServerExtensions(
      {
        ...base,
        serverExtensions: [null, {}, null, { characterId: 22 }],
      },
      "card 10011",
      { dataset: "cards", recordId: "10011" },
    ),
    /unregistered serverExtensions field: characterId/u,
  );
  assert.throws(
    () => validateBandoriCardServerExtensions(
      {
        ...base,
        characterId: 20,
        serverExtensions: [null, {}, null, {
          characterId: 22,
          resourceSetName: "res022900",
        }],
      },
      "card 10001",
      { dataset: "cards", recordId: "10001" },
    ),
    /identity fingerprint changed: server=en, field=characterId/u,
  );
});
