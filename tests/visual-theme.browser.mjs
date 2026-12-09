// Run against a local dev or production server with node tests/visual-theme.browser.mjs.
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || "playwright");
const origin = process.env.THEME_TEST_ORIGIN || "http://localhost:3000";
const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL || "chrome" });

// Normalize CSS color-mix() and rgb() to the same rendered sRGB value.
async function checkColor(locator, expected, property = "backgroundColor") {
  const element = await locator.elementHandle();
  await locator.page().waitForFunction(({ element, property, expected }) => {
    const canvas = document.createElement("canvas").getContext("2d");
    canvas.fillStyle = getComputedStyle(element)[property];
    canvas.fillRect(0, 0, 1, 1);
    const actual = canvas.getImageData(0, 0, 1, 1).data;
    canvas.fillStyle = expected.includes("(") ? expected : "#" + expected;
    canvas.fillRect(0, 0, 1, 1);
    return canvas.getImageData(0, 0, 1, 1).data.every((channel, i) => channel === actual[i]);
  }, { element, property, expected }, { timeout: 5000 }).catch(async error => {
    const actual = await locator.evaluate((el, key) => getComputedStyle(el)[key], property);
    throw new Error(`${locator} ${property}: expected #${expected}, got ${actual}`, { cause: error });
  });
}

