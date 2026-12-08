import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { BandoriCardArtImage } from "../src/components/bandori/BandoriCardArtImage.tsx";
import thumbnailModule from "../src/components/bandori/BandoriCardThumbnail.tsx";

const readSource = (path) => readFile(new URL(`../${path}`, import.meta.url), "utf8");

const { NextIntlClientProvider } = createRequire(import.meta.url)("next-intl");
const BandoriCardThumbnail = thumbnailModule.default ?? thumbnailModule;

test("card artwork and thumbnails distinguish a pending index from an unavailable image", () => {
  const messages = {
    bandori: { cards: { common: { imageLoading: "Loading card" } } },
    common: { states: { imageUnavailable: "Image unavailable" } },
  };
  const render = child => renderToStaticMarkup(createElement(NextIntlClientProvider, {
    locale: "en", timeZone: "UTC", messages,
  }, child));
  const metadata = { resourceSetName: "res001001", rarity: 3 };
  const images = [
    createElement(BandoriCardArtImage, { cardId: 1, resourceSetName: metadata.resourceSetName, trainType: "normal", alt: "Card art" }),
    createElement(BandoriCardThumbnail, { card: { cardId: 1, level: 1, masterRank: 0, skillLevel: 1 }, metadata, bandId: null, alt: "Card art" }),
  ];
  const previous = process.env.NEXT_PUBLIC_BANDORI_ASSET_CDN_BASE_URL;
  try {
    process.env.NEXT_PUBLIC_BANDORI_ASSET_CDN_BASE_URL = "https://assets.example.invalid";
    for (const image of images) {
      const html = render(image);
      assert.match(html, /role="status"[^>]*aria-busy="true"[^>]*aria-label="Loading card"/u);
      assert.doesNotMatch(html, /Image unavailable/u);
    }
    const card = { cardId: 1, level: 50, masterRank: 3, skillLevel: 5, isTrained: true, illustration: "normal" };
    const props = { card, metadata, bandId: 21, alt: "Card art", power: 43090 };
    const owned = render(createElement(BandoriCardThumbnail, props));
    assert.match(owned, /icon_rarity_rainbow\.png/u);
    assert.match(owned, /bandmark_morfonica\.png/u);
    assert.match(owned, /masterrank_3\.png/u);
    assert.match(owned, />5<\/div>/u);
    assert.match(owned, /bg_thumb_parameter\.png/u);
    assert.match(owned, />43090<\/span>/u);
    const neutral = render(createElement(BandoriCardThumbnail, {
      ...props, card: { ...card, masterRank: 0, skillLevel: 1, isTrained: false }, showPower: false,
    }));
    assert.match(neutral, /icon_rarity_yellow\.png/u);
    assert.doesNotMatch(neutral, /bg_thumb_parameter|bg_masterrank|43090|>1<\/div>/u);
    delete process.env.NEXT_PUBLIC_BANDORI_ASSET_CDN_BASE_URL;
    for (const image of images) {
      const html = render(image);
      assert.match(html, /Image unavailable/u);
      assert.doesNotMatch(html, /aria-busy="true"/u);
    }
  } finally {
    if (previous === undefined) delete process.env.NEXT_PUBLIC_BANDORI_ASSET_CDN_BASE_URL;
    else process.env.NEXT_PUBLIC_BANDORI_ASSET_CDN_BASE_URL = previous;
  }
});

test("card image consumers use index descriptors and never substitute full art", async () => {
  const artImage = await readSource("src/components/bandori/BandoriCardArtImage.tsx");
  const thumbnail = await readSource("src/components/bandori/BandoriCardThumbnail.tsx");
  const picker = await readSource("src/components/bandori/card-picker/BandoriCardPicker.tsx");

  for (const source of [artImage, thumbnail]) {
    assert.match(source, /lookupBandoriCardImage/u);
    assert.match(source, /"thumb"/u);
    assert.doesNotMatch(source, /buildBandoriCardThumbnailPublicUrl|buildBandoriCardResourceSetPublicUrl/u);
    assert.doesNotMatch(source, /lookupBandoriCardImage\([^)]*"full"/su);
  }
  assert.match(thumbnail, /getBandoriThumbnailBandMark/u);
  assert.match(thumbnail, /buildBandoriThumbnailAttributeUrl/u);
  assert.match(thumbnail, /buildBandoriThumbnailMasterRankUrls/u);
  assert.match(artImage, /imageKind = "thumb"/u);
  assert.match(artImage, /lookupBandoriCardImage\(assetIndex, resourceSetName, trainType, imageKind\)/u);
  assert.match(thumbnail, /resolveBandoriCardAssetVariant/u);
  assert.doesNotMatch(thumbnail, /No image/u);
  assert.match(artImage, /imageUnavailable/u);
  assert.doesNotMatch(artImage, /No image/u);
  const fullCard = await readSource("src/app/[locale]/bandori/cards/[cardId]/_components/BandoriFullCardArt.tsx");
  assert.match(fullCard, /buildBandoriCardAttributeIconUrl/u);
  assert.match(fullCard, /buildBandoriCardBandIconUrl/u);
  assert.doesNotMatch(fullCard, /buildBandoriAttributeIconUrl|buildBandoriBandIconUrl/u);
  assert.match(fullCard, /lg:max-w-\[calc\(50%-0\.75rem\)\]/u);
  assert.doesNotMatch(fullCard, /max-w-2xl/u);
  assert.match(fullCard, /isResolving/u);
  assert.match(fullCard, /imageUnavailable/u);
  assert.doesNotMatch(fullCard, />No image</u);
  assert.match(picker, /useBandoriCardsAssetIndex\(\)[\s\S]*useBandoriCharactersMaster/u);
  assert.match(picker, /useBandoriSkillsMaster/u);
});

