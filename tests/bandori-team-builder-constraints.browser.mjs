// Run against a production build with BASE_URL=http://localhost:3000 node --import tsx tests/bandori-team-builder-constraints.browser.mjs.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { getGameProfileCards, replaceGameProfileCards, encodeCompressedGameProfilePayload } from "../src/lib/user-game-profile-payload.ts";

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const origin = new URL(process.env.BASE_URL || "http://localhost:3000").origin;
assert.equal(new URL(origin).hostname, "localhost", "Use a local candidate build");
require("@next/env").loadEnvConfig(process.cwd());
const authKey = `sb-${new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).hostname.split(".")[0]}-auth-token`;
const fixture = JSON.parse(await readFile(new URL("./fixtures/bandori-medley-foundation-source-v1.json", import.meta.url), "utf8"));
const musicMaster = Object.fromEntries(Object.entries(fixture.songsById).map(([id, song]) => [
  id, { ...song, bandId: Number(id), tag: id === "2" ? "anime" : "normal", publishedAt: [1000, 1000, 1000, 1000] },
]));
const syncedAt = "2026-01-01T06:23:00Z";
const profile = replaceGameProfileCards({ ...fixture.profilePayload, source: { syncedAt } }, getGameProfileCards(fixture.profilePayload).slice(0, 6));
const compressed = await encodeCompressedGameProfilePayload(profile);
const jpProfile = { ...profile, source: undefined, bestdoriProfile: { ...profile.bestdoriProfile, server: 0 } };
const compressedJp = await encodeCompressedGameProfilePayload(jpProfile);
const user = { id: "12345678-1234-4123-8123-123456789012", email: "fixture@example.invalid",
  aud: "authenticated", role: "authenticated", user_metadata: {}, app_metadata: {} };
const account = { userId: user.id, username: "Fixture", email: user.email, emailVerified: true };
const api = new Map([
  ["/api/account/auth-summary", account], ["/api/account/profile", account],
  ["/api/account/notifications/unread-count", { unreadCount: 0 }],
  ["/api/account/game-profiles", [
    { id: "fixture", kind: "auto", name: "Fixture CN", server: 3, cardCount: 6, syncedAt, updatedAt: syncedAt },
    { id: "fixture-jp", kind: "manual", name: "Fixture JP", server: 0, cardCount: 6, updatedAt: "2026-01-01T00:00:00Z" },
  ]],
  ["/api/account/game-profiles/fixture/payload", { compressed }],
  ["/api/account/game-profiles/fixture-jp/payload", { compressed: compressedJp }],
  ["/api/bandori/master/events", { 1: { eventType: "story", eventName: ["Fixture", "Fixture", "Fixture", "Fixture"],
    members: [{ situationId: 1, percent: 0 }],
    limitBreaks: [1, 2, 3, 4, 5].map(rarity => ({ rarity, rank: 0, percent: 0 })),
    startAt: ["1740000000000", null, null, "1740000000000"], endAt: ["1740600000000", null, null, "1740600000000"] },
    2: { eventType: "versus", eventName: ["Fixture VS", "Fixture VS", "Fixture VS", "Fixture VS"],
      attributes: [{ attribute: "powerful", percent: 50 }],
      startAt: ["1735000000000", null, null, "1735000000000"], endAt: ["1735600000000", null, null, "1735600000000"] },
    3: { eventType: "live_try", eventName: ["Fixture Goals", "Fixture Goals", "Fixture Goals", "Fixture Goals"],
      startAt: ["1734000000000", null, null, "1734000000000"], endAt: ["1734600000000", null, null, "1734600000000"] },
    4: { eventType: "medley", eventName: ["Fixture Medley", "Fixture Medley", "Fixture Medley", "Fixture Medley"],
      startAt: ["1733000000000", null, null, "1733000000000"], endAt: ["1733600000000", null, null, "1733600000000"] },
    6: { eventType: "challenge", eventName: ["Challenge","Challenge","Challenge","Challenge"],
      startAt: ["1731000000000",null,null,"1731000000000"], endAt: ["1731600000000",null,null,"1731600000000"] },
    7: { eventType: "challenge", eventName: ["Earlier","Earlier","Earlier","Earlier"],
      startAt: ["1500000000000",null,null,"1500000000000"], endAt: ["1500600000000",null,null,"1500600000000"] },
    8: { eventType: "mission_live", eventName: ["Mission","Mission","Mission","Mission"],
      startAt: ["1730000000000",null,null,"1730000000000"], endAt: ["1730600000000",null,null,"1730600000000"] },
    5: { eventType: "festival", eventName: ["Festival", "Festival", "Festival", "Festival"],
      attributes: [{ attribute: "powerful", percent: 50 }],
      startAt: ["1732000000000", null, null, "1732000000000"], endAt: ["1732600000000", null, null, "1732600000000"] } }],
  ["/api/bandori/master/music", musicMaster],
  ["/api/bandori/master/cards", fixture.cardsById],
  ["/api/bandori/master/characters", { payload: fixture.charactersById }],
  ["/api/bandori/master/characters/main", { payload: fixture.charactersById }],
  ["/api/bandori/master/skills", { payload: {
    ...fixture.skillsById,
    101: { ...fixture.skillsById[1], activationEffect: { ...fixture.skillsById[1].activationEffect,
      unificationActivateConditionBandId: 1, unificationActivateEffectValue: 150 } },
    102: { ...fixture.skillsById[1], activationEffect: { ...fixture.skillsById[1].activationEffect,
      unificationActivateConditionType: "powerful", unificationActivateEffectValue: [100, null, null, 140] } },
  } }],
  ["/api/bandori/master/areaItems", { payload: fixture.areaItemsById }],
  ["/api/bandori/charts/1/expert", { chart: [...fixture.songs[0].chart,
    { type:"System", data:"cmd_fever_start.wav", beat:0 }, { type:"System", data:"cmd_fever_end.wav", beat:6 }] }],
]);
const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL || "chrome", headless: true,
  args: ["--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost"] });
