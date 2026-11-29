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
const profile = replaceGameProfileCards(fixture.profilePayload, getGameProfileCards(fixture.profilePayload).slice(0, 6));
const compressed = await encodeCompressedGameProfilePayload(profile);
const jpProfile = { ...profile, bestdoriProfile: { ...profile.bestdoriProfile, server: 0 } };
const compressedJp = await encodeCompressedGameProfilePayload(jpProfile);
const user = { id: "12345678-1234-4123-8123-123456789012", email: "fixture@example.invalid",
  aud: "authenticated", role: "authenticated", user_metadata: {}, app_metadata: {} };
const account = { userId: user.id, username: "Fixture", email: user.email, emailVerified: true };
const api = new Map([
  ["/api/account/auth-summary", account], ["/api/account/profile", account],
  ["/api/account/notifications/unread-count", { unreadCount: 0 }],
  ["/api/account/game-profiles", [
    { id: "fixture", name: "Fixture CN", server: 3, cardCount: 6, updatedAt: "2026-01-01T00:00:00Z" },
    { id: "fixture-jp", name: "Fixture JP", server: 0, cardCount: 6, updatedAt: "2026-01-01T00:00:00Z" },
  ]],
  ["/api/account/game-profiles/fixture/payload", { compressed }],
  ["/api/account/game-profiles/fixture-jp/payload", { compressed: compressedJp }],
  ["/api/bandori/master/events", { 1: { eventType: "story", eventName: ["Fixture", "Fixture", "Fixture", "Fixture"],
    startAt: ["1740000000000", null, null, "1740000000000"], endAt: ["1740600000000", null, null, "1740600000000"] },
    2: { eventType: "versus", eventName: ["Fixture VS", "Fixture VS", "Fixture VS", "Fixture VS"],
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
      startAt: ["1732000000000", null, null, "1732000000000"], endAt: ["1732600000000", null, null, "1732600000000"] } }],
  ["/api/bandori/master/music", fixture.songsById],
  ["/api/bandori/master/cards", fixture.cardsById],
  ["/api/bandori/master/characters", { payload: fixture.charactersById }],
  ["/api/bandori/master/characters/main", { payload: fixture.charactersById }],
  ["/api/bandori/master/skills", { payload: fixture.skillsById }],
  ["/api/bandori/master/areaItems", { payload: fixture.areaItemsById }],
  ["/api/bandori/charts/1/expert", { chart: [...fixture.songs[0].chart,
    { type:"System", data:"cmd_fever_start.wav", beat:0 }, { type:"System", data:"cmd_fever_end.wav", beat:6 }] }],
]);
const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL || "chrome", headless: true,
  args: ["--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost"] });