try {
  const page = await browser.newPage({ locale: "zh-CN", colorScheme: "light" });
  const toolbar = page.locator(".hhwx-site-toolbar");
  const setTheme = (name) => page.evaluate((theme) => {
    document.documentElement.dataset.visualTheme = theme;
  }, name);
  const headerColor = () => toolbar.evaluate((element) => getComputedStyle(element).backgroundColor);
  const checkSelectedTab = async (actionColor) => {
    const tab = page.getByRole("tab", { selected: true }).first();
    const [label, underline] = await tab.evaluate(el => [
      getComputedStyle(el).color, getComputedStyle(el, "::after").backgroundColor,
    ]);
    assert.equal(label, actionColor, "The selected tab uses the theme's action color");
    assert.equal(underline, label, "The selected tab label and its underline share the action color");
  };
  const decoration = () => page.evaluate(() => {
    const canvas = document.querySelector(".pastel-canvas");
    if (canvas.getBoundingClientRect().width) {
      return [...canvas.children].map(mark => getComputedStyle(mark).maskImage).join(" ");
    }
    const style = getComputedStyle(document.body, "::after");
    return [style.backgroundImage, style.maskImage].join(" ");
  });
  const starPaint = (className) => page.evaluate((starClass) => {
    const probe = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    probe.classList.add(starClass);
    document.body.append(probe);
    const style = getComputedStyle(probe);
    const paint = [style.fill, style.stroke];
    probe.remove();
    return paint;
  }, className);

  for (const route of ["/bandori/songs", "/en/bandori/songs"]) {
    const response = await page.goto(new URL(route, origin).href, { waitUntil: "domcontentloaded" });
    assert.equal(response.status(), 200);
    assert.match(await response.text(), /<html\b[^>]*\bdata-visual-theme="pastel-quintet"/);
    await toolbar.waitFor();
    assert.equal(await headerColor(), "rgb(88, 219, 134)");
  }

  const toolbarIcon = toolbar.locator('[aria-controls="toolbar-music-player-panel"] > span');
  const currentPage = page.locator(".hhwx-navigation-item[aria-current='page']").first();
  for (const [theme, detail, scrollbar] of [
    ["smile-patrol", "rgb(240, 94, 58)", "rgb(0, 102, 153)"],
    ["pastel-quintet", "rgb(63, 95, 56)", "rgb(97, 81, 113)"],
  ]) {
    await setTheme(theme);
    await checkColor(toolbarIcon, detail, "color");
    assert.equal(await currentPage.evaluate(el => getComputedStyle(el, "::before").backgroundColor), detail);
    assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement, "::-webkit-scrollbar-thumb").backgroundColor), scrollbar);
  }

  for (const [scheme, pastelHeader, smileHeader] of [
    ["light", "rgb(88, 219, 134)", "rgb(255, 153, 34)"],
    ["dark", "rgb(25, 44, 40)", "rgb(24, 35, 46)"],
  ]) {
    await page.emulateMedia({ colorScheme: scheme });
    await page.waitForFunction((value) => getComputedStyle(document.documentElement).colorScheme === value, scheme);
    assert.equal(await headerColor(), pastelHeader);
    await checkSelectedTab(scheme === "light" ? "rgb(97, 81, 113)" : "rgb(221, 187, 255)");
    const bandMark = await decoration();
    assert.match(bandMark, /pastel-quintet-mark[^/]*\.svg/);
    const yellow = "rgb(255, 221, 34)";
    const gray = scheme === "light" ? "rgb(71, 85, 105)" : "rgb(169, 189, 202)";
    assert.deepEqual(await starPaint("hhwx-unsaved-star"), ["none", gray]);
    assert.deepEqual(await starPaint("hhwx-saved-star"), [yellow, yellow]);

    await setTheme("smile-patrol");
    assert.equal(await headerColor(), smileHeader);
    await checkSelectedTab(scheme === "light" ? "rgb(0, 102, 153)" : "rgb(68, 221, 255)");
    assert.match(await decoration(), /smile-patrol-logo-white/);
    assert.deepEqual(await starPaint("hhwx-unsaved-star"), ["none", gray]);
    assert.deepEqual(await starPaint("hhwx-saved-star"), [yellow, yellow]);

    await setTheme("pastel-quintet");
    assert.equal(await headerColor(), pastelHeader);
    assert.equal(await decoration(), bandMark);
  }
  await page.goto(new URL("/bandori/teambuilder", origin).href, { waitUntil: "domcontentloaded" });
  const disabledTab = page.locator(".hhwx-section-tabs [aria-selected=true]:disabled");
  await disabledTab.waitFor();
  for (const colorScheme of ["light", "dark"]) {
    await page.emulateMedia({ colorScheme });
    for (const theme of ["pastel-quintet", "smile-patrol"]) {
      await setTheme(theme);
      const label = await disabledTab.evaluate(el => getComputedStyle(el).color);
      const underline = await page.locator(".hhwx-section-tab-indicator").evaluate(el => getComputedStyle(el).backgroundColor);
      assert.equal(underline, label, "The disabled tab and its underline share the disabled color");
    }
  }
  const schemes = [
    ["pastel-quintet", "light", "615171", "ffffff", "615171", "f33899"],
    ["pastel-quintet", "dark", "615171", "ffffff", "ddbbff", "ff88bb"],
    ["smile-patrol", "light", "color(srgb 0.04 0.47 0.66)", "fffef4", "006699", "ff9922"],
    ["smile-patrol", "dark", "0070a0", "e9f0f5", "color(srgb 0.5 0.7 0.8)", "ff9922"],
  ];
  const applyScheme = async (theme, colorScheme) => {
    await page.emulateMedia({ colorScheme });
    await setTheme(theme);
  };
  await page.route("https://cdn.hhwx.org/bandori/music/audio/595.ogg", route => route.fulfill({
    contentType: "audio/wav", headers: { "Access-Control-Allow-Origin": "*" },
    // A one-sample silent PCM file lets the real player load without a CDN dependency.
    body: Buffer.from("UklGRiYAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQIAAAAAAA==", "base64"),
  }));
  await page.addInitScript(() => {
    const item = { id: "bandori:595", provider: "bandori", providerTrackId: "595", title: "STAR BEAT!",
      artist: "Poppin'Party", sourceUrl: "https://cdn.hhwx.org/bandori/music/audio/595.ogg", artworkUrl: null, durationSeconds: 289 };
    localStorage.setItem("hhwx:music-player:queue:v1", JSON.stringify({
      version: 1, queueId: "temporary", currentIndex: 0, updatedAt: Date.now(), items: [item],
    }));
  });
  await page.goto(new URL("/account", origin).href, { waitUntil: "domcontentloaded" });
  const accountAction = page.locator("a.hhwx-accent-button");
  await accountAction.waitFor();
  const openPlayer = page.locator('[aria-controls="toolbar-music-player-panel"]');
  const player = page.locator("#toolbar-music-player-panel");
  const play = player.getByRole("button", { name: "播放", exact: true });
  const volume = player.locator('input[type="range"]').last();
  for (const [theme, mode, fill, ink, progress] of schemes) {
    await applyScheme(theme, mode);
    if (await openPlayer.getAttribute("aria-expanded") !== "true") await openPlayer.press("Enter");
    await checkColor(accountAction, fill);
    await checkColor(accountAction, ink, "color");
    await checkColor(play, fill);
    await checkColor(play, ink, "color");
    if (theme === "pastel-quintet" && mode === "light") {
      for (const action of [play, accountAction]) {
        await action.focus();
        assert.equal(await action.evaluate(el => el.matches(":focus-visible")), true);
        await checkColor(action, fill, "outlineColor");
        assert.match(await action.evaluate(el => getComputedStyle(el).boxShadow), /rgb\(255, 255, 255\) 0px 0px 0px 2px/);
      }
    }
    await checkColor(volume, progress, "accentColor");
    await checkColor(player.locator("div[aria-hidden='true'] > span[style*='width:']"), progress);
  }

  const catalog = Promise.withResolvers();
  const now = Date.now();
  await page.route("**/api/bandori/master/events", async route => {
    await catalog.promise;
    await route.fulfill({ json: { success: true, data: { 328: {
      eventType: "challenge", eventName: ["Theme", "", "", "Theme"],
      startAt: [now - 86400000, null, null, now - 86400000], endAt: [now + 86400000, null, null, now + 86400000],
    } } } });
  });
  await page.goto(new URL("/bandori/events/328?server=cn", origin).href, { waitUntil: "domcontentloaded" });
  try {
    const spinner = page.locator('.event-switcher-summary [role="status"] [aria-hidden="true"]').first();
    for (const [theme, mode, , , , loading] of schemes) {
      await applyScheme(theme, mode);
      await checkColor(spinner, loading, "borderLeftColor");
    }
  } finally {
    catalog.resolve();
  }
  const eventFill = page.locator(".event-progress [style*='width:']");
  await eventFill.waitFor();
  for (const [theme, mode, , , progress] of schemes) {
    await applyScheme(theme, mode);
    await checkColor(eventFill, progress);
  }
  await applyScheme("pastel-quintet", "light");
  await checkColor(page.locator(".event-progress .tabular-nums").first(), "205f67", "color");
  const modeIndicator = page.locator(".event-mode-indicator");
  assert.match(await modeIndicator.evaluate(el => getComputedStyle(el).boxShadow), /rgb\(97, 81, 113\)/);
  await page.goto(new URL("/bandori/player", origin).href, { waitUntil: "load" });
  const uid = page.locator('input[name="uid"]');
  await uid.click();
  await uid.press("End");
  assert.equal(await uid.evaluate(el => el.matches(":focus-visible")), true);
  await checkColor(uid, "615171", "outlineColor");
  assert.match(await uid.evaluate(el => getComputedStyle(el).boxShadow), /rgb\(255, 255, 255\) 0px 0px 0px 2px/);
  await page.goto(new URL("/auth/confirm", origin).href, { waitUntil: "domcontentloaded" });
  const textLink = page.locator('a.hhwx-text-link[href*="mode=register"]');
  for (const [theme, mode, ink] of [
    ["pastel-quintet", "light", "205f67"], ["pastel-quintet", "dark", "55ddee"],
    ["smile-patrol", "light", "006699"], ["smile-patrol", "dark", "44ddff"],
  ]) {
    await applyScheme(theme, mode);
    await checkColor(textLink, ink, "color");
  }
  console.log("Passed theme switching, solid actions, progress controls and loading colors in both schemes.");
} finally {
  await browser.close();
}
