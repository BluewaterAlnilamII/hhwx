import { getApiErrorMessage, parseApiSuccessData } from "@/lib/api-contracts";
import {
  type BandoriTeamSearchDifficulty,
  type BandoriTeamSearchConstraints,
  type BandoriTeamSearchEventType,
  type BandoriTeamSearchExternalSkill,
  type BandoriTeamSearchLiveType,
  type BandoriTeamSearchResult,
  type BandoriTeamSearchResponse,
  type BandoriTeamSearchTarget,
  type BestdoriChartEntity,
  type BestdoriSongMaster,
} from "@/lib/bandori-team-search";
import {
  type BandoriEventBonus,
  type BestdoriAreaItemMaster,
  type BestdoriCardMaster,
  type BestdoriSkillMaster,
} from "@/lib/bandori-team-calculator";
import {
  getGameProfileAreaItems,
  getGameProfileCards,
  replaceGameProfileCards,
  type UserGameProfileCardRecord,
  type UserGameProfilePayload,
} from "@/lib/user-game-profile-payload";
import { BANDORI_AREA_ITEM_IDS_BY_GROUP } from "@/lib/bandori-area-item-groups";
import { getBandoriServerCode, parseBandoriServerParam, type BandoriServer } from "@/lib/bandori-server";
import {
  ATTRIBUTE_AREA_ITEM_IDS,
  BAND_AREA_ITEM_GROUP_KEYS,
  PARAMETER_AREA_ITEM_IDS,
} from "@/lib/bandori/team-builder/core/constants";
import {
  buildMedleySearchInput,
  MedleyFoundationInputError,
  type MedleySearchInputV1,
} from "@/lib/bandori/medley-foundation";
import { buildSingleSearchInput, type SingleSearchInputV1, type SingleSearchRunV1, type SingleSearchSolutionV1, type SingleSettings } from "@/lib/bandori/team-builder/single-source";
import { createEventPointOptions, resolveBandoriTeamSearchEventMode } from "@/lib/bandori/team-builder/core/events";
import { supportsScoreControlLive, type ScoreControlResult, type ScoreControlRun, type ScoreControlSettings } from "@/lib/bandori/team-builder/score-control";
import { MEDLEY_SEARCH_SOURCE_SCHEMA_VERSION } from "@/lib/bandori/medley-foundation/contracts";
import { getSkillChordWarning, normalizeBestdoriScoringChart, type SkillChordWarning } from "@/lib/bandori/medley-foundation/chart";
import initMedleyWasm, { runMedleySearchJson, runScoreControlJson, runSingleSearchJson } from "@/lib/bandori/medley-wasm/pkg/bandori_medley";
import { resolveBandoriCardMapForServerWithJpFallback } from "@/lib/bandori/cards/regional-extensions";
import { getGameProfileCardMaxEpisodeCount } from "@/lib/bandori/cards/game-profile-card";
import { hasTrainedCardArt } from "@/lib/bandori/cards/training";
import {
  assertTeamSearchMasterReferences,
  assertTeamSearchRequestReferences,
  createAtomicTimedCache,
  createTimedLruCache,
  TEAM_SEARCH_CHART_CACHE_FRESH_TIME_MS,
  TEAM_SEARCH_CHART_CACHE_MAX_ENTRIES,
  TEAM_SEARCH_MASTER_CACHE_FRESH_TIME_MS,
  TeamSearchDataIntegrityError,
  type TimedCacheSnapshot,
} from "./team-search-data-cache";
import type { SearchInputIssue } from "./team-search-feedback";

type MasterResponse<T> = {
  payload: T;
};

type CardsResponse = Record<string, BestdoriCardMaster | undefined>;
type CachedCardsResponse = CardsResponse | MasterResponse<CardsResponse>;

type CardPreferenceRarityThreshold = 3 | 4 | 5;

type OwnedCardParameterPreferences = {
  maxLevelEpisodeTraining: boolean;
  maxMasterRank: boolean;
  maxMasterRankRarityThreshold: CardPreferenceRarityThreshold;
  maxSkillLevel: boolean;
  maxSkillLevelRarityThreshold: CardPreferenceRarityThreshold;
  zeroMasterRankToOne: boolean;
};

export type TeamSearchWorkerMessages = {
  notReady: string;
  requestFailed: string;
  invalidResponse: string;
  chartData: string;
  cardData: string;
  characterData: string;
  skillData: string;
  areaItemData: string;
  songData: string;
  eventBonus: string;
  songDataMissing: string;
  chartDataInvalid: string;
  selectMedleySongs: string;
  medleySongDataMissing: string;
  medleyChartDataInvalid: string;
  dataInconsistent: string;
  preloadFailed: string;
  calculateFailed: string;
};

const DEFAULT_WORKER_MESSAGES: TeamSearchWorkerMessages = {
  notReady: "{label} is not ready yet",
  requestFailed: "Request failed (HTTP {status})",
  invalidResponse: "API response format is invalid",
  chartData: "Chart data",
  cardData: "Card data",
  characterData: "Character data",
  skillData: "Skill data",
  areaItemData: "Area item data",
  songData: "Song data",
  eventBonus: "Event bonus",
  songDataMissing: "Song data does not exist",
  chartDataInvalid: "Chart data format is invalid",
  selectMedleySongs: "Medley live requires selecting 3 songs",
  medleySongDataMissing: "Song {index} data does not exist",
  medleyChartDataInvalid: "Song {index} chart data format is invalid",
  dataInconsistent: "Calculation data is incomplete after refresh: {details}",
  preloadFailed: "Failed to prepare data",
  calculateFailed: "Calculation failed",
};

const MEDLEY_FRONTEND_MEMORY_SOFT_LIMIT_MIB = 1024;
const MEDLEY_FRONTEND_MEMORY_BUDGET_BYTES = MEDLEY_FRONTEND_MEMORY_SOFT_LIMIT_MIB * 1024 * 1024;
const MEDLEY_FRONTEND_MAX_SEARCH_DURATION_MS = 3_600_000;
const MEDLEY_PROGRESS_INITIAL_DELAY_MS = 10_000;
const MEDLEY_PROGRESS_INTERVAL_MS = 5_000;
type MedleyCalculationMode = "maximize";

type WasmMedleySearchTeam = {
  slot: number;
  memberInstanceIds: [number, number, number, number, number];
  averageScore: number;
};

type WasmMedleySearchSolution = {
  selectedAreaItemIds: number[];
  teams: [WasmMedleySearchTeam, WasmMedleySearchTeam, WasmMedleySearchTeam];
  totalAverageScore: number;
};

type WasmHydratedMedleyTeam = WasmMedleySearchTeam & {
  parameters: {
    cardPower: number;
    areaItemPower: number;
    eventPower: number;
    deckTotalParameter: number;
  };
  minimumScore: number;
  maximumScore: number;
  peakMemberInstanceIds: [number, number, number, number, number];
  peakAverageScore: number;
  currentMaximumProbabilityNumerator: number;
  bestSkillOrderMemberInstanceIds: [number, number, number, number, number, number];
  maximumScoreOrderCount: number;
  scoreOrderCount: number;
};