try {
  const context = await browser.newContext({ locale: "zh-CN", serviceWorkers: "block",
    permissions: ["clipboard-read", "clipboard-write"] });
  const favoriteWrites = [];
  const fixtureFavorites = new Set();
  const wasmResponses = [];
  context.on("response", response => {
    if (new URL(response.url()).pathname.endsWith(".wasm") && response.ok()) wasmResponses.push(response.url());
  });
  const accountReady = Promise.withResolvers();
  const profilesReady = Promise.withResolvers();
  await context.route("**/*", async route => {
    const url = new URL(route.request().url());
    if (url.origin === origin && url.pathname === "/api/bandori/favorites" && url.searchParams.get("view") === "keys") {
      return route.fulfill({ json: { success: true, data: [...fixtureFavorites] } });
    }
    if (url.origin === origin && url.pathname.startsWith("/api/bandori/favorites/")) {
      const key = url.pathname.slice("/api/bandori/favorites/".length);
      const method = route.request().method();
      if (method === "PUT") fixtureFavorites.add(key);
      else if (method === "DELETE") fixtureFavorites.delete(key);
      else return route.abort();
      favoriteWrites.push([method, key]);
      return route.fulfill({ json: { success: true, data: { selected: method === "PUT" } } });
    }
    if (url.origin === origin && api.has(url.pathname)) {
      if (url.pathname === "/api/account/profile") await accountReady.promise;
      if (url.pathname === "/api/account/game-profiles") await profilesReady.promise;
      return route.fulfill({ json: { success: true, data: api.get(url.pathname) } });
    }
    if (url.origin === origin && (url.pathname === "/bandori/teambuilder" || url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/res/"))) {
      return route.continue();
    }
    return route.abort();
  });
  const expires = Math.floor(Date.now() / 1000) + 3600;
  const jwtPart = value => Buffer.from(JSON.stringify(value)).toString("base64url");
  const token = [jwtPart({ alg: "HS256", typ: "JWT" }), jwtPart({ sub: user.id, exp: expires, aud: "authenticated" }), "Zml4dHVyZQ"].join(".");
  await context.addInitScript(({ authKey, user, token, expires }) => {
    localStorage.setItem(authKey, JSON.stringify({ access_token: token, refresh_token: "fixture", token_type: "bearer", expires_at: expires, expires_in: 3600, user }));
    const prefs = "hhwx-bandori-teambuilder-live-preferences:v1";
    if (!localStorage.getItem(prefs)) localStorage.setItem(prefs, JSON.stringify({
      songId: "1", difficulty: "expert", liveType: "free",
      medleySongIds: ["1", "2", "3"], medleyDifficulties: ["expert", "expert", "expert"],
      otherPlayers: Array(4).fill({ skillId: "1", skillLevel: "1", conditionSatisfied: true }),
    }));
    window.searches = [];
    window.chartChecks = [];
    const post = Worker.prototype.postMessage;
    Worker.prototype.postMessage = function (message, ...args) {
      if (message.type === "check-chart") window.chartChecks.push(message.song);
      if (message.type === "search") {
        const observation = { constraints: message.calculation.constraints ?? {}, formula: message.event.formula, status: null };
        if (message.calculation.scoreControl) observation.scoreControl = message.calculation.scoreControl;
        if (message.event.eventType === "medley") {
          observation.medley = { first: message.song.songId, difficulty: message.song.difficulty,
            songs: message.songs ?? null, target: message.calculation.target };
        }
        window.searches.push(observation);
        const observe = ({ data }) => {
          if (data.requestId === message.requestId && data.type === "search") {
            observation.status = data.ok ? data.result.status : "error";
            if (data.ok && data.result.kind === "single" && ["challenge","versus","festival"].includes(message.event.eventType) && message.live.type === "free") {
              const top = data.result.results[0];
              if (top) observation.freeSettlement = { score: top.averageScore, points: top.eventPointOptions.options.find(o => o.liveBoostCount === 0).eventPoint };
            }
            if (data.ok && data.result.kind === "scoreControl") {
              const first = data.result.segments[0];
              if (first?.normalScore) observation.scores = { normal: first.normalScore, event: first.modelScore };
              observation.autoUsed = data.result.autoUsed;
              observation.legs = data.result.segments.map(s => ({mode:s.playMode, boost:s.boost, phase:s.phase, plays:s.plays, totalPower:s.totalPower, pointBonusRate:s.pointBonusRate}));
              observation.modes = data.result.segments.map(segment => segment.playMode);
            }
            if (data.ok && message.event.eventType === "mission_live" && message.cards.excludedCardIds.length === 1) {
              const top = data.result.results?.[0] ?? data.result.segments?.[0];
              if (top) observation.mission = {
                excluded: message.cards.excludedCardIds[0],
                main: top.cards.map(card => card.cardId),
                support: top.supportCards.map(card => card.cardId),
                points: top.ptPerPlay ?? top.eventPointBase,
              };
            }
            this.removeEventListener("message", observe);
          }
        };
        this.addEventListener("message", observe);
      }
      return post.call(this, message, ...args);
    };
  }, { authKey, user, token, expires });
  const page = await context.newPage();
  page.setDefaultTimeout(15_000);
  const calculateTab = page.getByRole("tab", { name: "计算", exact: true });
  const power = page.getByRole("textbox", { name: "最低综合力" });
  const leader = page.getByRole("textbox", { name: "最低队长技能倍率" });
  const submit = page.getByRole("button", { name: "计算", exact: true });
  const noTeam = page.getByRole("status").filter({ hasText: "没有符合条件的队伍" });
  const resultHeading = page.getByRole("heading", { name: "结果", exact: true });
  const cursor = control => control.evaluate(el => getComputedStyle(el).cursor);
  async function search(expected, hasTeam) {
    const index = await page.evaluate(() => window.searches.length);
    await submit.click();
    await page.waitForFunction(i => window.searches[i]?.status, index);
    assert.deepEqual(await page.evaluate(i => window.searches[i], index), { constraints: expected, formula: 2, status: "exact" });
    if (hasTeam) {
      await resultHeading.waitFor();
      assert.equal(await noTeam.count(), 0);
    } else {
      await noTeam.waitFor();
      assert.match(await noTeam.innerText(), /^没有符合条件的队伍\s+用时 [\d.]+m?s$/u);
      assert.equal(await resultHeading.count(), 0);
    }
  }
  async function checkOutsideField(field, outside) {
    const value = await field.inputValue();
    await field.click();
    await outside.click();
    assert.equal(await field.evaluate(input => input === document.activeElement), false);
    await page.keyboard.type("9");
    assert.equal(await field.inputValue(), value);
  }
  function waitForStep() {
    return page.locator("main.team-builder [data-tab-panels][data-sliding]").waitFor({state:"detached"});
  }
  function waitForLayout() {
    return page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  }
  async function openStep(name) {
    await page.getByRole("tab", {name,exact:true}).click();
    await waitForStep();
  }
  const openCalculate = () => openStep("计算");
  async function expectResultCaptionAligned(result) {
    const header = result.locator("header").first();
    const title = await header.getByRole("heading", {level: 3}).boundingBox();
    const caption = await header.locator("p > span").first().boundingBox();
    assert.ok(caption.y >= title.y + title.height && Math.abs(caption.x - title.x) <= 1,
      "the context starts directly below the result title, leaving the index column clear");
  }
  try {
    // Give the touch fixture a second difficulty to distinguish a tap from an accidental selection during a swipe.
    await page.route("**/api/bandori/master/music", route => route.fulfill({ json: { success:true, data: {
      ...musicMaster, 1: { ...musicMaster[1], difficulty: { ...musicMaster[1].difficulty, 2: { playLevel:17 } } },
    } } }), { times:1 });
    await page.goto(`${origin}/bandori/teambuilder`);
    const initialViewport = page.viewportSize();
    const calculator = page.locator("main.team-builder");
    async function expectPageLoading(message) {
      await calculator.getByRole("status").filter({ hasText: message }).waitFor();
      for (const width of [1440, 375]) {
        await page.setViewportSize({ width, height: 844 });
        assert.equal(await calculator.getByRole("status").count(), 1);
        assert.equal(await calculator.locator('[role="tablist"], [role="tabpanel"], button').count(), 0);
      }
    }
    await expectPageLoading("正在读取账号信息");
    accountReady.resolve();
    await expectPageLoading("正在读取组队计算器数据");
    profilesReady.resolve();
    const persistentHeader = calculator.locator("header").first();
    await persistentHeader.getByRole("tab", { name: "活动", selected: true }).waitFor();
    const beforeSwipe = page.viewportSize();
    await page.setViewportSize({width:1440,height:900});
    const scrollRange = () => page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
    assert.equal(await scrollRange(), 0, "the event fits the desktop viewport");
    const firstCardPreview = await calculator.evaluateHandle(root => {
      const panels = root.querySelector("[data-tab-panels]");
      const cardPanel = document.getElementById(root.querySelector("[data-team-step=profile]").getAttribute("aria-controls"));
      const counts = [];
      const observer = new MutationObserver(() => {
        if (panels.hasAttribute("data-sliding") && !cardPanel.hidden) counts.push(cardPanel.querySelectorAll("article").length);
      });
      observer.observe(panels, { subtree: true, childList: true, attributes: true });
      return { counts, observer };
    });
    await openStep("卡牌");
    assert.equal(await firstCardPreview.evaluate(({ counts, observer }) => {
      observer.disconnect();
      return counts.length > 0 && counts.every(count => count === 0);
    }), true, "the first slide previews the card panel without mounting its tiles");
    await firstCardPreview.dispose();
    await calculator.getByRole("button", {name:/Fixture CN/}).click();
    const cardFilters = calculator.locator(".team-builder-exclusions");
    await cardFilters.getByRole("button", {name:"展开筛选"}).click();
    assert.ok(await scrollRange() > 0, "long card content can scroll");
    await page.evaluate(() => scrollTo({ top: 180, behavior: "instant" }));
    await openStep("活动");
    assert.ok(await page.evaluate(() => scrollY > 0), "the short tab can keep the shared header pinned");
    await page.evaluate(() => scrollTo({ top: 0, behavior: "instant" }));
    await page.waitForFunction(() => document.documentElement.scrollHeight === innerHeight);
    for (const name of ["活动", "演出", "歌曲", "计算"]) {
      await openStep(name);
      assert.equal(await scrollRange(), 0, `the short ${name} tab fits again after visiting a long tab`);
    }
    await openStep("卡牌");
    await cardFilters.getByRole("button", {name:"收起筛选"}).click();
    await openStep("活动");
    await page.setViewportSize({width:390,height:844});
    const touch = await page.context().newCDPSession(page);
    await touch.send("Emulation.setTouchEmulationEnabled", {enabled:true});
    const pageDrag = Math.ceil((await calculator.locator("[data-tab-panels]").boundingBox()).width * .6);
    const finger = (type, point, timestamp) => touch.send("Input.dispatchTouchEvent", {type, timestamp, touchPoints: point ? [point] : []});
    async function tapControl(control) {
      await control.scrollIntoViewIfNeeded();
      const {x,y,width,height} = await control.boundingBox();
      await finger("touchStart", {x:x + width/2, y:y + height/2});
      await finger("touchEnd");
    }
    async function dragStep(from, delta, expected, { reduced = false, native = false, inspectPreview, durationMs = 320 } = {}) {
      await from.scrollIntoViewIfNeeded();
      const {x,y,width,height} = await from.boundingBox();
      const start = {x:x+width*(delta < 0 ? .75 : .25),y:y+height/2};
      const indicator = persistentHeader.locator("[data-tab-indicator]");
      const before = await indicator.boundingBox();
      const release = Date.now() / 1000;
      const duration = durationMs / 1000;
      await finger("touchStart", start, release - duration);
      await finger("touchMove", {x:start.x + Math.sign(delta)*10, y:start.y}, release - duration * .85);
      assert.ok(Math.abs((await indicator.boundingBox()).x - before.x) < 1, "claiming the drag starts at the resting position");
      await finger("touchMove", {x:start.x+delta,y:start.y}, release - .01);
      assert.equal(await calculator.locator("[data-tab-panels][data-sliding]").count(), reduced || native ? 0 : 1);
      const during = await indicator.boundingBox();
      assert.equal(Math.abs(during.x - before.x) > 1, !reduced && !native);
      await inspectPreview?.();
      await finger("touchEnd", undefined, release);
      await persistentHeader.getByRole("tab",{name:expected,exact:true,selected:true}).waitFor();
      await waitForStep();
    }
    const stepBar = persistentHeader.getByRole("tablist");
    await dragStep(stepBar,-66,"活动");
    await dragStep(stepBar,-66,"演出",{durationMs:55});
    await dragStep(stepBar,66,"活动",{durationMs:55});
    for (const name of ["演出","歌曲"]) await dragStep(stepBar,-pageDrag,name);
    const selectedDifficulty = calculator.getByRole("radio", {checked:true});
    const previousDifficulty = await selectedDifficulty.inputValue();
    const otherDifficulty = calculator.getByRole("radio", {checked:false}).first();
    await dragStep(otherDifficulty, 66, "歌曲");
    assert.equal(await selectedDifficulty.inputValue(), previousDifficulty, "dragging does not select the touched difficulty");
    await tapControl(otherDifficulty);
    assert.notEqual(await selectedDifficulty.inputValue(), previousDifficulty);
    await dragStep(selectedDifficulty, pageDrag, "演出");
    await openStep("歌曲");
    await tapControl(calculator.getByRole("radio").and(page.locator(`[value="${previousDifficulty}"]`)));
    const searchField = calculator.getByRole("searchbox");
    await dragStep(searchField, pageDrag, "演出");
    await openStep("歌曲");
    await tapControl(searchField);
    await page.keyboard.type("draft");
    await dragStep(searchField, -45, "歌曲", {native:true});
    assert.ok(await searchField.evaluate(el => el === document.activeElement));
    assert.equal(await searchField.inputValue(), "draft");
    await searchField.fill("");
    await dragStep(stepBar,-pageDrag,"卡牌");
    const cardTab = persistentHeader.getByRole("tab", {name:"卡牌", exact:true});
    const cardPanel = page.locator(`[id="${await cardTab.getAttribute("aria-controls")}"]`);
    await cardPanel.getByRole("button", {name:/Fixture CN/}).click();
    await cardPanel.getByRole("button", {name:"添加当期卡牌", exact:true}).click();
    await cardPanel.locator("[data-reading-row] article").first().waitFor();
    const tiles = cardPanel.locator("article");
    const count = await tiles.count();
    const ownedSlots = await cardPanel.locator("[data-reading-row]").count();
    assert.equal(count, ownedSlots + 1, "both owned and temporary cards are present");
    const height = await cardPanel.evaluate(panel => panel.offsetHeight);
    const fixedHeight = await persistentHeader.evaluate(bar => bar.getBoundingClientRect().height);
    async function assertPinned() {
      const bounds = await persistentHeader.evaluate(bar => ({
        top: bar.getBoundingClientRect().top,
        height: bar.getBoundingClientRect().height,
        toolbarBottom: document.querySelector("header").getBoundingClientRect().bottom,
      }));
      assert.equal(bounds.top, bounds.toolbarBottom);
      assert.equal(bounds.height, fixedHeight);
    }
    const cardY = await page.evaluate(() => { scrollTo(0, 180); return scrollY; });
    assert.ok(cardY > 40);
    await assertPinned();
    await openStep("活动");
    await assertPinned();
    await openStep("卡牌");
    await assertPinned();
    assert.equal(await page.evaluate(() => scrollY), cardY);
    await page.setViewportSize({width:390, height:600});
    await openStep("歌曲");
    const songY = await page.evaluate(() => { scrollTo(0, 120); return scrollY; });
    assert.ok(songY > 40);
    const songHeight = await page.evaluate(() => document.documentElement.scrollHeight);
    await dragStep(stepBar, -pageDrag, "卡牌", {inspectPreview: async () => {
      assert.deepEqual(await page.evaluate(() => [scrollY, document.documentElement.scrollHeight]), [songY, songHeight],
        "the card preview keeps the song's document height and vertical position");
    }});
    assert.equal(await page.evaluate(() => scrollY), cardY);
    await dragStep(stepBar, pageDrag, "歌曲", {inspectPreview: assertPinned});
    await assertPinned();
    assert.equal(await page.evaluate(() => scrollY), songY);
    await openStep("卡牌");
    await page.setViewportSize({width:390, height:844});
    const tile = await tiles.first().elementHandle();
    await dragStep(stepBar,-30,"卡牌", {inspectPreview: async () => {
      assert.equal(await tiles.count(), count);
      assert.equal(await cardPanel.locator("article:visible").count(), 0, "outgoing cards are hidden while their slots stay in place");
      assert.equal(await cardPanel.evaluate(panel => panel.offsetHeight), height);
    }});
    assert.equal(await tiles.first().evaluate((current, original) => current === original, tile), true);
    await dragStep(stepBar,-pageDrag,"计算");
    const retainedCardSlots = async () => {
      await cardPanel.locator("[data-reading-row]").first().waitFor({state:"attached"});
      assert.equal(await cardPanel.locator("[data-reading-row]").count(), ownedSlots);
      assert.equal(await tiles.count(), count, "a returning preview retains the full roster");
      assert.equal(await cardPanel.locator("article:visible").count(), 0);
      assert.equal(await cardPanel.evaluate(panel => panel.offsetHeight), height);
    };
    await dragStep(stepBar,30,"计算",{inspectPreview:retainedCardSlots});
    await dragStep(calculator.locator(".team-builder-summary"),pageDrag,"卡牌",{inspectPreview:retainedCardSlots});
    await tiles.nth(count - 1).waitFor();
    assert.equal(await tiles.first().evaluate((current, original) => current === original, tile), true);
    await tile.dispose();
    assert.equal(await cardPanel.evaluate(panel => panel.offsetHeight), height);
    await cardPanel.getByRole("button", {name:"清除所有临时卡牌"}).click();
    for (const name of ["歌曲","演出","活动"]) await dragStep(stepBar,pageDrag,name);
    await page.emulateMedia({reducedMotion:"reduce"});
    await dragStep(stepBar,-pageDrag,"演出",{reduced:true});
    await dragStep(stepBar,pageDrag,"活动",{reduced:true});
    await openStep("卡牌");
    await tiles.first().waitFor();
    await page.emulateMedia({reducedMotion:"no-preference"});
    // Start both gestures on content, with the chosen song outside the filtered list.
    await page.route("**/api/bandori/master/music", route => route.fulfill({ json: { success: true, data: {
      ...musicMaster, ...Object.fromEntries(Array.from({ length: 64 }, (_, i) => [
        100 + i, { ...musicMaster[1], musicTitle: Array(4).fill(`Swipe fixture ${i}`) },
      ])),
    } } }), { times: 1 });
    await page.reload();
    await page.setViewportSize({width:390, height:600});
    await openStep("歌曲");
    const query = calculator.getByRole("searchbox");
    await query.fill("Swipe fixture");
    await query.press("Enter");
    const list = calculator.getByRole("listbox");
    await list.getByRole("option").nth(63).waitFor({state:"attached"});
    assert.equal(await list.getByRole("option", {selected: true}).count(), 0);
    await list.evaluate(el => {
      el.scrollIntoView({block:"center", behavior:"instant"});
      el.scrollTop = 500;
    });
    const reading = await list.evaluate(el => {
      const rect = el.getBoundingClientRect();
      const row = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2).closest('[role="option"]');
      return { song: row.value, top: row.getBoundingClientRect().top, list: el.scrollTop, page: scrollY };
    });
    assert.equal(reading.list, 500);
    await dragStep(list.locator(`[value="${reading.song}"]`), -pageDrag, "卡牌");
    const cardAction = cardPanel.getByRole("button", {name:"排除卡牌", exact:true}).first();
    await cardAction.evaluate(el => el.scrollIntoView({block:"center", behavior:"instant"}));
    await dragStep(cardAction, pageDrag, "歌曲");
    assert.equal(await query.inputValue(), "Swipe fixture");
    assert.deepEqual(await list.evaluate((el, song) => ({
      top: el.querySelector(`[value="${song}"]`).getBoundingClientRect().top, list: el.scrollTop, page: scrollY,
    }), reading.song), {top:reading.top, list:reading.list, page:reading.page});
    await page.reload();
    await touch.send("Emulation.setTouchEmulationEnabled", {enabled:false});
    await touch.detach();
    await page.setViewportSize(beforeSwipe);
    await persistentHeader.getByRole("tab", { name: "歌曲", exact: true }).click();
    {
      const tab = page.getByRole("tabpanel", { name: "歌曲" });
      const search = tab.getByRole("searchbox", { name: "歌曲搜索", exact: true });
      const results = tab.locator(".team-builder-song-results");
      const toggle = tab.getByRole("button", { name: /展开筛选|收起筛选/ });
      const accuracy = tab.getByRole("textbox", { name: "Perfect率" });
      assert.equal(await accuracy.inputValue(), "");
      assert.equal(await accuracy.getAttribute("placeholder"), "100");
      async function fieldFeedback(field) {
        return field.evaluate(input => {
          const style = getComputedStyle(input);
          return {
            fill: style.backgroundColor, border: style.borderColor, outline: style.outline, weight: style.fontWeight,
            transitions: input.getAnimations().filter(animation => animation instanceof CSSTransition).length,
          };
        });
      }
      for (const reducedMotion of ["no-preference", "reduce"]) {
        await page.emulateMedia({ reducedMotion });
        const states = [];
        for (const field of [accuracy, search]) {
          await page.mouse.move(0, 0);
          await field.evaluate(input => input.blur());
          const idle = await fieldFeedback(field);
          await field.hover();
          const hover = await fieldFeedback(field);
          await field.click();
          const focused = await fieldFeedback(field);
          assert.notEqual(hover.border, idle.border, "hover visibly changes the field border");
          assert.notEqual(focused.outline, idle.outline, "editing draws the focus outline");
          assert.equal(hover.transitions + focused.transitions, 0, "hover and focus paint without a gradual transition");
          states.push([idle, hover, focused]);
          await field.evaluate(input => input.blur());
          await page.mouse.move(0, 0);
          assert.deepEqual(await fieldFeedback(field), idle, "moving away restores the original appearance immediately");
        }
        assert.deepEqual(states[0], states[1], "search and accuracy give the same feedback throughout the interaction");
        const submit = tab.getByRole("search").locator('button[type="submit"]');
        assert.equal(await cursor(submit), "pointer");
        assert.notEqual(await cursor(search), "pointer");
        await submit.hover();
        const shadow = () => submit.evaluate(button => getComputedStyle(button).boxShadow);
        const hovered = await shadow();
        await page.mouse.down();
        assert.equal(await shadow(), hovered, "pressing the button adds no inset edge");
        await page.mouse.up();
        assert.equal(await shadow(), hovered, "releasing restores the hover state");
      }
      await page.emulateMedia({ reducedMotion: "no-preference" });
      await tab.getByRole("button", { name: "展开筛选" }).waitFor();
      for (const width of [320, 375, 700]) {
        await page.setViewportSize({ width, height: 844 });
        const form = tab.getByRole("search");
        const toolbarItems = [tab.locator(".hhwx-filter-count"), tab.getByRole("button", { name: "清空", exact: true }), toggle];
        const upper = await form.locator("input[type=search], :scope > button").evaluateAll(items => items.map(item => item.getBoundingClientRect().toJSON()));
        const lower = await Promise.all(toolbarItems.map(item => item.boundingBox()));
        const expectedGap = width < 640 ? 6 : 8;
        assert.equal(lower[2].height, upper[1].height, "the Chinese filter label fits the standard single-line button");
        for (const boxes of [upper, lower]) {
          assert.equal(boxes.length, 3);
          for (const [index, box] of boxes.slice(1).entries()) {
            const previous = boxes[index];
            assert.ok(Math.abs(box.y - previous.y) < 1, "all three controls share one row");
            assert.ok(Math.abs(box.x - previous.x - previous.width - expectedGap) < 1, "both rows use the same control spacing");
          }
        }
        assert.ok(Math.abs(lower[0].x - upper[0].x) < 1 && Math.abs(lower[2].x + lower[2].width - upper[2].right) < 1);
        assert.deepEqual(await Promise.all(toolbarItems.map(item => item.locator("svg:visible").count())), [1, 1, 2]);
      }
      await page.setViewportSize(initialViewport);
      await tab.getByRole("button", { name: "收起筛选" }).waitFor();
      assert.ok((await toggle.boundingBox()).x < (await search.boundingBox()).x);
      const selectionBox = await tab.locator(".team-builder-song-settings > div").boundingBox();
      const filtersGap = (await toggle.boundingBox()).y - selectionBox.y - selectionBox.height;
      assert.ok(filtersGap >= 0 && filtersGap <= 20, "desktop filters follow the summary even when the song list fills the other column");
      const minimum = tab.getByRole("spinbutton", { name: "最低", exact: true });
      await minimum.fill("99");
      for (const viewport of [{ width: 700, height: 844 }, initialViewport]) {
        await page.setViewportSize(viewport);
        await page.waitForFunction(wide => {
          const button = document.querySelector(".team-builder-song-toggle");
          const input = document.querySelector(".team-builder-song-search input");
          return button && input && (button.getBoundingClientRect().left < input.getBoundingClientRect().left) === wide;
        }, viewport === initialViewport);
        assert.equal(await minimum.inputValue(), "99");
        assert.ok(await minimum.evaluate(input => input === document.activeElement), "resizing preserves the focused level draft");
        assert.equal(await results.getByRole("option").count(), 3, "resizing does not commit the filter");
      }
      await minimum.press("Enter");
      await results.getByText("没有找到匹配的歌曲").waitFor();
      await minimum.fill("");
      await minimum.press("Enter");
      const cover = tab.getByRole("button", { name: "翻唱歌曲", exact: true });
      const appearance = () => cover.evaluate(button => {
        const style = getComputedStyle(button);
        return { fill: style.backgroundColor, border: style.borderTopColor, width: style.borderTopWidth, ink: style.color };
      });
      for (const colorScheme of ["light", "dark"]) {
        await page.emulateMedia({ colorScheme });
        const frames = [];
        for (const pressed of [true, false]) {
          assert.equal(await cover.getAttribute("aria-pressed"), String(pressed));
          await page.mouse.move(0, 0);
          const idle = await appearance();
          await cover.hover();
          const hover = await appearance();
          assert.equal(idle.width, "1px");
          assert.notEqual(idle.border, "rgba(0, 0, 0, 0)", "the resting capsule frame is visible");
          assert.notEqual(hover.fill, idle.fill, "hover gives feedback even on a selected filter");
          assert.deepEqual(hover, { ...idle, fill: hover.fill }, "hover changes only the fill");
          frames.push(hover);
          await cover.click();
        }
        assert.notEqual(frames[0].border, frames[1].border);
        assert.notEqual(frames[0].fill, frames[1].fill);
      }
      await page.emulateMedia({ colorScheme: null });
      const selected = tab.getByRole("radio", { checked: true });
      const difficulty = await selected.getAttribute("aria-label");
      await search.fill("#2");
      assert.equal(await results.getByRole("option").count(), 3, "typing waits for search submission");
      await search.press("Enter");
      assert.deepEqual(await results.getByRole("option").allTextContents(), ["#2"]);
      await tab.getByRole("button", { name: "翻唱歌曲", exact: true }).click();
      await toggle.click();
      await results.getByText("没有找到匹配的歌曲").waitFor();
      assert.equal(await selected.getAttribute("aria-label"), difficulty);
      await tab.getByRole("button", { name: "清空", exact: true }).click();
      assert.equal(await results.getByRole("option", { selected: true, name: "#1", exact: true }).count(), 1);
      assert.equal(await results.getByRole("option").count(), 3);
      const list = results.getByRole("listbox", { name: "歌曲" });
      const songs = list.getByRole("option");
      assert.equal(await songs.evaluateAll(items => items.filter(item => item.tabIndex === 0).length), 1);
      await list.getByRole("option", { selected: true }).focus();
      await page.keyboard.press("Home");
      assert.ok(await songs.first().evaluate(item => item === document.activeElement));
      await page.keyboard.press("ArrowDown");
      assert.ok(await songs.nth(1).evaluate(item => item === document.activeElement));
      assert.equal(await list.getByRole("option", { selected: true }).innerText(), "#1", "browsing does not switch charts");
      await page.keyboard.press("Enter");
      assert.equal(await songs.nth(1).getAttribute("aria-selected"), "true");
      await page.keyboard.press("Tab");
      assert.ok(await list.evaluate(el => !el.contains(document.activeElement)));
      await list.getByRole("option", { name: "#1", exact: true }).click();
    }
    await persistentHeader.getByRole("tab", { name: "卡牌", exact: true }).click();
    {
      const profiles = calculator.locator(".team-builder-profiles");
      const cnProfile = profiles.getByRole("button", { name: /Fixture CN/ });
      const jpProfile = profiles.getByRole("button", { name: /Fixture JP/ });
      const fill = control => control.evaluate(el => getComputedStyle(el).backgroundColor);
      for (const colorScheme of ["light", "dark"]) {
        await page.emulateMedia({ colorScheme });
        await jpProfile.click();
        await page.mouse.move(0, 0);
        const selectedFill = await fill(jpProfile);
        const idleFill = await fill(cnProfile);
        assert.notEqual(selectedFill, idleFill, "the chosen profile keeps a visible fill after the pointer leaves");
        await cnProfile.click();
        await page.mouse.move(0, 0);
        assert.equal(await fill(cnProfile), selectedFill);
        assert.equal(await fill(jpProfile), idleFill);
      }
      await page.emulateMedia({ colorScheme: null });
      const exclusions = calculator.locator(".team-builder-exclusions");
      await calculator.getByRole("heading", { name: "临时卡牌（0）", exact: true }).waitFor();
      await calculator.getByRole("button", { name: "添加当期卡牌", exact: true }).click();
      await calculator.getByRole("heading", { name: "临时卡牌（1）", exact: true }).waitFor();
      await calculator.getByRole("button", { name: "清除所有临时卡牌" }).click();
      await calculator.getByRole("heading", { name: "临时卡牌（0）", exact: true }).waitFor();
      await exclusions.getByRole("heading", { name: "排除卡牌（0）", exact: true }).waitFor();
      for (const [setting, initial] of [["星光等级", "4"], ["技能等级", "3"]]) {
        const check = calculator.getByRole("checkbox", { name: new RegExp(`满${setting}`) });
        const limit = calculator.getByRole("combobox", { name: `满${setting}的稀有度上限` });
        const labels = calculator.locator(`label[for="${await check.getAttribute("id")}"]`);
        assert.equal(await labels.count(), 2);
        assert.equal(await limit.isDisabled(), true);
        for (const label of await labels.all()) {
          await label.hover();
          assert.equal(await label.evaluate(el => getComputedStyle(el).cursor), "pointer");
          await label.click();
          assert.equal(await check.isChecked(), true);
          await label.click();
          assert.equal(await check.isChecked(), false);
        }
        await check.focus();
        await page.keyboard.press("Space");
        await page.keyboard.press("Tab");
        assert.ok(await limit.evaluate(el => el === document.activeElement));
        await limit.selectOption("5");
        assert.ok(await check.isChecked());
        await limit.selectOption(initial);
        await check.uncheck();
        assert.equal(await limit.isDisabled(), true);
      }
      const toggle = exclusions.getByRole("button", { name: /展开筛选|收起筛选/ });
      const toolbar = [exclusions.getByRole("button", { name: "保留全部" }), exclusions.getByRole("button", { name: "排除全部" }), toggle];
      const positions = () => Promise.all(toolbar.map(button => button.boundingBox()));
      const colors = () => toggle.evaluate(el => {
        const style = getComputedStyle(el);
        return [style.color, style.backgroundColor, style.borderColor];
      });
      for (const width of [320, 375, 640, 1280]) {
        await page.setViewportSize({ width, height: 900 });
        await toggle.evaluate(el => el.scrollIntoView({ block: "center", behavior: "instant" }));
        const before = await positions();
        if (width >= 640) {
          const [keep, exclude, filter] = before;
          assert.ok(keep.x < exclude.x && exclude.x < filter.x && keep.y === filter.y,
            "the filter toggle follows the two bulk actions on desktop");
        }
        await page.mouse.move(0, 0);
        const idle = await colors();
        await toggle.hover();
        const hovered = await colors();
        assert.notDeepEqual(hovered, idle, "Hover gives the disclosure immediate feedback");
        await toggle.click();
        assert.equal(await toggle.getAttribute("aria-expanded"), "true");
        assert.deepEqual(await colors(), hovered, "Hover feedback is independent of expansion");
        await page.mouse.move(0, 0);
        assert.deepEqual(await colors(), idle, "Opening the filters does not select the disclosure");
        assert.deepEqual(await positions(), before, `expanding leaves all three buttons in place at ${width}px`);
        const searchBox = await exclusions.getByRole("searchbox").boundingBox();
        assert.ok(before.every(box => box.y + box.height <= searchBox.y), "filters open below the whole toolbar");
        await toggle.click();
        assert.deepEqual(await positions(), before, `collapsing leaves all three buttons in place at ${width}px`);
      }
      await page.setViewportSize(initialViewport);
      await toggle.click();
      const search = exclusions.getByRole("searchbox");
      const filterEdge = await search.boundingBox();
      const headingEdge = await exclusions.getByRole("heading").boundingBox();
      assert.ok(Math.abs(filterEdge.x - headingEdge.x) <= 1, "the search starts at the section heading's inset");
      await search.fill(`#${getGameProfileCards(profile)[0].cardId}`);
      await search.press("Enter");
      await exclusions.getByRole("button", { name: "排除这 1 张" }).waitFor();
      const sort = exclusions.getByRole("combobox", { name: "排序" });
      await sort.selectOption("id");
      await openCalculate();
      await openStep("卡牌");
      assert.equal(await toggle.getAttribute("aria-expanded"), "true");
      assert.equal(await search.inputValue(), `#${getGameProfileCards(profile)[0].cardId}`);
      assert.equal(await sort.inputValue(), "id");
      await exclusions.getByRole("button", { name: "收起筛选" }).click();
      await openStep("歌曲");
      await openStep("卡牌");
      assert.equal(await toggle.getAttribute("aria-expanded"), "false");
      await exclusions.getByRole("button", { name: "排除这 1 张" }).click();
      await exclusions.getByRole("heading", { name: "排除卡牌（1）", exact: true }).waitFor();
      await exclusions.getByRole("button", { name: "展开筛选" }).click();
      await exclusions.getByRole("button", { name: "清空", exact: true }).click();
      await exclusions.getByRole("button", { name: "排除全部" }).waitFor();
      assert.equal(await exclusions.getByRole("button", { name: "恢复参与计算", exact: true }).count(), 1);
      await exclusions.getByRole("button", { name: "保留全部" }).click();
      await exclusions.getByRole("heading", { name: "排除卡牌（0）", exact: true }).waitFor();
      await exclusions.getByRole("button", { name: "收起筛选" }).click();
    }
    await persistentHeader.getByRole("tab", { name: "活动", exact: true }).click();
    const pageName = calculator.getByRole("heading", { level: 1, name: "组队计算器" });
    assert.ok((await pageName.boundingBox()).height <= 1, "the accessible page name occupies no visual row");
    assert.equal(await persistentHeader.locator('[role="tab"] svg[aria-hidden="true"]').count(), 5);
    await page.setViewportSize({ width: 390, height: 844 });
    const steps = page.getByRole("tablist", { name: "组队计算器" });
    const eventTab = steps.getByRole("tab", { name: "活动", selected: true });
    const eventPanel = page.getByRole("tabpanel", { name: "活动" });
    const bonusCaption = eventPanel.getByRole("heading", { name: "活动加成", exact: true });
    await bonusCaption.waitFor();
    const siteFamilies = await page.locator("body").evaluate(body =>
      getComputedStyle(body).fontFamily.split(",").map(face => face.trim().replaceAll('"', "")));
    assert.deepEqual(siteFamilies, ["Segoe UI", "PingFang SC", "Microsoft YaHei", "sans-serif"],
      "ordinary UI uses the three shared families followed by the browser's sans-serif fallback");
    for (const viewport of [initialViewport, ...[320, 375, 390, 430].map(width => ({ width, height: 844 }))]) {
      await page.setViewportSize(viewport);
      const expectedHeight = viewport.width < 1280 ? 44 : 50;
      assert.equal((await persistentHeader.boundingBox()).height, expectedHeight, "page-tab height includes both borders");
      const bar = await steps.boundingBox();
      const last = await calculateTab.boundingBox();
      const first = await eventTab.boundingBox();
      assert.equal(first.height, expectedHeight - 2, "the button fills the space between the two borders");
      const leftMargin = first.x - bar.x;
      const rightMargin = bar.x + bar.width - last.x - last.width;
      if (viewport.width < 640) {
        assert.ok(Math.abs(leftMargin - 16) < 1 && Math.abs(rightMargin - leftMargin) < 1, "both ends of the mobile tab bar have a full 16px inset");
        const gaps = await steps.getByRole("tab").evaluateAll(items => {
          const rects = items.map(item => item.getBoundingClientRect());
          return rects.slice(1).map((rect, i) => rect.left - rects[i].right);
        });
        assert.ok(Math.min(...gaps) >= 3.9 && Math.max(...gaps) - Math.min(...gaps) < 1, "mobile tabs have equal gaps");
      }
      if (viewport.width >= 1024) {
        const second = await steps.getByRole("tab").nth(1).boundingBox();
        const [padding, iconGap] = await eventTab.locator(".hhwx-section-tab-label").evaluate(label => {
          const css = getComputedStyle(label);
          return [css.paddingInlineStart, css.columnGap];
        });
        assert.deepEqual([padding, iconGap], ["12px", "8px"], "desktop preserves the original icon and text spacing");
        assert.equal(second.x - first.x - first.width, 4, "adjacent desktop buttons keep the original gutter");
        assert.ok(last.x + last.width - first.x < bar.width * 0.9, "the subsection group does not stretch across a wide panel");
      }
      const blankX = (last.x + last.width + bar.x + bar.width) / 2;
      assert.ok(blankX > last.x + last.width, "the subsections leave unused space after the last label");
      await page.mouse.click(blankX, bar.y + bar.height / 2);
      assert.equal(await eventTab.getAttribute("aria-selected"), "true");
      await calculateTab.hover();
      assert.equal(await calculateTab.locator(".hhwx-section-tab-label").evaluate(label => getComputedStyle(label, "::after").height), "2px");
      assert.equal(await eventTab.getAttribute("aria-selected"), "true", "hover previews a destination without selecting it");
      for (const name of ["演出", "歌曲", "卡牌", "计算", "活动"]) {
        const tab = steps.getByRole("tab", { name, exact: true });
        await tab.click();
        await waitForStep();
        assert.deepEqual(await tab.evaluate(el => {
          const css = getComputedStyle(el);
          return [css.outlineStyle, css.boxShadow, css.textDecorationLine, css.fontSize, css.fontWeight,
            css.fontFamily === getComputedStyle(document.body).fontFamily];
        }), ["none", "none", "none", "14px", "600", true], "mouse selection preserves the original text face and weight without a focus frame");
        assert.ok(await steps.locator('[aria-selected="false"]').evaluateAll(tabs =>
          tabs.every(tab => getComputedStyle(tab).fontWeight === "500")), "inactive subsection labels use medium weight");
        const content = page.getByRole("tabpanel", { name, exact: true });
        if (name === "计算") {
          const labels = content.locator(".team-builder-summary dt");
          assert.deepEqual(await labels.allTextContents(), ["活动", "歌曲", "档案"]);
          assert.ok(await labels.evaluateAll(terms => terms.every(term => {
            const style = getComputedStyle(term);
            return style.fontSize === "14px" && style.fontWeight === "600";
          })), "summary terms follow the same detail-label role on desktop and phones");
        }
        // Measure the panels' normal-flow seam before either bar is pinned.
        await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
        await waitForLayout();
        // Read both sides in one frame so a scroll update cannot pin just one of them.
        const { header, body } = await content.evaluate(el => ({
          header: el.closest("main.team-builder").querySelector("header").getBoundingClientRect().toJSON(),
          body: el.getBoundingClientRect().toJSON(),
        }));
        if (name === "卡牌") {
          const labels = content.locator(".team-builder-card-option");
          assert.equal(await labels.count(), 4);
          assert.ok(await labels.evaluateAll(captions => captions.every(caption => {
            const { fontSize, lineHeight, fontWeight } = getComputedStyle(caption);
            return fontSize === "14px" && lineHeight === "20px" && fontWeight === "400";
          })), "all four card options use ordinary parameter text at every viewport");
          assert.ok(await labels.evaluateAll(items => items.every(label => {
            const box = label.querySelector("input").getBoundingClientRect();
            const text = label.querySelector("label") ?? label.querySelector("span");
            const firstLine = text.getClientRects()[0];
            return Math.abs(box.top + box.height / 2 - firstLine.top - firstLine.height / 2) <= 1;
          })), "each checkbox is centered on the first line of its description");
          if (viewport.width >= 640) {
            const tops = await labels.locator("input").evaluateAll(inputs => inputs.map(input => input.getBoundingClientRect().top));
            assert.ok(Math.abs(tops[0] - tops[1]) <= 1 && Math.abs(tops[2] - tops[3]) <= 1,
              "both option columns share their first line, including rows with a rarity selector");
          }
          const thresholds = content.locator(".team-builder-owned select");
          assert.equal(await thresholds.count(), 2);
          for (const select of await thresholds.all()) {
            const prefix = select.locator("..").getByText("将", { exact: true });
            const box = await prefix.boundingBox();
            const field = await select.boundingBox();
            assert.ok(field.x >= box.x + box.width, "the rarity selector follows the start of the sentence");
            assert.ok(Math.abs(field.y + field.height / 2 - box.y - box.height / 2) <= 1,
              "the rarity selector is centered on the adjacent text");
          }
        }
        if (viewport.width < 640) {
          assert.ok(await content.evaluate(panel => panel.scrollWidth <= panel.clientWidth + 1), name + " fits the mobile panel");
          if (name === "计算") {
            const offsets = await content.locator(".team-builder-summary-row").evaluateAll(rows => rows.map(row =>
              row.querySelector("dd").getBoundingClientRect().left - row.querySelector("dt").getBoundingClientRect().left));
            assert.deepEqual(offsets, [64, 64, 64], "short summary labels use the compact desktop column and gap");
            const summary = await content.locator(".team-builder-summary").boundingBox();
            const summaryRow = await content.locator(".team-builder-summary-row").first().boundingBox();
            assert.ok(Math.abs((summaryRow.x - summary.x) - (summary.x + summary.width - summaryRow.x - summaryRow.width)) <= 1,
              "the two summary columns sit together in the center of the mobile card");
            const options = content.getByRole("button", {name:"50", exact:true}).locator("..");
            assert.ok(Math.abs((await power.boundingBox()).x - (await options.boundingBox()).x) <= 1, "parameter controls share their own value column");
          }
          if (name === "卡牌") {
            const dates = [];
            for (const profile of await content.locator(".team-builder-profiles button").all()) {
              const count = await profile.getByText(/^卡牌 \d/).boundingBox();
              const date = await profile.getByText(/最后同步/).boundingBox();
              assert.equal(date.x - count.x, 76, "the sync column starts at a fixed offset from the count");
              dates.push(date.x);
            }
            assert.equal(new Set(dates).size, 1, "all mobile profiles share a sync column");
            const title = content.getByRole("heading", { name: "计算卡牌偏好" });
            assert.equal((await title.boundingBox()).x - body.x, 21, "the heading has the Event bonus inset inside the 1px border");
            const keep = content.getByRole("button", { name: "保留全部", exact:true });
            const exclude = content.getByRole("button", { name: "排除全部", exact:true });
            const filter = content.getByRole("button", { name: "展开筛选", exact:true });
            await keep.scrollIntoViewIfNeeded();
            const firstTile = content.locator("[data-reading-index='0']");
            await firstTile.waitFor();
            const row = await firstTile.locator("..").locator("[data-reading-index]").all();
            const [first, last, keepBox, excludeBox, filterBox] = await Promise.all([row[0], row.at(-1), keep, exclude, filter].map(item => item.boundingBox()));
            assert.ok(Math.abs(keepBox.width - excludeBox.width) <= 1 && keepBox.y === excludeBox.y, "both bulk actions share one line and one width");
            assert.ok(Math.abs(keepBox.x - first.x) <= 1 && Math.abs(excludeBox.x + excludeBox.width - last.x - last.width) <= 1, "the paired bulk actions span the visible card row");
            const exclusionsTitle = await content.getByRole("heading", { name: "排除卡牌（0）", exact: true }).boundingBox();
            assert.ok(Math.abs(filterBox.y + filterBox.height / 2 - exclusionsTitle.y - exclusionsTitle.height / 2) <= 1 && filterBox.y + filterBox.height < keepBox.y, "the filter shares the heading row above the bulk actions");
            assert.equal(await filter.evaluate(button => getComputedStyle(button).paddingInlineStart), "10px", "the filter keeps its normal padding on narrow phones");
          }
          if (name === "活动") {
            const label = content.locator("dt").filter({ hasText: "星光等级" });
            const chips = label.locator("..").locator("dd > div > span");
            const firstChip = await chips.first().boundingBox();
            assert.ok((await chips.last().boundingBox()).y > firstChip.y, "the rank bonuses wrap");
            const term = await label.boundingBox();
            const offset = term.y + term.height / 2 - firstChip.y - firstChip.height / 2;
            assert.ok(Math.abs(offset) <= 1, "the rank label sits beside the first chip (offset " + offset + ")");
          }
        }
        assert.equal(header.y + header.height - 1, body.y, name + " shares one divider with the tab strip");
        const sections = name === "歌曲" ? content.locator(".team-builder-song-layout > div")
          : name === "计算" ? content.locator(".team-builder-setup > *") : null;
        if (sections) {
          const primary = await sections.nth(0).boundingBox();
          const editor = await sections.nth(1).boundingBox();
          if (body.width >= 768) {
            assert.ok(editor.x >= primary.x + primary.width && Math.abs(editor.y - primary.y) < 2,
              name + " pairs the current selection and its editor on desktop");
            if (name === "计算") {
              const [eventY, songY, profileY] = await content.locator(".team-builder-summary-row > :first-child")
                .evaluateAll(labels => labels.map(label => label.getBoundingClientRect().top));
              assert.ok(Math.abs((profileY - songY) - (songY - eventY)) <= 0.5,
                "caption spacing stays even beside plain text, a level badge and a server icon");
            }
          } else {
            assert.ok(editor.y >= primary.y + primary.height, name + " keeps the reading order on mobile");
          }
        }
      }
    }
    assert.equal(await bonusCaption.locator("svg").count(), 0, "the field group has a plain caption");
    assert.deepEqual(await bonusCaption.evaluate(heading => {
      const css = getComputedStyle(heading);
      return [css.fontSize, css.fontWeight, css.fontFamily === getComputedStyle(document.body).fontFamily];
    }), ["17px", "700", true], "the bonus heading follows the original profile collection title");
    assert.ok(await eventPanel.locator("dt").evaluateAll(labels =>
      labels.every(label => getComputedStyle(label.parentElement).borderBottomWidth === "0px")),
      "whitespace separates the bonus fields");
    const bonusLabels = await eventPanel.locator("dt").allTextContents();
    assert.deepEqual(bonusLabels, ["类型", "属性", "角色", "匹配", "星光等级", "卡牌", "分数公式"]);
    assert.ok(await eventPanel.locator("dt").evaluateAll(labels => labels.every(label => {
      const style = getComputedStyle(label);
      return style.fontSize === "14px" && style.fontWeight === "600";
    })), "event detail field names keep the shared detail-row emphasis");
    const eventSelect = eventPanel.getByRole("combobox", { name: "活动选择" });
    assert.ok(await eventSelect.evaluate(select =>
      getComputedStyle(select).fontFamily === getComputedStyle(document.body).fontFamily),
      "the prominent event selector inherits the same site typeface as navigation and headings");
    const fixtureIds = Object.keys(api.get("/api/bandori/master/events")).sort((left, right) => Number(right) - Number(left));
    assert.deepEqual(await eventSelect.locator("option").evaluateAll(items => items.map(item => item.value)), ["none", ...fixtureIds]);
    assert.equal(await eventSelect.inputValue(), "1");
    await eventPanel.getByRole("button", { name: "收藏", exact: true }).click();
    await eventPanel.getByRole("button", { name: "取消收藏", exact: true }).click();
    assert.deepEqual(favoriteWrites, [["PUT", "events:cn:1"], ["DELETE", "events:cn:1"]]);
    await eventSelect.selectOption("none");
    assert.equal(await eventPanel.locator("[data-detail=true]").count(), 0);
    await eventPanel.getByRole("button", { name: "最新活动" }).click();
    assert.equal(await eventSelect.inputValue(), "1");
    await eventPanel.getByRole("button", { name: "搜索活动" }).click();
    const menu = page.getByRole("dialog");
    assert.deepEqual(await menu.locator(".event-picker-item").evaluateAll(items => items.map(item => item.textContent.match(/^[0-9]+/u)?.[0])), fixtureIds);
    await page.getByRole("dialog").getByRole("textbox").fill("Fixture VS");
    await page.getByRole("dialog").getByRole("button", { name: /Fixture VS/ }).waitFor();
    await page.keyboard.press("Escape");
    const indicator = steps.locator(".hhwx-section-tab-indicator");
    await eventTab.focus();
    await page.keyboard.press("End");
    const selectedStep = steps.getByRole("tab", { name: "计算", selected: true });
    await selectedStep.waitFor();
    assert.ok(await indicator.evaluate(async line => {
      await new Promise(requestAnimationFrame);
      await Promise.all(line.getAnimations().map(animation => animation.finished));
      const marker = line.getBoundingClientRect();
      const target = line.closest('[role="tablist"]').querySelector('[aria-selected="true"] .hhwx-section-tab-label').getBoundingClientRect();
      return Math.abs(marker.left - target.left) <= 1 && Math.abs(marker.width - target.width) <= 1;
    }));
    assert.deepEqual(await selectedStep.evaluate(el => {
      const css = getComputedStyle(el);
      return [css.outlineStyle, css.textDecorationLine];
    }), ["none", "none"]);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await steps.getByRole("tab", { name: "演出", exact: true }).click();
    assert.equal(await indicator.evaluate(line => line.getAnimations().length), 0);
    await openCalculate();
    await page.emulateMedia({ reducedMotion: "no-preference" });
    const panel = page.getByRole("tabpanel", { name: "计算" });
    assert.equal(await selectedStep.getAttribute("aria-controls"), await panel.getAttribute("id"));
    assert.deepEqual(await steps.getByRole("tab").allTextContents(), ["活动", "演出", "歌曲", "卡牌", "计算"]);
    assert.ok(await steps.evaluate(bar => bar.scrollWidth <= bar.clientWidth));
    await submit.waitFor();
    const selectedMode = panel.getByRole("button", { name: "最大化", pressed: true });
    assert.equal(await cursor(calculateTab), "pointer");
    assert.equal(await cursor(selectedMode), "pointer");
    const counts = panel.getByRole("group", { name: "组队结果", exact: true });
    const slide = await counts.evaluate(async group => {
      const buttons = [...group.querySelectorAll("button")];
      const select = async button => { button.click(); await Promise.resolve(); };
      const frame = button => button.querySelector('[aria-hidden="true"]');
      await select(buttons[2]);
      const animation = frame(buttons[2]).getAnimations()[0];
      await animation.ready;
      animation.pause();
      animation.currentTime = animation.effect.getTiming().duration / 2;
      const middle = frame(buttons[2]).getBoundingClientRect().left;
      await select(buttons[1]);
      const redirect = frame(buttons[1]).getAnimations()[0];
      redirect.pause();
      redirect.currentTime = 0;
      const restart = frame(buttons[1]).getBoundingClientRect().left;
      redirect.finish();
      return [
        middle > buttons[0].getBoundingClientRect().left && middle < buttons[2].getBoundingClientRect().left,
        Math.abs(restart - middle) <= 1,
        frame(buttons[1]).getBoundingClientRect().left === buttons[1].getBoundingClientRect().left,
        buttons[1].getAttribute("aria-pressed"),
      ];
    });
    assert.deepEqual(slide, [true, true, true, "true"], "one selection frame moves, redirects from its visible position and lands on the selected option");
    await page.emulateMedia({ reducedMotion: "reduce" });
    const tenTeams = counts.getByRole("button", {name:"10", exact:true});
    await tenTeams.focus();
    await tenTeams.press("Space");
    assert.equal(await tenTeams.getAttribute("aria-pressed"), "true");
    assert.equal(await tenTeams.evaluate(button => button.querySelector('[aria-hidden="true"]').getAnimations().length), 0);
    await page.emulateMedia({ reducedMotion: "no-preference" });
    assert.deepEqual(await selectedMode.evaluate(button => {
      const style = getComputedStyle(button);
      return [style.fontSize, style.fontWeight, style.lineHeight];
    }), ["13px", "600", "16px"]);
    const segment = await selectedMode.boundingBox();
    const track = await selectedMode.locator("..").boundingBox();
    assert.equal(track.height, 32);
    const edges = await selectedMode.locator("..").evaluate(el => {
      const css = getComputedStyle(el);
      return [parseFloat(css.borderTopWidth), parseFloat(css.borderBottomWidth)];
    });
    assert.deepEqual(edges, [1, 1], "the group owns a visible border around its buttons");
    assert.equal(segment.y, track.y + edges[0]);
    assert.equal(segment.height, track.height - edges[0] - edges[1], "the selected segment fills the space inside the border");
    assert.equal((await power.boundingBox()).height, track.height, "ordinary fields match the complete choice control");
    assert.ok(await submit.evaluate(button => button.getBoundingClientRect().bottom + scrollY <= innerHeight));
    await page.setViewportSize(initialViewport);
    await checkOutsideField(power, panel.getByText("最低综合力", { exact: true }));
    await checkOutsideField(leader, panel.getByText("%", { exact: true }));
    const limit = panel.getByRole("textbox", { name: "时间限制" });
    await checkOutsideField(limit, panel.getByText("秒", { exact: true }));
    assert.equal(await limit.inputValue(), "");
    assert.equal(await limit.getAttribute("placeholder"), "30");
    const powerBox = await power.boundingBox();
    await page.mouse.click(powerBox.x - 4, powerBox.y + powerBox.height / 2);
    await page.keyboard.type("9");
    assert.equal(await power.inputValue(), "");
    await leader.focus();
    await page.keyboard.press("Tab");
    assert.ok(await power.evaluate(input => input === document.activeElement));
    await power.pressSequentially("50000");
    assert.equal(await power.inputValue(), "50,000");
    await power.press("Home");
    await power.press("1");
    assert.equal(await power.inputValue(), "150,000");
    assert.equal(await power.evaluate(input => input.selectionStart), 1);
    await power.press("Backspace");
    assert.equal(await power.inputValue(), "50,000");
    await search({ minTotalPower: 50000 }, false);
    await power.fill("");
    await search({}, true);
    {
      const previousSize = page.viewportSize();
      await page.setViewportSize({width:390,height:844});
      const device = await page.context().newCDPSession(page);
      await device.send("Emulation.setTouchEmulationEnabled", {enabled:true});
      const finger = (type, point) => device.send("Input.dispatchTouchEvent", {type, touchPoints:point ? [point] : []});
      const button = await submit.elementHandle();
      await button.evaluate(el => { el.scrollIntoView({block:"center",behavior:"instant"}); el.focus({preventScroll:true}); });
      const box = await button.boundingBox();
      const y = box.y + box.height / 2;
      const searches = await page.evaluate(() => window.searches.length);
      await finger("touchStart", {x:40,y});
      await finger("touchMove", {x:50,y});
      await finger("touchMove", {x:260,y});
      await finger("touchEnd");
      // Hold the outgoing frame while the real button is still on screen.
      const point = await button.evaluate(el => {
        const panels = el.closest("[data-tab-panels]");
        const animations = panels.getAnimations({subtree:true});
        if (!animations.length) throw new Error("Expected an outgoing slide");
        // The browser may already have advanced past the button by the time CDP returns.
        // Inspect the first settling frame, with the outgoing panel still displaced by the drag.
        animations.forEach(animation => {
          animation.pause();
          animation.currentTime = 0;
        });
        const bounds = el.getBoundingClientRect();
        return {x:(bounds.left + Math.min(innerWidth, bounds.right)) / 2, y:bounds.y + bounds.height / 2};
      });
      assert.ok(point.x > 0 && point.x < 390);
      await finger("touchStart", point);
      await finger("touchEnd");
      await page.keyboard.press("Enter");
      await button.evaluate(el => el.closest("[data-tab-panels]").getAnimations({subtree:true}).forEach(animation => animation.play()));
      await waitForStep();
      assert.equal(await page.getByRole("tab", {name:"卡牌",exact:true}).getAttribute("aria-selected"), "true");
      assert.equal(await page.evaluate(() => window.searches.length), searches, "mid-slide tap and Enter cannot start a calculation");
      await device.send("Emulation.setTouchEmulationEnabled", {enabled:false});
      await device.detach();
      await page.setViewportSize(previousSize);
      await openCalculate();
    }
    const searchesBeforeInvalidLimit = await page.evaluate(() => window.searches.length);
    for (const invalid of ["0", "3,601"]) {
      await limit.fill(invalid);
      assert.ok(await submit.isDisabled());
      const limitError = await limit.getAttribute("aria-describedby");
      assert.match(await page.locator(`[id="${limitError}"]`).innerText(), /1 到 3600/);
      assert.ok(await resultHeading.isVisible());
    }
    await limit.fill("");
    assert.equal(await limit.getAttribute("aria-invalid"), null);
    assert.ok(await submit.isEnabled());
    assert.equal(await page.evaluate(() => window.searches.length), searchesBeforeInvalidLimit);
    const result = page.locator(".team-builder-result").first();
    const infoCard = result.locator(".team-builder-lineup article button[aria-haspopup=dialog]").first();
    const previewSize = page.viewportSize();
    for (const width of [390, 1280]) {
      await page.setViewportSize({width, height:400});
      const lineup = result.locator(".team-builder-lineup");
      const overlap = await lineup.evaluate(async row => {
        const strip = document.querySelector("main.team-builder [role=tablist]");
        const badges = [...row.querySelectorAll("article > span")];
        const leader = badges.find(badge => badge.textContent === "队长");
        const box = leader.getBoundingClientRect();
        const stickyTop = document.querySelector(".hhwx-site-toolbar").getBoundingClientRect().bottom;
        scrollTo({top: scrollY + box.top + box.height / 2 - stickyTop - strip.clientHeight / 2, behavior:"instant"});
        await new Promise(resolve => requestAnimationFrame(resolve));
        const bar = strip.getBoundingClientRect();
        return {
          divider: getComputedStyle(strip).borderBottomWidth,
          badges: badges.map(badge => {
            const b = badge.getBoundingClientRect();
            const x = b.left + b.width / 2, y = b.top + b.height / 2;
            return y >= bar.top && y < bar.bottom && strip.contains(document.elementFromPoint(x, y));
          }),
        };
      });
      assert.equal(overlap.divider, "1px", "the scrolling panel cannot take the tab divider with it");
      assert.ok(overlap.badges.length && overlap.badges.every(Boolean), "the pinned strip covers the lineup badges");
    }
    await page.setViewportSize(previewSize);
    await infoCard.evaluate(button => button.scrollIntoView({block:"center", behavior:"instant"}));
    await infoCard.hover();
    assert.equal(await cursor(infoCard), "default", "A lineup card only previews information");
    await result.locator("article [popover]:popover-open").first().waitFor();
    await page.keyboard.press("Escape");
    for (const width of [320, 390, 430, 1100, 1280, 1536]) {
      await page.setViewportSize({ width, height: 900 });
      await expectResultCaptionAligned(result);
      const formation = await result.locator(".team-builder-lineup").boundingBox();
      if (width < 640) {
        const leadingEdge = (await panel.boundingBox()).x + 21;
        assert.equal((await panel.getByRole("heading", {level:2, name:"结果", exact:true}).boundingBox()).x, leadingEdge);
        for (const label of await panel.locator(".team-builder-result-option > :first-child").all()) {
          assert.equal((await label.boundingBox()).x, leadingEdge, "result controls align with the section title");
        }
        const tiles = result.locator(".team-builder-lineup > article");
        assert.equal(await tiles.count(), 5);
        const first = await tiles.first().boundingBox(), last = await tiles.last().boundingBox();
        assert.equal(first.y, last.y);
        assert.ok(Math.abs(first.x - formation.x - (formation.x + formation.width - last.x - last.width)) <= 1, "five cards sit centrally regardless of the formation help button");
      }
      const area = await result.getByText("区域道具配置", { exact: true }).boundingBox();
      const metrics = await result.locator(".team-builder-result-metrics").boundingBox();
      assert.ok(Math.abs(area.x - formation.x) <= 1 && area.y >= formation.y + formation.height
        && area.y - formation.y - formation.height < 20, "the area items immediately follow the five card positions");
      const sideBySide = width >= 1280;
      assert.ok(sideBySide ? metrics.x >= formation.x + formation.width : metrics.y >= area.y + area.height,
        "secondary metrics sit beside the team when the result is wide enough and follow it otherwise");
      const summary = panel.locator(".team-builder-summary");
      const facts = result.locator(".team-builder-facts");
      const typography = field => field.first().evaluate(el => {
        const style = getComputedStyle(el);
        return [style.fontFamily, style.fontSize, style.fontWeight, style.lineHeight, style.color];
      });
      const expectedLabel = await typography(summary.locator("dt"));
      for (const label of [
        panel.getByText("最低队长技能倍率", { exact: true }),
        result.getByText("期望分", { exact: true }),
        facts.locator("dt"),
      ]) {
        assert.deepEqual(await typography(label), expectedLabel);
      }
      const metricWeights = await result.locator(".team-builder-result-metrics dd")
        .evaluateAll(values => values.map(value => getComputedStyle(value).fontWeight));
      assert.deepEqual(metricWeights, Array(5).fill("600"), "the five summary numbers are semibold");
      assert.equal((await typography(facts.locator("dd")))[2], "400", "supporting details have regular weight");
      assert.deepEqual((await typography(result.getByRole("heading", {level:3}))).slice(1, 3), ["17px", "700"],
        "the ranked score uses the same subsection typography as a score-control step");
      if (sideBySide) {
        const layout = await result.locator(".team-builder-result-layout").boundingBox();
        const lastItem = await result.locator(".team-builder-lineup").getByRole("button").last().boundingBox();
        const visibleGap = metrics.x - (lastItem.x + lastItem.width);
        assert.ok(metrics.x <= layout.x + layout.width / 2 + 1, "desktop metrics start by the result midpoint");
        assert.ok(visibleGap >= 23 && visibleGap <= 32, `visible gutter after the lineup: ${visibleGap}px at ${width}px`);
      }
      if (width === 1536) {
        const card = await result.locator(".team-builder-lineup > article").first().boundingBox();
        assert.deepEqual([card.width, card.height], [76, 76], "the lineup fits standard desktop tiles");
      }
      const valueStyle = value => value.first().evaluate(el => {
        const style = getComputedStyle(el);
        return [style.fontSize, style.lineHeight];
      });
      assert.deepEqual(await valueStyle(facts.locator("dd")), await valueStyle(summary.locator("dd")));
      const gap = list => list.evaluate(el => getComputedStyle(el).rowGap);
      assert.ok(parseFloat(await gap(facts)) < parseFloat(await gap(result.locator(".team-builder-formation"))),
        "supplementary facts sit closer together than the lineup and its equipment");
    }
    await page.setViewportSize(initialViewport);

    // A failed chart read for the new song must not inherit the previous song's successful result.
    for (const [width, newId] of [[375, 2], [1440, 3]]) {
      await page.setViewportSize({ width, height: 900 });
      const tab = page.getByRole("tab", { name: "歌曲", exact: true });
      await tab.click();
      const songList = page.locator(".team-builder-song-picker");
      await songList.getByRole("option", { name: `#${newId}`, exact: true }).click();
      await openCalculate();
      const loadError = page.getByRole("tabpanel", { name: "计算" }).getByRole("alert");
      const retry = loadError.getByRole("button", { name: "重试" });
      await retry.waitFor();
      assert.ok(await submit.isDisabled());
      assert.equal(await resultHeading.count(), 0);
      assert.equal(await page.getByRole("status").filter({ hasText: /完成/ }).count(), 0);
      assert.doesNotMatch(await loadError.innerText(), /Failed to fetch/i);
      const chartPath = `/api/bandori/charts/${newId}/expert`;
      api.set(chartPath, { chart: fixture.songs.find(song => Number(song.songIdText) === newId).chart });
      await retry.click();
      await submit.click({ trial: true });
      assert.equal(await cursor(submit), "pointer", "the ready Calculate button uses the hand cursor");
      assert.equal(await retry.count(), 0);
      assert.equal(await resultHeading.count(), 0);
      await tab.click();
      await songList.getByRole("option", { name: "#1", exact: true }).click();
      await openCalculate();
      await resultHeading.waitFor();
      api.delete(chartPath);
    }
    await page.setViewportSize(initialViewport);
    await page.evaluate(() => navigator.clipboard.writeText("50,000"));
    await power.focus();
    await power.press("Control+v");
    assert.equal(await power.inputValue(), "50,000");
    await search({ minTotalPower: 50000 }, false);
    await page.reload();
    await openCalculate();
    assert.equal(await power.inputValue(), "50,000");
    await search({ minTotalPower: 50000 }, false);

    for (const field of [power, leader]) {
      const before = await field.inputValue();
      await field.fill("12.5");
      assert.equal(await field.inputValue(), before);
      assert.ok(await submit.isEnabled());
      assert.equal(await page.evaluate(() => window.searches.length), 1);
      await field.fill("");
    }
    await search({}, true);
    await leader.pressSequentially("50000");
    assert.equal(await leader.inputValue(), "50,000");
    await search({ minLeaderScoreUpPercent: 50000 }, false);

    // With different skills there is no eligible team. After enabling a shared
    // skill, teams without the stronger sixth card earn 61 Pt; teams with it earn 65.
    const controlMode = page.getByRole("button", { name: "控分", exact: true });
    const currentPt = page.getByRole("textbox", { name: "当前累计 Pt" });
    const targetPt = page.getByRole("textbox", { name: "目标累计 Pt" });
    const autoRemaining = page.getByRole("textbox", { name: "剩余AUTO次数", exact: true });
    async function expectLeg(method, count, pt) {
      const stage = page.getByRole("listitem").filter({ has: page.getByRole("heading", {name: `${method} × ${count}局 × 0火`,exact:true}) }).first();
      await stage.getByText("单局 Pt",{exact:true}).locator("..").getByText(String(pt),{exact:true}).waitFor();
    }
    async function expectStepLabels(eventType, liveType) {
      const steps = page.getByRole("region", { name: "控分路线" }).getByRole("listitem");
      await steps.first().waitFor();
      const legs = await page.evaluate(() => window.searches.at(-1).legs);
      for (const [index, step] of (await steps.all()).entries()) {
        await step.getByText(`步骤${index + 1}`, { exact: true }).waitFor();
        const caption = step.getByText("控分", { exact: true }).locator("..");
        assert.equal(await caption.textContent(), `控分 / ${eventType} / ${liveType}`);
        const { totalPower, pointBonusRate } = legs[index];
        const metrics = step.locator(".team-builder-result-metrics");
        assert.deepEqual(await metrics.locator("dt").allTextContents(), ["单局 Pt", "段末累计 Pt", "综合力", "加成"]);
        assert.deepEqual((await metrics.locator("dd").allTextContents()).slice(-2), [
          Math.trunc(Math.fround(totalPower)).toLocaleString("zh-CN"), `+${Math.round(pointBonusRate * 100)}%`,
        ]);
      }
    }
    await power.fill("9007199254740992");
    await controlMode.click();
    assert.equal(await autoRemaining.inputValue(), "");
    assert.equal(await autoRemaining.getAttribute("placeholder"), "10");
    assert.equal(await leader.count(), 0);
    assert.equal(await power.count(), 0);
    await targetPt.fill("122");
    for (const field of [currentPt, targetPt]) assert.equal(await field.getAttribute("placeholder"), "请输入");
    assert.equal(await currentPt.inputValue(), "");
    assert.ok(await submit.isDisabled());
    await currentPt.fill("0");
    await submit.click();
    await page.getByText("无法组成五名不同角色的同技能、同等级队伍").waitFor();
    assert.deepEqual(await page.evaluate(() => window.searches.at(-1).constraints), {});
    const sameSkillCards = structuredClone(fixture.cardsById);
    for (const card of Object.values(sameSkillCards)) card.skillId = 1;
    sameSkillCards["6"].stat["1"].performance += 5000;
    api.set("/api/bandori/master/cards", sameSkillCards);
    await page.reload();
    await openCalculate();
    const checklist = panel.getByRole("region", { name: "建议检查清单" });
    assert.equal(await checklist.count(), 0);
    await controlMode.click();
    const checks = checklist.getByRole("checkbox");
    await checklist.getByText(/最后同步：.*:\d\d/).waitFor();
    assert.equal(await checks.count(), 2);
    assert.equal(await checklist.getByText(/已开启/).count(), 0);
    const checklistViewport = page.viewportSize();
    for (const width of [320, 390, 768, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      const titleCenter = await checklist.getByRole("heading").evaluate(heading => {
        const text = document.createRange();
        text.selectNodeContents(heading);
        const rect = text.getBoundingClientRect();
        return rect.x + rect.width / 2;
      });
      const button = await submit.boundingBox();
      assert.ok(Math.abs(titleCenter - button.x - button.width / 2) <= 1, `checklist title centers above Calculate at ${width}px`);
      assert.ok(await checklist.evaluate(el => el.scrollWidth <= el.clientWidth + 1));
    }
    await page.setViewportSize(checklistViewport);
    const checkColumn = (await checks.first().boundingBox()).x;
    await checklist.getByRole("checkbox", { name: "已确认档案数据和游戏同步", exact: true }).press("Space");
    await checks.last().check();
    assert.ok(await submit.isDisabled(), "the checklist cannot bypass missing Pt");
    await currentPt.fill("1");
    assert.equal(await checklist.getByRole("checkbox", { checked: true }).count(), 2);
    await openStep("卡牌");
    const maxSkill = page.getByRole("checkbox", { name: /满技能等级/ });
    await maxSkill.check();
    await page.getByRole("combobox", { name: "满技能等级的稀有度上限" }).selectOption("4");
    await page.getByRole("button", { name: "添加当期卡牌", exact: true }).click();
    await openCalculate();
    await checklist.getByText("已开启：4 星及以下满技能等级").waitFor();
    assert.equal((await checks.last().boundingBox()).x, checkColumn);
    assert.ok(await checks.first().isChecked());
    assert.equal(await checks.nth(1).isChecked(), false);
    await checklist.getByRole("checkbox", { name: /1 张临时卡牌/ }).check();
    await openStep("卡牌");
    await page.getByRole("button", { name: "清除所有临时卡牌" }).click();
    await page.getByRole("combobox", { name: "满技能等级的稀有度上限" }).selectOption("3");
    await maxSkill.uncheck();
    await openCalculate();
    assert.equal(await checks.count(), 2);
    await checks.last().check();
    await chooseProfile("Fixture JP");
    await checklist.waitFor();
    assert.equal((await checks.first().boundingBox()).x, checkColumn);
    assert.deepEqual(await checks.evaluateAll(inputs => inputs.map(input => input.labels[0].innerText)), [
      "已确认区域道具等级设置正确", "已确认角色参数加成设置正确", "已确认「档案卡牌参数标准化」设置符合需求",
    ]);
    assert.equal(await checklist.getByRole("checkbox", { checked: true }).count(), 0);
    await page.setViewportSize({ width: 1280, height: 248 });
    await page.evaluate(() => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: "instant" }));
    await checks.last().focus();
    const tabBottom = await persistentHeader.evaluate(el => el.getBoundingClientRect().bottom);
    assert.ok((await checks.first().boundingBox()).y < tabBottom, "the first checkbox starts behind the pinned tabs");
    for (const [key, index] of [["Shift+Tab", 1], ["Shift+Tab", 0], ["Tab", 1], ["Tab", 2]]) {
      await page.keyboard.press(key);
      const check = checks.nth(index);
      assert.ok(await check.evaluate(el => el === document.activeElement));
      const box = await check.boundingBox();
      assert.ok(box.y >= tabBottom && box.y + box.height <= 248, `${key} reveals checkbox ${index + 1}`);
    }
    await page.setViewportSize(checklistViewport);
    await checks.first().check();
    assert.equal(await checks.nth(1).isChecked(), false);
    await chooseProfile("Fixture CN");
    await checklist.waitFor();
    assert.equal(await checklist.getByRole("checkbox", { checked: true }).count(), 0);
    assert.equal(await targetPt.getAttribute("aria-invalid"), null);
    assert.equal(await submit.isDisabled(), true);
    await currentPt.fill("6500000");
    assert.equal(await currentPt.inputValue(), "6,500,000");
    await targetPt.fill("1,200");
    for (const invalid of ["1e2", "100.0", "-1"]) {
      await page.evaluate(text => navigator.clipboard.writeText(text), invalid);
      await targetPt.press("Control+a");
      await targetPt.press("Control+v");
      assert.equal(await targetPt.inputValue(), "1,200");
    }
    await targetPt.fill("9007199254740992");
    await autoRemaining.fill("0");
    await autoRemaining.press("End");
    await autoRemaining.press(".");
    assert.equal(await autoRemaining.inputValue(), "0");
    const fieldError = async field => page.locator(`[id="${await field.getAttribute("aria-describedby")}"]`).innerText();
    assert.equal(await targetPt.getAttribute("aria-invalid"), "true");
    assert.equal(await autoRemaining.getAttribute("aria-invalid"), null);
    assert.equal(await fieldError(targetPt), "目标累计 Pt须为非负整数");
    assert.equal(await submit.isDisabled(), true);
    await autoRemaining.fill("101");
    await page.getByText("剩余AUTO次数须在 0 到 100 之间", {exact:true}).waitFor();
    const validationViewport = page.viewportSize();
    for (const width of [390, 1600]) {
      await page.setViewportSize({ width, height: 900 });
      const offset = await autoRemaining.evaluate(input => {
        const label = input.closest(".team-builder-field").firstElementChild.getBoundingClientRect();
        const box = input.getBoundingClientRect();
        return (label.top + label.height / 2) - (box.top + box.height / 2);
      });
      assert.ok(Math.abs(offset) <= 1, `validation keeps the label aligned with the input at ${width}px`);
    }
    await page.setViewportSize(validationViewport);
    await page.getByText("目标累计 Pt须为非负整数", {exact:true}).waitFor();
    await currentPt.fill("0");
    await targetPt.fill("122");
    assert.equal(await targetPt.getAttribute("aria-describedby"), null);
    for (const invalid of ["-1", "1.5"]) {
      await autoRemaining.fill(invalid);
      assert.equal(await autoRemaining.inputValue(), "101");
    }
    assert.equal(await fieldError(autoRemaining), "剩余AUTO次数须在 0 到 100 之间");
    assert.ok(await submit.isDisabled());
    await autoRemaining.fill("");
    assert.equal(await autoRemaining.getAttribute("aria-invalid"), null);
    assert.ok(await submit.isEnabled());
    const approachLabel = "允许在快速缩小分差时消耗火";
    const autoLabel = "允许在自动演出收尾中消耗火";
    const approachBoost = page.getByRole("switch", { name: approachLabel, exact: true });
    const autoBoost = page.getByRole("switch", { name: autoLabel, exact: true });
    assert.equal(await approachBoost.isChecked(), true);
    assert.equal(await autoBoost.isChecked(), false);
    const switchTrack = approachBoost.locator(":scope > [aria-hidden=true]");
    const trackFrame = () => switchTrack.evaluate(el => [getComputedStyle(el).outline, getComputedStyle(el).boxShadow]);
    await page.mouse.move(0, 0);
    const restFrame = await trackFrame();
    await approachBoost.hover();
    assert.equal(await cursor(switchTrack), "pointer");
    assert.deepEqual(await trackFrame(), restFrame);
    await page.mouse.down();
    assert.deepEqual(await trackFrame(), restFrame, "holding a switch adds no outline to its track");
    await page.mouse.move(0, 0);
    await page.mouse.up();
    await page.keyboard.press("Tab");
    await approachBoost.focus();
    assert.ok(await approachBoost.evaluate(el => el.matches(":focus-visible") && getComputedStyle(el).boxShadow !== "none"));
    const desktop = page.viewportSize();
    const inputDevice = await context.newCDPSession(page);
    for (const viewport of [{ width: 390, height: 844 }, desktop]) {
      await page.setViewportSize(viewport);
      const touch = viewport.width === 390;
      await inputDevice.send("Emulation.setTouchEmulationEnabled", { enabled:touch });
      const first = await approachBoost.boundingBox();
      const second = await autoBoost.boundingBox();
      assert.equal(first.height, touch ? 44 : 22);
      const ptPitch = (await targetPt.boundingBox()).y - (await currentPt.boundingBox()).y;
      assert.equal(second.y - first.y, ptPitch, "permission rows follow the spacing of the two Pt fields");
      assert.ok(await page.getByText(approachLabel, { exact: true }).isVisible());
      assert.ok(await page.getByText(autoLabel, { exact: true }).isVisible());
    }
    await inputDevice.detach();
    await autoRemaining.fill("0");
    assert.ok(await autoBoost.isDisabled());
    assert.equal(await cursor(autoBoost), "not-allowed");
    await approachBoost.press("Space");
    assert.equal(await approachBoost.isChecked(), false);
    async function startWithWasmPaused() {
      const wasmRequest = Promise.withResolvers();
      const holdWasm = route => { wasmRequest.resolve(route); };
      await context.route("**/*.wasm", holdWasm);
      const timeout = setTimeout(() => wasmRequest.reject(new Error("The search Worker did not request WASM")), 15_000);
      try {
        const [pendingWasm] = await Promise.all([wasmRequest.promise, submit.click()]);
        return pendingWasm;
      } finally {
        clearTimeout(timeout);
        await context.unroute("**/*.wasm", holdWasm);
      }
    }
    // Hold the module fetch so neither elapsed time nor user cancellation can deliver a proof.
    const stopButton = page.getByRole("button", { name: "停止", exact: true });
    const actionBounds = el => {
      const { x, y, width, height } = el.getBoundingClientRect();
      return [x + window.scrollX, y + window.scrollY, width, height];
    };
    function statusLineLayout(row) {
      const text = document.createTreeWalker(row, NodeFilter.SHOW_TEXT).nextNode();
      const range = document.createRange();
      range.selectNodeContents(text);
      const bounds = row.getBoundingClientRect();
      return { height: bounds.height, textTop: range.getBoundingClientRect().top - bounds.top };
    }
    async function expectConfigurationLocked(locked) {
      for (const name of ["活动", "演出", "歌曲", "卡牌"]) {
        assert.equal(await page.getByRole("tab", { name, exact: true }).isDisabled(), locked);
      }
      assert.equal(await panel.locator("fieldset input").first().isDisabled(), locked);
      if (locked) {
        await calculateTab.press("Home");
        await calculateTab.press("ArrowLeft");
        assert.equal(await calculateTab.getAttribute("aria-selected"), "true");
        assert.ok(await stopButton.isEnabled());
      }
    }
    async function stopBeforeWasmLoads(stop, notice, limit) {
      const park = await page.getByRole("button", { name: "控分", pressed: true }).count() > 0;
      await submit.click({ trial: true });
      const button = await submit.elementHandle();
      const idle = await submit.evaluate(actionBounds);
      const pendingWasm = await startWithWasmPaused();
      assert.equal(await checklist.count(), 0, "checks are hidden during calculation");
      assert.ok(await stopButton.evaluate((el, original) => el === original, button));
      assert.deepEqual(await stopButton.evaluate(actionBounds), idle);
      assert.equal(await stopButton.locator("svg:visible").count(), 1);
      const timer = page.getByRole("timer");
      const preparing = page.getByRole("status").filter({ hasText: "正在准备计算数据" });
      const timerLayout = await (park ? timer : preparing).evaluate(statusLineLayout);
      await expectConfigurationLocked(true);
      await page.clock.fastForward(park ? 2_000 : 20_000);
      if (park) {
        const reading = /^计算中 (\d+):(\d{2}) \/ (\d+:\d{2})$/u.exec(await timer.innerText());
        assert.ok(reading && Number(reading[1]) * 60 + Number(reading[2]) >= 2);
        assert.equal(reading[3], limit);
      } else {
        assert.equal(await timer.count(), 0);
        assert.ok(await preparing.isVisible(), "loading WASM does not spend the Maximize search budget");
      }
      const runningButton = await stopButton.elementHandle();
      await stop();
      await page.getByRole("status").filter({ hasText: notice }).waitFor();
      await expectConfigurationLocked(false);
      assert.ok(await submit.evaluate((el, original) => el === original, runningButton));
      assert.equal(await page.getByRole("timer").count(), 0);
      const status = page.getByRole("status").filter({ hasText: notice });
      if (notice === "已停止") {
        assert.deepEqual(await status.evaluate(statusLineLayout), timerLayout, "stopping keeps the text at the same height");
        assert.match(await status.innerText(), /^已停止：用时 [\d.]+s$/u);
        assert.equal(await status.locator("svg").count(), 0);
        const viewport = page.viewportSize();
        for (const width of [320, viewport.width]) {
          await page.setViewportSize({ ...viewport, width });
          const lines = await status.getByText(/^已停止：用时/u).evaluate(el => {
            const range = document.createRange();
            range.selectNodeContents(el);
            return range.getClientRects().length;
          });
          assert.equal(lines, 1, `the stop message and elapsed time share one line at ${width}px`);
        }
      } else {
        assert.match(await status.innerText(), /用时 [\d.]+s/u);
      }
      assert.equal(await page.getByText("当前条件下无法精确到达目标").count(), 0);
      await pendingWasm.abort();
      await button.dispose();
      await runningButton.dispose();
    }
    await page.clock.install();
    await stopBeforeWasmLoads(() => stopButton.click(), "已停止", "0:30");
    assert.equal(await checklist.count(), 0, "a stopped Park calculation has already used the checklist");
    await page.getByRole("button", { name: "最大化", exact: true }).click();
    await power.fill("");
    await limit.fill("17");
    await stopBeforeWasmLoads(() => stopButton.click(), "已停止", "0:17");
    await controlMode.click();
    await checklist.waitFor();
    assert.ok(await panel.getByRole("status").filter({ hasText: "已停止" }).isVisible());
    await page.getByRole("button", { name: "最大化", exact: true }).click();
    const failedWasm = await startWithWasmPaused();
    await expectConfigurationLocked(true);
    await failedWasm.fulfill({ contentType: "application/wasm", body: "invalid test module" });
    await panel.getByRole("alert").getByText("计算失败", { exact: true }).waitFor();
    await expectConfigurationLocked(false);
    await power.fill("9007199254740992");
    await controlMode.click();
    await checklist.waitFor();
    assert.ok(await panel.getByRole("alert").getByText("计算失败", { exact: true }).isVisible());
    await stopBeforeWasmLoads(() => page.clock.fastForward(28_000), "本次搜索尚未找到路线", "0:30");
    await approachBoost.check();
    await page.getByText("本次搜索尚未找到路线", { exact: true }).waitFor();
    await approachBoost.uncheck();
    const heldRoute = await startWithWasmPaused();
    const timerLayout = await page.getByRole("timer").evaluate(statusLineLayout);
    await expectConfigurationLocked(true);
    await heldRoute.continue();
    await page.waitForFunction(() => window.searches.at(-1)?.status === "found");
    await page.getByText("0 → 122 Pt",{exact:true}).waitFor();
    await expectConfigurationLocked(false);
    const completion = page.getByRole("status").filter({ hasText: /^完成：用时 [\d.]+m?s$/u });
    assert.deepEqual(await completion.evaluate(statusLineLayout), timerLayout, "completion keeps the text at the same height");
    const completedText = await completion.getByText(/^完成：用时/u).boundingBox();
    const completedIcon = await completion.locator("svg").boundingBox();
    assert.ok(Math.abs(completedIcon.y + completedIcon.height / 2 - completedText.y - completedText.height / 2) <= 0.5,
      "the completion icon and text are vertically centered on the same line");
    await expectLeg("手动", 2, 61);
    await page.getByText("期望分 · 100% PERFECT").locator("..").getByText("117,096").waitFor();
    await currentPt.fill("57");
    await page.getByText("0 → 122 Pt",{exact:true}).waitFor();
    await openStep("歌曲");
    const perfectRate = page.getByRole("textbox", {name:"Perfect率"});
    await perfectRate.fill("");
    await perfectRate.pressSequentially("98.75");
    await perfectRate.press("6");
    assert.equal(await perfectRate.inputValue(), "98.75");
    await perfectRate.fill("1e2");
    assert.equal(await perfectRate.inputValue(), "98.75");
    for (const equivalent of ["100.0", ""]) {
      await perfectRate.fill(equivalent);
      await openCalculate();
      await page.getByText("0 → 122 Pt", { exact: true }).waitFor();
      await openStep("歌曲");
    }
    await perfectRate.fill("100.1");
    assert.ok(await fieldError(perfectRate));
    await openCalculate();
    assert.ok(await submit.isDisabled());
    await panel.getByRole("button", {name:/PERFECT/i}).click();
    await perfectRate.fill("95");
    await openCalculate();
    const previousRoute = page.getByRole("region", { name: "控分路线" });
    async function expectPreviousRun(visible) {
      const state = visible ? "visible" : "hidden";
      await previousRoute.waitFor({ state });
      await completion.waitFor({ state });
    }
    await expectPreviousRun(false);
    await chooseEvent("3");
    await openStep("歌曲");
    await perfectRate.fill("100");
    await openCalculate();
    await expectPreviousRun(false);
    await chooseEvent("1");
    await expectPreviousRun(true);
    for (const [live, visible] of [["协力演出", false], ["自由演出", true]]) {
      await openStep("演出");
      await page.getByRole("button", { name: live, exact: true }).click();
      await openCalculate();
      await expectPreviousRun(visible);
    }
    await chooseProfile("Fixture JP");
    await expectPreviousRun(false);
    await chooseProfile("Fixture CN");
    await expectPreviousRun(true);
    for (const [action, visible] of [["添加当期卡牌", false], ["清除所有临时卡牌", true]]) {
      await openStep("卡牌");
      await page.getByRole("button", { name: action, exact: true }).click();
      await openCalculate();
      await expectPreviousRun(visible);
    }
    await openStep("歌曲");
    const songSearch = page.getByRole("searchbox", { name: "歌曲搜索" });
    await songSearch.fill("#2");
    await songSearch.press("Enter");
    await openCalculate();
    await expectPreviousRun(true);
    await openStep("歌曲");
    await songSearch.fill("");
    await songSearch.press("Enter");
    await openCalculate();
    await submit.click();
    await page.getByText("57 → 122 Pt",{exact:true}).waitFor();
    await expectLeg("手动", 1, 65);
    const replanned = await page.evaluate(() => window.searches.at(-1).scoreControl);
    assert.equal(replanned.currentPt, 57);
    assert.equal(replanned.autoRemaining, 0);
    assert.equal(Object.hasOwn(replanned, "entryTeam"), false);
    await currentPt.fill("121");
    await submit.click();
    await page.getByText("当前条件下无法精确到达目标").waitFor();
    await page.getByText(/还差 1 Pt，完成一局至少获得 [\d,]+ Pt/).waitFor();
    await currentPt.fill("122");
    await submit.click();
    await page.getByText("已达到目标 Pt").waitFor();
    await currentPt.fill("123");
    await submit.click();
    await page.getByText("当前 Pt 已超过目标").waitFor();

    await currentPt.fill("0");
    await page.getByRole("button", { name: "最大化", exact: true }).click();
    assert.equal(await leader.inputValue(), "50,000");
    assert.equal(await power.getAttribute("aria-invalid"), "true");
    assert.equal(await submit.isDisabled(), true);
    await power.fill("");
    await leader.fill("");
    await controlMode.click();

    // This chart has seven notes. The same weaker formation earns 61 Pt
    // manually, 55 Pt on CN Auto Live, and 57 Pt on JP Auto Live.
    await autoRemaining.fill("100");
    await targetPt.fill("5600");
    await submit.click();
    await expectLeg("AUTO", 100, 56);
    assert.equal(await page.evaluate(() => window.searches.at(-1).scoreControl.autoRemaining), 100);
    await targetPt.fill("110");
    await autoRemaining.fill("1");
    await submit.click();
    await page.getByText("当前条件下无法精确到达目标").waitFor();
    await autoRemaining.fill("2");
    await submit.click();
    await expectLeg("AUTO", 2, 55);
    await page.getByText("自动演出 2 次", { exact: true }).waitFor();
    await page.getByText("期望分 · 自动演出", {exact:true}).waitFor();
    await page.getByText("需要分数范围", {exact:true}).waitFor();
    assert.equal(await page.getByRole("button", {name:"路线计算说明"}).count(), 0);
    assert.equal(await page.getByText(/期望分 · 100% PERFECT/).count(), 0);
    assert.equal(await autoRemaining.inputValue(), "2");
    await targetPt.fill("111");
    await submit.click();
    await page.getByText("0 → 111 Pt",{exact:true}).waitFor();
    const autoStages = page.getByRole("region", { name: "控分路线" }).getByRole("listitem");
    assert.equal(await autoStages.count(), 2);
    assert.equal(await autoStages.getByText("剩余 AUTO", {exact:true}).count(), 0);
    await page.getByText("自动演出 2 次", { exact: true }).waitFor();
    await targetPt.fill("116");
    await autoRemaining.fill("1");
    await submit.click();
    await page.getByText("0 → 116 Pt", { exact: true }).waitFor();
    const mixed = await page.evaluate(() => window.searches.at(-1));
    assert.equal(mixed.autoUsed, 1);
    assert.deepEqual(mixed.modes, ["manual", "auto"]);
    await page.getByText("沿用上段配置").waitFor();
    const routeSteps = page.getByRole("region", { name: "控分路线" }).getByRole("listitem");
    for (const width of [320, 390, 920, 1536]) {
      await page.setViewportSize({ width, height: 900 });
      const first = routeSteps.first();
      const reused = routeSteps.filter({ hasText: "沿用上段配置" }).first();
      await expectResultCaptionAligned(first);
      await expectResultCaptionAligned(reused);
      const stepHeadings = await routeSteps.getByRole("heading", { level: 3 }).evaluateAll(headings =>
        headings.map(heading => [getComputedStyle(heading).fontSize, getComputedStyle(heading).fontWeight]));
      assert.deepEqual(stepHeadings, [["17px", "700"], ["17px", "700"]], "manual and AUTO instructions use the shared subsection heading");
      assert.equal(await reused.locator(".team-builder-lineup > article").count(), 0);
      const note = await reused.getByText("沿用上段配置").boundingBox();
      const slot = await reused.locator(".team-builder-lineup").boundingBox();
      const cards = first.locator(".team-builder-lineup > article");
      const left = await cards.first().boundingBox(), right = await cards.last().boundingBox();
      assert.ok(Math.abs(note.x + note.width / 2 - (left.x + right.x + right.width) / 2) <= 1,
        "the reuse note sits at the center of the five card positions");
      assert.equal(slot.height, 44, "a repeated formation reserves one compact row");
      assert.ok(Math.abs(note.y + note.height / 2 - slot.y - slot.height / 2) <= 1);
      assert.equal((await first.locator(".team-builder-result-metrics").boundingBox()).x, (await reused.locator(".team-builder-result-metrics").boundingBox()).x);
      const rangeValue = step => step.getByText("需要分数范围", { exact: true }).locator("..").locator(":scope > :last-child").boundingBox();
      assert.equal((await rangeValue(first)).x, (await rangeValue(reused)).x);
    }
    await page.setViewportSize(initialViewport);
    await expectStepLabels("普通活动", "自由演出");

    await autoRemaining.fill("1");
    // The highest AUTO formation earns 56 Pt; 3 Boosts cover the final 840 Pt.
    for (const approach of [false, true]) {
      for (const paidAuto of [false, true]) {
        await approachBoost.setChecked(approach);
        await autoBoost.setChecked(paidAuto);
        await targetPt.fill("1815");
        const before = await page.evaluate(() => window.searches.length);
        await submit.click();
        await page.waitForFunction(n => window.searches.length > n && window.searches.at(-1).status, before);
        const observed = await page.evaluate(() => window.searches.at(-1));
        assert.equal(observed.scoreControl.finishOnly, !approach);
        assert.equal(observed.scoreControl.allowAutoFinishBoost, paidAuto);
        assert.equal(observed.status, "found");
        assert.ok(observed.legs.every(s => !s.boost || (s.mode === "auto" ? paidAuto && s.phase === "finish" : approach)));
        assert.equal(observed.legs.at(-1).mode, "auto");
        assert.equal(observed.legs.at(-1).boost, paidAuto ? 3 : 0);
        assert.equal(observed.legs.some(s => s.mode === "manual" && s.boost > 0), approach);
        const route = page.getByRole("region", {name:"控分路线"});
        const titles = observed.legs.map(s => `${s.mode === "auto" ? "AUTO" : "手动"} × ${s.plays}局 × ${s.boost}火`);
        await route.getByRole("heading", {level:3, name:titles[0], exact:true}).first().waitFor();
        assert.deepEqual(await route.getByRole("heading", {level:3}).allTextContents(), titles);
        assert.equal(await route.getByText(/快速逼近|最终收尾/).count(), 0);
      }
    }
    await autoBoost.uncheck();
    await approachBoost.uncheck();

    async function chooseProfile(name) {
      await openStep("卡牌");
      await page.getByRole("button", { name: new RegExp(name) }).click();
      await openCalculate();
    }
    async function chooseEvent(id) {
      await openStep("活动");
      await page.getByRole("combobox", { name: "活动选择" }).selectOption(id);
      await openCalculate();
    }

    async function checkLiveTypeLayout(count) {
      const previous = page.viewportSize();
      const row = page.getByRole("group", {name:"类型", exact:true});
      for (const width of [320, 375, 390, 540]) {
        await page.setViewportSize({width, height:844});
        const {left, width:innerWidth, caption, selector, tops} = await row.evaluate(el => {
          const rect = el.getBoundingClientRect(), style = getComputedStyle(el);
          const leftInset = parseFloat(style.paddingLeft), rightInset = parseFloat(style.paddingRight);
          const text = document.createRange();
          text.selectNodeContents(el.firstElementChild);
          return {left:rect.left + leftInset, width:rect.width - leftInset - rightInset,
            caption:text.getBoundingClientRect().toJSON(),
            selector:el.lastElementChild.getBoundingClientRect().toJSON(),
            tops:[...el.querySelectorAll("button")].map(button => button.getBoundingClientRect().top)};
        });
        assert.equal(tops.length, count);
        assert.equal(new Set(tops).size, 1, "all live types stay together at " + width);
        if (caption.width + 10 + selector.width > innerWidth) {
          assert.ok(selector.top >= caption.bottom && Math.abs(selector.x - left) <= 1,
            "when the caption and selector cannot fit together, the complete selector starts on the next line");
          continue;
        }
        assert.ok(selector.top <= caption.top && selector.bottom >= caption.bottom);
        const originalStart = Math.max(80, innerWidth * 0.32) + 10;
        const expectedStart = left + Math.min(originalStart, innerWidth - selector.width);
        assert.ok(Math.abs(selector.x - expectedStart) <= 1, "use the original field column whenever the complete selector fits");
      }
      await page.setViewportSize(previous);
    }
    await chooseEvent("1");
    await openStep("演出");
    await page.getByRole("button", {name:"协力演出", exact:true}).click();
    await checkLiveTypeLayout(2);
    const liveTypes = page.getByRole("group", { name: "类型", exact: true });
    for (const [id, name] of [["2", "竞演演出"], ["5", "团队演出"], ["4", "巡回演出"]]) {
      await chooseEvent(id);
      await openStep("演出");
      const selected = liveTypes.getByRole("button", { name, exact: true, pressed: true });
      await selected.click();
      if (id === "4") {
        assert.equal(await liveTypes.getByRole("button").count(), 1);
        assert.equal(await selected.locator("..").evaluate(frame => getComputedStyle(frame).borderTopWidth), "1px");
      } else {
        await checkLiveTypeLayout(2);
        assert.deepEqual(await liveTypes.getByRole("button").allTextContents(), ["自由演出", name]);
        await liveTypes.getByRole("button", { name:"自由演出", pressed:false }).waitFor();
      }
    }
    await chooseEvent("1");
    await openStep("演出");
    assert.equal(await liveTypes.getByRole("button", { name: "协力演出" }).getAttribute("aria-pressed"), "true",
      "visiting fixed live types preserves the user's prior choice");
    const averagePower = page.getByRole("textbox", {name:"平均综合力"});
    assert.equal(await averagePower.inputValue(), "");
    assert.equal(await averagePower.getAttribute("placeholder"), "380,000");
    await averagePower.fill("1.5");
    assert.equal(await averagePower.inputValue(), "");
    await averagePower.fill("4294967296");
    assert.equal(await fieldError(averagePower), "队友综合力超出范围");
    await openCalculate();
    assert.ok(await submit.isDisabled());
    await panel.getByRole("button", {name:"队友综合力超出范围"}).click();
    await waitForStep();
    await averagePower.fill("380000");
    assert.equal(await averagePower.inputValue(), "380,000");
    await averagePower.fill("");
    assert.equal(await averagePower.getAttribute("aria-invalid"), null);
    const roomViewport = page.viewportSize();
    await waitForStep();
    await page.setViewportSize({width:375, height:844});
    const liveChoice = await page.getByRole("button", {name:"自由演出", exact:true}).boundingBox();
    const roomPower = await page.locator(".team-builder-room input").boundingBox();
    assert.ok(Math.abs(liveChoice.x - roomPower.x) <= 4, "the co-op selector and room fields retain the reference alignment");
    await page.setViewportSize(roomViewport);
    await page.getByRole("button", {name:"自由演出", exact:true}).click();
    await chooseEvent("6");
    const maximizeMode = page.getByRole("button", {name:"最大化",exact:true});
    const notice = page.getByRole("dialog", {name:"你知道吗",exact:true});
    for (const name of ["协力演出", "挑战演出"]) {
      const challenge = name === "挑战演出";
      if (challenge) await maximizeMode.click();
      await openStep("演出");
      for (const option of ["自由演出", "协力演出", "挑战演出"]) assert.ok(await page.getByRole("button", {name:option,exact:true}).isEnabled());
      if (challenge) await checkLiveTypeLayout(3);
      await page.getByRole("button", {name,exact:true}).click();
      if (!challenge) {
        const condition = page.getByRole("switch", { name: "同乐团／同属性技能加成条件已满足" });
        const captain = index => page.getByRole("combobox", { name: `队长 ${index}`, exact: true });
        assert.equal(await condition.count(), 0);
        await captain(2).selectOption("101");
        await captain(3).selectOption("102");
        assert.equal(await condition.count(), 2);
        const caption = condition.first().locator("..").getByText("同乐团／同属性技能加成条件已满足", { exact: true });
        const verifySetting = async () => {
          const text = await caption.boundingBox(), control = await condition.first().boundingBox();
          assert.ok(text.x + text.width <= control.x, "the explanation precedes the switch");
          assert.deepEqual(await caption.evaluate(el => {
            const css = getComputedStyle(el);
            return [css.fontFamily === getComputedStyle(document.body).fontFamily, css.fontSize, css.fontWeight];
          }), [true, "14px", "600"], "skill condition names use the field label weight on desktop and phones");
          const checked = await condition.first().isChecked();
          await caption.click();
          assert.equal(await condition.first().isChecked(), checked, "reading the caption does not toggle the switch");
        };
        assert.equal((await caption.boundingBox()).x, (await captain(2).boundingBox()).x);
        const skill = await captain(2).boundingBox();
        const levelsFor = index => captain(index).locator("..").getByRole("button", {name:"5", exact:true}).locator("..");
        const desktopLevels = await levelsFor(2).boundingBox();
        assert.ok(Math.abs(desktopLevels.x - skill.x - skill.width - 10) < 1 && Math.abs(desktopLevels.y - skill.y) <= 1,
          "the desktop skill selector fills the space up to its levels");
        const toggle = await condition.first().boundingBox();
        const nextSkill = await captain(3).boundingBox();
        const center = box => box.y + box.height / 2;
        const room = page.getByRole("group", { name: "房间设置" });
        const powerBox = await room.getByRole("textbox", {name:"平均综合力"}).boundingBox();
        const encoreBox = await room.getByRole("combobox", {name:"技能6"}).boundingBox();
        const pitch = encoreBox.y - powerBox.y;
        assert.equal(pitch, 44);
        assert.equal(encoreBox.x, powerBox.x);
        assert.ok(skill.x < encoreBox.x, "captain labels size their own column independently of the room fields");
        assert.ok(skill.y - encoreBox.y > pitch, "a larger gap separates the two room settings from the captains");
        assert.equal(toggle.height, 22);
        assert.equal(center(toggle) - center(skill), pitch, "the condition occupies one form row below the skill");
        assert.equal(center(nextSkill) - center(toggle), pitch, "the following captain is one row below the condition");
        await verifySetting();
        const liveViewport = page.viewportSize();
        await page.setViewportSize({ width: 390, height: 844 });
        const liveDevice = await context.newCDPSession(page);
        await liveDevice.send("Emulation.setTouchEmulationEnabled", {enabled:true});
        for (const width of [320, 430, 640, 390]) {
          await page.setViewportSize({ width, height: 844 });
          for (const index of [2, 3, 4, 5]) {
            const field = await captain(index).boundingBox();
            const caption = await captain(index).locator("..").locator(":scope > span").boundingBox();
            assert.ok(Math.abs(field.x - caption.x - caption.width - 10) < 1, "each skill follows its captain label");
            const levels = await levelsFor(index).boundingBox();
            assert.ok(levels.y >= field.y + field.height, "mobile levels follow their own skill");
            assert.ok(Math.abs((field.x + field.width) - (levels.x + levels.width)) <= 1, "mobile skill and levels share a right edge");
            const track = captain(index).locator("..").getByRole("switch").locator(":scope > [aria-hidden=true]");
            if (await track.count()) {
              const box = await track.boundingBox();
              assert.ok(Math.abs(box.x + box.width - levels.x - levels.width) <= 1,
                "the conditional switch track shares the right edge of the mobile skill levels");
            }
          }
        }
        await verifySetting();
        const mobileSkill = await captain(2).boundingBox();
        const mobileToggle = await condition.first().boundingBox();
        assert.equal(mobileToggle.height, 44);
        assert.equal(center(mobileToggle) - center(mobileSkill), 88, "the skill level occupies the intervening row on phones");
        assert.equal(center(await captain(3).boundingBox()) - center(mobileToggle), 44);
        await condition.first().uncheck();
        assert.ok(await condition.last().isChecked());
        assert.ok(await condition.first().evaluate(el => el.getBoundingClientRect().right <= document.documentElement.clientWidth));
        await liveDevice.send("Emulation.setTouchEmulationEnabled", {enabled:false});
        await liveDevice.detach();
        await page.setViewportSize(liveViewport);
        await captain(2).selectOption("1");
        assert.equal(await condition.count(), 1);
        const previousSkill = await captain(2).boundingBox();
        assert.equal((await captain(3).boundingBox()).y - previousSkill.y, pitch, "hiding the condition frees its whole row");
        await captain(2).selectOption("101");
        assert.ok(!await condition.first().isChecked(), "switching skills retains that captain's preference");
        await chooseProfile("Fixture JP");
        await openStep("演出");
        assert.equal(await condition.count(), 1, "the attribute bonus equals the base score on JP");
        await chooseProfile("Fixture CN");
        await openStep("演出");
        assert.equal(await condition.count(), 2);
        await condition.first().check();
        await captain(2).selectOption("1");
        await captain(3).selectOption("1");
      }
      await openCalculate();
      assert.ok(await controlMode.isEnabled());
      if (challenge) {
        await submit.click();
        const cp = panel.locator(".team-builder-result-option").filter({has: page.getByRole("button",{name:"1600",exact:true})});
        await cp.waitFor();
        const previous = page.viewportSize();
        for (const width of [320,360,375,390]) {
          await page.setViewportSize({width,height:844});
          const tops = await cp.locator("button").evaluateAll(items => items.map(b => b.getBoundingClientRect().top));
          assert.equal(tops.length,4);
          assert.equal(new Set(tops).size,1,`all CP settings fit on one row at ${width}px`);
        }
        await cp.getByRole("button",{name:"400",exact:true}).click();
        assert.equal(await cp.getByRole("button",{name:"400",exact:true}).getAttribute("aria-pressed"),"true");
        await page.setViewportSize(previous);
      }
      assert.equal(await page.getByText("前往演出选择自由演出", {exact:true}).count(), 0);
      assert.equal(await notice.count(), 0);
      if (challenge) await page.emulateMedia({ reducedMotion: "reduce" });
      if (challenge) await controlMode.click();
      else await controlMode.press("Enter");
      await notice.waitFor();
      await notice.getByText("其实仅在自由演出模式中才可以控分", {exact:true}).waitFor();
      const dismiss = notice.getByRole("button", {name:"是吗……",exact:true});
      assert.ok(await dismiss.evaluate(button => button === document.activeElement));
      if (challenge) {
        assert.equal(await notice.evaluate(dialog => getComputedStyle(dialog).animationName), "none");
        await dismiss.click();
        await page.emulateMedia({ reducedMotion: "no-preference" });
      } else {
        await page.keyboard.press("Escape");
      }
      await notice.waitFor({state:"hidden"});
      await page.waitForFunction(() => document.activeElement?.getAttribute("aria-label") === "控分");
      assert.equal(await maximizeMode.getAttribute("aria-pressed"), "true");
      assert.equal(await controlMode.getAttribute("aria-pressed"), "false");
      await openStep("演出");
      assert.equal(await page.getByRole("button", {name,exact:true}).getAttribute("aria-pressed"), "true");
      await page.getByRole("button", {name:"自由演出",exact:true}).click();
      await openCalculate();
      assert.equal(await controlMode.getAttribute("aria-pressed"), String(!challenge));
      if (challenge) await controlMode.click();
      assert.equal(await notice.count(), 0);
    }
    await chooseEvent("1");
    async function scoreControlLayout() {
      await waitForStep();
      const previous = page.viewportSize();
      const layouts = [];
      for (const width of [1600, 1280, 390]) {
        await page.setViewportSize({ width, height:900 });
        const [summary, form, mode, current, target, allowance, boost] = await Promise.all([
          panel.locator(".team-builder-summary"), panel.locator("fieldset"), controlMode,
          currentPt, targetPt, autoRemaining, approachBoost,
        ].map(item => item.boundingBox()));
        assert.ok(current.y >= mode.y + mode.height, "Pt inputs begin after the mode row");
        if (width === 390) {
          assert.equal(target.x, current.x);
          assert.ok(target.y >= current.y + current.height, "single-column Pt inputs follow reading order");
        } else {
          assert.equal(target.x, current.x, "current and target Pt share the left column");
          assert.ok(target.y >= current.y + current.height);
          assert.ok(allowance.x >= current.x + current.width && allowance.y < current.y, "AUTO heads the right column");
          assert.ok(boost.x >= current.x + current.width && boost.y > allowance.y, "Boost permissions follow AUTO");
        }
        layouts.push([summary.width, form.width, current.x - form.x, target.x - form.x,
          target.y - current.y, allowance.y - target.y, boost.x - form.x, boost.y - allowance.y]);
      }
      await page.setViewportSize(previous);
      return layouts;
    }
    const ordinaryControlLayout = await scoreControlLayout();
    await chooseProfile("Fixture JP");
    assert.equal(await autoRemaining.inputValue(), "");
    await targetPt.fill("57");
    await submit.click();
    await expectLeg("AUTO", 1, 57);
    await expectStepLabels("普通活动", "自由演出");
    await page.getByText("自动演出 1 次", { exact: true }).waitFor();
    await chooseProfile("Fixture CN");
    assert.equal(await autoRemaining.inputValue(), "1");
    await chooseEvent("3");
    assert.equal(await autoRemaining.inputValue(), "1");
    await expectPreviousRun(false);
    const settlement = page.getByRole("group", { name: "结算条件", exact: true });
    await settlement.getByText("注意不要触发其他试炼目标奖励", { exact: true }).waitFor();
    const device = await context.newCDPSession(page);
    for (const [width, touch, pitch] of [[1600, false, 44], [600, false, 40], [390, true, 44], [320, true, 44]]) {
      await page.setViewportSize({width, height:900});
      await device.send("Emulation.setTouchEmulationEnabled", {enabled:touch});
      const centers = await Promise.all([
        controlMode, settlement.locator("dt"),
        currentPt, targetPt, autoRemaining, approachBoost, autoBoost,
      ].map(control => control.evaluate(el => {
        const rect = el.getBoundingClientRect();
        return rect.top + rect.height / 2;
      })));
      const rows = width === 1600 ? [0, 3, 1, 2, 0, 1, 2] : [0, 6, 1, 2, 3, 4, 5];
      centers.forEach((center, index) => assert.ok(Math.abs(center - centers[0] - rows[index] * pitch) <= 0.5,
        `Control ${index} should be centered on row ${rows[index]} at ${width}px: ${centers.join(", ")}`));
      const lines = await settlement.locator("dt, dd").evaluateAll(items => items.map(item => {
        const range = document.createRange();
        range.selectNodeContents(item);
        return Array.from(range.getClientRects(), rect => rect.top);
      }));
      assert.ok(Math.abs(lines[0][0] - lines[1][0]) <= 1, "settlement caption aligns with the first line of its value");
      if (width === 320) assert.ok(lines[1].length > 1, "the narrow viewport exercises a wrapped value");
      const labelStyle = el => {
        const {fontFamily, fontSize, fontWeight, lineHeight, color} = getComputedStyle(el);
        return [fontFamily, fontSize, fontWeight, lineHeight, color];
      };
      const expectedLabel = await settlement.locator("dt").evaluate(labelStyle);
      for (const toggle of [approachBoost, autoBoost]) {
        assert.deepEqual(await toggle.locator("..").locator(":scope > span").evaluate(labelStyle), expectedLabel,
          "Boost switch names match the other parameter labels");
      }
    }
    await device.send("Emulation.setTouchEmulationEnabled", {enabled:false});
    await device.detach();
    await page.setViewportSize(desktop);
    assert.equal(await settlement.getByRole("button").count(), 0);
    await chooseEvent("2");
    assert.equal(await autoRemaining.count(), 0);
    assert.equal(await autoBoost.count(), 0);
    const fourth = page.getByRole("button", { name: "#4", exact: true });
    const fifth = page.getByRole("button", { name: "#5", exact: true });
    await page.getByText("结算时排名", { exact: true }).waitFor();
    const rankTrigger = page.getByRole("button", { name: "结算条件", exact: true });
    await rankTrigger.hover();
    assert.equal(await cursor(rankTrigger), "default", "The information icon uses the arrow");
    await rankTrigger.click();
    const rankHelp = page.getByRole("dialog", { name: "结算条件", exact: true });
    await rankHelp.hover();
    assert.equal(await cursor(rankHelp), "default", "Reading help text uses the arrow");
    assert.equal(await rankHelp.innerText(), "#4：适用于2人组队，另一人保持0分时\n#5：适用于进入公共房间后断网演出时");
    await page.keyboard.press("Escape");
    assert.equal(await fourth.getAttribute("aria-pressed"), "true");
    await targetPt.fill("1");
    const minimum = page.getByText(/还差 1 Pt，完成一局至少获得 [\d,]+ Pt/);
    const minimumPt = async () => {
      await minimum.waitFor();
      return Number((await minimum.innerText()).match(/至少获得 ([\d,]+)/)[1].replaceAll(",", ""));
    };
    await submit.click();
    const fourthMinimum = await minimumPt();
    await fifth.click();
    assert.equal(await minimumPt(), fourthMinimum);
    assert.equal(await fifth.getAttribute("aria-pressed"), "true");
    await submit.click();
    assert.equal(await minimumPt(), fourthMinimum - 23);
    assert.equal(await page.evaluate(() => window.searches.at(-1).scoreControl.versusPlacement), 5);
    await targetPt.fill(String(fourthMinimum - 23));
    await submit.click();
    await expectStepLabels("竞演活动", "竞演演出");
    await targetPt.fill("0");
    await submit.click();
    await page.getByText("已达到目标 Pt").waitFor();
    assert.equal(await page.evaluate(() => window.searches.at(-1).scoreControl.autoRemaining), 0);
    await chooseEvent("5");
    await settlement.getByText("进入公共房间后断网演出", { exact: true }).waitFor();
    assert.equal(await settlement.getByRole("button").count(), 0);
    assert.equal(await autoRemaining.count(), 0);
    assert.equal(await autoBoost.count(), 0);
    assert.equal(await fifth.count(), 0);
    await targetPt.fill("1");
    await submit.click();
    const festivalMinimum = await minimumPt();
    // The same chart, team and no-FEVER score as VS fifth, plus the festival's 50 base Pt.
    assert.equal(festivalMinimum, fourthMinimum - 23 + 50);
    await targetPt.fill(String(festivalMinimum));
    await submit.click();
    await expectLeg("手动", 1, festivalMinimum);
    await expectStepLabels("团队FES活动", "团队演出");
    assert.deepEqual(await page.evaluate(() => window.searches.at(-1).modes), ["manual"]);
    await chooseEvent("4");
    await settlement.getByText("第一首结束后立即结束演出", { exact: true }).waitFor();
    assert.deepEqual(await scoreControlLayout(), ordinaryControlLayout,
      "ordinary and medley score control share panel widths and field placement at each breakpoint");
    assert.equal(await settlement.getByRole("button").count(), 0);
    assert.equal(await autoRemaining.inputValue(), "1");

    await openStep("歌曲");
    await page.getByText("第 1 首", { exact: true }).waitFor();
    await page.getByRole("searchbox", { name: "歌曲搜索", exact: true }).waitFor();
    await page.getByRole("tabpanel").getByText("%", { exact: true }).waitFor();
    await page.getByRole("button", { name: /第 2 首/ }).click();
    await page.getByRole("tabpanel").getByText("歌曲搜索", { exact: true }).waitFor();
    await page.getByRole("searchbox", { name: "歌曲搜索", exact: true }).waitFor();
    await page.getByText("第 3 首", { exact: true }).waitFor();
    await openCalculate();
    // Only the first chart is available. The mock profile owns six cards.
    await targetPt.fill("32");
    await submit.click();
    await expectLeg("AUTO", 1, 32);
    await expectStepLabels("巡回活动", "巡回演出");
    const medley = await page.evaluate(() => window.searches.at(-1));
    assert.deepEqual(medley.medley, { first: 1, difficulty: "expert", songs: null, target: "score" });
    assert.equal(medley.autoUsed, 1);
    await autoRemaining.fill("0");
    // The first chart scores 116,940 with queued activations, yielding 30 + floor(116940 / 18500).
    await targetPt.fill("36");
    await submit.click();
    await page.getByText("0 → 36 Pt", { exact: true }).waitFor();
    await expectLeg("手动", 1, 36);
    assert.deepEqual(await page.evaluate(() => window.searches.at(-1).modes), ["manual"]);
    await autoRemaining.fill("1");
    const medleySummary = panel.locator(".team-builder-summary");
    const firstSongPosition = () => medleySummary.evaluate(summary => {
      const [event, songs] = summary.children;
      const origin = event.firstElementChild.getBoundingClientRect();
      const title = songs.lastElementChild.firstElementChild.children[1].getBoundingClientRect();
      return [summary.clientWidth, title.x - origin.x, title.y - origin.y];
    });
    const controlSongPosition = await firstSongPosition();
    await maximizeMode.click();
    await panel.getByRole("button", { name: "重试" }).waitFor();
    await expectPreviousRun(true);
    assert.deepEqual(await firstSongPosition(), controlSongPosition, "showing all three songs keeps the first title anchored to the event");
    const optionRows = await panel.locator("fieldset > .team-builder-field").evaluateAll(fields =>
      fields.map(field => field.getBoundingClientRect().top));
    assert.equal(new Set(optionRows).size, 4, "each full-medley parameter has its own row");
    await openStep("歌曲");
    await page.getByText("第 2 首", { exact: true }).waitFor();
    await page.getByText("第 3 首", { exact: true }).waitFor();
    await openCalculate();
    await controlMode.click();
    assert.deepEqual(await firstSongPosition(), controlSongPosition);
    await openStep("歌曲");
    await page.getByRole("button", { name: /第 2 首/ }).click();
    const medleySongOptions = page.locator(".team-builder-song-picker").getByRole("option");
    const originalSong = await medleySongOptions.and(page.locator('[aria-selected="true"]')).getAttribute("title");
    await page.locator(".team-builder-song-picker").getByRole("option", { selected: false }).first().click();
    await openCalculate();
    await expectPreviousRun(false);
    await openStep("歌曲");
    await page.getByRole("button", { name: /第 2 首/ }).click();
    await page.getByTitle(originalSong, { exact: true }).and(medleySongOptions).click();
    await openCalculate();
    await expectPreviousRun(true);
    await chooseEvent("1");
    assert.equal(await fifth.count(), 0);
    assert.equal(await autoRemaining.inputValue(), "1");
    await autoRemaining.fill("0");
    await targetPt.fill("122");
    await openStep("歌曲");
    await checkOutsideField(perfectRate, page.getByText("Perfect率", { exact: true }));
    await checkOutsideField(perfectRate, page.getByRole("tabpanel").getByText("%", { exact: true }));
    await checkOutsideField(page.getByRole("searchbox"), page.getByText("歌曲搜索", { exact: true }));
    await perfectRate.fill("98.5");
    await openCalculate();
    await submit.click();
    await page.getByText(/期望分 · 98\.5% PERFECT/).waitFor();

    api.set("/api/bandori/charts/1/expert", { chart: [...fixture.songs[0].chart, { type: "Single", beat: 2 ** 36 }] });
    await page.reload();
    await openCalculate();
    await leader.fill("");
    await submit.click();
    await page.getByText("音符时间超出范围", { exact: true }).waitFor();
    assert.equal(await page.getByText("谱面最多支持 16,384 个计分音符", { exact: true }).count(), 0);
    // A profile exclusion changes the solver roster for score control, never the upstream card editor.
    const sevenCards = getGameProfileCards(fixture.profilePayload).slice(0, 7);
    sevenCards[6] = {...sevenCards[6], isExcluded:true};
    api.set("/api/account/game-profiles/fixture/payload", {
      compressed: await encodeCompressedGameProfilePayload(replaceGameProfileCards(profile, sevenCards)),
    });
    api.set("/api/bandori/charts/1/expert", { chart:fixture.songs[0].chart });
    await page.reload();
    await chooseEvent("7");
    const tabContents = new Map();
    for (const mode of ["最大化", "控分"]) {
      await page.getByRole("button", {name:mode,exact:true}).click();
      for (const tab of ["活动", "演出", "歌曲", "卡牌"]) {
        const revisitingRoster = tab === "卡牌" && tabContents.has(tab);
        if (revisitingRoster) await page.evaluate(() => {
          window.rosterPreparationShown = false;
          window.rosterObserver = new MutationObserver(() => {
            const panel = document.querySelector('[role="tabpanel"]:not([hidden])');
            if (panel?.textContent.includes("正在准备卡牌列表")) window.rosterPreparationShown = true;
          });
          window.rosterObserver.observe(document.body, { subtree: true, childList: true, characterData: true });
        });
        await openStep(tab);
        if (tab === "活动") await page.getByText("V1", {exact:true}).waitFor();
        if (tab === "歌曲") await page.getByRole("status").getByText("该谱面适合控分", { exact: true }).waitFor();
        if (tab === "卡牌") {
          const rosterButtons = page.getByRole("button", {name:"排除卡牌",exact:true});
          await rosterButtons.nth(6).waitFor();
          assert.equal(await rosterButtons.count(), 7);
          if (revisitingRoster) {
            assert.equal(await page.evaluate(() => {
              window.rosterObserver.disconnect();
              return window.rosterPreparationShown;
            }), false, "returning to a prepared roster displays the cards without a loading state");
          } else {
            const profileButton = page.getByRole("button", { name: /Fixture CN/ });
            assert.equal(await profileButton.getByText("云端", { exact: true }).count(), 0);
            const viewport = page.viewportSize();
            for (const width of [390, 1536]) {
              await page.setViewportSize({ width, height: viewport.height });
              const name = await profileButton.getByText("Fixture CN", { exact: true }).boundingBox();
              const count = await profileButton.getByText(/^卡牌 \d+$/).boundingBox();
              assert.equal(name.x, count.x, "the card count starts under the profile name");
              for (const button of await page.locator(".team-builder-profiles button").all()) {
                const cardCount = await button.getByText(/^卡牌 \d+$/).boundingBox();
                const sync = await button.getByText(/最后同步/).boundingBox();
                assert.equal(sync.x - cardCount.x, 76, "every profile reserves the same count column on both layouts");
              }
            }
            await page.setViewportSize(viewport);
          }
        }
        const contents = await page.locator("main").ariaSnapshot();
        if (mode === "最大化") tabContents.set(tab, contents);
        else assert.equal(contents, tabContents.get(tab), tab);
      }
      await openCalculate();
    }
    // Fix the roster to one legal team, then use the maximum's own zero-Boost Pt as the control target.
    api.set("/api/account/game-profiles/fixture/payload", {
      compressed: await encodeCompressedGameProfilePayload(replaceGameProfileCards(profile, sevenCards.slice(0, 5))),
    });
    await page.reload();
    await chooseEvent("7");
    await submit.click();
    await resultHeading.waitFor();
    const maximum = await page.evaluate(() => window.searches.at(-1));
    assert.equal(maximum.formula, 0);
    const { score, points } = maximum.freeSettlement;
    assert.equal(points, 20 + Math.floor(score / 25_000));
    await controlMode.click();
    await autoRemaining.fill("0");
    await targetPt.fill(String(points));
    await currentPt.fill("0");
    await submit.click();
    await expectLeg("手动", 1, points);
    assert.equal(await page.evaluate(() => window.searches.at(-1).formula), 0);
    await chooseEvent("8");
    await targetPt.fill(String(120 + Math.floor(score / 15_000)));
    await submit.click();
    await expectStepLabels("任务活动", "自由演出");
    for (const [id, label, base, divisor] of [["2","竞演活动",100,9750], ["5","团队FES活动",80,14000]]) {
      await chooseEvent(id);
      await openStep("演出");
      await liveTypes.getByRole("button", { name:"自由演出", exact:true }).click();
      await openCalculate();
      await maximizeMode.click();
      await submit.click();
      await resultHeading.waitFor();
      const free = await page.evaluate(() => window.searches.at(-1).freeSettlement);
      assert.equal(free.points, base + Math.floor(free.score / divisor));
      assert.equal(await page.getByRole("button", {name:"#5",exact:true}).count(), 0);
      await controlMode.click();
      await autoRemaining.fill("0");
      assert.equal(await page.getByText("结算时排名", {exact:true}).count(), 0);
      assert.equal(await page.getByRole("group", {name:"结算条件", exact:true}).count(), 0);
      assert.equal(await page.getByText("进入公共房间后断网演出", {exact:true}).count(), 0);
      await currentPt.fill("0");
      await targetPt.fill(String(free.points));
      await submit.click();
      await page.getByText("无法组成五名不同角色的同技能、同等级队伍", {exact:true}).waitFor();
      const observed = await page.evaluate(() => window.searches.at(-1));
      assert.equal(observed.scoreControl.versusPlacement, undefined);
      assert.equal(observed.status, "noEligibleTeam");
      assert.deepEqual(observed.legs, []);
      const result = page.getByRole("region", {name:"控分路线"});
      await autoRemaining.fill("1");
      await targetPt.fill("1");
      await submit.click();
      const autoPt = await minimumPt();
      await targetPt.fill(String(autoPt));
      await submit.click();
      await expectLeg("AUTO", 1, autoPt);
      await expectStepLabels(label, "自由演出");
      const auto = await page.evaluate(() => window.searches.at(-1));
      assert.equal(autoPt, base + Math.floor(auto.scores.event / divisor));
      assert.equal(auto.autoUsed, 1);
      const { modelScore, window: range } = auto.scores.normal;
      assert.ok(modelScore < auto.scores.event);
      assert.ok(range[0] <= modelScore && modelScore <= range[1]);
      await result.getByText("需要分数范围", {exact:true}).locator("..")
        .getByText(range.map(n => n.toLocaleString("zh-CN")).join("～"),{exact:true}).waitFor();
      await result.getByText("期望分 · 自动演出", {exact:true}).locator("..")
        .getByText(auto.scores.normal.modelScore.toLocaleString("zh-CN"),{exact:true}).waitFor();
      await autoRemaining.fill("0");
    }
    api.set("/api/account/game-profiles/fixture/payload", { compressed });
    await page.reload();
    await chooseEvent("8");
    await openStep("卡牌");
    await page.getByRole("button", { name: "排除卡牌", exact: true }).first().click();
    await openCalculate();
    await submit.click();
    await resultHeading.waitFor();
    const mission = await page.evaluate(() => window.searches.at(-1).mission);
    assert.deepEqual(mission.support, [mission.excluded]);
    assert.ok(!mission.main.includes(mission.excluded));
    await controlMode.click();
    await autoRemaining.fill("0");
    await targetPt.fill(String(mission.points));
    await currentPt.fill("0");
    await submit.click();
    await expectLeg("手动", 1, mission.points);
    const controlMission = await page.evaluate(() => window.searches.at(-1).mission);
    assert.deepEqual(controlMission.support, mission.support);
    assert.ok(!controlMission.main.includes(mission.excluded));
    // Preload yesterday's card list, then let the search refresh the missing support member.
    const cardsPath = "/api/bandori/master/cards";
    const staleCards = { ...sameSkillCards };
    delete staleCards[mission.excluded];
    for (const mode of ["Maximize", "Park"]) {
      api.set(cardsPath, staleCards);
      await page.reload();
      await chooseEvent("8");
      if (mode === "Park") {
        await controlMode.click();
        await autoRemaining.fill("0");
        await targetPt.fill(String(mission.points));
        await currentPt.fill("0");
      }
      await submit.click({ trial: true });
      api.set(cardsPath, sameSkillCards);
      let refreshes = 0;
      const countRefresh = async route => {
        refreshes++;
        await route.fallback();
      };
      await context.route(`**${cardsPath}`, countRefresh);
      await submit.click();
      if (mode === "Park") await expectLeg("手动", 1, mission.points);
      else await resultHeading.waitFor();
      const recovered = await page.evaluate(() => window.searches.at(-1).mission);
      assert.deepEqual(recovered.support, mission.support, mode);
      assert.equal(recovered.points, mission.points, mode);
      assert.ok(!recovered.main.includes(mission.excluded), mode);
      assert.equal(refreshes, 1, mode);
      await context.unroute(`**${cardsPath}`, countRefresh);
    }
    const songs = structuredClone(musicMaster);
    songs[1].difficulty[0] = { playLevel: 5 };
    songs[1].difficulty[1] = { playLevel: 10 };
    songs[1].difficulty[2] = { playLevel: 17 };
    songs[2].difficulty[4] = { playLevel: 30 };
    api.set("/api/bandori/master/music", songs);
    api.set("/api/bandori/charts/1/easy", { chart: [] });
    const chord = [...fixture.songs[0].chart, { type: "Single", beat: 2 }];
    api.set("/api/bandori/charts/1/normal", { chart: chord });
    api.set("/api/bandori/charts/1/hard", { chart: [...chord, { type: "Long", connections: [{ beat: 1.5 }, { beat: 4 }] }] });
    await page.reload();
    await chooseEvent("8");
    await controlMode.click();
    const warning = page.getByRole("status").filter({ hasText: "包含双押中带技能触发的配置" });
    const colors = [];
    const rankedColors = [];
    const normalChart = Promise.withResolvers();
    await context.route("**/api/bandori/charts/1/normal", async route => {
      await normalChart.promise;
      await route.fallback();
    }, { times: 1 });
    for (const [level, text] of [["Normal", "只适合自动控分"], ["Hard", "不适合控分"], ["Expert", null]]) {
      await currentPt.fill("0");
      await openStep("歌曲");
      await page.getByRole("radio").and(page.locator(`[title^="${level} "]`)).click();
      await openCalculate();
      await targetPt.fill("0");
      if (level === "Normal") {
        const preparing = panel.getByRole("status").filter({ hasText: "正在准备计算数据" });
        await preparing.waitFor();
        const preparingButton = await page.getByRole("button", { name: "准备数据中", exact: true }).boundingBox();
        assert.ok((await preparing.boundingBox()).y >= preparingButton.y + preparingButton.height);
        assert.equal(await checklist.count(), 0);
        assert.equal(await warning.count(), 0);
        normalChart.resolve();
      }
      await submit.waitFor();
      if (text) {
        await warning.filter({ hasText: `注意：该谱面${text}-包含双押中带技能触发的配置` }).waitFor();
        assert.equal(await warning.count(), 1);
        colors.push(await warning.evaluate(el => getComputedStyle(el).color));
        const [noticeBox, checklistBox, buttonBox] = await Promise.all([warning, checklist, submit].map(el => el.boundingBox()));
        assert.ok(noticeBox.y + noticeBox.height <= checklistBox.y);
        assert.ok(checklistBox.y + checklistBox.height <= buttonBox.y);
        assert.equal(await checklist.getByRole("checkbox", { checked: true }).count(), 0);
        assert.ok(await submit.isEnabled(), "the checklist is optional");
        if (level === "Normal") {
          for (const eventId of ["2", "5"]) {
            await chooseEvent(eventId);
            await openStep("演出");
            await liveTypes.getByRole("button", { name:"自由演出", exact:true }).click();
            await openCalculate();
            await warning.filter({ hasText: "该谱面只适合自动控分" }).waitFor();
            await autoRemaining.waitFor();
            await openStep("演出");
            await liveTypes.getByRole("button", { name:eventId === "2" ? "竞演演出" : "团队演出", exact:true }).click();
            await openCalculate();
            await warning.filter({ hasText: "该谱面不适合控分" }).waitFor();
            rankedColors.push(await warning.evaluate(el => getComputedStyle(el).color));
            assert.equal(await autoRemaining.count(), 0);
            await submit.click();
            await page.getByText("已达到目标 Pt", { exact: true }).waitFor();
          }
          await chooseEvent("8");
          await warning.filter({ hasText: "该谱面只适合自动控分" }).waitFor();
        }
        await submit.click();
        await page.getByText("已达到目标 Pt", { exact: true }).waitFor();
        assert.equal(await checklist.count(), 0);
        await page.getByRole("button", { name: "最大化", exact: true }).click();
        assert.equal(await warning.count(), 0);
        await controlMode.click();
      } else {
        assert.equal(await warning.count(), 0);
      }
    }
    assert.notEqual(colors[0], colors[1]);
    const themeColors = await page.evaluate(() => {
      const sample = document.body.appendChild(document.createElement("span"));
      const values = ["warning", "danger"].map(role => {
        sample.style.color = `var(--theme-color-semantic-${role}-foreground)`;
        return getComputedStyle(sample).color;
      });
      sample.remove();
      return values;
    });
    assert.deepEqual(colors, themeColors);
    assert.deepEqual(rankedColors, [colors[1], colors[1]]);

    const suitable = page.getByRole("status").getByText("该谱面适合控分", { exact: true });
    assert.equal(await suitable.count(), 0);
    await maximizeMode.click();
    await openStep("歌曲");
    await suitable.waitFor();
    const searchNode = await page.getByRole("searchbox").elementHandle();
    await searchNode.fill("draft");
    const chartChecks = await page.evaluate(() => window.chartChecks.length);
    await openStep("卡牌");
    await openStep("歌曲");
    assert.equal(await page.getByRole("searchbox").evaluate((current, original) => current === original, searchNode), true);
    assert.equal(await searchNode.inputValue(), "draft", "returning preserves an unsubmitted search");
    await searchNode.fill("");
    await searchNode.dispose();
    assert.equal(await suitable.isVisible(), true);
    assert.equal(await page.evaluate(() => window.chartChecks.length), chartChecks, "revisiting Songs reuses its chart check");
    const expert = page.getByRole("radio", { name: /^Expert / });
    await expert.focus();
    await expert.press("ArrowLeft");
    assert.ok(await page.getByRole("radio", { name: "Hard 17", exact: true }).isChecked());
    await page.keyboard.press("ArrowRight");
    assert.ok(await expert.isChecked());
    const badge = expert.locator("..").locator("span");
    assert.equal(await badge.evaluate(el => getComputedStyle(el).outlineStyle), "solid");
    await page.keyboard.press("Tab");
    assert.equal(await badge.evaluate(el => getComputedStyle(el).outlineStyle), "none");
    assert.ok(await expert.isChecked(), "leaving the badge removes its keyboard focus and preserves the selection");
    await expert.focus();
    await suitable.waitFor();
    const green = await suitable.evaluate(el => getComputedStyle(el).color);
    assert.ok(!colors.includes(green));
    assert.equal(await suitable.locator("svg[aria-hidden=true]").count(), 1);
    const selectDifficulty = name => page.getByRole("radio").and(page.locator(`[title^="${name} "]`)).click();
    const difficultySlots = page.getByRole("radiogroup");
    const songOptions = page.locator(".team-builder-song-picker");
    const perfectField = page.getByRole("textbox", {name:"Perfect率"});
    for (const width of [320, 360, 375, 390, 1536]) {
      await page.setViewportSize({width, height: 900});
      const before = await perfectField.boundingBox();
      const card = await page.locator(".team-builder-song-step .team-builder-inset").boundingBox();
      const unit = await page.getByRole("tabpanel").getByText("%", { exact: true }).boundingBox();
      assert.ok(unit.x > before.x + before.width && unit.x + unit.width < card.x + card.width);
      const slots = await difficultySlots.locator(":scope > *").all();
      assert.equal(slots.length, 5);
      assert.equal(await slots[4].getAttribute("aria-hidden"), "true");
      const easy = await slots[0].boundingBox();
      const normal = await slots[1].boundingBox();
      const gap = normal.x - (easy.x + easy.width);
      const ring = await expert.evaluate(input => {
        const style = getComputedStyle(input.parentElement);
        return { width: parseFloat(style.outlineWidth), offset: parseFloat(style.outlineOffset) };
      });
      assert.ok(ring.width >= 2 && ring.offset > 0 && ring.width + ring.offset < gap && gap <= 8,
        "the selected outline sits outside the badge, with visible space before its neighbor");
      if (width === 320) {
        assert.ok(before.y >= easy.y + easy.height, "the rate moves below the strip on a narrow card");
      } else {
        assert.ok(before.x >= card.x + card.width / 2, "the rate starts in the right half of the song card");
        assert.ok(Math.abs((before.y + before.height / 2) - (easy.y + easy.height / 2)) < 1);
      }
      assert.deepEqual(await slots[0].locator("input").boundingBox(), await slots[0].locator("span").boundingBox());
      await page.mouse.click(easy.x + easy.width + 2, easy.y + easy.height / 2);
      assert.ok(await expert.isChecked(), "the gap between difficulty badges does not select a chart");
      if (width === 390) {
        const touch = await context.newCDPSession(page);
        await touch.send("Emulation.setTouchEmulationEnabled", { enabled: true });
        try {
          const tap = async x => {
            await touch.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{x, y: easy.y + easy.height / 2}] });
            await touch.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
          };
          await tap(easy.x - 2);
          await tap(easy.x + easy.width + 2);
          assert.ok(await expert.isChecked(), "touch adjustment must not activate a neighboring badge");
          await tap(normal.x + normal.width / 2);
          assert.ok(await slots[1].locator("input").isChecked(), "touching the badge itself selects it");
          await expert.click();
        } finally {
          await touch.send("Emulation.setTouchEmulationEnabled", { enabled: false });
          await touch.detach();
        }
      }
      await songOptions.getByRole("option", { name: "#2", exact: true }).click();
      assert.equal(await difficultySlots.getByRole("radio", { name: /^Special / }).count(), 1);
      assert.deepEqual(await perfectField.boundingBox(), before, "an available SPECIAL keeps the adjacent control in place");
      await songOptions.getByRole("option", { name: "#1", exact: true }).click();
      assert.deepEqual(await perfectField.boundingBox(), before);
    }
    const searchOffset = () => page.getByRole("searchbox").evaluate(input =>
      input.getBoundingClientRect().top - input.closest('[role=tabpanel]').querySelector('[role="radiogroup"]').getBoundingClientRect().top);
    const emptyChart = Promise.withResolvers();
    const requested = Promise.withResolvers();
    await context.route("**/api/bandori/charts/1/easy", async route => {
      requested.resolve();
      await emptyChart.promise;
      await route.fallback();
    }, { times: 1 });
    for (const width of [390, 1280]) {
      await page.setViewportSize({ width, height: 850 });
      const initialOffset = await searchOffset();
      await selectDifficulty("Normal");
      await warning.filter({ hasText: "只适合自动控分" }).waitFor();
      assert.equal(await warning.getByText(/只适合自动控分/).evaluate(el => getComputedStyle(el).color), themeColors[0]);
      assert.equal(await searchOffset(), initialOffset);
      await selectDifficulty("Hard");
      await warning.filter({ hasText: "不适合控分" }).waitFor();
      assert.equal(await searchOffset(), initialOffset);
      if (width === 390) {
        await selectDifficulty("Easy");
        await requested.promise;
        assert.equal(await warning.count(), 0);
        assert.equal(await suitable.count(), 0);
        assert.equal(await searchOffset(), initialOffset);
      }
      await selectDifficulty("Expert");
      await suitable.waitFor();
      emptyChart.resolve();
      assert.equal(await searchOffset(), initialOffset);
    }
    await selectDifficulty("Easy");
    await openCalculate();
    await submit.waitFor();
    await openStep("歌曲");
    assert.equal(await suitable.count(), 0);
    assert.equal(await warning.count(), 0);
    api.set("/api/bandori/charts/2/expert", { chart: chord });
    await chooseEvent("4");
    await controlMode.click();
    await openStep("歌曲");
    await page.getByRole("button", { name: /第 1 首/ }).click();
    await suitable.waitFor();
    await page.getByRole("button", { name: /第 2 首/ }).click();
    await warning.filter({ hasText: "只适合自动控分" }).waitFor();
    await openCalculate();
    await submit.waitFor();
    assert.equal(await warning.count(), 0);
    assert.equal(await suitable.count(), 0);
    // A full medley needs fifteen cards and all three charts. Exercise the same Worker and result view as the app.
    const profilesPath = "/api/account/game-profiles";
    const profiles = api.get(profilesPath);
    const medleyProfile = structuredClone(fixture.profilePayload);
    medleyProfile.bestdoriProfile.data.items.PoppinParty = [1, 1, 6, 0];
    const areaItem = {
      targetBandIds: [1], targetAttributes: ["powerful"],
      performance: { 1: [10, 10, 10, 10] }, technique: { 1: [10, 10, 10, 10] }, visual: { 1: [10, 10, 10, 10] },
    };
    api.set("/api/bandori/master/areaItems", { payload: Object.fromEntries([1, 6, 11, 16, 21, 26, 31].map(id => [id, areaItem])) });
    const medleyMusic = structuredClone(songs);
    ["好き・スキ・だいすき〜ズっ！", "かぼーんっと極楽☆湯〜とぴあ！", "強風オールバック"].forEach((name, index) => {
      medleyMusic[index + 1].musicTitle = Array(4).fill(name);
    });
    api.set("/api/bandori/master/music", medleyMusic);
    api.set(profilesPath, [...profiles, { ...profiles[0], id: "medley", name: "Medley Roster", cardCount: 15 }]);
    api.set("/api/account/game-profiles/medley/payload", { compressed: await encodeCompressedGameProfilePayload(medleyProfile) });
    for (const song of fixture.songs) api.set(`/api/bandori/charts/${song.songIdText}/${song.difficulty}`, { chart: song.chart });
    await page.reload();
    await chooseEvent("1");
    await maximizeMode.click();
    const targets = panel.getByRole("group", { name: "目标", exact: true });
    await targets.getByRole("button", { name: "分数", exact: true }).click();
    await chooseEvent("4");
    assert.deepEqual(await targets.getByRole("button").allTextContents(), ["分数/活动Pt"]);
    assert.ok(await targets.getByRole("button", { name: "分数/活动Pt", pressed: true }).isVisible());
    await chooseEvent("1");
    assert.ok(await targets.getByRole("button", { name: "活动Pt", pressed: true }).isVisible());
    await chooseEvent("4");
    await chooseProfile("Medley Roster");
    assert.equal(await limit.getAttribute("placeholder"), "300");
    await limit.fill("10");
    await stopBeforeWasmLoads(() => stopButton.click(), "已停止", "0:10");
    const heldMedley = await startWithWasmPaused();
    await expectConfigurationLocked(true);
    await heldMedley.continue();
    await page.waitForFunction(() => window.searches.at(-1)?.status, null, { timeout: 60_000 });
    const medleyResult = page.locator(".team-builder-result").filter({ has: page.locator(".team-builder-medley-songs") }).first();
    await medleyResult.waitFor({ timeout: 60_000 });
    await medleyResult.getByText("#1", { exact: true }).waitFor();
    await expectConfigurationLocked(false);
    const medleyOutcome = await panel.getByRole("status").filter({ hasText: "找到当前最佳队伍" }).innerText();
    assert.match(medleyOutcome, /^完成：用时 [\d.]+m?s\n找到当前最佳队伍用时/u);
    assert.equal(await page.evaluate(() => window.searches.at(-1).medley.target), "eventPoint");
    const totals = medleyResult.locator(".team-builder-medley-total");
    const averageScore = Number((await totals.getByText("期望分", { exact: true }).locator("..").locator("dd").innerText()).replaceAll(",", ""));
    const boost = page.getByText("Live Boost", { exact: true }).locator("..");
    for (const [label, multiplier] of [["9", 45], ["0", 3], ["3", 15], ["6", 30]]) {
      await boost.getByRole("button", { name: label, exact: true }).click();
      const expected = ((Math.floor(averageScore / 18_500) + 100) * multiplier).toLocaleString("zh-CN");
      assert.equal(await medleyResult.locator("header h3").innerText(), expected);
      assert.equal(await totals.getByText("活动Pt", { exact: true }).locator("..").locator("dd").innerText(), expected);
    }
    assert.equal(await medleyResult.getByText("区域道具配置", { exact: true }).count(), 1);
    assert.match(await medleyResult.locator(".team-builder-result-area").textContent(), /PoppinParty/);
    const songsInResult = medleyResult.locator(".team-builder-medley-song");
    assert.equal(await songsInResult.count(), 3);
    assert.equal(await medleyResult.getByText("期望分", { exact: true }).count(), 4);
    const ranges = await medleyResult.getByText("分数区间", { exact: true }).locator("..").locator("dd").allTextContents();
    assert.equal(ranges.length, 4);
    for (const range of ranges) assert.match(range, /^最低分 [\d,]+ ~ 最高分 [\d,]+$/u);
    for (const song of await songsInResult.all()) {
      assert.equal(await song.getByRole("button", { name: "编队顺序说明" }).count(), 1);
      assert.equal(await song.locator("dt").filter({ hasText: "最高分方案" }).count(), 1);
      const plan = await song.locator(".team-builder-facts").innerText();
      assert.match(plan, /技能顺序\s*[1-5]( -> [1-5]){5}/u);
      assert.match(plan, /最高分概率/u);
      const changed = plan.includes("最大概率站位");
      assert.equal(plan.includes("常规站位"), changed);
      assert.equal(plan.includes("（期望分 "), changed);
      assert.equal(plan.match(/%\s*（\d+\/1024）/gu)?.length, changed ? 2 : 1);
    }
    for (const width of [320, 390, 920, 1536]) {
      await page.setViewportSize({ width, height: 900 });
      const candidateHeading = page.getByRole("heading", { name: "已评估候选", exact: true });
      assert.deepEqual(await candidateHeading.evaluate(el => [getComputedStyle(el).fontSize, getComputedStyle(el).fontWeight]), ["17px", "700"]);
      await expectResultCaptionAligned(medleyResult);
      assert.ok(await songsInResult.locator(".team-builder-facts dd").evaluateAll(fields =>
        fields.every(field => field.scrollWidth <= field.clientWidth + 1)), `Song details fit at ${width}px`);
      const bounds = await songsInResult.locator(".team-builder-lineup").evaluateAll(rows => rows.map(row => {
        const rect = row.getBoundingClientRect();
        const song = row.closest(".team-builder-medley-song").getBoundingClientRect();
        const cards = [...row.children].map(card => card.getBoundingClientRect());
        return {
          x: rect.x, y: rect.y, count: cards.length,
          oneRow: cards.every(card => card.y === cards[0].y && card.right <= rect.right + 1),
          insideSong: cards.every(card => card.left >= song.left - 1 && card.right <= song.right + 1),
        };
      }));
      assert.ok(bounds.every(row => row.count === 5 && row.oneRow));
      assert.ok(bounds.every(row => row.insideSong), `All five cards fit inside their song column at ${width}px`);
      assert.ok(width === 1536 ? bounds.every(row => row.y === bounds[0].y) && bounds[2].x > bounds[1].x && bounds[1].x > bounds[0].x
        : bounds[0].y < bounds[1].y && bounds[1].y < bounds[2].y);
    }
    // Even a cache hit can briefly replace the calculate button before a Worker reply.
    const watchPreparation = await panel.evaluateHandle(element => {
      const flashes = [];
      const observer = new MutationObserver(() => {
        if (/准备数据中|正在准备计算数据/u.test(element.textContent)) flashes.push(true);
      });
      observer.observe(element, { subtree: true, childList: true, characterData: true });
      return { observer, flashes };
    });
    for (const mode of [controlMode, maximizeMode]) {
      await mode.click();
      await waitForLayout();
      await medleyResult.waitFor();
    }
    assert.equal(await watchPreparation.evaluate(({ observer, flashes }) => {
      observer.disconnect();
      return flashes.length;
    }), 0, "Switching between already prepared medley modes keeps the calculator ready");
    await watchPreparation.dispose();
    await chooseProfile("Fixture CN");
    api.set(profilesPath, profiles);
    api.set("/api/bandori/master/music", songs);
    api.set("/api/bandori/master/areaItems", { payload: fixture.areaItemsById });
    await page.setViewportSize(initialViewport);
    // Cross the CN game-day boundary in the open page, independently of the test machine's timezone.
    const beforeReset = new Date(Date.now() - 86_400_000);
    beforeReset.setUTCHours(19, 40, 0, 0);
    await page.clock.install({ time: beforeReset });
    await page.reload();
    await chooseEvent("8");
    await controlMode.click();
    await chooseProfile("Fixture CN");
    await autoRemaining.fill("100");
    await autoBoost.check();
    await approachBoost.uncheck();
    await currentPt.fill("17");
    await targetPt.fill("73");
    await chooseProfile("Fixture JP");
    await autoRemaining.fill("0");
    assert.ok(await autoBoost.isDisabled());
    await chooseProfile("Fixture CN");
    assert.equal(await autoRemaining.inputValue(), "100");
    assert.ok(await autoBoost.isChecked());
    await autoRemaining.fill("101");
    await chooseEvent("2");
    await fifth.click();
    await page.reload();
    await chooseEvent("2");
    assert.equal(await maximizeMode.getAttribute("aria-pressed"), "true");
    await controlMode.click();
    assert.equal(await fifth.getAttribute("aria-pressed"), "true");
    assert.equal(await currentPt.inputValue(), "");
    assert.equal(await targetPt.inputValue(), "");
    await chooseEvent("8");
    assert.equal(await autoRemaining.inputValue(), "100");
    assert.ok(!await approachBoost.isChecked());
    assert.ok(await autoBoost.isChecked());
    await chooseProfile("Fixture JP");
    assert.equal(await autoRemaining.inputValue(), "0");
    await chooseProfile("Fixture CN");
    await page.clock.fastForward(20 * 60_000 + 1_000);
    await autoRemaining.and(page.locator('[value=""][placeholder="10"]')).waitFor();
    await chooseProfile("Fixture JP");
    assert.equal(await autoRemaining.inputValue(), "0");
    await autoRemaining.fill("");
    await page.reload();
    await chooseEvent("8");
    await controlMode.click();
    await chooseProfile("Fixture JP");
    assert.equal(await autoRemaining.inputValue(), "");
    assert.equal(await autoRemaining.getAttribute("placeholder"), "10");
    assert.ok(wasmResponses.length, "A real Worker loaded the candidate WASM");
    const quickPicks = ["スターラブレイション", "まぶしいねっ☆ そのえがお!", "誓いのWingbeat"];
    api.get("/api/bandori/master/events")[6].musics = [quickPicks.map((_, i) => ({musicId:i + 1})), [], [], []];
    api.set("/api/bandori/master/music", Object.fromEntries(quickPicks.map((title, i) =>
      [i + 1, {...musicMaster[i + 1], musicTitle:Array(4).fill(title)}])));
    await page.reload();
    await chooseEvent("6");
    await openStep("演出");
    await page.getByRole("button", {name:"挑战演出", exact:true}).click();
    await openStep("歌曲");
    const quickPickRow = page.getByRole("group", {name:"活动曲目", exact:true});
    const buttons = quickPickRow.getByRole("button");
    await buttons.last().waitFor();
    for (const width of [320, 375, 430, 640]) {
      await page.setViewportSize({width, height:844});
      const caption = await quickPickRow.getByText("活动曲目", {exact:true}).boundingBox();
      const boxes = await buttons.evaluateAll(items => items.map(item => item.getBoundingClientRect().toJSON()));
      assert.equal(boxes.length, 3);
      if (width === 320) {
        assert.ok(boxes[0].top >= caption.y + caption.height, "the caption has its own line when the longest song needs its space");
      } else {
        assert.ok(boxes[0].left >= caption.x + caption.width && boxes[0].top <= caption.y && boxes[0].bottom >= caption.y + caption.height,
          "the first song shares the caption row at " + width);
      }
      const wrapped = boxes.findIndex((box, i) => i > 0 && box.top >= boxes[i - 1].bottom);
      assert.equal(wrapped, width === 640 ? 2 : 1, "songs fill the available first line in order");
      const row = await quickPickRow.boundingBox();
      if (width < 640) {
        const widestSong = Math.max(...boxes.map(box => box.width));
        const originalStart = Math.max(80, row.width * 0.32) + 10;
        const expected = row.x + Math.min(originalStart, row.width - widestSong);
        assert.ok(boxes.every(box => Math.abs(box.left - expected) <= 1), "the longest song sets the common column for all three rows");
      } else {
        assert.ok(Math.abs(boxes[wrapped].left - caption.x) <= 1, "the next tablet row starts at the label edge");
      }
    }
    await buttons.nth(1).click();
    await page.getByRole("heading", {name:quickPicks[1], exact:true}).waitFor();
    // Equal-power formations keep the real search running long enough to publish its first candidate.
    const progressCards = {};
    const progressCharacters = {};
    const templateCard = getGameProfileCards(profile)[0];
    const owned = Array.from({ length: 180 }, (_, i) => {
      const cardId = i + 1;
      const characterId = i % 35 + 1;
      progressCards[cardId] = { ...fixture.cardsById[1], characterId };
      progressCharacters[characterId] = { bandId: 1 };
      return { ...templateCard, cardId };
    });
    api.set(cardsPath, progressCards);
    for (const path of ["/api/bandori/master/characters", "/api/bandori/master/characters/main"]) {
      api.set(path, { payload: progressCharacters });
    }
    api.set("/api/account/game-profiles/fixture/payload", {
      compressed: await encodeCompressedGameProfilePayload(replaceGameProfileCards(profile, owned)),
    });
    await page.reload();
    await chooseEvent("1");
    await openStep("演出");
    await page.getByRole("button", { name: "自由演出", exact: true }).click();
    await chooseProfile("Fixture CN");
    {
      const originalSize = page.viewportSize();
      await page.setViewportSize({width:390, height:600});
      await openStep("卡牌");
      await cardPanel.getByRole("button", {name:"显示全部", exact:true}).click();
      const grid = cardPanel.locator("[data-bandori-virtual-grid]");
      const visibleCards = () => grid.evaluate(el => [...el.querySelectorAll("[data-reading-row] article")]
        .filter(tile => {
          const box = tile.getBoundingClientRect();
          return box.top >= 120 && box.bottom <= innerHeight && getComputedStyle(tile).visibility === "visible";
        }).map(tile => tile.closest("[data-reading-row]").dataset.readingRow));
      await grid.evaluate(el => scrollTo(0, scrollY + el.getBoundingClientRect().top + el.offsetHeight / 2));
      await page.waitForFunction(() => document.elementFromPoint(innerWidth / 2, innerHeight / 2)?.closest("[data-reading-row]"));
      const reading = await visibleCards();
      assert.ok(reading.length > 5);
      await openStep("歌曲");
      await openStep("卡牌");
      // Exercise the virtualizer's next scroll update as well as the handoff frame.
      await page.evaluate(async () => {
        for (const delta of [12, -12]) {
          const ended = new Promise(resolve => window.addEventListener("scrollend", resolve, {once:true}));
          scrollBy(0, delta);
          await ended;
        }
      });
      assert.deepEqual(await visibleCards(), reading, "the same cards remain on screen after returning and scrolling");

      async function tapPreview(tab) {
        const sample = await tab.evaluateHandle(button => {
          const panel = document.getElementById(button.getAttribute("aria-controls"));
          const viewport = panel.parentElement;
          const frames = [];
          function record() {
            if (!viewport.hasAttribute("data-sliding")) return;
            if (!panel.hidden) frames.push({y:scrollY, top:panel.getBoundingClientRect().top});
            requestAnimationFrame(record);
          }
          const observer = new MutationObserver(() => {
            if (!viewport.hasAttribute("data-sliding")) return;
            observer.disconnect();
            record();
          });
          observer.observe(viewport, {attributes:true});
          return frames;
        });
        await tab.click();
        await waitForStep();
        const frames = await sample.jsonValue();
        await sample.dispose();
        assert.ok(frames.length > 1);
        return frames;
      }
      await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
      const bottom = await page.evaluate(() => scrollY);
      assert.ok((await tapPreview(calculateTab)).every(frame => frame.y === bottom), "the outgoing step keeps its footer and the document stays still");
      await openStep("卡牌");
      for (const [oldWidth, oldHeight, width, height] of [[390,600,390,860], [1440,640,1440,960], [390,600,740,900]]) {
        await page.setViewportSize({width:oldWidth, height:oldHeight});
        await waitForLayout();
        await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
        await openStep("歌曲");
        await page.setViewportSize({width, height});
        await waitForLayout();
        const preview = await tapPreview(cardTab);
        const landed = await cardPanel.evaluate(el => el.getBoundingClientRect().top);
        assert.ok(Math.abs(preview.at(-1).top - landed) <= 1, `the ${width}px preview shows the reachable reading position`);
        assert.equal(await page.evaluate(() => scrollY), await scrollRange());
      }
      await page.setViewportSize(originalSize);
      await openCalculate();
    }
    await maximizeMode.click();
    await targets.getByRole("button", { name: "活动Pt", exact: true }).click();
    await limit.fill("15");
    await submit.click();
    const candidate = panel.locator("article").filter({ hasText: "期望分" }).first();
    await candidate.waitFor({ timeout: 30_000 });
    await expectConfigurationLocked(true);
    const candidateValue = await candidate.getByRole("heading", { level: 3 }).innerText();
    const expectedScore = await candidate.locator("dd").innerText();
    assert.notEqual(candidateValue, expectedScore);
    await stopButton.click();
    await panel.getByRole("status").filter({ hasText: "已停止" }).waitFor();
    assert.equal(await candidate.getByRole("heading", { level: 3 }).innerText(), candidateValue);
    await expectConfigurationLocked(false);
    await submit.click();
    const finalTeam = panel.locator(".team-builder-result").first();
    await finalTeam.waitFor({ timeout: 35_000 });
    assert.equal(await finalTeam.locator("header h3").innerText(), candidateValue);
    assert.equal(await finalTeam.locator("dt").filter({ hasText: "活动Pt" }).locator("..").locator("dd").innerText(), candidateValue);
    assert.equal(await finalTeam.locator("dt").filter({ hasText: "期望分" }).first().locator("..").locator("dd").innerText(), expectedScore);
    await page.evaluate(() => {
      const key = "hhwx-bandori-teambuilder-live-preferences:v1";
      localStorage.setItem(key, JSON.stringify({ ...JSON.parse(localStorage.getItem(key) ?? "{}"), perfectRate: "99.9876" }));
    });
    await page.reload();
    await openStep("歌曲");
    assert.equal(await perfectRate.inputValue(), "99.9876");
    await perfectRate.press("End");
    await perfectRate.press("Backspace");
    assert.equal(await perfectRate.inputValue(), "99.987");
    assert.equal(await perfectRate.getAttribute("aria-invalid"), "true");
    await perfectRate.press("Backspace");
    assert.equal(await perfectRate.inputValue(), "99.98");
    assert.equal(await perfectRate.getAttribute("aria-invalid"), null);
    await perfectRate.press("7");
    assert.equal(await perfectRate.inputValue(), "99.98");
    console.log("Verified all four Boost permissions, backward AUTO finishes, thresholds, replanning from edited Pt, regional Auto Live scores, daily limits, mixed routes, first-song Medley manual/AUTO, three-song selection, terminal states, saved Perfect rate corrections and invalid note timing with the candidate Worker/WASM.");
  } catch (error) {
    console.error((await page.locator("body").innerText()).slice(-2500));
    throw error;
  }
} finally {
  await browser.close();
}