test("card details expand rarity into the correct individual star style", async () => {
  const [cardDetail, detailedRow] = await Promise.all([
    readSource("src/app/[locale]/bandori/cards/[cardId]/CardDetailPageClient.tsx"),
    readSource("src/app/[locale]/bandori/cards/_components/BandoriCardDetailedRow.tsx"),
  ]);

  assert.match(cardDetail, /buildBandoriRarityStarIconUrl/u);
  assert.match(cardDetail, /listBandoriCardAssetVariants/u);
  assert.match(cardDetail, /artItems\.some\(\(item\) => item\.isTrained\)/u);
  assert.match(cardDetail, /Array\.from\(\{ length: rarity \}/u);
  assert.doesNotMatch(cardDetail, /buildBandoriLegacyRarityCompositeUrl/u);
  assert.match(detailedRow, /listBandoriCardAssetVariants/u);
  assert.match(detailedRow, /variants\.map\(\(variant\)/u);
  assert.doesNotMatch(detailedRow, /entry\.hasTrainedArt \?/u);
});

test("card details hide empty recruitment lines and tag release times by server", async () => {
  const cardDetail = await readSource(
    "src/app/[locale]/bandori/cards/[cardId]/CardDetailPageClient.tsx",
  );

  assert.match(cardDetail, /\{gachaText \? \(/u);
  assert.match(cardDetail, /ServerTaggedValue value=\{currentReleaseDate\} server=\{selectedServer\}/u);
  assert.match(cardDetail, /ServerTaggedValue value=\{jpReferenceReleaseDate\} server=\{0\}/u);
});

test("card catalog surfaces use owned SVG band and attribute icons", async () => {
  const sources = await Promise.all([
    readSource("src/app/[locale]/bandori/cards/[cardId]/CardDetailPageClient.tsx"),
    readSource("src/components/bandori/BandoriCardFilterControls.tsx"),
  ]);

  for (const source of sources) {
    assert.match(source, /buildBandoriCardAttributeIconUrl/u);
    assert.match(source, /buildBandoriCardBandIconUrl/u);
    assert.doesNotMatch(source, /buildBandoriAttributeIconUrl|buildBandoriBandIconUrl/u);
  }
});

test("event controls retain their standalone band and attribute icons", async () => {
  const [eventInfo, eventBonus] = await Promise.all([
    readSource("src/app/[locale]/bandori/events/_info/EventInfoPanel.tsx"),
    readSource("src/components/bandori/BandoriEventBonusPanel.tsx"),
  ]);

  assert.match(eventInfo, /buildBandoriCardBandIconUrl/u);
  assert.match(eventBonus, /buildBandoriCardAttributeIconUrl/u);
});

test("avatar, comments, profiles, picker, and team builder stay on the shared index-backed renderers", async () => {
  const consumerPaths = [
    "src/components/Toolbar.tsx",
    "src/app/[locale]/account/AccountAvatarCardControl.tsx",
    "src/components/comments/CommentItem.tsx",
    "src/app/[locale]/bandori/game-profiles/[profileId]/cards/page.tsx",
    "src/components/bandori/GameProfileCardEditorDialog.tsx",
    "src/components/bandori/card-picker/BandoriCardThumbnailTile.tsx",
    "src/components/bandori/BandoriCardTile.tsx",
    "src/app/[locale]/bandori/teambuilder/page.tsx",
  ];
  const sources = await Promise.all(consumerPaths.map(readSource));

  for (const source of sources) {
    assert.match(
      source,
      /AccountCardAvatar|BandoriCardThumbnail|SharedBandoriCardThumbnail|BandoriCardTile|useBandoriCardsAssetIndex/u,
    );
    assert.doesNotMatch(
      source,
      /buildBandoriCardThumbnailPublicUrl|buildBandoriCardResourceSetPublicUrl|bestdori\.com\/assets/iu,
    );
  }
});

test("event banners use their exact index slot without bundle or proxy fallback", async () => {
  const tracker = await readSource("src/app/[locale]/bandori/events/EventTrackerPage.tsx");
  const teamBuilder = await readSource("src/app/[locale]/bandori/teambuilder/page.tsx");

  const switcher = await readSource("src/app/[locale]/bandori/BandoriEventSwitcher.tsx");
  assert.match(switcher, /useBandoriEventsAssetIndex/u);
  assert.match(switcher, /lookupBandoriEventBanner/u);
  for (const source of [tracker, teamBuilder]) {
    assert.match(source, /<BandoriEventSwitcher/u);
    assert.doesNotMatch(source, /buildBandoriEventBannerPublicUrl|resolveBandoriEventBannerBundleName/u);
  }
  assert.doesNotMatch(tracker, /useBandoriCardsAssetIndex/u);
});

test("Cards, Degrees, Events, and Stamps master routes remain data-only and do not read public indexes", async () => {
  const masterRoute = await readSource("src/app/api/bandori/master/[dataset]/route.ts");
  const cardDetailRoute = await readSource("src/app/api/bandori/master/cards/[cardId]/route.ts");
  const eventDetailRoute = await readSource("src/app/api/bandori/master/events/[eventId]/route.ts");

  for (const source of [masterRoute, cardDetailRoute, eventDetailRoute]) {
    assert.doesNotMatch(
      source,
      /bandori\/cards\/index\.json|bandori\/degrees\/index\.json|bandori\/events\/index\.json|bandori\/stamps\/index\.json|bandori-public-asset-index/u,
    );
  }
});

test("Degrees consumers keep ID metadata separate from base-name assets and share atlas rendering", async () => {
  const [degreeAssets, indexHook, stampView, atlasCanvas] = await Promise.all([
    readSource("src/lib/bandori-degree-assets.ts"),
    readSource("src/hooks/useBandoriPublicAssetIndex.ts"),
    readSource("src/components/bandori/BandoriStampView.tsx"),
    readSource("src/components/bandori/BandoriAtlasAnimationCanvas.tsx"),
  ]);

  assert.match(degreeAssets, /baseImageName/u);
  assert.match(degreeAssets, /catalog\.assets\.resources\[baseImageName\]/u);
  assert.match(degreeAssets, /rankImageName/u);
  assert.match(degreeAssets, /iconImageResourceName/u);
  assert.doesNotMatch(degreeAssets, /imageUrl|buildBandoriPublicAssetUrl/u);
  assert.doesNotMatch(degreeAssets, /bestdori|fallback/iu);
  assert.match(indexHook, /useBandoriDegreesAssetIndex/u);
  assert.match(stampView, /BandoriAtlasAnimationCanvas/u);
  assert.match(atlasCanvas, /animation\.loop/u);
  assert.match(atlasCanvas, /requestAnimationFrame/u);
  assert.doesNotMatch(atlasCanvas, /setInterval|setFrameIndex/u);
});

test("Stamps consumers join the private master response with the public hash index in browsers", async () => {
  const hook = await readSource("src/hooks/useCommentStamps.ts");
  const stampAssets = await readSource("src/lib/bandori-stamp-assets.ts");

  assert.match(hook, /buildBandoriStampMasterApiUrl/u);
  assert.match(hook, /useBandoriStampsAssetIndex/u);
  assert.match(stampAssets, /buildBandoriPublicAssetUrl/u);
  assert.doesNotMatch(hook, /\/api\/bandori\/stamps/u);
  assert.doesNotMatch(hook, /getCommentStampsForRegion/u);
  assert.doesNotMatch(stampAssets, /imageUrl:\s*BandoriStampStringSlots/u);
  assert.doesNotMatch(stampAssets, /bandori\/stamps\/\$\{region\}\/\$\{stampId\}/u);
  await assert.rejects(
    readSource("src/app/api/bandori/stamps/route.ts"),
    /ENOENT/u,
  );
  await assert.rejects(
    readSource("src/lib/bandori-stamp-assets-server.ts"),
    /ENOENT/u,
  );
});

test("public index failure stays isolated from master loading and calculations", async () => {
  const switcher = await readSource("src/app/[locale]/bandori/BandoriEventSwitcher.tsx");
  const teamBuilder = await readSource("src/app/[locale]/bandori/teambuilder/page.tsx");

  assert.match(switcher, /buildBandoriPublicAssetUrl\(bannerAsset\)/u);
  assert.match(switcher, /<EventSwitcherBanner[^>]*bannerError=\{bannerError\}/u);
  assert.doesNotMatch(teamBuilder, /eventAssetIndex|useBandoriEventsAssetIndex/u);
});

test("server-side Music metadata and charts read the public bucket directly instead of its CDN", async () => {
  const musicAssets = await readSource("src/lib/bandori-music-assets.ts");
  const indexReader = await readSource("src/lib/bandori-public-asset-index-server.ts");
  const chartRoute = await readSource("src/app/api/bandori/charts/[songId]/[difficulty]/route.ts");

  assert.match(musicAssets, /fetchBandoriPublicAssetIndexJson/u);
  assert.doesNotMatch(musicAssets, /fetch\(url/u);
  assert.match(indexReader, /fetchR2Object/u);
  assert.match(indexReader, /BANDORI_PUBLIC_R2_BUCKET/u);
  assert.doesNotMatch(indexReader, /BANDORI_ASSET_R2_|BANDORI_MASTER_R2_|BANDORI_R2_BUCKET/u);
  assert.doesNotMatch(indexReader, /BANDORI_ASSET_CDN_BASE_URL|cdn\.hhwx\.org/u);
  assert.match(chartRoute, /lookupBandoriMusicChart/u);
  assert.match(chartRoute, /fetchBandoriPublicAssetJson/u);
  assert.match(chartRoute, /chart\.key/u);
  assert.match(chartRoute, /chart\.sha256/u);
  assert.doesNotMatch(chartRoute, /getBandoriMusicCdnBaseUrl|fetch\(url/u);
  assert.doesNotMatch(
    chartRoute,
    /BANDORI_CHART_SOURCE|BANDORI_CHART_BESTDORI_FALLBACK|fetchBestdoriChart|falling back to Bestdori/u,
  );
  assert.doesNotMatch(chartRoute, /\?sha=/u);
});

test("chart and master sources are fixed first-party R2 contracts across all four servers", async () => {
  const envExample = await readSource(".env.example");
  const masterApi = await readSource("src/lib/bandori-master-api.ts");
  const masterArtifacts = await readSource("src/lib/bandori-master-artifacts.ts");
  const publicAssetReader = await readSource("src/lib/bandori-public-asset-index-server.ts");
  const snapshotReader = await readSource("src/lib/bandori-snapshot-api-server.ts");
  const historyReader = await readSource("src/lib/bandori/event-tracker/cutoff-history-server.ts");
  const comparisonScript = await readSource("scripts/compare-bandori-tracker-history.mjs");

  assert.match(
    masterArtifacts,
    /BANDORI_MASTER_ARTIFACT_SERVERS = \["jp", "en", "tw", "cn"\] as const/u,
  );
  assert.match(masterArtifacts, /BANDORI_MASTER_ARTIFACT_PREFIX = "bandori\/master"/u);
  assert.match(masterArtifacts, /fetchR2Object/u);
  assert.doesNotMatch(masterArtifacts, /createServerSupabaseClient|fetch\(url|PUBLIC_ORIGIN/u);
  assert.doesNotMatch(masterApi, /process\.env|shouldUseArtifacts|fetchBestdori/u);
  assert.match(masterApi, /missing for servers/u);

  for (const source of [
    envExample,
    masterArtifacts,
    publicAssetReader,
    snapshotReader,
    historyReader,
    comparisonScript,
  ]) {
    assert.doesNotMatch(source, /BANDORI_R2_ACCOUNT_ID/u);
  }
  for (const source of [
    masterArtifacts,
    publicAssetReader,
    snapshotReader,
    historyReader,
    comparisonScript,
  ]) {
    assert.match(source, /BANDORI_R2_ENDPOINT/u);
  }

  for (const removedName of [
    "NEXT_PUBLIC_VERCEL_URL",
    "BANDORI_CHART_SOURCE",
    "BANDORI_MUSIC_CDN_BASE_URL",
    "BANDORI_MASTER_SOURCE",
    "BANDORI_MASTER_ARTIFACT_READ_MODE",
    "BANDORI_MASTER_ARTIFACT_SERVERS",
    "BANDORI_MASTER_ARTIFACT_SERVER",
    "BANDORI_MASTER_ARTIFACT_PUBLIC_ORIGIN",
    "BANDORI_MASTER_ARTIFACT_BASE_URL",
    "BANDORI_MASTER_ARTIFACT_MANIFEST_URL",
    "BANDORI_MASTER_ACTIVE_SOURCE",
  ]) {
    assert.doesNotMatch(envExample, new RegExp(`^${removedName}=`, "mu"));
  }
});