type WasmHydratedMedleySolution = {
  selectedAreaItemIds: number[];
  teams: [WasmHydratedMedleyTeam, WasmHydratedMedleyTeam, WasmHydratedMedleyTeam];
  totalMinimumScore: number;
  totalAverageScore: number;
  totalMaximumScore: number;
};

type WasmMedleySearchOutcome = {
  status: "exact";
  best: WasmMedleySearchSolution | null;
  discovered: WasmMedleySearchSolution[];
  diagnostics: Record<string, unknown>;
} | {
  status: "incomplete";
  reason: string;
  bestSoFar: WasmMedleySearchSolution | null;
  discovered: WasmMedleySearchSolution[];
  diagnostics: Record<string, unknown>;
};

type WasmMedleySearchRunResult = {
  outcome: WasmMedleySearchOutcome;
  hydration: {
    candidates: WasmHydratedMedleySolution[];
    maximumScoreCandidateIndex: number | null;
  };
};

export type BandoriMedleyFrontendProgressDto = ({ kind: "medley" } | { kind: "single"; displayTargetValue: number }) & {
  elapsedMs: number;
  timeToBestScoreMs: number;
  bestSoFar: {
    totalAverageScore: number;
    selectedAreaItemIds: number[];
    teams: Array<{
      slot: number;
      cardIds: number[];
      leaderCardId: number;
      leaderCardInstanceKey?: string;
      averageScore: number;
      cards: BandoriTeamSearchResult["cards"];
    }>;
  };
};

export type BandoriMedleyFrontendCandidateDto = {
  rank: number;
  score: number;
  averageScore: number;
  maxScore: number;
  minScore: number;
  areaItemConfiguration: BandoriTeamSearchResult["areaItemConfiguration"];
  songResults: Array<BandoriTeamSearchResult & {
    songIndex: number;
    startCombo: number;
    notesCount: number;
  }>;
  cardIds: number[];
};

export type BandoriMedleyFrontendFinalDto = {
  kind: "medley";
  status: "exact" | "incomplete";
  incompleteReason: string | null;
  /** At most ten retained, hydrated candidates in average-score order. */
  candidates: BandoriMedleyFrontendCandidateDto[];
  maximumScoreCandidate: BandoriMedleyFrontendCandidateDto | null;
  stats: {
    elapsedMs: number;
    hydrationElapsedMs: number;
    timeToBestScoreMs: number | null;
    memoryBudgetBytes: number;
    diagnostics: Record<string, unknown>;
  };
};

type TeamSearchWorkerSearchResult = BandoriTeamSearchResponse | BandoriMedleyFrontendFinalDto | ScoreControlResult;
type SearchCompletion = { result: TeamSearchWorkerSearchResult; freshUntil: number };

type TeamSearchWorkerMessageEnvelope = {
  messages?: TeamSearchWorkerMessages;
};

type TeamSearchWorkerSearchRequest = TeamSearchWorkerMessageEnvelope & {
  type: "search";
  requestId: string;
  profilePayload: UserGameProfilePayload;
  event: {
    eventType: BandoriTeamSearchEventType;
    formula: 0 | 1 | 2;
    baseBonus?: BandoriEventBonus | null;
    bonusOverride?: Partial<BandoriEventBonus>;
  };
  live: {
    type: BandoriTeamSearchLiveType;
    useSpecialRoomBonus: boolean;
    roomPower?: number;
    otherPlayersAveragePower?: number;
    otherPlayerSkills?: BandoriTeamSearchExternalSkill[];
    encoreSkillSource?: "self" | "other1" | "other2" | "other3" | "other4";
    liveBoostCount?: 0 | 1 | 2 | 3;
    challengeCpCost?: 200 | 400 | 800 | 1600;
  };
  song: {
    songId: number;
    difficulty: BandoriTeamSearchDifficulty;
    perfectRate: number;
    /** Raw frontend percentage text required by the medley source adapter. */
    perfectRatePercentText?: string;
  };
  songs?: Array<{
    songId: number;
    difficulty: BandoriTeamSearchDifficulty;
  }>;
  cards: {
    excludedCardIds: number[];
    ownedCardParameters?: OwnedCardParameterPreferences;
    temporaryCards: Array<UserGameProfileCardRecord & { instanceId?: string; cardInstanceKey?: string }>;
  };
  calculation: {
    target: BandoriTeamSearchTarget;
    resultLimit: number;
    maxSearchDurationMs: number;
    scoreControlDeadlineMs?: number;
    medleyMode?: MedleyCalculationMode;
    scoreControl?: ScoreControlSettings;
    constraints?: BandoriTeamSearchConstraints;
  };
};

export type TeamSearchWorkerPreloadRequest = TeamSearchWorkerMessageEnvelope & {
  type: "preload";
  requestId: string;
  song?: {
    songId: number;
    difficulty: BandoriTeamSearchDifficulty;
  };
  songs?: Array<{
    songId: number;
    difficulty: BandoriTeamSearchDifficulty;
  }>;
};

export type TeamSearchWorkerRequest = TeamSearchWorkerSearchRequest;

type ChartCheckRequest = TeamSearchWorkerMessageEnvelope & {
  type: "check-chart";
  requestId: string;
  song: NonNullable<TeamSearchWorkerPreloadRequest["song"]>;
};

export type TeamSearchWorkerMessage = TeamSearchWorkerPreloadRequest | TeamSearchWorkerSearchRequest | ChartCheckRequest;

export type SearchPhase = { phase: "preparing" | "finishing" } | { phase: "searching"; startedAt: number };

export type TeamSearchWorkerResponse =
  | { requestId: string; type: "search-phase"; clock: SearchPhase; ok: true }
  | {
      requestId: string;
      type: "preload";
      ok: true;
      freshUntil: number;
    }
  | {
      requestId: string;
      type: "check-chart";
      ok: true;
      warning: SkillChordWarning | null;
    }
  | ({ requestId: string; type: "search"; ok: true } & SearchCompletion)
  | {
      requestId: string;
      type: "search-progress";
      ok: true;
      partial: true;
      result: null;
      progress: BandoriMedleyFrontendProgressDto;
    }
  | {
      requestId: string;
      type: "preload" | "search" | "check-chart";
      ok: false;
      error: string;
      inputIssue?: SearchInputIssue;
    };

type TeamSearchWorkerRunOptions = {
  onPhaseChange?: (clock: SearchPhase) => void;
  onMedleyProgress?: (progress: BandoriMedleyFrontendProgressDto) => void;
};

type TeamSearchMasterData = {
  cardsById: CardsResponse;
  charactersById: Record<string, { bandId?: number | null } | undefined>;
  skillsById: Record<string, BestdoriSkillMaster | undefined>;
  areaItemsById: Record<string, BestdoriAreaItemMaster | undefined>;
  songsById: Record<string, BestdoriSongMaster | undefined>;
};