try {
  const context = await browser.newContext({ locale: "zh-CN", serviceWorkers: "block",
    permissions: ["clipboard-read", "clipboard-write"] });
  const wasmResponses = [];
  context.on("response", response => {
    if (new URL(response.url()).pathname.endsWith(".wasm") && response.ok()) wasmResponses.push(response.url());
  });
  await context.route("**/*", route => {
    const url = new URL(route.request().url());
    if (url.origin === origin && api.has(url.pathname)) {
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
    const post = Worker.prototype.postMessage;
    Worker.prototype.postMessage = function (message, ...args) {
      if (message.type === "search") {
        const observation = { constraints: message.calculation.constraints ?? {}, formula: message.event.formula, status: null };
        if (message.calculation.scoreControl) observation.scoreControl = message.calculation.scoreControl;
        if (message.event.eventType === "medley") {
          observation.medley = { first: message.song.songId, difficulty: message.song.difficulty, songs: message.songs ?? null };
        }
        window.searches.push(observation);
        const observe = ({ data }) => {
          if (data.requestId === message.requestId && data.type === "search") {
            observation.status = data.ok ? data.result.status : "error";
            if (data.ok && data.result.kind === "single" && message.event.eventType === "challenge" && message.live.type === "free") {
              const top = data.result.results[0];
              if (top) observation.freeSettlement = { score: top.averageScore, points: top.eventPointOptions.options.find(o => o.liveBoostCount === 0).eventPoint };
            }
            if (data.ok && data.result.kind === "scoreControl") {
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
  const calculate = page.getByRole("button", { name: "计算", exact: true });
  const power = page.getByRole("textbox", { name: "最低综合力" });
  const leader = page.getByRole("textbox", { name: "最低队长技能倍率" });
  const submit = calculate.nth(1);
  const noTeam = page.getByRole("status").filter({ hasText: "没有符合条件的队伍" });
  const resultHeading = page.getByRole("heading", { name: "结果", exact: true });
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
      assert.equal((await noTeam.textContent()).trim(), "没有符合条件的队伍");
      assert.equal(await resultHeading.count(), 0);
    }
  }
  async function openCalculate() {
    await calculate.first().click();
  }
  try {
    await page.goto(`${origin}/bandori/teambuilder`);
    await openCalculate();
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

    await page.evaluate(() => navigator.clipboard.writeText("50,000"));
    await power.focus();
    await power.press("Control+v");
    assert.equal(await power.inputValue(), "50,000");
    await search({ minTotalPower: 50000 }, false);
    await page.reload();
    await openCalculate();
    assert.equal(await power.inputValue(), "50,000");
    await search({ minTotalPower: 50000 }, false);

    for (const [label, field] of [["最低综合力", power], ["最低队长技能倍率", leader]]) {
      await field.fill("12.5");
      assert.equal(await field.getAttribute("aria-invalid"), "true");
      assert.equal(await submit.isDisabled(), true);
      await field.press("Enter");
      await page.getByText(label + "须为非负整数", {exact:true}).waitFor();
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
    const plan = page.getByRole("button", { name: "规划路线", exact: true });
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
        assert.deepEqual(await step.locator("dt").allTextContents(), ["单局 Pt", "段末累计 Pt", "综合力", "加成"]);
        assert.deepEqual((await step.locator("dd").allTextContents()).slice(-2), [
          Math.trunc(Math.fround(totalPower)).toLocaleString("zh-CN"), `+${Math.round(pointBonusRate * 100)}%`,
        ]);
      }
    }
    await power.fill("0.");
    await controlMode.click();
    assert.equal(await autoRemaining.inputValue(), "10");
    assert.equal(await leader.count(), 0);
    assert.equal(await power.count(), 0);
    await targetPt.fill("122");
    await plan.click();
    await page.getByText("无法组成五名不同角色的同技能、同等级队伍").waitFor();
    assert.deepEqual(await page.evaluate(() => window.searches.at(-1).constraints), {});
    const sameSkillCards = structuredClone(fixture.cardsById);
    for (const card of Object.values(sameSkillCards)) card.skillId = 1;
    sameSkillCards["6"].stat["1"].performance += 5000;
    api.set("/api/bandori/master/cards", sameSkillCards);
    await page.reload();
    await openCalculate();
    await controlMode.click();
    assert.equal(await targetPt.getAttribute("aria-invalid"), null);
    assert.equal(await plan.isDisabled(), true);
    await currentPt.fill("6500000");
    assert.equal(await currentPt.inputValue(), "6,500,000");
    await targetPt.fill("6,543,210.");
    await autoRemaining.fill("0");
    await autoRemaining.press("End");
    await autoRemaining.press(".");
    assert.equal(await autoRemaining.inputValue(), "0.");
    const sharedErrorId = await targetPt.getAttribute("aria-describedby");
    for (const field of [targetPt, autoRemaining]) {
      assert.equal(await field.getAttribute("aria-invalid"), "true");
      assert.equal(await field.getAttribute("aria-describedby"), sharedErrorId);
    }
    assert.equal(await page.locator(`#${sharedErrorId}`).textContent(), "目标累计 Pt和剩余AUTO次数须为非负整数");
    assert.equal(await plan.isDisabled(), true);
    await autoRemaining.fill("101");
    await page.getByText("剩余AUTO次数须在 0 到 100 之间", {exact:true}).waitFor();
    await page.getByText("目标累计 Pt须为非负整数", {exact:true}).waitFor();
    await currentPt.fill("0");
    await targetPt.fill("122");
    assert.equal(await page.locator(`#${sharedErrorId}`).count(), 0);
    for (const invalid of ["", "-1", "101", "1.5"]) {
      await autoRemaining.fill(invalid);
      assert.equal(await autoRemaining.getAttribute("aria-invalid"), "true");
      assert.equal(await plan.isDisabled(), true);
    }
    const approachLabel = "允许在快速缩小分差时消耗火";
    const autoLabel = "允许在自动演出收尾中消耗火";
    const approachBoost = page.getByRole("switch", { name: approachLabel, exact: true });
    const autoBoost = page.getByRole("switch", { name: autoLabel, exact: true });
    assert.equal(await approachBoost.isChecked(), true);
    assert.equal(await autoBoost.isChecked(), false);
    const desktop = page.viewportSize();
    for (const viewport of [{ width: 390, height: 844 }, desktop]) {
      await page.setViewportSize(viewport);
      const first = await approachBoost.boundingBox();
      const second = await autoBoost.boundingBox();
      assert.ok(first && second && first.y + first.height <= second.y);
      assert.ok(await page.getByText(approachLabel, { exact: true }).isVisible());
      assert.ok(await page.getByText(autoLabel, { exact: true }).isVisible());
    }
    await autoRemaining.fill("0");
    assert.ok(await autoBoost.isDisabled());
    await approachBoost.press("Space");
    assert.equal(await approachBoost.isChecked(), false);
    async function startWithWasmPaused() {
      const wasmRequest = Promise.withResolvers();
      const holdWasm = route => { wasmRequest.resolve(route); };
      await context.route("**/*.wasm", holdWasm);
      const timeout = setTimeout(() => wasmRequest.reject(new Error("The score-control Worker did not request WASM")), 15_000);
      try {
        const [pendingWasm] = await Promise.all([wasmRequest.promise, plan.click()]);
        return pendingWasm;
      } finally {
        clearTimeout(timeout);
        await context.unroute("**/*.wasm", holdWasm);
      }
    }
    // Hold the module fetch so neither elapsed time nor user cancellation can deliver a proof.
    async function stopBeforeWasmLoads(stop, notice) {
      const pendingWasm = await startWithWasmPaused();
      for (const tab of ["活动", "演出", "歌曲", "卡牌"]) {
        await page.getByRole("button", { name: tab, exact: true }).click();
      }
      await calculate.first().click();
      await stop();
      await page.getByRole("status").filter({ hasText: notice }).waitFor();
      assert.equal(await page.getByText("当前条件下无法精确到达目标").count(), 0);
      await pendingWasm.abort();
    }
    await stopBeforeWasmLoads(() => page.getByRole("button", { name: "停止规划", exact: true }).click(), "已停止规划");
    await page.clock.install();
    await stopBeforeWasmLoads(() => page.clock.fastForward(30_000), "本次搜索尚未找到路线");
    await approachBoost.check();
    await page.getByText("本次搜索尚未找到路线", { exact: true }).waitFor();
    await approachBoost.uncheck();
    const heldRoute = await startWithWasmPaused();
    await page.getByRole("button", {name:"歌曲", exact:true}).click();
    await heldRoute.continue();
    await page.waitForFunction(() => window.searches.at(-1)?.status === "found");
    assert.equal(await page.getByRole("textbox", { name:"Perfect率" }).isVisible(), true);
    await calculate.first().click();
    await page.getByText("0 → 122 Pt",{exact:true}).waitFor();
    await expectLeg("手动", 2, 61);
    await page.getByText("期望分 · 100% PERFECT").locator("..").getByText("117,096").waitFor();
    await currentPt.fill("57");
    await page.getByText("0 → 122 Pt",{exact:true}).waitFor();
    await page.getByRole("button", {name:"歌曲", exact:true}).click();
    const perfectRate = page.getByRole("textbox", {name:"Perfect率"});
    await perfectRate.fill("95");
    await openCalculate();
    await page.getByText("期望分 · 100% PERFECT", {exact:true}).waitFor();
    await page.getByRole("button", {name:"歌曲", exact:true}).click();
    await perfectRate.fill("100");
    await openCalculate();
    await plan.click();
    await page.getByText("57 → 122 Pt",{exact:true}).waitFor();
    await expectLeg("手动", 1, 65);
    const replanned = await page.evaluate(() => window.searches.at(-1).scoreControl);
    assert.equal(replanned.currentPt, 57);
    assert.equal(replanned.autoRemaining, 0);
    assert.equal(Object.hasOwn(replanned, "entryTeam"), false);
    await currentPt.fill("121");
    await plan.click();
    await page.getByText("当前条件下无法精确到达目标").waitFor();
    await page.getByText(/还差 1 Pt，完成一局至少获得 [\d,]+ Pt/).waitFor();
    await currentPt.fill("122");
    await plan.click();
    await page.getByText("已达到目标 Pt").waitFor();
    await currentPt.fill("123");
    await plan.click();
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
    await plan.click();
    await expectLeg("AUTO", 100, 56);
    assert.equal(await page.evaluate(() => window.searches.at(-1).scoreControl.autoRemaining), 100);
    await targetPt.fill("110");
    await autoRemaining.fill("1");
    await plan.click();
    await page.getByText("当前条件下无法精确到达目标").waitFor();
    await autoRemaining.fill("2");
    await plan.click();
    await expectLeg("AUTO", 2, 55);
    await page.getByText("自动演出 2 次", { exact: true }).waitFor();
    await page.getByText("期望分 · 自动演出", {exact:true}).waitFor();
    await page.getByText("需要分数范围", {exact:true}).waitFor();
    assert.equal(await page.getByRole("button", {name:"路线计算说明"}).count(), 0);
    assert.equal(await page.getByText(/期望分 · 100% PERFECT/).count(), 0);
    assert.equal(await autoRemaining.inputValue(), "2");
    await targetPt.fill("111");
    await plan.click();
    await page.getByText("0 → 111 Pt",{exact:true}).waitFor();
    const autoStages = page.getByRole("region", { name: "控分路线" }).getByRole("listitem");
    assert.equal(await autoStages.count(), 2);
    assert.equal(await autoStages.getByText("剩余 AUTO", {exact:true}).count(), 0);
    await page.getByText("自动演出 2 次", { exact: true }).waitFor();
    await targetPt.fill("116");
    await autoRemaining.fill("1");
    await plan.click();
    await page.getByText("0 → 116 Pt", { exact: true }).waitFor();
    const mixed = await page.evaluate(() => window.searches.at(-1));
    assert.equal(mixed.autoUsed, 1);
    assert.deepEqual(mixed.modes, ["manual", "auto"]);
    await page.getByText("沿用上段配置").waitFor();
    await expectStepLabels("普通活动", "自由演出");

    await autoRemaining.fill("1");
    // The highest AUTO formation earns 56 Pt; 3 Boosts cover the final 840 Pt.
    for (const approach of [false, true]) {
      for (const paidAuto of [false, true]) {
        await approachBoost.setChecked(approach);
        await autoBoost.setChecked(paidAuto);
        await targetPt.fill("1815");
        const before = await page.evaluate(() => window.searches.length);
        await plan.click();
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
      await page.getByRole("button", { name: "卡牌", exact: true }).click();
      await page.getByRole("button", { name: new RegExp(name) }).click();
      await openCalculate();
    }
    async function chooseEvent(id) {
      await page.getByRole("button", { name: "活动", exact: true }).click();
      await page.getByRole("combobox", { name: "活动选择" }).selectOption(id);
      await openCalculate();
    }
    await chooseEvent("6");
    const liveTab = page.getByRole("button", {name:"演出",exact:true});
    const maximizeMode = page.getByRole("button", {name:"最大化",exact:true});
    const notice = page.getByRole("dialog", {name:"你知道吗",exact:true});
    for (const name of ["协力演出", "挑战演出"]) {
      const challenge = name === "挑战演出";
      if (challenge) await maximizeMode.click();
      await liveTab.click();
      for (const option of ["自由演出", "协力演出", "挑战演出"]) assert.ok(await page.getByRole("button", {name:option,exact:true}).isEnabled());
      await page.getByRole("button", {name,exact:true}).click();
      await openCalculate();
      assert.ok(await controlMode.isEnabled());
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
      await liveTab.click();
      assert.equal(await page.getByRole("button", {name,exact:true}).getAttribute("aria-pressed"), "true");
      await page.getByRole("button", {name:"自由演出",exact:true}).click();
      await openCalculate();
      assert.equal(await controlMode.getAttribute("aria-pressed"), String(!challenge));
      if (challenge) await controlMode.click();
      assert.equal(await notice.count(), 0);
    }
    await chooseEvent("1");
    await chooseProfile("Fixture JP");
    assert.equal(await autoRemaining.inputValue(), "10");
    await targetPt.fill("57");
    await plan.click();
    await expectLeg("AUTO", 1, 57);
    await page.getByText("自动演出 1 次", { exact: true }).waitFor();
    await chooseProfile("Fixture CN");
    assert.equal(await autoRemaining.inputValue(), "1");
    await chooseEvent("3");
    assert.equal(await autoRemaining.inputValue(), "1");
    await expectStepLabels("普通活动", "自由演出");
    const settlement = page.getByRole("group", { name: "结算条件", exact: true });
    await settlement.getByText("注意不要触发其他试炼目标奖励", { exact: true }).waitFor();
    assert.equal(await settlement.getByRole("button").count(), 0);
    await chooseEvent("2");
    assert.equal(await autoRemaining.count(), 0);
    assert.equal(await autoBoost.count(), 0);
    const fourth = page.getByRole("button", { name: "#4", exact: true });
    const fifth = page.getByRole("button", { name: "#5", exact: true });
    await page.getByText("结算时排名", { exact: true }).waitFor();
    await page.getByRole("button", { name: "结算条件", exact: true }).click();
    const rankHelp = page.getByRole("dialog", { name: "结算条件", exact: true });
    assert.equal(await rankHelp.innerText(), "#4：适用于2人组队，另一人保持0分时\n#5：适用于进入公共房间后断网演出时");
    await page.keyboard.press("Escape");
    assert.equal(await fourth.getAttribute("aria-pressed"), "true");
    await targetPt.fill("1");
    const minimum = page.getByText(/还差 1 Pt，完成一局至少获得 [\d,]+ Pt/);
    const minimumPt = async () => {
      await minimum.waitFor();
      return Number((await minimum.innerText()).match(/至少获得 ([\d,]+)/)[1].replaceAll(",", ""));
    };
    await plan.click();
    const fourthMinimum = await minimumPt();
    await fifth.click();
    assert.equal(await minimumPt(), fourthMinimum);
    assert.equal(await fifth.getAttribute("aria-pressed"), "true");
    await plan.click();
    assert.equal(await minimumPt(), fourthMinimum - 23);
    assert.equal(await page.evaluate(() => window.searches.at(-1).scoreControl.versusPlacement), 5);
    await targetPt.fill(String(fourthMinimum - 23));
    await plan.click();
    await expectStepLabels("竞演活动", "竞演演出");
    await targetPt.fill("0");
    await plan.click();
    await page.getByText("已达到目标 Pt").waitFor();
    assert.equal(await page.evaluate(() => window.searches.at(-1).scoreControl.autoRemaining), 0);
    await chooseEvent("5");
    await settlement.getByText("进入公共房间后断网演出", { exact: true }).waitFor();
    assert.equal(await settlement.getByRole("button").count(), 0);
    assert.equal(await autoRemaining.count(), 0);
    assert.equal(await autoBoost.count(), 0);
    assert.equal(await fifth.count(), 0);
    await targetPt.fill("1");
    await plan.click();
    const festivalMinimum = await minimumPt();
    // The same chart, team and no-FEVER score as VS fifth, plus the festival's 50 base Pt.
    assert.equal(festivalMinimum, fourthMinimum - 23 + 50);
    await targetPt.fill(String(festivalMinimum));
    await plan.click();
    await expectLeg("手动", 1, festivalMinimum);
    await expectStepLabels("团队FES活动", "团队演出");
    assert.deepEqual(await page.evaluate(() => window.searches.at(-1).modes), ["manual"]);
    await chooseEvent("4");
    await settlement.getByText("第一首结束后立即结束演出", { exact: true }).waitFor();
    assert.equal(await settlement.getByRole("button").count(), 0);
    assert.equal(await autoRemaining.inputValue(), "1");
    const songTab = page.getByRole("button", { name: "歌曲", exact: true });
    await songTab.click();
    await page.getByText("第 1 首", { exact: true }).waitFor();
    await page.getByRole("button", { name: /第 2 首/ }).click();
    await page.getByText("第 3 首", { exact: true }).waitFor();
    await openCalculate();
    // Only the first chart is available. The mock profile owns six cards.
    await targetPt.fill("32");
    await plan.click();
    await expectLeg("AUTO", 1, 32);
    await expectStepLabels("巡回活动", "巡回演出");
    const medley = await page.evaluate(() => window.searches.at(-1));
    assert.deepEqual(medley.medley, { first: 1, difficulty: "expert", songs: null });
    assert.equal(medley.autoUsed, 1);
    await autoRemaining.fill("0");
    await targetPt.fill("39");
    await plan.click();
    await page.getByText("0 → 39 Pt", { exact: true }).waitFor();
    assert.deepEqual(await page.evaluate(() => window.searches.at(-1).modes), ["manual"]);
    await autoRemaining.fill("1");
    await page.getByRole("button", { name: "最大化", exact: true }).click();
    await songTab.click();
    await page.getByText("第 2 首", { exact: true }).waitFor();
    await page.getByText("第 3 首", { exact: true }).waitFor();
    await calculate.first().click();
    await controlMode.click();
    await chooseEvent("1");
    assert.equal(await fifth.count(), 0);
    assert.equal(await autoRemaining.inputValue(), "1");
    await autoRemaining.fill("0");
    await targetPt.fill("122");
    await page.getByRole("button", { name: "歌曲", exact: true }).click();
    await page.getByRole("textbox", { name: "Perfect率" }).fill("98.5");
    await calculate.first().click();
    await plan.click();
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
        await page.getByRole("button", {name:tab,exact:true}).click();
        if (tab === "活动") await page.getByText("V1", {exact:true}).waitFor();
        if (tab === "歌曲") await page.getByRole("status").getByText("该谱面适合控分", { exact: true }).waitFor();
        if (tab === "卡牌") {
          const rosterButtons = page.getByRole("button", {name:"排除卡牌",exact:true});
          await rosterButtons.nth(6).waitFor();
          assert.equal(await rosterButtons.count(), 7);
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
    await plan.click();
    await expectLeg("手动", 1, points);
    assert.equal(await page.evaluate(() => window.searches.at(-1).formula), 0);
    await chooseEvent("8");
    await targetPt.fill(String(120 + Math.floor(score / 15_000)));
    await plan.click();
    await expectStepLabels("任务活动", "自由演出");
    api.set("/api/account/game-profiles/fixture/payload", { compressed });
    await page.reload();
    await chooseEvent("8");
    await page.getByRole("button", { name: "卡牌", exact: true }).click();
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
    await plan.click();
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
      const action = mode === "Park" ? plan : submit;
      if (mode === "Park") {
        await controlMode.click();
        await autoRemaining.fill("0");
        await targetPt.fill(String(mission.points));
      }
      await action.click({ trial: true });
      api.set(cardsPath, sameSkillCards);
      let refreshes = 0;
      const countRefresh = async route => {
        refreshes++;
        await route.fallback();
      };
      await context.route(`**${cardsPath}`, countRefresh);
      await action.click();
      if (mode === "Park") await expectLeg("手动", 1, mission.points);
      else await resultHeading.waitFor();
      const recovered = await page.evaluate(() => window.searches.at(-1).mission);
      assert.deepEqual(recovered.support, mission.support, mode);
      assert.equal(recovered.points, mission.points, mode);
      assert.ok(!recovered.main.includes(mission.excluded), mode);
      assert.equal(refreshes, 1, mode);
      await context.unroute(`**${cardsPath}`, countRefresh);
    }
    const songs = structuredClone(fixture.songsById);
    songs[1].difficulty[0] = { playLevel: 5 };
    songs[1].difficulty[1] = { playLevel: 10 };
    songs[1].difficulty[2] = { playLevel: 17 };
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
      await songTab.click();
      await page.getByRole("radio").and(page.locator(`[title^="${level} "]`)).click();
      await openCalculate();
      await targetPt.fill("0");
      let preparingGap;
      if (level === "Normal") {
        const preparing = page.getByText("正在准备计算数据", { exact: true });
        await preparing.waitFor();
        const preparingButton = await page.getByRole("button", { name: "准备数据中", exact: true }).boundingBox();
        preparingGap = (await preparing.boundingBox()).y - (preparingButton.y + preparingButton.height);
        assert.ok(preparingGap >= 0);
        assert.equal(await warning.count(), 0);
        normalChart.resolve();
      }
      await plan.waitFor();
      if (text) {
        await warning.filter({ hasText: `注意：该谱面${text}-包含双押中带技能触发的配置` }).waitFor();
        assert.equal(await warning.count(), 1);
        colors.push(await warning.evaluate(el => getComputedStyle(el).color));
        if (level === "Normal") {
          const buttonBox = await plan.boundingBox();
          assert.equal((await warning.boundingBox()).y - (buttonBox.y + buttonBox.height), preparingGap);
          for (const eventId of ["2", "5"]) {
            await chooseEvent(eventId);
            await warning.filter({ hasText: "该谱面不适合控分" }).waitFor();
            rankedColors.push(await warning.evaluate(el => getComputedStyle(el).color));
            assert.equal(await autoRemaining.count(), 0);
            await plan.click();
            await page.getByText("已达到目标 Pt", { exact: true }).waitFor();
          }
          await chooseEvent("8");
          await warning.filter({ hasText: "该谱面只适合自动控分" }).waitFor();
        }
        await plan.click();
        await page.getByText("已达到目标 Pt", { exact: true }).waitFor();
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
    await songTab.click();
    await suitable.waitFor();
    const expert = page.getByRole("radio", { name: /^Expert / });
    await expert.focus();
    await expert.press("ArrowLeft");
    assert.ok(await page.getByRole("radio", { name: "Hard 17", exact: true }).isChecked());
    await page.keyboard.press("ArrowRight");
    assert.ok(await expert.isChecked());
    await suitable.waitFor();
    const green = await suitable.evaluate(el => getComputedStyle(el).color);
    assert.ok(!colors.includes(green));
    assert.equal(await suitable.locator("svg[aria-hidden=true]").count(), 1);
    const selectDifficulty = name => page.getByRole("radio").and(page.locator(`[title^="${name} "]`)).click();
    const searchOffset = () => page.getByRole("textbox", { name: "歌曲搜索" }).evaluate(input =>
      input.getBoundingClientRect().top - document.querySelector('[role="radiogroup"]').getBoundingClientRect().top);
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
    await songTab.click();
    assert.equal(await suitable.count(), 0);
    assert.equal(await warning.count(), 0);
    api.set("/api/bandori/charts/2/expert", { chart: chord });
    await chooseEvent("4");
    await controlMode.click();
    await songTab.click();
    await page.getByRole("button", { name: /第 1 首/ }).click();
    await suitable.waitFor();
    await page.getByRole("button", { name: /第 2 首/ }).click();
    await warning.filter({ hasText: "只适合自动控分" }).waitFor();
    await openCalculate();
    await plan.waitFor();
    assert.equal(await warning.count(), 0);
    assert.equal(await suitable.count(), 0);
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
    assert.equal(await currentPt.inputValue(), "0");
    assert.equal(await targetPt.inputValue(), "");
    await chooseEvent("8");
    assert.equal(await autoRemaining.inputValue(), "100");
    assert.ok(!await approachBoost.isChecked());
    assert.ok(await autoBoost.isChecked());
    await chooseProfile("Fixture JP");
    assert.equal(await autoRemaining.inputValue(), "0");
    await chooseProfile("Fixture CN");
    await page.clock.fastForward(20 * 60_000 + 1_000);
    await autoRemaining.and(page.locator('[value="10"]')).waitFor();
    await chooseProfile("Fixture JP");
    assert.equal(await autoRemaining.inputValue(), "0");
    assert.ok(wasmResponses.length, "A real Worker loaded the candidate WASM");
    console.log("Verified all four Boost permissions, backward AUTO finishes, thresholds, replanning from edited Pt, regional Auto Live scores, daily limits, mixed routes, first-song Medley manual/AUTO, three-song selection, terminal states and invalid note timing with the candidate Worker/WASM.");
  } catch (error) {
    console.error((await page.locator("body").innerText()).slice(-2500));
    throw error;
  }
} finally {
  await browser.close();
}