const masterDataCache = createAtomicTimedCache<TeamSearchMasterData>({
  freshTimeMs: TEAM_SEARCH_MASTER_CACHE_FRESH_TIME_MS,
});
const chartDataCache = createTimedLruCache<{ chart: BestdoriChartEntity[] }>({
  freshTimeMs: TEAM_SEARCH_CHART_CACHE_FRESH_TIME_MS,
  maxEntries: TEAM_SEARCH_CHART_CACHE_MAX_ENTRIES,
});
const resolvedCardsBySource = new WeakMap<CardsResponse, Map<number, CardsResponse>>();

function formatWorkerMessage(template: string, values: Record<string, string | number> = {}): string {
  return Object.entries(values).reduce(
    (message, [key, value]) => message.replaceAll(`{${key}}`, String(value)),
    template,
  );
}

function getWorkerMessages(messages?: TeamSearchWorkerMessages): TeamSearchWorkerMessages {
  return messages ?? DEFAULT_WORKER_MESSAGES;
}

class SearchFeedbackError extends Error {}

function searchFailure(error: unknown, messages: TeamSearchWorkerMessages) {
  if (error instanceof MedleyFoundationInputError) {
    return { error: error.message, inputIssue: { code: error.code, path: error.path } };
  }
  if (typeof error === "string") {
    // The WASM binding throws validation errors as serialized SearchError values.
    try {
      const detail = JSON.parse(error);
      if (typeof detail?.code === "string" && typeof detail.path === "string" && typeof detail.message === "string") {
        return { error: `${detail.path}: ${detail.message}`, inputIssue: { code: detail.code, path: detail.path } };
      }
    } catch {
      return { error: messages.calculateFailed };
    }
  }
  if (error instanceof SearchFeedbackError) return { error: error.message };
  console.error(error);
  return { error: messages.calculateFailed };
}

async function requestJsonUncached<T>(
  path: string,
  messages: TeamSearchWorkerMessages,
  requestCache: RequestCache,
): Promise<T> {
  const response = await fetch(path, {
    cache: requestCache,
    headers: { "Content-Type": "application/json" },
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(getApiErrorMessage(payload) || formatWorkerMessage(messages.requestFailed, { status: response.status }));
  }

  const data = parseApiSuccessData<T>(payload);
  if (data === null) {
    throw new Error(messages.invalidResponse);
  }
  return data;
}

async function loadMasterData(
  messages: TeamSearchWorkerMessages,
  requestCache: RequestCache,
): Promise<TeamSearchMasterData> {
  const [cachedCards, charactersPayload, skillsPayload, areaItemsPayload, songsById] = await Promise.all([
    requestJsonUncached<CachedCardsResponse>("/api/bandori/master/cards", messages, requestCache),
    requestJsonUncached<MasterResponse<Record<string, { bandId?: number | null } | undefined>>>(
      "/api/bandori/master/characters/main",
      messages,
      requestCache,
    ),
    requestJsonUncached<MasterResponse<Record<string, BestdoriSkillMaster | undefined>>>(
      "/api/bandori/master/skills",
      messages,
      requestCache,
    ),
    requestJsonUncached<MasterResponse<Record<string, BestdoriAreaItemMaster | undefined>>>(
      "/api/bandori/master/areaItems",
      messages,
      requestCache,
    ),
    requestJsonUncached<Record<string, BestdoriSongMaster | undefined>>(
      "/api/bandori/master/music",
      messages,
      requestCache,
    ),
  ]);
  const value: TeamSearchMasterData = {
    cardsById: normalizeCachedCardsResponse(cachedCards),
    charactersById: charactersPayload.payload,
    skillsById: skillsPayload.payload,
    areaItemsById: areaItemsPayload.payload,
    songsById,
  };
  assertTeamSearchMasterReferences(value);
  return value;
}

function getMasterData(
  messages: TeamSearchWorkerMessages,
  forceRefresh = false,
): Promise<TimedCacheSnapshot<TeamSearchMasterData>> {
  return masterDataCache.get(
    (requestCache) => loadMasterData(messages, requestCache),
    { forceRefresh },
  );
}

function getChartData(
  path: string,
  messages: TeamSearchWorkerMessages,
  forceRefresh = false,
): Promise<TimedCacheSnapshot<{ chart: BestdoriChartEntity[] }>> {
  return chartDataCache.get(
    path,
    (requestCache) => requestJsonUncached(path, messages, requestCache),
    { forceRefresh },
  );
}

function normalizeCachedCardsResponse(response: CachedCardsResponse): CardsResponse {
  // During rollout, a shared HTTP cache may still hold the former
  // { data: { payload: cards } } response for this unchanged URL.
  const legacyPayload = (response as Partial<MasterResponse<CardsResponse>>).payload;
  return legacyPayload && typeof legacyPayload === "object"
    ? legacyPayload
    : response as CardsResponse;
}

function getCalculationCardsForProfileServer(cards: CardsResponse, server: number): CardsResponse {
  let resolvedByServer = resolvedCardsBySource.get(cards);
  if (!resolvedByServer) {
    resolvedByServer = new Map<number, CardsResponse>();
    resolvedCardsBySource.set(cards, resolvedByServer);
  }
  const cached = resolvedByServer.get(server);
  if (cached) {
    return cached;
  }
  const resolved = resolveBandoriCardMapForServerWithJpFallback(cards, server);
  resolvedByServer.set(server, resolved);
  return resolved;
}

function mergeEventBonus(base: BandoriEventBonus | null, override: Partial<BandoriEventBonus> | undefined): BandoriEventBonus | null {
  if (!override) {
    return base;
  }

  const merged: BandoriEventBonus = { ...(base ?? {}) };
  (Object.keys(override) as Array<keyof BandoriEventBonus>).forEach((key) => {
    const value = override[key];
    if (value !== undefined && value !== null) {
      Object.assign(merged, { [key]: value });
    }
  });
  return Object.keys(merged).length > 0 ? merged : null;
}

function readPositiveInteger(value: unknown, fallback = 0): number {
  const numeric = Number(value);
  if (!Number.isFinite(numeric) || numeric <= 0) {
    return fallback;
  }
  return Math.trunc(numeric);
}

function getEventBonusCardIds(eventBonus: BandoriEventBonus | null): number[] {
  return (eventBonus?.members ?? []).flatMap((member) => {
    if (typeof member !== "object" || member === null || Array.isArray(member)) {
      return [];
    }
    const record = member as Record<string, unknown>;
    const cardId = readPositiveInteger(record.situationId ?? record.id);
    return cardId > 0 ? [cardId] : [];
  });
}

async function withIntegrityRefreshRetry<T>(
  operation: (forceRefresh: boolean) => Promise<T>,
  messages: TeamSearchWorkerMessages,
): Promise<T> {
  try {
    return await operation(false);
  } catch (error) {
    if (!(error instanceof TeamSearchDataIntegrityError)) {
      throw error;
    }
  }

  try {
    return await operation(true);
  } catch (error) {
    if (!(error instanceof TeamSearchDataIntegrityError)) {
      throw error;
    }
    throw new SearchFeedbackError(formatWorkerMessage(messages.dataInconsistent, {
      details: error.issues.join(", "),
    }));
  }
}

function getMasterCardRarity(card: BestdoriCardMaster | undefined): number {
  return readPositiveInteger(card?.rarity, 0);
}

function getMasterCardMaxLevel(card: BestdoriCardMaster | undefined): number {
  if (!card) {
    return 0;
  }
  const baseLevelLimit = Math.max(1, readPositiveInteger(card.levelLimit, 1));
  const trainingLevelLimit = hasTrainedCardArt(card)
    ? Math.max(0, readPositiveInteger(card.stat?.training?.levelLimit, 0))
    : 0;
  return baseLevelLimit + trainingLevelLimit;
}

function applyOwnedCardParameterPreferences(
  card: UserGameProfileCardRecord,
  masterCard: BestdoriCardMaster | undefined,
  preferences: OwnedCardParameterPreferences | undefined,
): UserGameProfileCardRecord {
  if (!preferences || !masterCard) {
    return card;
  }

  const rarity = getMasterCardRarity(masterCard);
  const hasTraining = hasTrainedCardArt(masterCard);
  const nextCard: UserGameProfileCardRecord = { ...card };

  if (preferences.maxLevelEpisodeTraining) {
    nextCard.level = Math.max(nextCard.level, getMasterCardMaxLevel(masterCard) || nextCard.level);
    nextCard.episodeCount = Math.max(nextCard.episodeCount, getGameProfileCardMaxEpisodeCount(masterCard));
    if (hasTraining) {
      nextCard.isTrained = true;
      nextCard.hasTrainedArt = true;
    }
  }

  if (preferences.maxMasterRank && rarity > 0 && rarity <= preferences.maxMasterRankRarityThreshold) {
    nextCard.masterRank = 4;
  }

  if (preferences.maxSkillLevel && rarity > 0 && rarity <= preferences.maxSkillLevelRarityThreshold) {
    nextCard.skillLevel = 5;
  }

  if (preferences.zeroMasterRankToOne && nextCard.masterRank === 0) {
    nextCard.masterRank = 1;
  }

  return nextCard;
}

type EffectiveProfileCard = UserGameProfileCardRecord & { cardInstanceKey?: string };

function describeAreaItemConfiguration(
  selectedAreaItemIds: number[],
): BandoriTeamSearchResult["areaItemConfiguration"] {
  const selected = new Set(selectedAreaItemIds);
  const bandKey = BAND_AREA_ITEM_GROUP_KEYS.find((key) => (
    (BANDORI_AREA_ITEM_IDS_BY_GROUP[key] ?? []).some((areaItemId) => selected.has(areaItemId))
  )) ?? null;
  const attribute = (Object.entries(ATTRIBUTE_AREA_ITEM_IDS) as Array<[
    BandoriTeamSearchResult["areaItemConfiguration"]["attribute"],
    number[],
  ]>).find(([, areaItemIds]) => areaItemIds.some((areaItemId) => selected.has(areaItemId)))?.[0] ?? null;
  const parameter = (Object.entries(PARAMETER_AREA_ITEM_IDS) as Array<[
    NonNullable<BandoriTeamSearchResult["areaItemConfiguration"]["parameter"]>,
    readonly number[],
  ]>).find(([, areaItemIds]) => areaItemIds.some((areaItemId) => selected.has(areaItemId)))?.[0] ?? null;
  return { bandKey, attribute, parameter, selectedAreaItemIds };
}

function mapMedleyDisplayCard(
  instanceId: number,
  input: Pick<MedleySearchInputV1, "cards">,
  effectiveCards: EffectiveProfileCard[],
  cardsById: CardsResponse,
): BandoriTeamSearchResult["cards"][number] {
  const searchCard = input.cards[instanceId];
  const state = effectiveCards[instanceId];
  if (!searchCard || !state || searchCard.instanceId !== instanceId) {
    throw new Error(`Invalid medley result card instance ${instanceId}`);
  }
  const master = cardsById[String(searchCard.masterCardId)];
  return {
    cardId: searchCard.masterCardId,
    cardInstanceKey: state.cardInstanceKey,
    characterId: searchCard.characterId,
    bandId: searchCard.bandId,
    attribute: searchCard.attribute,
    rarity: readPositiveInteger(master?.rarity),
    skillId: readPositiveInteger(master?.skillId),
    skillLevel: state.skillLevel,
    level: state.level,
    masterRank: state.masterRank,
    isTrained: state.isTrained,
    totalPower: searchCard.characterParameter.reduce((sum, value) => sum + value, 0),
  };
}

function mapMedleyCandidate(
  candidate: WasmHydratedMedleySolution,
  rank: number,
  input: MedleySearchInputV1,
  effectiveCards: EffectiveProfileCard[],
  cardsById: CardsResponse,
): BandoriMedleyFrontendCandidateDto {
  const areaItemConfiguration = describeAreaItemConfiguration(candidate.selectedAreaItemIds);
  let startCombo = 0;
  const songResults = candidate.teams.map((team, songIndex) => {
    const cards = team.memberInstanceIds.map((instanceId) => (
      mapMedleyDisplayCard(instanceId, input, effectiveCards, cardsById)
    ));
    const cardByInstanceId = new Map(team.memberInstanceIds.map((instanceId, index) => [instanceId, cards[index]]));
    const leader = cardByInstanceId.get(team.memberInstanceIds[2]);
    if (!leader) {
      throw new Error(`Invalid medley result leader for slot ${songIndex}`);
    }
    const member = (id: number) => {
      const card = cardByInstanceId.get(id);
      if (!card) throw new Error(`Invalid medley result formation for slot ${songIndex}`);
      return card;
    };
    const peakCards = team.peakMemberInstanceIds.map(member);
    const skillOrderCards = team.bestSkillOrderMemberInstanceIds.map(member);
    const notesCount = input.songs[songIndex]?.notes.length ?? 0;
    const result: BandoriMedleyFrontendCandidateDto["songResults"][number] = {
      rank: 1,
      score: team.averageScore,
      targetValue: team.averageScore,
      averageScore: team.averageScore,
      maxScore: team.maximumScore,
      minScore: team.minimumScore,
      maxScoreOrderCount: team.maximumScoreOrderCount,
      maxScoreOrderTotal: team.scoreOrderCount,
      currentMaxScoreOrderCount: team.currentMaximumProbabilityNumerator,
      orderModel: "weighted_self",
      peakFormationCardIds: peakCards.map((card) => card.cardId),
      peakFormationCardInstanceKeys: peakCards.map((card) => card.cardInstanceKey ?? `profile:${card.cardId}`),
      peakLeaderCardId: peakCards[2].cardId,
      peakAverageScore: team.peakAverageScore,
      totalPower: team.parameters.deckTotalParameter,
      rawCardPower: team.parameters.cardPower,
      areaItemPower: team.parameters.areaItemPower,
      eventPower: team.parameters.eventPower,
      eventPowerWithRoom: team.parameters.eventPower,
      pointBonusRate: 0,
      eventPointBase: null,
      eventPointMultiplier: 1,
      eventPoint: null,
      eventPointOptions: { mode: "none", defaultKey: null, options: [] },
      eventMode: "parameterPower",
      roomScore: null,
      supportBandPower: null,
      supportCards: [],
      liveType: "free",
      eventType: "medley",
      target: "score",
      leaderCardId: leader.cardId,
      leaderCardInstanceKey: leader.cardInstanceKey,
      skillOrderCardIds: skillOrderCards.map((card) => card.cardId),
      skillOrderCardInstanceKeys: skillOrderCards.map((card) => card.cardInstanceKey ?? `profile:${card.cardId}`),
      areaItemConfiguration,
      context: {
        sameBandId: cards.every((card) => card.bandId === cards[0]?.bandId) ? cards[0]?.bandId ?? null : null,
        sameAttribute: cards.every((card) => card.attribute === cards[0]?.attribute) ? cards[0]?.attribute ?? null : null,
      },
      cards,
      songIndex,
      startCombo,
      notesCount,
    };
    startCombo += notesCount;
    return result;
  });
  const cardIds = songResults.flatMap((songResult) => songResult.cards.map((card) => card.cardId));
  return {
    rank,
    score: candidate.totalAverageScore,
    averageScore: candidate.totalAverageScore,
    maxScore: candidate.totalMaximumScore,
    minScore: candidate.totalMinimumScore,
    areaItemConfiguration,
    songResults,
    cardIds,
  };
}

function mapMedleyProgress(
  solution: WasmMedleySearchSolution,
  input: MedleySearchInputV1,
  effectiveCards: EffectiveProfileCard[],
  cardsById: CardsResponse,
  elapsedMs: number,
  timeToBestScoreMs: number,
): BandoriMedleyFrontendProgressDto {
  return {
    kind: "medley",
    elapsedMs,
    timeToBestScoreMs,
    bestSoFar: {
      totalAverageScore: solution.totalAverageScore,
      selectedAreaItemIds: solution.selectedAreaItemIds,
      teams: solution.teams.map((team) => {
        const cards = team.memberInstanceIds.map((instanceId) => (
          mapMedleyDisplayCard(instanceId, input, effectiveCards, cardsById)
        ));
        const leader = cards[2];
        return {
          slot: team.slot,
          cardIds: cards.map((card) => card.cardId),
          leaderCardId: leader?.cardId ?? 0,
          leaderCardInstanceKey: leader?.cardInstanceKey,
          averageScore: team.averageScore,
          cards,
        };
      }),
    },
  };
}

async function runMedleySearch({
  request,
  input,
  effectiveCards,
  cardsById,
  options,
}: {
  request: TeamSearchWorkerSearchRequest;
  input: MedleySearchInputV1;
  effectiveCards: EffectiveProfileCard[];
  cardsById: CardsResponse;
  options: TeamSearchWorkerRunOptions;
}): Promise<BandoriMedleyFrontendFinalDto> {
  await initMedleyWasm();
  const inputJson = JSON.stringify(input);
  const searchStartedAt = performance.now();
  options.onPhaseChange?.({ phase: "searching", startedAt: performance.timeOrigin + searchStartedAt });
  const requestedSearchDurationMs = request.calculation.maxSearchDurationMs;
  const searchDurationMs = Number.isFinite(requestedSearchDurationMs)
    ? Math.min(MEDLEY_FRONTEND_MAX_SEARCH_DURATION_MS, Math.max(1_000, requestedSearchDurationMs))
    : 1_000;
  const deadlineAt = searchStartedAt + searchDurationMs;
  let searchFinishedAt: number | null = null;
  let timeToBestScoreMs: number | null = null;
  let pendingProgress: WasmMedleySearchSolution | null = null;
  let lastProgressAt: number | null = null;

  const publishPendingProgress = (now: number): void => {
    if (!pendingProgress || !options.onMedleyProgress) {
      return;
    }
    const elapsedMs = now - searchStartedAt;
    if (elapsedMs < MEDLEY_PROGRESS_INITIAL_DELAY_MS
      || (lastProgressAt !== null && now - lastProgressAt < MEDLEY_PROGRESS_INTERVAL_MS)) {
      return;
    }
    options.onMedleyProgress(mapMedleyProgress(
      pendingProgress,
      input,
      effectiveCards,
      cardsById,
      elapsedMs,
      timeToBestScoreMs ?? elapsedMs,
    ));
    pendingProgress = null;
    lastProgressAt = now;
  };

  const resultJson = runMedleySearchJson(
    inputJson,
    MEDLEY_FRONTEND_MEMORY_BUDGET_BYTES,
    () => {
      const now = performance.now();
      publishPendingProgress(now);
      return now >= deadlineAt ? "timed_out" : undefined;
    },
    (solutionJson: string) => {
      const now = performance.now();
      timeToBestScoreMs = now - searchStartedAt;
      pendingProgress = JSON.parse(solutionJson) as WasmMedleySearchSolution;
      publishPendingProgress(now);
    },
    () => {
      searchFinishedAt = performance.now();
      options.onPhaseChange?.({ phase: "finishing" });
    },
  );
  const hydrationFinishedAt = performance.now();
  const runResult = JSON.parse(resultJson) as WasmMedleySearchRunResult;
  const candidates = runResult.hydration.candidates.map((candidate, index) => (
    mapMedleyCandidate(candidate, index + 1, input, effectiveCards, cardsById)
  ));
  const maximumScoreCandidateIndex = runResult.hydration.maximumScoreCandidateIndex;
  const maximumScoreCandidate = maximumScoreCandidateIndex === null
    ? null
    : candidates[maximumScoreCandidateIndex] ?? null;
  const diagnostics = runResult.outcome.diagnostics;
  const incompleteReason = runResult.outcome.status === "incomplete"
    ? runResult.outcome.reason
    : null;
  const finishedAt = searchFinishedAt ?? hydrationFinishedAt;

  return {
    kind: "medley",
    status: runResult.outcome.status,
    incompleteReason,
    candidates,
    maximumScoreCandidate,
    stats: {
      elapsedMs: finishedAt - searchStartedAt,
      hydrationElapsedMs: hydrationFinishedAt - finishedAt,
      timeToBestScoreMs,
      memoryBudgetBytes: MEDLEY_FRONTEND_MEMORY_BUDGET_BYTES,
      diagnostics,
    },
  };
}

async function runSingleSearch(
  request: TeamSearchWorkerSearchRequest,
  input: SingleSearchInputV1,
  settings: SingleSettings,
  effectiveCards: EffectiveProfileCard[],
  cardsById: CardsResponse,
  options: TeamSearchWorkerRunOptions,
): Promise<BandoriTeamSearchResponse> {
  await initMedleyWasm();
  const json = JSON.stringify(input);
  const started = performance.now();
  options.onPhaseChange?.({ phase: "searching", startedAt: performance.timeOrigin + started });
  const duration = Math.min(MEDLEY_FRONTEND_MAX_SEARCH_DURATION_MS, Math.max(1000, request.calculation.maxSearchDurationMs || 9000));
  let finished = started;
  let lastProgress = started;
  let bestAt = 0;
  let pending: SingleSearchSolutionV1 | null = null;
  const card = (id: number) => mapMedleyDisplayCard(id, input, effectiveCards, cardsById);
  const eventPointsFor = (solution: SingleSearchSolutionV1) => {
    const pointOptions = createEventPointOptions(solution.averageScore, solution.eventPointBase, settings);
    const selected = pointOptions.options.find(option => option.key === pointOptions.defaultKey);
    return { pointOptions, selected };
  };
  const publish = () => {
    const now = performance.now();
    if (!pending || !options.onMedleyProgress || now - started < MEDLEY_PROGRESS_INITIAL_DELAY_MS || now - lastProgress < MEDLEY_PROGRESS_INTERVAL_MS) return;
    const cards = pending.memberInstanceIds.map(card);
    const displayTargetValue = settings.target === "eventPoint"
      ? eventPointsFor(pending).selected?.eventPoint ?? pending.targetValue
      : pending.targetValue;
    options.onMedleyProgress({ kind: "single", displayTargetValue, elapsedMs: now - started, timeToBestScoreMs: bestAt,
      bestSoFar: { totalAverageScore: pending.averageScore,
        selectedAreaItemIds: input.areaConfigurations[pending.configurationIndex].selectedAreaItemIds,
        teams: [{ slot: 0, cardIds: cards.map(c => c.cardId), leaderCardId: cards[2].cardId,
          leaderCardInstanceKey: cards[2].cardInstanceKey, averageScore: pending.averageScore, cards }] } });
    lastProgress = now;
    pending = null;
  };
  const result: SingleSearchRunV1 = JSON.parse(runSingleSearchJson(json, MEDLEY_FRONTEND_MEMORY_BUDGET_BYTES,
    () => { publish(); return performance.now() - started >= duration ? "timed_out" : undefined; },
    (value: string) => { pending = JSON.parse(value) as SingleSearchSolutionV1; bestAt = performance.now() - started; publish(); },
    () => {
      finished = performance.now();
      options.onPhaseChange?.({ phase: "finishing" });
    },
  ));
  const { outcome, details } = result;
  if (details.length !== outcome.discovered.length) throw new Error("Single-song hydration count mismatch");
  const eventMode = resolveBandoriTeamSearchEventMode(settings.eventType, settings.liveType);
  const results: BandoriTeamSearchResult[] = outcome.discovered.map((solution, index) => {
    const detail = details[index];
    const cards = solution.memberInstanceIds.map(card);
    const peakCards = detail.peakMemberInstanceIds.map(card);
    const multi = input.otherSkills !== null;
    const actors = ["self", "other1", "other2", "other3", "other4"] as const;
    const activation = multi ? [] : [...detail.peakActivationOrder, detail.peakMemberInstanceIds[2]].map(card);
    const { pointOptions, selected } = eventPointsFor(solution);
    return {
      rank: index + 1, score: solution.averageScore, targetValue: solution.targetValue, averageScore: solution.averageScore,
      maxScore: detail.maximumScore, minScore: detail.minimumScore,
      maxScoreOrderCount: detail.maximumProbabilityNumerator, maxScoreOrderTotal: detail.maximumProbabilityDenominator,
      currentMaxScoreOrderCount: detail.currentMaximumProbabilityNumerator,
      orderModel: multi ? "weighted_room" : "weighted_self",
      playerFormation: solution.playerFormation?.map(i => i + 1),
      peakPlayerFormation: detail.peakPlayerFormation?.map(i => i + 1),
      peakFormationCardIds: peakCards.map(c => c.cardId), peakFormationCardInstanceKeys: peakCards.map(c => c.cardInstanceKey ?? `profile:${c.cardId}`),
      peakLeaderCardId: peakCards[2].cardId, peakAverageScore: detail.peakAverageScore,
      cards, leaderCardId: cards[2].cardId, leaderCardInstanceKey: cards[2].cardInstanceKey,
      skillOrderCardIds: activation.map(c => c.cardId), skillOrderCardInstanceKeys: activation.map(c => c.cardInstanceKey ?? `profile:${c.cardId}`),
      skillOrderActors: multi ? [...detail.peakActivationOrder, input.encoreActor].map(i => actors[i]) : undefined,
      totalPower: solution.totalPower, rawCardPower: solution.cardPower, areaItemPower: solution.areaItemPower,
      eventPower: solution.eventPower, eventPowerWithRoom: solution.eventPower, pointBonusRate: solution.pointBonusRate,
      roomScore: solution.roomScore, eventPoint: selected?.eventPoint ?? null, eventPointBase: solution.eventPointBase,
      eventPointMultiplier: selected?.multiplier ?? 1,
      eventPointOptions: pointOptions, eventMode, eventType: settings.eventType ?? "none", liveType: settings.liveType ?? "free", target: settings.target ?? "score",
      areaItemConfiguration: describeAreaItemConfiguration(input.areaConfigurations[solution.configurationIndex].selectedAreaItemIds),
      supportBandPower: input.missionSupport ? solution.supportPower : null,
      supportCards: solution.supportInstanceIds.map(id => ({ ...card(id), supportPower: input.supportPowers[id] })),
      context: { sameBandId: cards.every(c => c.bandId === cards[0].bandId) ? cards[0].bandId : null,
        sameAttribute: cards.every(c => c.attribute === cards[0].attribute) ? cards[0].attribute : null },
    };
  });
  const d = outcome.diagnostics;
  return { kind: "single", status: outcome.status, incompleteReason: outcome.reason ?? null, results, stats: {
    candidateCardCount: input.cards.filter(c => !c.isExcluded).length,
    areaItemConfigurationCount: input.areaConfigurations.length,
    evaluatedTeamCount: d.evaluatedTeams, hydratedResultCount: results.length,
    prunedBranchCount: d.prunedNodes, elapsedMs: finished - started,
    supportBandEnabled: input.missionSupport,
    supportCandidateCount: input.missionSupport ? input.cards.length : 0,
    supportEvaluationCount: input.missionSupport ? d.evaluatedTeams : 0,
    isExhaustive: outcome.status === "exact", timedOut: outcome.reason === "timed_out",
    searchMode: outcome.status === "exact" ? "exact" : "bounded",
  } };
}

async function runScoreControl(
  input: SingleSearchInputV1,
  settings: ScoreControlSettings,
  event: TeamSearchWorkerSearchRequest["event"],
  liveType: TeamSearchWorkerSearchRequest["live"]["type"],
  profileServer: BandoriServer | null,
  effectiveCards: EffectiveProfileCard[],
  cardsById: CardsResponse,
  deadline: number,
): Promise<ScoreControlResult> {
  await initMedleyWasm();
  const { currentPt, targetPt, finishOnly } = settings;
  const versusFormula = liveType === "versus" && event.eventType === "versus" ? event.formula : null;
  const autoRemaining = liveType === "free" ? settings.autoRemaining : null;
  if (autoRemaining !== null && autoRemaining > 0 && profileServer === null) {
    throw new MedleyFoundationInputError("INVALID_PROFILE", "profile.server", "Auto Live requires a known game server");
  }
  const server = profileServer === null ? undefined : getBandoriServerCode(profileServer);
  const run: ScoreControlRun = JSON.parse(runScoreControlJson(
    JSON.stringify({ single: input, currentPt, targetPt, finishOnly, allowAutoFinishBoost: settings.allowAutoFinishBoost, versusFormula, versusPlacement: versusFormula !== null ? settings.versusPlacement : undefined,
      festivalFormula: liveType === "versus" && event.eventType === "festival" ? event.formula : undefined,
      medleyFirstSong: event.eventType === "medley", autoRemaining: autoRemaining ?? 0, server }),
    () => performance.now() >= deadline ? "timed_out" : undefined,
  ));
  const displayCard = (instanceId: number) => mapMedleyDisplayCard(instanceId, input, effectiveCards, cardsById);
  return {
    kind: "scoreControl", currentPt, targetPt, autoRemaining,
    status: run.status, reason: run.reason, proof: run.proof,
    plays: run.plays, changes: run.changes, fireUsed: run.fireUsed, autoUsed: run.autoUsed,
    segments: run.segments.map(({ memberInstanceIds, configurationIndex, supportInstanceIds, ...leg }) => ({
      ...leg,
      cards: memberInstanceIds.map(displayCard),
      areaItems: describeAreaItemConfiguration(input.areaConfigurations[configurationIndex].selectedAreaItemIds),
      supportCards: supportInstanceIds.map(displayCard),
    })),
  };
}

function freshUntilForCharts(master: TimedCacheSnapshot<unknown>, charts: TimedCacheSnapshot<unknown>[]) {
  return Math.min(
    master.loadedAt + TEAM_SEARCH_MASTER_CACHE_FRESH_TIME_MS,
    ...charts.map(chart => chart.loadedAt + TEAM_SEARCH_CHART_CACHE_FRESH_TIME_MS),
  );
}

async function preloadSearchData(request: TeamSearchWorkerPreloadRequest) {
  const messages = getWorkerMessages(request.messages);
  return withIntegrityRefreshRetry(async (forceRefresh) => {
    const songs = [
      ...(request.song ? [request.song] : []),
      ...(request.songs ?? []),
    ].map((song) => ({
      songId: Math.trunc(song.songId),
      difficulty: song.difficulty,
    }));
    const [masterSnapshot, chartSnapshots] = await Promise.all([
      getMasterData(messages, forceRefresh),
      Promise.all(songs.map((song) => getChartData(
        `/api/bandori/charts/${song.songId}/${song.difficulty}`,
        messages,
        forceRefresh,
      ))),
    ]);
    assertTeamSearchRequestReferences({
      cardIds: [],
      eventCardIds: [],
      areaItemIds: [],
      externalSkillIds: [],
      songIds: songs.map((song) => song.songId),
      cardsById: masterSnapshot.value.cardsById,
      areaItemsById: masterSnapshot.value.areaItemsById,
      skillsById: masterSnapshot.value.skillsById,
      songsById: masterSnapshot.value.songsById,
    });
    const invalidChartIndex = chartSnapshots.findIndex((snapshot) => !Array.isArray(snapshot.value.chart));
    if (invalidChartIndex >= 0) {
      const song = songs[invalidChartIndex];
      throw new TeamSearchDataIntegrityError([
        `chart ${song.songId}:${song.difficulty}`,
      ]);
    }
    return freshUntilForCharts(masterSnapshot, chartSnapshots);
  }, messages);
}

async function runSearchAttempt(
  request: TeamSearchWorkerSearchRequest,
  options: TeamSearchWorkerRunOptions = {},
  forceRefresh = false,
  deadline = Infinity,
): Promise<SearchCompletion> {
  const messages = getWorkerMessages(request.messages);
  const control = request.calculation.scoreControl;
  if (control && !supportsScoreControlLive(request.event.eventType, request.live.type)) {
    throw new MedleyFoundationInputError("INVALID_PARAMETER", "eventRule", "unsupported event or live type for score control");
  }
  const songId = Math.trunc(request.song.songId);
  const fullMedley = request.event.eventType === "medley" && !control;
  const medleySongs = fullMedley ? request.songs?.slice(0, 3) ?? [] : [];
  const chartRequests = medleySongs.length > 0
    ? medleySongs.map((song) => (
      getChartData(
        `/api/bandori/charts/${Math.trunc(song.songId)}/${song.difficulty}`,
        messages,
        forceRefresh,
      )
    ))
    : [
      getChartData(
        `/api/bandori/charts/${songId}/${request.song.difficulty}`,
        messages,
        forceRefresh,
      ),
    ];
  const [masterSnapshot, chartSnapshots] = await Promise.all([
    getMasterData(messages, forceRefresh),
    Promise.all(chartRequests),
  ]);
  const freshUntil = freshUntilForCharts(masterSnapshot, chartSnapshots);
  const {
    cardsById: cachedCards,
    charactersById,
    skillsById,
    areaItemsById,
    songsById,
  } = masterSnapshot.value;
  const server = request.profilePayload.bestdoriProfile.server;
  const cardsById = getCalculationCardsForProfileServer(
    cachedCards,
    server,
  );

  const song = songsById[String(songId)];
  if (!song) {
    throw new TeamSearchDataIntegrityError([`song ${songId}`]);
  }
  const chartSnapshot = chartSnapshots[0];
  if (!chartSnapshot || !Array.isArray(chartSnapshot.value.chart)) {
    throw new TeamSearchDataIntegrityError([
      `chart ${songId}:${request.song.difficulty}`,
    ]);
  }

  const excludedCardIds = new Set(request.cards.excludedCardIds);
  const temporaryCardIds = new Set(request.cards.temporaryCards.map((card) => card.cardId));
  const profileCards = getGameProfileCards(request.profilePayload)
    .filter((card) => !temporaryCardIds.has(card.cardId))
    .map((card) => {
      const effectiveCard = applyOwnedCardParameterPreferences(
        card,
        cardsById[String(card.cardId)],
        request.cards.ownedCardParameters,
      );
      return {
        ...effectiveCard,
        cardInstanceKey: `profile:${card.cardId}`,
        isExcluded: excludedCardIds.has(card.cardId) || (control !== undefined && card.isExcluded),
      };
    });
  const temporaryCards = request.cards.temporaryCards.map((card, index) => ({
    ...card,
    cardInstanceKey: card.cardInstanceKey ?? `temporary:${card.instanceId ?? `${index}:${card.cardId}`}`,
    isExcluded: false,
  }));
  const userCards = [...profileCards, ...temporaryCards];
  const userAreaItems = getGameProfileAreaItems(request.profilePayload).flatMap((item) => (
    item.areaItemId === null ? [] : {
      areaItemId: item.areaItemId,
      level: item.level,
    }
  ));
  const eventBonus = mergeEventBonus(request.event.baseBonus ?? null, request.event.bonusOverride);
  assertTeamSearchRequestReferences({
    cardIds: userCards.map((card) => card.cardId),
    eventCardIds: getEventBonusCardIds(eventBonus),
    areaItemIds: userAreaItems.map((item) => item.areaItemId),
    externalSkillIds: (request.live.otherPlayerSkills ?? []).map((skill) => skill.skillId),
    songIds: medleySongs.length > 0
      ? medleySongs.map((medleySong) => Math.trunc(medleySong.songId))
      : [songId],
    cardsById,
    areaItemsById,
    skillsById,
    songsById,
  });

  const profilePayload = replaceGameProfileCards(request.profilePayload, userCards.map((card) => ({
    cardId: card.cardId,
    level: card.level,
    masterRank: card.masterRank,
    skillLevel: card.skillLevel,
    episodeCount: card.episodeCount,
    isTrained: card.isTrained,
    hasTrainedArt: card.hasTrainedArt,
    isExcluded: card.isExcluded,
  })));
  const cardInstanceKeyById = new Map(userCards.map((card) => [card.cardId, card.cardInstanceKey]));
  const effectiveCards = getGameProfileCards(profilePayload).map((card) => ({
    ...card,
    cardInstanceKey: cardInstanceKeyById.get(card.cardId),
  }));

  if (fullMedley) {
    if (medleySongs.length !== 3) {
      throw new SearchFeedbackError(messages.selectMedleySongs);
    }
    const perfectRatePercentText = request.song.perfectRatePercentText;
    if (typeof perfectRatePercentText !== "string") {
      throw new Error("Medley search requires the original PERFECT percentage text");
    }
    const medleySongInputs = medleySongs.map((medleySong, index) => {
      const medleySongId = Math.trunc(medleySong.songId);
      const medleySongMaster = songsById[String(medleySongId)];
      const medleyChartSnapshot = chartSnapshots[index];
      if (!medleySongMaster) {
        throw new TeamSearchDataIntegrityError([`song ${medleySongId}`]);
      }
      if (!medleyChartSnapshot || !Array.isArray(medleyChartSnapshot.value.chart)) {
        throw new TeamSearchDataIntegrityError([
          `chart ${medleySongId}:${medleySong.difficulty}`,
        ]);
      }
      return {
        songIdText: String(medleySongId),
        difficulty: medleySong.difficulty,
        chart: medleyChartSnapshot.value.chart,
      };
    });
    const medleyInput = buildMedleySearchInput({
      schemaVersion: MEDLEY_SEARCH_SOURCE_SCHEMA_VERSION,
      profilePayload,
      cardsById: cachedCards,
      charactersById,
      skillsById,
      areaItemsById,
      songsById,
      eventBonus,
      perfectRatePercentText,
      songs: medleySongInputs,
    });
    const result = await runMedleySearch({
      request,
      input: medleyInput,
      effectiveCards,
      cardsById,
      options,
    });
    return { result, freshUntil };
  }

  const settings: SingleSettings = {
    eventType: request.event.eventType, eventFormula: request.event.formula,
    liveType: request.live.type, target: request.calculation.target,
    resultLimit: request.calculation.resultLimit, otherPlayerSkills: request.live.otherPlayerSkills,
    encoreSkillSource: request.live.encoreSkillSource, roomPower: request.live.roomPower,
    otherPlayersAveragePower: request.live.otherPlayersAveragePower, constraints: request.calculation.constraints,
    liveBoostCount: request.live.liveBoostCount, challengeCpCost: request.live.challengeCpCost,
  };
  const { input } = buildSingleSearchInput({
    scoreControl: Boolean(control),
    profilePayload, cardsById: cachedCards, charactersById, skillsById, areaItemsById, songsById, eventBonus,
    perfectRatePercentText: request.song.perfectRatePercentText ?? String(request.song.perfectRate * 100),
    song: { songIdText: String(songId), difficulty: request.song.difficulty, chart: chartSnapshot.value.chart }, settings,
  });
  const result = control
    ? await runScoreControl(input, control, request.event, request.live.type, parseBandoriServerParam(server), effectiveCards, cardsById, deadline)
    : await runSingleSearch(request, input, settings, effectiveCards, cardsById, options);
  return { result, freshUntil };
}

function runSearch(
  request: TeamSearchWorkerSearchRequest,
  options: TeamSearchWorkerRunOptions = {},
): Promise<SearchCompletion> {
  const messages = getWorkerMessages(request.messages);
  // Leave time to serialize the completed route and deliver it before the UI's wall-clock deadline.
  const controlBudget = Math.min(30_000, request.calculation.maxSearchDurationMs,
    (request.calculation.scoreControlDeadlineMs ?? Infinity) - Date.now());
  const deadline = performance.now() + controlBudget - 150;
  return withIntegrityRefreshRetry(
    (forceRefresh) => runSearchAttempt(request, options, forceRefresh, deadline),
    messages,
  );
}

self.onmessage = (event: MessageEvent<TeamSearchWorkerMessage>) => {
  const messages = getWorkerMessages(event.data.messages);
  if (event.data.type === "check-chart") {
    const { song, requestId, type } = event.data;
    void getChartData(`/api/bandori/charts/${song.songId}/${song.difficulty}`, messages)
      .then(({ value: { chart } }) => {
        normalizeBestdoriScoringChart(chart);
        self.postMessage({ requestId, type, ok: true, warning: getSkillChordWarning(chart) } satisfies TeamSearchWorkerResponse);
      })
      .catch(() => self.postMessage({ requestId, type, ok: false, error: messages.chartDataInvalid } satisfies TeamSearchWorkerResponse));
    return;
  }
  if (event.data.type === "preload") {
    void preloadSearchData(event.data)
      .then((freshUntil) => {
        self.postMessage({ requestId: event.data.requestId, type: "preload", ok: true, freshUntil } satisfies TeamSearchWorkerResponse);
      })
      .catch((error) => {
        self.postMessage({
          requestId: event.data.requestId,
          type: "preload",
          ok: false,
          error: error instanceof Error ? error.message : messages.preloadFailed,
        } satisfies TeamSearchWorkerResponse);
      });
    return;
  }

  void runSearch(event.data, {
    onPhaseChange: clock => self.postMessage({ requestId: event.data.requestId, type: "search-phase", ok: true, clock } satisfies TeamSearchWorkerResponse),
    onMedleyProgress: (progress) => {
        self.postMessage({
          requestId: event.data.requestId,
          type: "search-progress",
          ok: true,
          partial: true,
          result: null,
          progress,
        } satisfies TeamSearchWorkerResponse);
      },
  })
    .then((completion) => {
      self.postMessage({ requestId: event.data.requestId, type: "search", ok: true, ...completion } satisfies TeamSearchWorkerResponse);
    })
    .catch((error) => {
      self.postMessage({
        requestId: event.data.requestId,
        type: "search",
        ok: false,
        ...searchFailure(error, messages),
      } satisfies TeamSearchWorkerResponse);
    });
};

export {};
