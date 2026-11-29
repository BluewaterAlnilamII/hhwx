"use client";
import RetryButton from "@/components/RetryButton";
import NoticeDialog from "@/components/NoticeDialog";
import Switch from "@/components/Switch";
import { getSongDifficultyClassName } from "@/components/SongDifficultyStrip";

import { Link } from "@/i18n/navigation";
import dynamic from "next/dynamic";
import { type ReactNode, useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { useLocale, useMessages, useTranslations } from "next-intl";
import {
  CircleAlert,
  Calculator,
  CheckCircle2,
  ChevronDown,
  Clock3,
  FileJson,
  ListFilter,
  Music2,
  Users,
} from "lucide-react";
import LoadingIndicator, { LoadingSpinner } from "@/components/LoadingIndicator";
import BandoriAccountShell from "@/app/[locale]/bandori/BandoriAccountShell";
import BandoriCardTile from "@/components/bandori/BandoriCardTile";
import BandoriEventBonusPanel from "@/components/bandori/BandoriEventBonusPanel";
import BandoriHelpPopover from "@/components/bandori/BandoriHelpPopover";
import BandoriServerIcon from "@/components/bandori/BandoriServerIcon";
import BandoriEventSwitcher, { type BandoriEventSwitcherEvent } from "@/app/[locale]/bandori/BandoriEventSwitcher";
import { AccountErrorState, AccountLoadingState, AccountSignInState } from "@/app/[locale]/account/AccountShell";
import { getAccessToken, useLocalizedAccountProfile } from "@/app/[locale]/account/useAccountProfile";
import { useBandoriEventsAssetIndex } from "@/hooks/useBandoriPublicAssetIndex";
import { useBandoriCardsMaster } from "@/hooks/useBandoriCardsMaster";
import { useBandoriEventsMaster } from "@/hooks/useBandoriEventsMaster";
import { useBandoriMusicMaster } from "@/hooks/useBandoriMusicMaster";
import { getApiErrorMessage, parseApiSuccessData } from "@/lib/api-contracts";
import { groupedIntegerInputProps, parseIntegerMinimum, parseNonNegativeInteger } from "@/lib/grouped-integer-input";
import type { BandoriAssetRegion } from "@/lib/bandori-asset-proxy";
import {
  buildBandoriPublicAssetUrl,
  lookupBandoriEventBanner,
} from "@/lib/bandori-public-asset-index";
import {
  hasBandoriOfficialCnEventContent,
  resolveBandoriCnScheduleWindow,
  resolveBandoriEventAssetRegion,
} from "@/lib/bandori/events/region";
import type { BandoriEventSummary } from "@/lib/bandori/events/summary";
import type { BandoriMusicMasterRecord } from "@/lib/bandori-music-api-client";
import { isBandoriCardAttribute, type BandoriCardAttribute } from "@/lib/bandori/cards/filter";
import { type BandoriEventBonus } from "@/lib/bandori-team-calculator";
import {
  buildBandoriCharacterBonuses,
  toBandoriCharacterBonusMap,
} from "@/lib/bandori-character-bonuses";
import {
  normalizeBandoriSkillLabel,
  type BandoriSkillLabelMaster,
} from "@/lib/bandori-skill-label";
import type {
  BandoriTeamSearchDifficulty,
  BandoriTeamSearchEventType,
  BandoriTeamSearchResultCard,
  BandoriTeamSearchResponse,
  BandoriTeamSearchResult,
  BandoriTeamSearchSkillOrderActor,
  BandoriTeamSearchTarget,
} from "@/lib/bandori-team-search";
import {
  calculateMedleyEventPoint,
  type MedleyLiveBoostCount,
} from "@/lib/bandori/medley-foundation";
import {
  listLocalGameProfiles,
  readLocalGameProfilePayload,
  type LocalGameProfileSummary,
} from "@/lib/user-game-profile-local-store";
import {
  decodeCompressedGameProfilePayload,
  getGameProfileCards,
  getGameProfileCharacterMissionBonuses,
  getGameProfileCharacterPotentials,
  type CompressedGameProfilePayload,
  type UserGameProfileCardRecord,
  type UserGameProfilePayload,
} from "@/lib/user-game-profile-payload";
import { type BandoriCardPickerValue } from "@/components/bandori/card-picker/types";
import { type BandoriCardPickerDialogProps } from "@/components/bandori/card-picker/BandoriCardPickerDialog";
import { type AppLocale } from "@/i18n/routing";
import {
  pickBandoriCharacterDisplayName,
  resolveBandoriCardBandId,
  resolveBandoriCardSkillLabel,
} from "@/lib/bandori/cards/master";
import { createMaxGameProfileCard, pickGameProfileCardName } from "@/lib/bandori/cards/game-profile-card";
import { pickBestdoriLocalizedName } from "@/lib/bestdori-regional-names";
import {
  normalizeBandoriServer,
  type BandoriServer,
} from "@/lib/bandori-server";
import { formatLocalizedDate, formatLocalizedDateTime, formatLocalizedInteger } from "@/lib/localized-format";
import { getEventPointFormula } from "@/lib/bandori/team-builder/core/events";
import { MAX_AUTO_LIVES, scoreControlLiveType, supportsScoreControl, type ScoreControlResult } from "@/lib/bandori/team-builder/score-control";
import { useAutoAllowance } from "./useAutoAllowance";
import type { SkillChordWarning } from "@/lib/bandori/medley-foundation/chart";
import { getBandoriPowerDisplayValue, getBandoriTotalPowerDisplayValue } from "@/lib/bandori/power-display";
import { materializeBandoriCardsMasterForServerWithJpFallback } from "@/lib/bandori/cards/api-client";
import { useBandoriPreferredServer } from "@/store/useBandoriPreferencesStore";
import TeamBuilderCardPreferencesPanel from "./CardPreferencesPanel";
import { TeamResultCard, ResultFact, SupportBandDetails, formatPointBonus } from "./TeamResultCard";
import ScoreControlRoute from "./ScoreControlRoute";
import { type TemporaryCardEditorDialogProps } from "./TemporaryCardEditorDialog";
import {
  createDefaultCardPreferences,
  normalizeCardPreferences,
  normalizeOwnedCardParameterPreferences,
  readCardPreferences,
  writeCardPreferences,
  type OwnedCardParameterPreferences,
  type TeamBuilderCardPreferences,
  type TemporaryGameProfileCard,
} from "./card-preferences";
import type {
  BandoriMedleyFrontendCandidateDto,
  BandoriMedleyFrontendFinalDto,
  BandoriMedleyFrontendProgressDto,
  TeamSearchWorkerMessage,
  TeamSearchWorkerMessages,
  TeamSearchWorkerRequest,
  TeamSearchWorkerResponse,
} from "./team-search-worker";
import { searchInputMessageKey, searchOutcomeNotice } from "./team-search-feedback";

type StepId = "event" | "live" | "song" | "profile" | "calculate";
type LiveType = "free" | "multi" | "challenge" | "versus";
type LiveDisplayKind = "free" | "multi" | "challenge" | "medley" | "vs" | "team";
type EncoreSkillSource = NonNullable<TeamSearchWorkerRequest["live"]["encoreSkillSource"]>;
type LiveBoostCountOption = "0" | "1" | "2" | "3";
type ChallengeCpCostOption = "200" | "400" | "800" | "1600";
type ResultPlacementOption = "1" | "2" | "3" | "4" | "5";
type FestivalResultOption = "win" | "lose";
type ProfileChoice = { source: "cloud"; id: string } | { source: "local"; id: string };
type PreloadStatus = "idle" | "loading" | "ready" | "error";
type MedleySongIdTuple = [string, string, string];
type MedleyDifficultyTuple = [BandoriTeamSearchDifficulty, BandoriTeamSearchDifficulty, BandoriTeamSearchDifficulty];
type PreloadState = {
  master: PreloadStatus;
  chart: PreloadStatus;
  eventBonus: PreloadStatus;
  profile: PreloadStatus;
  message: string;
};
type MedleySongSource = "custom" | "event-cn" | "event-jp";
type MedleyCalculationMode = "maximize";
type TeamBuilderSearchResponse = BandoriTeamSearchResponse | BandoriMedleyFrontendFinalDto;
type TeamSearchWorkerProgressResponse = Extract<TeamSearchWorkerResponse, { type: "search-progress" }>;
type MedleyResultInputSnapshot = {
  medleySongIds: MedleySongIdTuple;
  medleyDifficulties: MedleyDifficultyTuple;
  maxSearchDurationSeconds: string;
};
function DynamicTemporaryCardDialogLoading({ message }: { message: string }) {
  return (
    <div className="fixed inset-0 z-1000 flex h-dvh items-center justify-center overflow-hidden overscroll-contain bg-[var(--theme-color-overlay-background)] p-3 sm:p-6" role="dialog" aria-modal="true">
      <LoadingIndicator compact label={message} className="rounded-2xl bg-[var(--theme-color-panel-background)] px-4 py-3 shadow-2xl" />
    </div>
  );
}

function TemporaryCardPickerLoading() {
  const t = useTranslations("bandori.teamBuilder.dynamicLoading");
  return <DynamicTemporaryCardDialogLoading message={t("cardPicker")} />;
}

function TemporaryCardEditorLoading() {
  const t = useTranslations("bandori.teamBuilder.dynamicLoading");
  return <DynamicTemporaryCardDialogLoading message={t("cardEditor")} />;
}

const DynamicBandoriCardPickerDialog = dynamic<BandoriCardPickerDialogProps>(
  () => import("@/components/bandori/card-picker/BandoriCardPickerDialog"),
  {
    ssr: false,
    loading: TemporaryCardPickerLoading,
  },
);

const DynamicTemporaryCardEditorDialog = dynamic<TemporaryCardEditorDialogProps>(
  () => import("./TemporaryCardEditorDialog"),
  {
    ssr: false,
    loading: TemporaryCardEditorLoading,
  },
);

type CloudGameProfileSummary = {
  id: string;
  kind: "auto" | "manual";
  name: string;
  server: number;
  sourceGameUid: string | null;
  localProfileId: string | null;
  isEditable: boolean;
  cardCount: number;
  syncedAt: string | null;
  updatedAt: string;
};

type SongMaster = BandoriMusicMasterRecord;

type CharacterMaster = {
  nickname?: string[] | string;
  firstName?: string[] | string;
  characterName?: string[] | string;
  bandId?: number | null;
  colorCode?: string | null;
};

type SkillMaster = BandoriSkillLabelMaster;

type GameProfilePayloadResponse = {
  compressed: CompressedGameProfilePayload;
};

type CardMetadata = {
  [key: string]: unknown;
  characterId?: number;
  rarity?: number;
  attribute?: string;
  skillId?: number;
  levelLimit?: number;
  resourceSetName?: string;
  prefix?: Array<string | null>;
  releasedAt?: Array<string | number | null>;
  displayName?: string | null;
  hasTrainedArt?: boolean;
  stat?: {
    training?: {
      levelLimit?: number;
    };
  };
};

type TeamBuilderData = {
  cloudProfiles: CloudGameProfileSummary[];
  localProfiles: LocalGameProfileSummary[];
  events: BandoriEventSummary[];
  songs: Record<string, SongMaster | undefined>;
  characters: Record<string, CharacterMaster | undefined>;
  skills: Record<string, SkillMaster | undefined>;
};
const EMPTY_CARD_METADATA: Record<string, CardMetadata | undefined> = {};

type OtherPlayerDraft = {
  conditionSatisfied: boolean;
  skillId: string;
  skillLevel: string;
};

type LivePreferenceState = {
  allowApproachBoost?: boolean;
  allowAutoFinishBoost?: boolean;
  controlPlacement?: "4" | "5";
  liveType?: LiveType;
  songId?: string;
  difficulty?: BandoriTeamSearchDifficulty;
  medleySongIds?: MedleySongIdTuple;
  medleyDifficulties?: MedleyDifficultyTuple;
  perfectRate?: string;
  minLeaderScoreUpPercent?: string;
  minTotalPower?: string;
  otherPlayersAveragePower?: string;
  encoreSkillSource?: EncoreSkillSource;
  otherPlayers?: OtherPlayerDraft[];
};

const STEPS: Array<{ id: StepId; icon: React.ComponentType<{ className?: string }> }> = [
  { id: "event", icon: Clock3 },
  { id: "live", icon: Users },
  { id: "song", icon: Music2 },
  { id: "profile", icon: FileJson },
  { id: "calculate", icon: Calculator },
];

const SUPPORTED_EVENT_TYPES = new Set(["story", "challenge", "versus", "live_try", "mission_live", "festival", "medley"]);
const DEFAULT_SONG_ID = "306";
const DEFAULT_DIFFICULTY: BandoriTeamSearchDifficulty = "expert";
const MEDLEY_SLOT_COUNT = 3;
const DEFAULT_MEDLEY_SONG_IDS: MedleySongIdTuple = [DEFAULT_SONG_ID, DEFAULT_SONG_ID, DEFAULT_SONG_ID];
const DEFAULT_MEDLEY_DIFFICULTIES: MedleyDifficultyTuple = [
  DEFAULT_DIFFICULTY,
  DEFAULT_DIFFICULTY,
  DEFAULT_DIFFICULTY,
];
const DEFAULT_SEARCH_DURATION_SECONDS = "30";
const DEFAULT_MEDLEY_SEARCH_DURATION_SECONDS = "300";
const MIN_SEARCH_DURATION_SECONDS = 1;
const MAX_SEARCH_DURATION_SECONDS = 3_600;
const DEFAULT_PERFECT_RATE = "100";
const NO_EVENT_BANNER_URL = "/res/530.png";
const TEAMBUILDER_LIVE_PREFERENCES_STORAGE_KEY = "hhwx-bandori-teambuilder-live-preferences:v1";
const TEAMBUILDER_PROFILE_PREFERENCE_STORAGE_KEY = "hhwx-bandori-teambuilder-selected-profile:v1";
const DIFFICULTIES: BandoriTeamSearchDifficulty[] = ["easy", "normal", "hard", "expert", "special"];
const DIFFICULTY_KEYS: Record<BandoriTeamSearchDifficulty, string> = {
  easy: "0",
  normal: "1",
  hard: "2",
  expert: "3",
  special: "4",
};
const DIFFICULTY_LABELS: Record<BandoriTeamSearchDifficulty, string> = {
  easy: "Easy",
  normal: "Normal",
  hard: "Hard",
  expert: "Expert",
  special: "Special",
};
const LIVE_BOOST_OPTIONS: LiveBoostCountOption[] = ["0", "1", "2", "3"];
const CHALLENGE_CP_OPTIONS: ChallengeCpCostOption[] = ["200", "400", "800", "1600"];
const RESULT_PLACEMENT_OPTIONS: ResultPlacementOption[] = ["1", "2", "3", "4", "5"];
const FESTIVAL_RESULT_OPTIONS: FestivalResultOption[] = ["win", "lose"];
const LIVE_DISPLAY_LABELS: Record<LiveDisplayKind, string> = {
  free: "Free Live",
  multi: "Multi Live",
  challenge: "Challenge Live",
  medley: "Medley Live",
  vs: "VS Live",
  team: "Team Live",
};

const LIVE_BOOST_LABELS: Record<LiveBoostCountOption, string> = {
  "0": "0",
  "1": "1",
  "2": "2",
  "3": "3",
};
const MEDLEY_LIVE_BOOST_LABELS: Record<LiveBoostCountOption, string> = {
  "0": "0",
  "1": "3",
  "2": "6",
  "3": "9",
};
const CHALLENGE_CP_LABELS: Record<ChallengeCpCostOption, string> = {
  "200": "200",
  "400": "400",
  "800": "800",
  "1600": "1600",
};
const RESULT_PLACEMENT_LABELS: Record<ResultPlacementOption, string> = {
  "1": "#1",
  "2": "#2",
  "3": "#3",
  "4": "#4",
  "5": "#5",
};
const ENCORE_SKILL_SOURCE_OPTIONS: EncoreSkillSource[] = ["self", "other1", "other2", "other3", "other4"];
const OTHER_PLAYER_SKILL_LEVEL_OPTIONS = ["1", "2", "3", "4", "5"];
const DEFAULT_OTHER_PLAYERS: OtherPlayerDraft[] = [
  { skillId: "69", skillLevel: "5", conditionSatisfied: true },
  { skillId: "69", skillLevel: "1", conditionSatisfied: true },
  { skillId: "66", skillLevel: "5", conditionSatisfied: true },
  { skillId: "66", skillLevel: "1", conditionSatisfied: true },
];
const AREA_ITEM_PARAMETER_LABELS: Record<"performance" | "technique" | "visual", string> = {
  performance: "Performance",
  technique: "Technique",
  visual: "Visual",
};
type RequestJsonMessages = {
  notSignedIn: string;
  requestFailed: (status: number) => string;
  invalidResponse: string;
};

const DEFAULT_REQUEST_JSON_MESSAGES: RequestJsonMessages = {
  notSignedIn: "Please log in first",
  requestFailed: (status) => `Request failed (HTTP ${status})`,
  invalidResponse: "API response format is invalid",
};

const DEFAULT_TEAM_SEARCH_WORKER_MESSAGES: TeamSearchWorkerMessages = {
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

const TEAM_SEARCH_WORKER_MESSAGE_KEYS = Object.keys(DEFAULT_TEAM_SEARCH_WORKER_MESSAGES) as Array<keyof TeamSearchWorkerMessages>;

type BandoriMessageTree = {
  bandori?: {
    teamBuilder?: {
      worker?: Partial<Record<keyof TeamSearchWorkerMessages, unknown>>;
    };
  };
};

function getTeamSearchWorkerMessages(messages: unknown): TeamSearchWorkerMessages {
  const workerMessages = (messages as BandoriMessageTree).bandori?.teamBuilder?.worker;
  const resolved = { ...DEFAULT_TEAM_SEARCH_WORKER_MESSAGES };
  if (!workerMessages) {
    return resolved;
  }
  for (const key of TEAM_SEARCH_WORKER_MESSAGE_KEYS) {
    const value = workerMessages[key];
    if (typeof value === "string") {
      resolved[key] = value;
    }
  }
  return resolved;
}

async function requestJson<T>(
  path: string,
  init?: RequestInit,
  withAuth = false,
  messages: RequestJsonMessages = DEFAULT_REQUEST_JSON_MESSAGES,
): Promise<T> {
  const headers = new Headers(init?.headers);
  headers.set("Content-Type", "application/json");

  if (withAuth) {
    const accessToken = await getAccessToken();
    if (!accessToken) {
      throw new Error(messages.notSignedIn);
    }
    headers.set("Authorization", `Bearer ${accessToken}`);
  }

  const response = await fetch(path, {
    ...init,
    cache: withAuth ? "no-store" : init?.cache,
    headers,
  });
  const payload = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(getApiErrorMessage(payload) || messages.requestFailed(response.status));
  }

  const data = parseApiSuccessData<T>(payload);
  if (data === null) {
    throw new Error(messages.invalidResponse);
  }

  return data;
}

function pickLocalizedName(
  value: readonly (string | null | undefined)[] | string | undefined,
  preferredServer: BandoriServer,
  fallback = "",
  contextServer?: BandoriServer,
): string {
  if (typeof value === "string") {
    return value.trim() || fallback;
  }
  if (!Array.isArray(value)) {
    return fallback;
  }
  return pickBestdoriLocalizedName(value, preferredServer, contextServer) ?? fallback;
}

function formatDate(value: number | null, locale: AppLocale, fallback: string): string {
  if (!value) {
    return fallback;
  }
  return formatLocalizedDateTime(value, locale, fallback);
}

function formatProfileSyncDate(value: string | null | undefined, locale: AppLocale, fallback: string): string {
  if (!value) {
    return fallback;
  }
  return formatLocalizedDate(value, locale, fallback);
}

function getEventStartAt(event: BandoriEventSummary): number | null {
  return resolveBandoriCnScheduleWindow(event).startAt;
}

function getEventEndAt(event: BandoriEventSummary): number | null {
  return resolveBandoriCnScheduleWindow(event).endAt;
}

function pickEventDisplayName(event: BandoriEventSummary, locale: AppLocale): string {
  return locale === "en"
    ? event.name.jp || event.name.cn || `Event ${event.eventId}`
    : event.name.cn ?? event.name.jp ?? `Event ${event.eventId}`;
}

function getEventStatus(event: BandoriEventSummary, now: number): "ongoing" | "upcoming" | "ended" | "unknown" {
  const startAt = getEventStartAt(event);
  const endAt = getEventEndAt(event);
  if (!startAt || !endAt) {
    return "unknown";
  }
  if (startAt <= now && now < endAt) {
    return "ongoing";
  }
  if (startAt > now) {
    return "upcoming";
  }
  return "ended";
}

function getEventStatusLabel(status: ReturnType<typeof getEventStatus>, labels: Record<ReturnType<typeof getEventStatus>, string>): string {
  if (status === "ongoing") {
    return labels.ongoing;
  }
  if (status === "upcoming") {
    return labels.upcoming;
  }
  if (status === "ended") {
    return labels.ended;
  }
  return labels.unknown;
}

function findRecommendedEvent(events: BandoriEventSummary[], now: number): BandoriEventSummary | null {
  const withStart = events
    .map((event) => ({ event, startAt: getEventStartAt(event), endAt: getEventEndAt(event) }))
    .filter((item): item is { event: BandoriEventSummary; startAt: number; endAt: number | null } => item.startAt !== null);
  const ongoing = withStart
    .filter((item) => item.endAt !== null && item.startAt <= now && now < item.endAt)
    .sort((left, right) => (left.endAt ?? 0) - (right.endAt ?? 0))[0]?.event;
  if (ongoing) {
    return ongoing;
  }

  const upcoming = withStart
    .filter((item) => item.startAt > now)
    .sort((left, right) => left.startAt - right.startAt)[0]?.event;
  if (upcoming) {
    return upcoming;
  }

  return withStart.sort((left, right) => right.startAt - left.startAt)[0]?.event ?? null;
}

function formatNumber(value: number | null | undefined, locale: AppLocale = "zh-CN"): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return "-";
  }
  return formatLocalizedInteger(value, locale);
}

function formatDurationLabel(totalSeconds: number): string {
  const seconds = Math.max(0, Math.floor(totalSeconds));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

function formatAreaItemAttribute(attribute: BandoriCardAttribute | null): string {
  return attribute ? attribute.toUpperCase() : "-";
}

function formatAreaItemParameter(
  parameter: "performance" | "technique" | "visual" | null,
  labels: Record<"performance" | "technique" | "visual", string> = AREA_ITEM_PARAMETER_LABELS,
): string {
  return parameter ? labels[parameter] : "-";
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function toFiniteNumber(value: unknown): number | null {
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : null;
}

function toInteger(value: unknown): number | null {
  const numeric = toFiniteNumber(value);
  return numeric === null ? null : Math.trunc(numeric);
}

function normalizeSkillLabel(
  skill: SkillMaster | undefined,
  skillLevel: string | number,
  preferredServer: BandoriServer,
  unknownSkillLabel: string,
): string {
  return normalizeBandoriSkillLabel(
    skill,
    skillLevel,
    1,
    preferredServer,
    undefined,
    unknownSkillLabel,
  );
}

function buildSkillOptions(
  skills: Record<string, SkillMaster | undefined>,
  skillLevel: string | number,
  preferredServer: BandoriServer,
  unknownSkillLabel: string,
): Array<{ value: string; label: string }> {
  return Object.entries(skills)
    .flatMap(([skillId, skill]) => {
      const id = Number(skillId);
      if (!Number.isFinite(id) || id <= 0 || !skill) {
        return [];
      }
      return [{
        value: skillId,
        label: normalizeSkillLabel(skill, skillLevel, preferredServer, unknownSkillLabel),
      }];
    })
    .sort((left, right) => Number(left.value) - Number(right.value));
}

function getEventBonusMemberCardIds(eventBonus: BandoriEventBonus | null): number[] {
  return (eventBonus?.members ?? []).flatMap((item) => {
    if (!isRecord(item)) {
      return [];
    }
    const cardId = toInteger(item.situationId ?? item.id);
    return cardId === null ? [] : [cardId];
  });
}

function selectMissingTemporaryCards(
  preferences: TeamBuilderCardPreferences,
  candidateTemporaryCards: TemporaryGameProfileCard[],
): { cardsToAdd: TemporaryGameProfileCard[]; skippedDuplicateCount: number } {
  const existingCardIds = new Set(preferences.temporaryCards.map((card) => card.cardId));
  const cardsToAdd: TemporaryGameProfileCard[] = [];
  let skippedDuplicateCount = 0;

  candidateTemporaryCards.forEach((card) => {
    if (existingCardIds.has(card.cardId)) {
      skippedDuplicateCount += 1;
      return;
    }
    existingCardIds.add(card.cardId);
    cardsToAdd.push(card);
  });

  return { cardsToAdd, skippedDuplicateCount };
}

function pickCardDisplayName(
  cardId: number,
  metadata: CardMetadata | undefined,
  preferredServer: BandoriServer,
  locale: AppLocale,
  contextServer?: BandoriServer,
): string {
  return pickGameProfileCardName(
    cardId,
    metadata,
    preferredServer,
    locale,
    contextServer,
  );
}

function getDisplayedEventPointOption(
  result: BandoriTeamSearchResult,
  selections: {
    liveBoostCount: LiveBoostCountOption;
    challengeCpCost: ChallengeCpCostOption;
    placement: ResultPlacementOption;
    festivalResult: FestivalResultOption;
  },
) {
  const options = result.eventPointOptions.options;
  if (options.length === 0) {
    return null;
  }

  const liveBoostCount = Number(selections.liveBoostCount);
  const challengeCpCost = Number(selections.challengeCpCost);
  const placement = Number(selections.placement);
  const matchedOption = options.find((option) => {
    if (result.eventPointOptions.mode === "challengeCp") {
      return option.challengeCpCost === challengeCpCost;
    }
    if (result.eventPointOptions.mode === "versus") {
      return option.liveBoostCount === liveBoostCount && option.placement === placement;
    }
    if (result.eventPointOptions.mode === "festival") {
      return option.liveBoostCount === liveBoostCount
        && option.placement === placement
        && option.festivalResult === selections.festivalResult;
    }
    if (result.eventPointOptions.mode === "liveBoost") {
      return option.liveBoostCount === liveBoostCount;
    }
    return false;
  });
  return matchedOption ?? options.find((option) => option.key === result.eventPointOptions.defaultKey) ?? options[0] ?? null;
}

function eventTypeFromValue(value: string | undefined): BandoriTeamSearchEventType {
  if (value && SUPPORTED_EVENT_TYPES.has(value)) {
    return value as BandoriTeamSearchEventType;
  }
  return "none";
}

function allowedLiveTypes(eventType: BandoriTeamSearchEventType): LiveType[] {
  if (eventType === "challenge") {
    return ["free", "multi", "challenge"];
  }
  if (eventType === "versus" || eventType === "festival") {
    return ["versus"];
  }
  if (eventType === "medley") {
    return ["free"];
  }
  return ["free", "multi"];
}

function isLiveType(value: unknown): value is LiveType {
  return value === "free" || value === "multi" || value === "challenge" || value === "versus";
}

function resolveLiveType(preferred: LiveType, eventType: BandoriTeamSearchEventType): LiveType {
  const available = allowedLiveTypes(eventType);
  return available.includes(preferred) ? preferred : available.includes("multi") ? "multi" : available[0];
}

function resolveDifficulty(
  preferred: BandoriTeamSearchDifficulty,
  available: readonly BandoriTeamSearchDifficulty[],
): BandoriTeamSearchDifficulty {
  return available.includes(preferred) ? preferred : available[available.length - 1] ?? preferred;
}

function isEncoreSkillSource(value: unknown): value is EncoreSkillSource {
  return typeof value === "string" && (ENCORE_SKILL_SOURCE_OPTIONS as string[]).includes(value);
}

function getLiveDisplayKind(
  liveType: LiveType,
  eventType: BandoriTeamSearchEventType,
): LiveDisplayKind {
  if (eventType === "medley") {
    return "medley";
  }
  if (liveType !== "versus") {
    return liveType;
  }
  if (eventType === "festival") {
    return "team";
  }
  return "vs";
}

function getLiveLabel(
  liveType: LiveType,
  eventType: BandoriTeamSearchEventType,
  labels: Record<LiveDisplayKind, string> = LIVE_DISPLAY_LABELS,
): string {
  return labels[getLiveDisplayKind(liveType, eventType)];
}

function shouldUseCoopLiveSettings(eventType: BandoriTeamSearchEventType, liveType: LiveType): boolean {
  return liveType === "multi" && eventType !== "versus" && eventType !== "festival";
}

function getSongDifficulty(song: SongMaster | null | undefined, difficulty: BandoriTeamSearchDifficulty) {
  return song?.difficulty?.[DIFFICULTY_KEYS[difficulty]];
}

function getEventSongIds(event: BandoriEventSummary | null | undefined): number[] {
  if (!event) {
    return [];
  }

  return Array.from(new Set([
    ...event.musicIds.cn,
    ...event.musicIds.jp,
  ])).filter((songId) => Number.isFinite(songId) && songId > 0);
}

function getMedleyEventSongIdsForSource(event: BandoriEventSummary | null | undefined, source: "CN" | "JP"): number[] {
  if (!event) {
    return [];
  }
  const sourceSongIds = source === "CN" ? event.musicIds.cn : event.musicIds.jp;
  return sourceSongIds.filter((songId) => Number.isFinite(songId) && songId > 0).slice(0, MEDLEY_SLOT_COUNT);
}

function canShowEventSongPicker(eventType: BandoriTeamSearchEventType, liveType: LiveType): boolean {
  if (eventType === "challenge") {
    return liveType === "challenge";
  }
  return eventType === "versus" || eventType === "medley";
}

function isScoreLinkedEventPointTarget(eventType: BandoriTeamSearchEventType, liveType: LiveType): boolean {
  return eventType === "versus"
    || eventType === "festival"
    || (eventType === "challenge" && liveType === "challenge");
}

function normalizeOtherPlayersPreference(value: unknown): OtherPlayerDraft[] | undefined {
  if (!Array.isArray(value) || value.length !== 4) {
    return undefined;
  }

  const players = value.map((player): OtherPlayerDraft | null => {
    if (typeof player !== "object" || player === null) {
      return null;
    }
    const candidate = player as Partial<OtherPlayerDraft>;
    const skillId = typeof candidate.skillId === "string" && /^\d+$/.test(candidate.skillId) ? candidate.skillId : null;
    const skillLevel = typeof candidate.skillLevel === "string" && OTHER_PLAYER_SKILL_LEVEL_OPTIONS.includes(candidate.skillLevel)
      ? candidate.skillLevel
      : null;
    return skillId && skillLevel ? { skillId, skillLevel, conditionSatisfied: candidate.conditionSatisfied !== false } : null;
  });
  return players.every((player): player is OtherPlayerDraft => player !== null)
    ? players
    : undefined;
}

function isSongPreferenceId(value: unknown): value is string {
  return typeof value === "string" && /^\d+$/.test(value) && Number(value) > 0;
}

function isTeamSearchDifficulty(value: unknown): value is BandoriTeamSearchDifficulty {
  return typeof value === "string" && DIFFICULTIES.includes(value as BandoriTeamSearchDifficulty);
}

function normalizeMedleySongIdsPreference(value: unknown): MedleySongIdTuple | undefined {
  if (!Array.isArray(value) || value.length !== MEDLEY_SLOT_COUNT || !value.every(isSongPreferenceId)) {
    return undefined;
  }

  return [value[0], value[1], value[2]];
}

function normalizeMedleyDifficultiesPreference(value: unknown): MedleyDifficultyTuple | undefined {
  if (!Array.isArray(value) || value.length !== MEDLEY_SLOT_COUNT || !value.every(isTeamSearchDifficulty)) {
    return undefined;
  }

  return [value[0], value[1], value[2]];
}

function readLivePreferences(): LivePreferenceState {
  if (typeof window === "undefined") {
    return {};
  }

  try {
    const rawValue = window.localStorage.getItem(TEAMBUILDER_LIVE_PREFERENCES_STORAGE_KEY);
    if (!rawValue) {
      return {};
    }
    const value = JSON.parse(rawValue) as Partial<LivePreferenceState>;
    return {
      allowApproachBoost: typeof value.allowApproachBoost === "boolean" ? value.allowApproachBoost : undefined,
      allowAutoFinishBoost: typeof value.allowAutoFinishBoost === "boolean" ? value.allowAutoFinishBoost : undefined,
      controlPlacement: value.controlPlacement === "4" || value.controlPlacement === "5" ? value.controlPlacement : undefined,
      liveType: isLiveType(value.liveType) ? value.liveType : undefined,
      songId: isSongPreferenceId(value.songId) ? value.songId : undefined,
      difficulty: isTeamSearchDifficulty(value.difficulty) ? value.difficulty : undefined,
      medleySongIds: normalizeMedleySongIdsPreference(value.medleySongIds),
      medleyDifficulties: normalizeMedleyDifficultiesPreference(value.medleyDifficulties),
      perfectRate: typeof value.perfectRate === "string" ? value.perfectRate : undefined,
      minLeaderScoreUpPercent: typeof value.minLeaderScoreUpPercent === "string" ? value.minLeaderScoreUpPercent : undefined,
      minTotalPower: typeof value.minTotalPower === "string" ? value.minTotalPower : undefined,
      otherPlayersAveragePower: typeof value.otherPlayersAveragePower === "string" ? value.otherPlayersAveragePower : undefined,
      encoreSkillSource: isEncoreSkillSource(value.encoreSkillSource) ? value.encoreSkillSource : undefined,
      otherPlayers: normalizeOtherPlayersPreference(value.otherPlayers),
    };
  } catch {
    return {};
  }
}

function writeLivePreferences(patch: LivePreferenceState): void {
  if (typeof window === "undefined") {
    return;
  }

  const current = readLivePreferences();
  try {
    window.localStorage.setItem(TEAMBUILDER_LIVE_PREFERENCES_STORAGE_KEY, JSON.stringify({
      ...current,
      ...patch,
    }));
  } catch {
    // Optional persistence must not interrupt the current live configuration.
  }
}

function readProfilePreference(userId: string): ProfileChoice | null {
  if (typeof window === "undefined" || !userId) return null;
  try {
    const value: unknown = JSON.parse(window.localStorage.getItem(`${TEAMBUILDER_PROFILE_PREFERENCE_STORAGE_KEY}:${userId}`) ?? "null");
    if (!value || typeof value !== "object" || Array.isArray(value)) return null;
    const record = value as Partial<ProfileChoice>;
    return (record.source === "cloud" || record.source === "local") && typeof record.id === "string" && record.id.trim()
      ? { source: record.source, id: record.id.trim() }
      : null;
  } catch {
    return null;
  }
}

function writeProfilePreference(userId: string, choice: ProfileChoice): void {
  if (typeof window === "undefined" || !userId) return;
  try {
    window.localStorage.setItem(`${TEAMBUILDER_PROFILE_PREFERENCE_STORAGE_KEY}:${userId}`, JSON.stringify(choice));
  } catch {
    // Optional persistence must not interrupt profile selection.
  }
}

function resolveProfileChoice(
  current: ProfileChoice | null,
  saved: ProfileChoice | null,
  cloudProfiles: readonly { id: string }[],
  localProfiles: readonly { id: string }[],
): ProfileChoice | null {
  for (const choice of [current, saved]) {
    if (choice && (choice.source === "cloud" ? cloudProfiles : localProfiles).some((profile) => profile.id === choice.id)) {
      return choice;
    }
  }
  if (cloudProfiles[0]) return { source: "cloud", id: cloudProfiles[0].id };
  if (localProfiles[0]) return { source: "local", id: localProfiles[0].id };
  return null;
}

function shouldShowParameterBonus(eventType: BandoriTeamSearchEventType): boolean {
  return eventType === "challenge" || eventType === "versus" || eventType === "festival" || eventType === "medley";
}

function createTeamSearchWorker(): Worker {
  return new Worker(new URL("./team-search-worker.ts", import.meta.url), { type: "module" });
}

type DisplayCardLike = Pick<BandoriTeamSearchResultCard, "cardId" | "cardInstanceKey" | "skillId" | "rarity" | "attribute" | "bandId" | "level" | "masterRank" | "skillLevel" | "isTrained" | "totalPower">;

function getDisplayCardKey(card: Pick<BandoriTeamSearchResultCard, "cardId" | "cardInstanceKey">): string {
  return card.cardInstanceKey ?? `profile:${card.cardId}`;
}

function orderResultCardsWithLeaderCenter(
  cards: BandoriTeamSearchResultCard[],
  leaderCardId: number,
  leaderCardInstanceKey?: string,
): BandoriTeamSearchResultCard[] {
  if (cards.length !== 5) {
    return cards;
  }

  const leaderKey = leaderCardInstanceKey ?? `profile:${leaderCardId}`;
  const leader = cards.find((card) => getDisplayCardKey(card) === leaderKey)
    ?? cards.find((card) => card.cardId === leaderCardId);
  if (!leader) {
    return cards;
  }

  const leaderDisplayKey = getDisplayCardKey(leader);
  const others = cards.filter((card) => getDisplayCardKey(card) !== leaderDisplayKey);
  return [others[0], others[1], leader, others[2], others[3]].filter(Boolean) as BandoriTeamSearchResultCard[];
}

function isMedleySearchResult(result: BandoriTeamSearchResult | BandoriMedleyFrontendCandidateDto): result is BandoriMedleyFrontendCandidateDto {
  return "songResults" in result;
}

function isMedleySearchResponse(result: TeamBuilderSearchResponse): result is BandoriMedleyFrontendFinalDto {
  return "kind" in result && result.kind === "medley";
}

type TeamBuilderTranslator = (key: string, values?: Record<string, string | number>) => string;

function parseSearchDurationSeconds(value: string): number | null {
  const token = value.trim();
  if (!/^[0-9]+$/.test(token)) {
    return null;
  }
  const seconds = Number(token);
  return Number.isSafeInteger(seconds)
    && seconds >= MIN_SEARCH_DURATION_SECONDS
    && seconds <= MAX_SEARCH_DURATION_SECONDS
    ? seconds
    : null;
}

function formatSearchElapsedMs(elapsedMs: number | null | undefined): string | null {
  if (elapsedMs === null || elapsedMs === undefined || !Number.isFinite(elapsedMs)) {
    return null;
  }
  return elapsedMs >= 1000
    ? `${(elapsedMs / 1000).toFixed(1)}s`
    : `${Math.max(0, Math.round(elapsedMs))}ms`;
}

function buildSearchCompletionSummary(
  result: TeamBuilderSearchResponse,
  proofT: TeamBuilderTranslator,
): string {
  const medleyResult = isMedleySearchResponse(result) ? result : null;
  const count = isMedleySearchResponse(result) ? result.candidates.length : result.results.length;
  const notice = searchOutcomeNotice(result.status, result.incompleteReason, count, proofT);
  if (notice) return notice;
  const elapsed = formatSearchElapsedMs(result.stats.elapsedMs) ?? "0ms";
  const parts = [proofT("completedElapsed", { elapsed })];
  if (medleyResult) {
    const timeToBestScoreMs = medleyResult.stats.timeToBestScoreMs;
    const timeToBestLabel = formatSearchElapsedMs(timeToBestScoreMs);
    if (timeToBestLabel && timeToBestScoreMs !== null) {
      parts.push(proofT("timeToBest", { elapsed: timeToBestLabel }));
      const proofElapsedLabel = formatSearchElapsedMs(medleyResult.stats.elapsedMs - timeToBestScoreMs);
      if (proofElapsedLabel) {
        parts.push(proofT("proofElapsed", { elapsed: proofElapsedLabel }));
      }
    }
  }
  if (medleyResult?.maximumScoreCandidate) {
    parts.push(proofT("hasMaxScoreCandidate"));
  }
  return parts.join("\n");
}

function buildSearchProgressSummary(progress: BandoriMedleyFrontendProgressDto, proofT: TeamBuilderTranslator): string {
  const parts = [proofT("running")];
  const timeToBestLabel = formatSearchElapsedMs(progress.timeToBestScoreMs);
  if (timeToBestLabel) {
    parts.push(proofT("timeToBest", { elapsed: timeToBestLabel }));
  }
  parts.push(proofT("stillProving"));
  return parts.join("\n");
}

function getSearchProofStatusLabel(result: TeamBuilderSearchResponse, proofT: TeamBuilderTranslator): string | null {
  if (!isMedleySearchResponse(result) || result.status === "exact") {
    return null;
  }
  return proofT("notExact");
}

function getSkillOrderActorLabel(actor: BandoriTeamSearchSkillOrderActor, actorT: TeamBuilderTranslator): string {
  if (actor === "self") {
    return actorT("self");
  }
  return actorT("other", { index: actor.replace("other", "") });
}

function buildSkillOrderDisplay(
  skillOrderCardIds: number[],
  displayedCards: BandoriTeamSearchResultCard[],
  actorT: TeamBuilderTranslator,
  skillOrderActors?: BandoriTeamSearchSkillOrderActor[],
  skillOrderCardInstanceKeys?: string[],
  separator = " -> ",
): string {
  if (skillOrderActors && skillOrderActors.length > 0) {
    return skillOrderActors.map((actor) => getSkillOrderActorLabel(actor, actorT)).join(separator);
  }
  if (skillOrderCardInstanceKeys && skillOrderCardInstanceKeys.length > 0) {
    const positionByCardKey = new Map(displayedCards.map((card, index) => [getDisplayCardKey(card), index + 1]));
    return skillOrderCardInstanceKeys.map((cardKey) => positionByCardKey.get(cardKey) ?? "?").join(separator);
  }
  const positionByCardId = new Map(displayedCards.map((card, index) => [card.cardId, index + 1]));
  return skillOrderCardIds.map((cardId) => positionByCardId.get(cardId) ?? "?").join(separator);
}

function StepButton({
  step,
  active,
  onClick,
}: {
  step: (typeof STEPS)[number];
  active: boolean;
  onClick: () => void;
}) {
  const t = useTranslations("bandori.teamBuilder.steps");
  const Icon = step.icon;
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex min-w-max items-center gap-2 border-b-2 px-3 py-3 text-sm font-semibold transition ${
        active
          ? "border-[var(--theme-color-selection-subtle-ring)] text-[var(--theme-color-selection-subtle-foreground)]"
          : "border-transparent text-[var(--theme-color-text-muted)] hover:border-[var(--theme-color-border-subtle)] hover:text-[var(--theme-color-text-default)]"
      }`}
    >
      <Icon className="h-4 w-4" />
      {t(step.id)}
    </button>
  );
}

function Segment<T extends string>({
  value,
  options,
  onChange,
  labels,
  notice,
}: {
  value: T;
  options: T[];
  onChange: (value: T) => void;
  labels?: Partial<Record<T, string>>;
  notice?: { option: T; message: string };
}) {
  return (
    <div className="inline-flex max-w-full gap-1 rounded-full border border-[var(--theme-color-border-subtle)] bg-[var(--theme-color-panel-background)] p-1">
      {options.map((option) => {
        const opensNotice = notice?.option === option;
        const button = (
          <button
            type="button"
            key={option}
            aria-label={labels?.[option] ?? option}
            aria-pressed={value === option}
            onClick={opensNotice ? undefined : () => onChange(option)}
            className={`rounded-full px-4 py-1.5 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ${
              value === option ? "bg-[var(--theme-color-selection-subtle-background)] text-[var(--theme-color-selection-subtle-foreground)] shadow-xs ring-1 ring-inset ring-[var(--theme-color-selection-subtle-ring)]" : "text-[var(--theme-color-text-muted)] hover:bg-[var(--theme-color-control-background-hover)]"
            }`}
          >
            {labels?.[option] ?? option}
          </button>
        );
        return opensNotice ? <NoticeDialog key={option} message={notice.message}>{button}</NoticeDialog> : button;
      })}
    </div>
  );
}

function BoostSwitch({ label, checked, disabled, onChange }: {
  label: string; checked: boolean; disabled?: boolean; onChange: (value: boolean) => void;
}) {
  const t = useTranslations("bandori.songs.meta");
  return (
    <label className="flex cursor-pointer items-center justify-between gap-3 text-sm font-semibold text-[var(--theme-color-text-muted)] has-disabled:cursor-not-allowed">
      <span className="text-balance">{label}</span>
      <Switch label={label} checked={checked} disabled={disabled} onCheckedChange={onChange}
        showStateLabel={false} checkedLabel={t("enabled")} uncheckedLabel={t("disabled")} />
    </label>
  );
}

function ResultOptionControl({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="flex w-full flex-col items-start gap-2 sm:w-auto sm:flex-row sm:items-center">
      <span className="whitespace-nowrap font-semibold text-[var(--theme-color-text-muted)]">{label}</span>
      {children}
    </div>
  );
}

function SongDifficultyLevelBadge({
  difficulty,
  song,
  selected = false,
  className = "",
}: {
  difficulty: BandoriTeamSearchDifficulty;
  song: SongMaster | null | undefined;
  selected?: boolean;
  className?: string;
}) {
  const playLevel = getSongDifficulty(song, difficulty)?.playLevel ?? "-";

  return (
    <span
      title={`${DIFFICULTY_LABELS[difficulty]} ${playLevel}`}
      className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-sm font-bold leading-none tabular-nums ${getSongDifficultyClassName("bandori", difficulty)} ${
        selected ? "outline-2 outline-offset-2 outline-[var(--theme-color-selection-subtle-ring)]" : ""
      } ${className}`}
    >
      <span>{playLevel}</span>
    </span>
  );
}

function SongDifficultyPicker({
  value,
  options,
  song,
  onChange,
}: {
  value: BandoriTeamSearchDifficulty;
  options: BandoriTeamSearchDifficulty[];
  song: SongMaster | null | undefined;
  onChange: (value: BandoriTeamSearchDifficulty) => void;
}) {
  const t = useTranslations("bandori.teamBuilder.labels");
  const groupName = useId();
  return (
    <div className="-mx-2 flex flex-wrap items-center gap-0.5" role="radiogroup" aria-label={t("songDifficulty")}>
      {options.map((option) => {
        const selected = option === value;
        const label = `${DIFFICULTY_LABELS[option]} ${getSongDifficulty(song, option)?.playLevel ?? "-"}`;

        return (
          <label key={option} className="relative grid size-11 shrink-0 place-items-center rounded-full has-focus-visible:outline-2 has-focus-visible:outline-[var(--theme-color-focus-ring)]">
            <input type="radio" name={groupName} value={option} checked={selected} onChange={() => onChange(option)}
              title={label} aria-label={label} className="absolute inset-0 size-full cursor-pointer opacity-0" />
            <SongDifficultyLevelBadge difficulty={option} song={song} selected={selected} />
          </label>
        );
      })}
    </div>
  );
}

function FieldRow({ label, children, group = false }: { label: string; children: React.ReactNode; group?: boolean }) {
  const Row = group ? "div" : "label";
  return (
    <Row role={group ? "group" : undefined} aria-label={group ? label : undefined} className="grid gap-2 text-sm sm:grid-cols-[9rem_minmax(0,1fr)] sm:items-center">
      <span className="font-semibold text-[var(--theme-color-text-muted)]">{label}</span>
      {children}
    </Row>
  );
}

function TextInput(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      {...props}
      className={`hhwx-control w-full rounded-xl border px-3 py-2 text-sm transition ${props.className ?? ""}`}
    />
  );
}

const INTEGER_ERROR_ID = "team-builder-integer-error";
const AUTO_LIMIT_ERROR_ID = "team-builder-auto-limit-error";

function IntegerInput({ value, onChange, invalid, errorId = INTEGER_ERROR_ID, ...props }: {
  value: string;
  onChange: (value: string) => void;
  invalid: boolean;
  errorId?: string;
  placeholder?: string;
  "aria-label"?: string;
  required?: boolean;
}) {
  return <TextInput {...props} {...groupedIntegerInputProps(value, onChange)}
    aria-invalid={invalid || undefined} aria-describedby={invalid ? errorId : undefined}
    className="aria-invalid:border-[var(--theme-color-semantic-danger-border)]" />;
}

function SelectInput(props: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <div className="relative">
      <select
        {...props}
        className={`hhwx-control w-full appearance-none rounded-xl border px-3 py-2 pr-9 text-sm transition ${props.className ?? ""}`}
      />
      <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--theme-color-text-muted)]" />
    </div>
  );
}

function SongOptionList({
  options,
  selectedSongId,
  onSelect,
}: {
  options: Array<{ id: string; title: string }>;
  selectedSongId: string;
  onSelect: (songId: string) => void;
}) {
  const t = useTranslations("bandori.teamBuilder.labels");
  const containerRef = useRef<HTMLDivElement | null>(null);
  const selectedOptionRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    const selectedOption = selectedOptionRef.current;
    if (!container || !selectedOption) {
      return;
    }

    const containerRect = container.getBoundingClientRect();
    const selectedOptionRect = selectedOption.getBoundingClientRect();
    const selectedOptionCenter = selectedOptionRect.top - containerRect.top + container.scrollTop + selectedOptionRect.height / 2;
    const nextScrollTop = selectedOptionCenter - container.clientHeight / 2;
    container.scrollTop = Math.max(0, nextScrollTop);
  }, [selectedSongId, options]);

  if (options.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-[var(--theme-color-border-subtle)] bg-[var(--theme-color-panel-background)] px-4 py-6 text-sm font-semibold text-[var(--theme-color-text-muted)]">
        {t("noMatchingSongs")}
      </div>
    );
  }

  return (
    <div ref={containerRef} className="max-h-72 overflow-y-auto rounded-2xl border border-[var(--theme-color-border-subtle)] bg-[var(--theme-color-panel-background)] p-1 shadow-xs">
      {options.map((option) => {
        const selected = option.id === selectedSongId;
        return (
          <button
            type="button"
            key={option.id}
            ref={selected ? selectedOptionRef : null}
            onClick={() => onSelect(option.id)}
            className={`flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left text-sm transition ${
              selected ? "bg-[var(--theme-color-selection-subtle-background)] text-[var(--theme-color-selection-subtle-foreground)] ring-1 ring-inset ring-[var(--theme-color-selection-subtle-ring)]" : "text-[var(--theme-color-text-default)] hover:bg-[var(--theme-color-control-background-hover)]"
            }`}
          >
            <span className="min-w-0 truncate font-semibold">{option.title}</span>
            <span className="shrink-0 text-xs font-semibold text-[var(--theme-color-text-muted)]">#{option.id}</span>
          </button>
        );
      })}
    </div>
  );
}

function QuickPickerPanel({
  options,
  selectedId,
  onSelect,
}: {
  options: Array<{ id: string; title: string; badges?: string[] }>;
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  if (options.length === 0) {
    return null;
  }

  return (
    <div className="rounded-2xl border border-[var(--theme-color-semantic-info-border)] bg-[var(--theme-color-semantic-info-background)] p-3">
      <div className="flex flex-wrap gap-2">
        {options.map((option) => {
          const selected = option.id === selectedId;
          return (
            <button
              type="button"
              key={option.id}
              onClick={() => onSelect(option.id)}
              className={`inline-flex max-w-full items-center gap-2 rounded-full border px-3 py-1.5 text-sm font-semibold transition ${
                selected
                  ? "border-[var(--theme-color-selection-subtle-ring)] bg-[var(--theme-color-selection-subtle-background)] text-[var(--theme-color-selection-subtle-foreground)] shadow-xs"
                  : "border-[var(--theme-color-border-subtle)] bg-[var(--theme-color-control-background)] text-[var(--theme-color-text-default)] hover:border-[var(--theme-color-focus-ring)] hover:bg-[var(--theme-color-control-background-hover)]"
              }`}
            >
              <span className="max-w-56 truncate">{option.title}</span>
              {(option.badges ?? []).map((badge) => (
                <span key={badge} className="shrink-0 rounded-full bg-[var(--theme-color-panel-background)] px-1.5 py-0.5 text-[10px] text-[var(--theme-color-text-muted)]">{badge}</span>
              ))}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function EventSongQuickPicker({
  songs,
  selectedSongId,
  onSelect,
}: {
  songs: Array<{ id: string; title: string; sourceLabels: Array<"JP" | "CN"> }>;
  selectedSongId: string;
  onSelect: (songId: string) => void;
}) {
  return (
    <QuickPickerPanel
      options={songs.map((song) => ({ id: song.id, title: song.title, badges: song.sourceLabels }))}
      selectedId={selectedSongId}
      onSelect={onSelect}
    />
  );
}

function MedleyEventSongQuickPicker({
  options,
  selectedSource,
  onSelect,
}: {
  options: Array<{ id: MedleySongSource; title: string; sourceLabel: "JP" | "CN" }>;
  selectedSource: MedleySongSource;
  onSelect: (source: MedleySongSource) => void;
}) {
  return (
    <QuickPickerPanel
      options={options.map((option) => ({ id: option.id, title: option.title, badges: [option.sourceLabel] }))}
      selectedId={selectedSource === "custom" ? null : selectedSource}
      onSelect={(id) => onSelect(id as MedleySongSource)}
    />
  );
}

function TeamBuilderCardTile({
  card,
  metadata,
  characters,
  skills,
  skillEffectLevel,
  displayServer,
  badge,
  leader,
  showPower = true,
}: {
  card: DisplayCardLike;
  metadata: CardMetadata | undefined;
  characters?: Record<string, CharacterMaster | undefined>;
  skills?: Record<string, SkillMaster | undefined>;
  skillEffectLevel?: unknown;
  displayServer?: BandoriServer;
  badge?: string;
  leader?: boolean;
  showPower?: boolean;
}) {
  const locale = useLocale() as AppLocale;
  const preferredServer = useBandoriPreferredServer();
  const cardId = card.cardId;
  const labelsT = useTranslations("bandori.teamBuilder.labels");
  const cardPickerT = useTranslations("bandori.cardPicker");
  const termsT = useTranslations("bandori.terms");
  const cardName = pickCardDisplayName(
    cardId,
    metadata,
    preferredServer,
    locale,
    displayServer,
  );
  const rarity = Math.min(5, Math.max(1, Math.trunc(Number(metadata?.rarity ?? card.rarity) || 1)));
  const attribute = isBandoriCardAttribute(metadata?.attribute) ? metadata.attribute : card.attribute;
  const skillEffect = resolveBandoriCardSkillLabel(
    skillEffectLevel === undefined ? card : { ...card, skillLevel: skillEffectLevel },
    metadata,
    skills ?? {},
    5,
    preferredServer,
    displayServer,
    termsT("unknownSkill"),
  );

  return (
    <BandoriCardTile
      interaction={{ kind: "information" }}
      card={card}
      metadata={{ ...metadata, rarity, attribute }}
      cardName={cardName}
      server={displayServer ?? preferredServer}
      characterName={characters
        ? getCardCharacterLabel(
            metadata,
            characters,
            preferredServer,
            displayServer,
          )
        : cardPickerT("cardFallback", { cardId })}
      skillEffectLabel={skillEffect.label}
      skillEffectLanguageTag={skillEffect.languageTag}
      badge={badge}
      leaderLabel={leader ? labelsT("leader") : undefined}
      showPower={showPower}
    />
  );
}

function EventBonusPanel({
  eventType,
  eventBonus,
  eventBonusLoading,
  eventBonusError,
  characters,
  skills,
  cardMetadata,
  formulaLabel,
}: {
  eventType: BandoriTeamSearchEventType;
  eventBonus: BandoriEventBonus | null;
  eventBonusLoading: boolean;
  eventBonusError: string;
  characters: Record<string, CharacterMaster | undefined>;
  skills: Record<string, SkillMaster | undefined>;
  cardMetadata: Record<string, CardMetadata | undefined>;
  formulaLabel: string;
}) {
  const preferredServer = useBandoriPreferredServer();
  const eventTypesT = useTranslations("bandori.teamBuilder.eventTypes");
  return (
    <BandoriEventBonusPanel
      eventTypeLabel={eventTypesT(eventType)}
      eventBonus={eventBonus}
      loading={eventBonusLoading}
      error={eventBonusError}
      characters={characters}
      skills={skills}
      cardMetadata={cardMetadata}
      preferredServer={preferredServer}
      showParameter={shouldShowParameterBonus(eventType)}
      scoreFormulaLabel={formulaLabel}
    />
  );
}

function MultiLiveSettingsPanel({
  averagePower,
  onAveragePowerChange,
  encoreSkillSource,
  onEncoreSkillSourceChange,
  otherPlayers,
  onOtherPlayersChange,
  skills,
}: {
  averagePower: string;
  onAveragePowerChange: (value: string) => void;
  encoreSkillSource: EncoreSkillSource;
  onEncoreSkillSourceChange: (value: EncoreSkillSource) => void;
  otherPlayers: OtherPlayerDraft[];
  onOtherPlayersChange: (value: OtherPlayerDraft[]) => void;
  skills: Record<string, SkillMaster | undefined>;
}) {
  const preferredServer = useBandoriPreferredServer();
  const labelsT = useTranslations("bandori.teamBuilder.labels");
  const encoreT = useTranslations("bandori.teamBuilder.encoreSkillSources");
  const termsT = useTranslations("bandori.terms");
  const updatePlayer = (index: number, patch: Partial<OtherPlayerDraft>) => {
    onOtherPlayersChange(otherPlayers.map((player, playerIndex) => (
      playerIndex === index ? { ...player, ...patch } : player
    )));
  };

  return (
    <div className="space-y-4 rounded-3xl border border-[var(--theme-color-border-subtle)] bg-[var(--theme-color-panel-background)] p-4 shadow-xs">
      <FieldRow label={labelsT("averagePower")}>
        <TextInput
          value={averagePower}
          onChange={(event) => onAveragePowerChange(event.target.value)}
          inputMode="numeric"
        />
      </FieldRow>

      <FieldRow label={labelsT("skill6")}>
        <SelectInput value={encoreSkillSource} onChange={(event) => onEncoreSkillSourceChange(event.target.value as EncoreSkillSource)}>
          {ENCORE_SKILL_SOURCE_OPTIONS.map((option) => (
            <option key={option} value={option}>{encoreT(option)}</option>
          ))}
        </SelectInput>
      </FieldRow>

      <div className="space-y-3">
        {otherPlayers.map((player, index) => (
          <div key={index} className="grid gap-2 rounded-2xl bg-[var(--theme-color-panel-background)] p-3 lg:grid-cols-[5rem_1fr_auto] lg:items-center">
            <div className="text-sm font-semibold text-[var(--theme-color-text-muted)]">{labelsT("leaderWithIndex", { index: index + 2 })}</div>
            <SelectInput
              value={player.skillId}
              onChange={(event) => updatePlayer(index, { skillId: event.target.value })}
            >
              {buildSkillOptions(
                skills,
                player.skillLevel,
                preferredServer,
                termsT("unknownSkill"),
              ).map((skill) => (
                <option key={skill.value} value={skill.value}>{skill.label}</option>
              ))}
            </SelectInput>
            <Segment
              value={player.skillLevel}
              options={OTHER_PLAYER_SKILL_LEVEL_OPTIONS}
              onChange={(value) => updatePlayer(index, { skillLevel: value })}
            />
            <label className="flex items-center gap-2 text-xs lg:col-span-3">
              <input type="checkbox" checked={player.conditionSatisfied === true} onChange={(event) => updatePlayer(index, { conditionSatisfied: event.target.checked })} />
              {labelsT("externalSkillCondition")}
            </label>
          </div>
        ))}
      </div>
    </div>
  );
}

function ResultCard({
  result,
  cardMetadata,
  characters,
  skills,
  displayServer,
  displayLiveBoostCount,
  displayChallengeCpCost,
  displayPlacement,
  displayFestivalResult,
}: {
  result: BandoriTeamSearchResult;
  cardMetadata: Record<string, CardMetadata | undefined>;
  characters: Record<string, CharacterMaster | undefined>;
  skills: Record<string, SkillMaster | undefined>;
  displayServer: BandoriServer;
  displayLiveBoostCount: LiveBoostCountOption;
  displayChallengeCpCost: ChallengeCpCostOption;
  displayPlacement: ResultPlacementOption;
  displayFestivalResult: FestivalResultOption;
}) {
  const locale = useLocale() as AppLocale;
  const labelsT = useTranslations("bandori.teamBuilder.labels");
  const eventTypesT = useTranslations("bandori.teamBuilder.eventTypes");
  const targetsT = useTranslations("bandori.teamBuilder.targetLabels");
  const liveLabelsT = useTranslations("bandori.teamBuilder.liveLabels");
  const actorT = useTranslations("bandori.teamBuilder.actors");
  const liveLabels = useMemo<Record<LiveDisplayKind, string>>(() => ({
    free: liveLabelsT("free"),
    multi: liveLabelsT("multi"),
    challenge: liveLabelsT("challenge"),
    medley: liveLabelsT("medley"),
    team: liveLabelsT("team"),
    vs: liveLabelsT("vs"),
  }), [liveLabelsT]);
  const areaItemParameterLabels = useMemo(() => ({
    performance: labelsT("performance"),
    technique: labelsT("technique"),
    visual: labelsT("visual"),
  }), [labelsT]);
  const displayedEventPointOption = getDisplayedEventPointOption(result, {
    liveBoostCount: displayLiveBoostCount,
    challengeCpCost: displayChallengeCpCost,
    placement: displayPlacement,
    festivalResult: displayFestivalResult,
  });
  const displayedEventPoint = displayedEventPointOption?.eventPoint ?? result.eventPoint;
  const displayedTargetValue = result.target === "eventPoint" && displayedEventPoint !== null
    ? displayedEventPoint
    : result.targetValue;
  const displayedCards = result.orderModel ? result.cards : orderResultCardsWithLeaderCenter(result.cards, result.leaderCardId, result.leaderCardInstanceKey);
  const peakFormation = result.peakFormationCardIds && buildSkillOrderDisplay(result.peakFormationCardIds, displayedCards, actorT, undefined, result.peakFormationCardInstanceKeys, " / ");
  const changedFormation = result.peakFormationCardInstanceKeys?.some((key, i) => key !== getDisplayCardKey(displayedCards[i]));
  const formatOrderProbability = (count: number) => <span className="inline-flex items-baseline gap-1 whitespace-nowrap">
    {result.orderModel ? new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 2 }).format(count / result.maxScoreOrderTotal) : null}
    <span className="text-xs">{labelsT("orderProbabilityFraction", { count, total: result.maxScoreOrderTotal })}</span>
  </span>;
  const peakExpectation = <span className="whitespace-nowrap text-xs">{labelsT("peakExpectation", { score: formatNumber(result.peakAverageScore ?? 0, locale) })}</span>;
  const skillOrderDisplay = buildSkillOrderDisplay(result.skillOrderCardIds, displayedCards, actorT, result.skillOrderActors, result.skillOrderCardInstanceKeys);
  const targetLabel = isScoreLinkedEventPointTarget(result.eventType, result.liveType) && result.target === "eventPoint"
    ? targetsT("scoreAndEventPoint")
    : targetsT(result.target);

  return (
    <TeamResultCard indexLabel={`#${result.rank}`} title={formatNumber(displayedTargetValue, locale)}
      caption={{ mode: targetLabel, eventType: eventTypesT(result.eventType), liveType: getLiveLabel(result.liveType, result.eventType, liveLabels) }}
      metrics={[
        { label: labelsT(result.orderModel ? "expectedScore" : "averageScore"), value: formatNumber(result.averageScore, locale) },
        { label: labelsT("eventPoint"), value: formatNumber(displayedEventPoint, locale) },
        { label: labelsT("totalPower"), value: formatNumber(getBandoriPowerDisplayValue(result.totalPower), locale) },
        { label: labelsT("roomScore"), value: formatNumber(result.roomScore, locale) },
        { label: labelsT("bonus"), value: formatPointBonus(result.pointBonusRate) },
      ]}
      lineup={<>
        {displayedCards.map((card, index) => (
          <TeamBuilderCardTile
            key={getDisplayCardKey(card)}
            badge={result.orderModel ? String(index + 1) : undefined}
            card={card}
            metadata={cardMetadata[String(card.cardId)]}
            characters={characters}
            skills={skills}
            displayServer={displayServer}
            leader={getDisplayCardKey(card) === (result.leaderCardInstanceKey ?? `profile:${result.leaderCardId}`)}
          />
        ))}
        {result.orderModel === "weighted_self" ? <BandoriHelpPopover label={labelsT("formationHelpLabel")} preferredPlacement="above">
          {labelsT("formationHelp")}
        </BandoriHelpPopover> : null}
      </>}>

      <div className="mt-4 grid gap-3 text-sm text-[var(--theme-color-text-muted)] lg:grid-cols-2">
        {result.playerFormation ? <div className="rounded-xl bg-[var(--theme-color-panel-background)] p-3">
          <div className="flex items-center gap-1 font-semibold text-[var(--theme-color-text-default)]">
            {labelsT("playerFormation")}
            <BandoriHelpPopover label={labelsT("formationHelpLabel")} preferredPlacement="above">
              {labelsT("formationHelp")}
            </BandoriHelpPopover>
          </div>
          <div className="mt-1">{result.playerFormation.map(player => player === 1 ? labelsT("selfPlayer") : labelsT("otherPlayer", { index: player })).join(" / ")}</div>
        </div> : null}
        <ResultFact label={labelsT("areaItemConfiguration")}>
          {result.areaItemConfiguration.bandKey ?? "-"} / {formatAreaItemAttribute(result.areaItemConfiguration.attribute)} /{" "}
          {formatAreaItemParameter(result.areaItemConfiguration.parameter, areaItemParameterLabels)}
        </ResultFact>
        <div className="rounded-xl bg-[var(--theme-color-panel-background)] p-3">
          <div className="font-semibold text-[var(--theme-color-text-default)]">{labelsT("scoreRange")}</div>
          <div className="mt-1">
            {labelsT.rich("scoreRangeValues", {
              minimum: formatNumber(result.minScore, locale),
              maximum: formatNumber(result.maxScore, locale),
              value: (chunks) => <span className="inline-block whitespace-nowrap">{chunks}</span>,
            })}
          </div>
        </div>
        {result.liveType !== "multi" ? <>
          <div className="rounded-xl bg-[var(--theme-color-panel-background)] p-3">
            <div className="flex items-center gap-1 font-semibold text-[var(--theme-color-text-default)]">
              {labelsT(result.orderModel ? "maximumScorePlan" : "bestSkillOrder")}
              {result.orderModel === "weighted_self" && changedFormation ? <BandoriHelpPopover label={labelsT("peakFormationHelpLabel")} preferredPlacement="above">
                {labelsT("peakFormationHelp")}
              </BandoriHelpPopover> : null}
            </div>
            {changedFormation ? <div className="mt-1 flex flex-wrap items-baseline gap-x-1">
              <span className="whitespace-nowrap">{labelsT("peakFormation")}</span>
              <span className="whitespace-nowrap">{peakFormation}</span>
              {peakExpectation}
            </div> : null}
            <div className="mt-1 flex flex-wrap items-baseline gap-x-1">
              {result.orderModel ? <span className="whitespace-nowrap">{labelsT("activationOrder")}</span> : null}
              <span className="whitespace-nowrap">{skillOrderDisplay}</span>
            </div>
          </div>
          <div className="rounded-xl bg-[var(--theme-color-panel-background)] p-3">
            <div className="font-semibold text-[var(--theme-color-text-default)]">{labelsT(result.orderModel ? "maximumScoreProbability" : "bestOrderProbability")}</div>
            <div className="mt-1">
              {changedFormation && result.currentMaxScoreOrderCount !== undefined ? <>
                <div><span className="whitespace-nowrap">{labelsT("currentFormation")}</span> {formatOrderProbability(result.currentMaxScoreOrderCount)}</div>
                <div className="mt-1"><span className="whitespace-nowrap">{labelsT("peakFormation")}</span> {formatOrderProbability(result.maxScoreOrderCount)}</div>
              </> : formatOrderProbability(result.maxScoreOrderCount)}
            </div>
          </div>
        </> : null}
      </div>
      {result.supportBandPower !== null && result.supportCards.length > 0 && (
        <SupportBandDetails power={result.supportBandPower}>
          {result.supportCards.map(card => (
            <TeamBuilderCardTile key={getDisplayCardKey(card)} card={card} metadata={cardMetadata[String(card.cardId)]}
              characters={characters} skills={skills} displayServer={displayServer} showPower={false} />
          ))}
        </SupportBandDetails>
      )}
    </TeamResultCard>
  );
}

function MedleyProgressCard({
  progress,
  cardMetadata,
  characters,
  skills,
  displayServer,
  songs,
}: {
  progress: BandoriMedleyFrontendProgressDto;
  cardMetadata: Record<string, CardMetadata | undefined>;
  characters: Record<string, CharacterMaster | undefined>;
  skills: Record<string, SkillMaster | undefined>;
  displayServer: BandoriServer;
  songs: Array<SongMaster | null>;
}) {
  const locale = useLocale() as AppLocale;
  const preferredServer = useBandoriPreferredServer();
  const labelsT = useTranslations("bandori.teamBuilder.labels");
  return (
    <article className="rounded-2xl border border-[var(--theme-color-semantic-info-border)] bg-[var(--theme-color-semantic-info-background)] p-4 shadow-xs">
      <div className="text-xl font-bold text-[var(--theme-color-text-default)]">
        {formatNumber(progress.bestSoFar.totalAverageScore, locale)}
      </div>
      <div className="mt-4 space-y-4">
        {progress.bestSoFar.teams.map((team) => {
          const displayedCards = orderResultCardsWithLeaderCenter(
            team.cards,
            team.leaderCardId,
            team.leaderCardInstanceKey,
          );
          const songTitle = pickLocalizedName(
            songs[team.slot]?.musicTitle,
            preferredServer,
            labelsT("firstSong", { index: team.slot + 1 }),
          );
          return (
            <section key={team.slot} className="rounded-2xl border border-[var(--theme-color-semantic-info-border)] bg-[var(--theme-color-panel-background)] p-3">
              <div className="text-sm font-bold text-[var(--theme-color-text-default)]">
                {progress.kind === "medley" ? <>{labelsT("firstSong", { index: team.slot + 1 })} / {songTitle}</> : labelsT("expectedScore")}
              </div>
              <div className="mt-1 text-xs font-semibold text-[var(--theme-color-text-muted)]">
                {labelsT(progress.kind === "single" ? "expectedScore" : "averageScore")} {formatNumber(team.averageScore, locale)}
              </div>
              <div className="mt-3 flex flex-wrap items-start gap-2 overflow-visible">
                {displayedCards.map((card) => (
                  <TeamBuilderCardTile
                    key={getDisplayCardKey(card)}
                    card={card}
                    metadata={cardMetadata[String(card.cardId)]}
                    characters={characters}
                    skills={skills}
                    displayServer={displayServer}
                    leader={getDisplayCardKey(card) === (team.leaderCardInstanceKey ?? `profile:${team.leaderCardId}`)}
                  />
                ))}
              </div>
            </section>
          );
        })}
      </div>
    </article>
  );
}

function MedleyResultCard({
  result,
  cardMetadata,
  characters,
  skills,
  displayServer,
  songs,
  rankLabel,
  badgeLabel,
  description,
  liveBoostCount,
  variant = "default",
}: {
  result: BandoriMedleyFrontendCandidateDto;
  cardMetadata: Record<string, CardMetadata | undefined>;
  characters: Record<string, CharacterMaster | undefined>;
  skills: Record<string, SkillMaster | undefined>;
  displayServer: BandoriServer;
  songs: Array<SongMaster | null>;
  rankLabel?: string;
  badgeLabel?: string;
  description?: string;
  liveBoostCount: MedleyLiveBoostCount;
  variant?: "default" | "candidate" | "max-score-candidate";
}) {
  const locale = useLocale() as AppLocale;
  const preferredServer = useBandoriPreferredServer();
  const labelsT = useTranslations("bandori.teamBuilder.labels");
  const eventTypesT = useTranslations("bandori.teamBuilder.eventTypes");
  const liveLabelsT = useTranslations("bandori.teamBuilder.liveLabels");
  const actorT = useTranslations("bandori.teamBuilder.actors");
  const areaItemParameterLabels = useMemo(() => ({
    performance: labelsT("performance"),
    technique: labelsT("technique"),
    visual: labelsT("visual"),
  }), [labelsT]);
  const articleClassName = variant === "max-score-candidate"
    ? "rounded-2xl border border-[var(--theme-color-semantic-success-border)] bg-[var(--theme-color-semantic-success-background)] p-4 shadow-xs"
    : variant === "candidate"
    ? "rounded-2xl border border-[var(--theme-color-semantic-warning-border)] bg-[var(--theme-color-semantic-warning-background)] p-4 shadow-xs"
    : "rounded-2xl border border-[var(--theme-color-border-subtle)] bg-[var(--theme-color-panel-background)] p-4 shadow-xs";
  const badgeClassName = variant === "max-score-candidate"
    ? "rounded-full border border-[var(--theme-color-semantic-success-border)] bg-[var(--theme-color-panel-background)] px-2 py-0.5 font-bold text-[var(--theme-color-semantic-success-foreground)]"
    : "rounded-full border border-[var(--theme-color-semantic-warning-border)] bg-[var(--theme-color-panel-background)] px-2 py-0.5 font-bold text-[var(--theme-color-semantic-warning-foreground)]";
  const sharedAreaItemConfiguration = result.areaItemConfiguration;
  const totalPower = getBandoriTotalPowerDisplayValue(result.songResults.map((songResult) => songResult.totalPower));
  const eventPoint = calculateMedleyEventPoint(result.averageScore, liveBoostCount);
  return (
    <article className={articleClassName}>
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="flex items-center gap-4">
          <div className="min-w-12 shrink-0 text-right text-lg font-bold text-[var(--theme-color-text-default)]">{rankLabel ?? `#${result.rank}`}</div>
          <div>
            <div className="text-xl font-bold text-[var(--theme-color-text-default)]">{formatNumber(result.score, locale)}</div>
            {badgeLabel || description ? (
              <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                {badgeLabel ? (
                  <span className={badgeClassName}>
                    {badgeLabel}
                  </span>
                ) : null}
                {description ? (
                  <span className="font-semibold text-[var(--theme-color-text-muted)]">{description}</span>
                ) : null}
              </div>
            ) : null}
            <div className="mt-1 text-xs font-semibold text-[var(--theme-color-text-muted)]">
              {labelsT("scoreAndEventPoint")} / {eventTypesT("medley")} / {liveLabelsT("medley")}
            </div>
          </div>
        </div>
        <div className="grid grid-cols-3 gap-2 text-center text-xs">
          <div className="rounded-xl bg-[var(--theme-color-panel-background)] px-3 py-2">
            <div className="font-semibold text-[var(--theme-color-text-muted)]">{labelsT("averageScore")}</div>
            <div className="mt-1 font-bold text-[var(--theme-color-text-default)]">{formatNumber(result.averageScore, locale)}</div>
          </div>
          <div className="rounded-xl bg-[var(--theme-color-panel-background)] px-3 py-2">
            <div className="font-semibold text-[var(--theme-color-text-muted)]">{labelsT("eventPoint")}</div>
            <div className="mt-1 font-bold text-[var(--theme-color-text-default)]">{formatNumber(eventPoint, locale)}</div>
          </div>
          <div className="rounded-xl bg-[var(--theme-color-panel-background)] px-3 py-2">
            <div className="font-semibold text-[var(--theme-color-text-muted)]">{labelsT("totalPower")}</div>
            <div className="mt-1 font-bold text-[var(--theme-color-text-default)]">{formatNumber(totalPower, locale)}</div>
          </div>
        </div>
      </div>

      <div className="mt-4 grid gap-3 text-sm text-[var(--theme-color-text-muted)] lg:grid-cols-2">
        <div className="rounded-xl bg-[var(--theme-color-panel-background)] p-3">
          <div className="font-semibold text-[var(--theme-color-text-default)]">{labelsT("scoreRange")}</div>
          <div className="mt-1">
            {formatNumber(result.minScore, locale)} / {formatNumber(result.averageScore, locale)} / {formatNumber(result.maxScore, locale)}
          </div>
        </div>
        {sharedAreaItemConfiguration ? (
          <div className="rounded-xl bg-[var(--theme-color-panel-background)] p-3">
            <div className="font-semibold text-[var(--theme-color-text-default)]">{labelsT("areaItemConfiguration")}</div>
            <div className="mt-1">
              {sharedAreaItemConfiguration.bandKey ?? "-"} / {formatAreaItemAttribute(sharedAreaItemConfiguration.attribute)} /{" "}
              {formatAreaItemParameter(sharedAreaItemConfiguration.parameter, areaItemParameterLabels)}
            </div>
          </div>
        ) : null}
      </div>

      <div className="mt-4 space-y-4">
        {result.songResults.map((songResult) => {
          const displayedCards = orderResultCardsWithLeaderCenter(songResult.cards, songResult.leaderCardId, songResult.leaderCardInstanceKey);
          const songTitle = pickLocalizedName(
            songs[songResult.songIndex]?.musicTitle,
            preferredServer,
            labelsT("firstSong", { index: songResult.songIndex + 1 }),
          );
          const skillOrderDisplay = buildSkillOrderDisplay(songResult.skillOrderCardIds, displayedCards, actorT, songResult.skillOrderActors, songResult.skillOrderCardInstanceKeys);
          return (
            <section key={songResult.songIndex} className="rounded-2xl border border-[var(--theme-color-border-subtle)] bg-[var(--theme-color-panel-background)] p-3">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <div className="text-sm font-bold text-[var(--theme-color-text-default)]">{labelsT("firstSong", { index: songResult.songIndex + 1 })} / {songTitle}</div>
                  <div className="mt-1 text-xs font-semibold text-[var(--theme-color-text-muted)]">
                    {labelsT("startCombo", { combo: songResult.startCombo })} / {labelsT("scoreRange")}{" "}
                    {formatNumber(songResult.minScore, locale)} / {formatNumber(songResult.averageScore, locale)} / {formatNumber(songResult.maxScore, locale)}
                  </div>
                </div>
                <div className="grid w-full grid-cols-2 gap-2 text-center text-xs sm:w-auto sm:min-w-56">
                  <div className="rounded-xl bg-[var(--theme-color-panel-background)] px-3 py-2">
                    <div className="font-semibold text-[var(--theme-color-text-muted)]">{labelsT("averageScore")}</div>
                    <div className="mt-1 font-bold text-[var(--theme-color-text-default)]">{formatNumber(songResult.averageScore, locale)}</div>
                  </div>
                  <div className="rounded-xl bg-[var(--theme-color-panel-background)] px-3 py-2">
                    <div className="font-semibold text-[var(--theme-color-text-muted)]">{labelsT("totalPower")}</div>
                    <div className="mt-1 font-bold text-[var(--theme-color-text-default)]">{formatNumber(getBandoriPowerDisplayValue(songResult.totalPower), locale)}</div>
                  </div>
                </div>
              </div>
              <div className="mt-3 flex flex-wrap items-start gap-2 overflow-visible">
                {displayedCards.map((card) => (
                  <TeamBuilderCardTile
                    key={getDisplayCardKey(card)}
                    card={card}
                    metadata={cardMetadata[String(card.cardId)]}
                    characters={characters}
                    skills={skills}
                    displayServer={displayServer}
                    leader={getDisplayCardKey(card) === (songResult.leaderCardInstanceKey ?? `profile:${songResult.leaderCardId}`)}
                  />
                ))}
              </div>
              <div className="mt-3 grid gap-3 text-sm text-[var(--theme-color-text-muted)] lg:grid-cols-2">
                <div className="rounded-xl bg-[var(--theme-color-panel-background)] p-3">
                  <div className="font-semibold text-[var(--theme-color-text-default)]">{labelsT("bestSkillOrder")}</div>
                  <div className="mt-1 break-all">{skillOrderDisplay}</div>
                </div>
                <div className="rounded-xl bg-[var(--theme-color-panel-background)] p-3">
                  <div className="font-semibold text-[var(--theme-color-text-default)]">{labelsT("bestOrderProbability")}</div>
                  <div className="mt-1">
                    {songResult.maxScoreOrderCount}/{songResult.maxScoreOrderTotal}
                  </div>
                </div>
              </div>
            </section>
          );
        })}
      </div>
    </article>
  );
}

function getCardCharacterLabel(
  metadata: CardMetadata | undefined,
  characters: Record<string, CharacterMaster | undefined>,
  preferredServer: BandoriServer,
  contextServer?: BandoriServer,
): string {
  const characterId = Number(metadata?.characterId);
  if (!Number.isFinite(characterId)) {
    return "";
  }
  const character = characters[String(Math.trunc(characterId))];
  return pickBandoriCharacterDisplayName(character, preferredServer, contextServer);
}

function TeamBuilderPanel({ userId }: { userId: string }) {
  const locale = useLocale() as AppLocale;
  const preferredServer = useBandoriPreferredServer();
  const messages = useMessages();
  const {
    events: masterEvents,
    loaded: masterEventsLoaded,
    error: masterEventsError,
    refresh: refreshMasterEvents,
  } = useBandoriEventsMaster();
  const {
    music: masterMusic,
    loaded: masterMusicLoaded,
    error: masterMusicError,
    refresh: refreshMasterMusic,
  } = useBandoriMusicMaster();
  const { value: eventAssetIndex, loading: eventAssetIndexLoading, error: eventAssetIndexError } = useBandoriEventsAssetIndex();
  const teamT = useTranslations("bandori.teamBuilder");
  const stepsT = useTranslations("bandori.teamBuilder.steps");
  const labelsT = useTranslations("bandori.teamBuilder.labels");
  const statesT = useTranslations("bandori.teamBuilder.states");
  const actionsT = useTranslations("bandori.teamBuilder.actions");
  const errorsT = useTranslations("bandori.teamBuilder.errors");
  const messagesT = useTranslations("bandori.teamBuilder.messages");
  const temporaryCardsT = useTranslations("bandori.teamBuilder.temporaryCards");
  const eventTypesT = useTranslations("bandori.teamBuilder.eventTypes");
  const eventStatusT = useTranslations("bandori.teamBuilder.eventStatus");
  const targetLabelsT = useTranslations("bandori.teamBuilder.targetLabels");
  const calculationModesT = useTranslations("bandori.teamBuilder.calculationModes");
  const controlT = useTranslations("bandori.teamBuilder.scoreControl");
  const liveLabelsT = useTranslations("bandori.teamBuilder.liveLabels");
  const festivalResultsT = useTranslations("bandori.teamBuilder.festivalResults");
  const proofT = useTranslations("bandori.teamBuilder.proof");
  const termsT = useTranslations("bandori.terms");
  const requestMessages = useMemo<RequestJsonMessages>(() => ({
    notSignedIn: errorsT("notSignedIn"),
    requestFailed: (status) => errorsT("requestFailed", { status }),
    invalidResponse: errorsT("invalidResponse"),
  }), [errorsT]);
  const workerMessages = useMemo<TeamSearchWorkerMessages>(() => getTeamSearchWorkerMessages(messages), [messages]);
  const eventStatusLabels = useMemo<Record<ReturnType<typeof getEventStatus>, string>>(() => ({
    ongoing: eventStatusT("ongoing"),
    upcoming: eventStatusT("upcoming"),
    ended: eventStatusT("ended"),
    unknown: eventStatusT("unknown"),
  }), [eventStatusT]);
  const liveLabelMap = useMemo<Record<LiveDisplayKind, string>>(() => ({
    free: liveLabelsT("free"),
    multi: liveLabelsT("multi"),
    challenge: liveLabelsT("challenge"),
    medley: liveLabelsT("medley"),
    team: liveLabelsT("team"),
    vs: liveLabelsT("vs"),
  }), [liveLabelsT]);
  const medleyCalculationModeLabels = useMemo<Record<MedleyCalculationMode, string>>(() => ({
    maximize: calculationModesT("maximize"),
  }), [calculationModesT]);
  const festivalResultLabels = useMemo<Record<FestivalResultOption, string>>(() => ({
    win: festivalResultsT("win"),
    lose: festivalResultsT("lose"),
  }), [festivalResultsT]);
  const [data, setData] = useState<TeamBuilderData>({
    cloudProfiles: [],
    localProfiles: [],
    events: [],
    songs: {},
    characters: {},
    skills: {},
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const initialLivePreferences = useMemo(() => readLivePreferences(), []);
  const [activeStep, setActiveStep] = useState<StepId>("event");
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);
  const [songSearch, setSongSearch] = useState("");
  const [songId, setSongId] = useState(() => initialLivePreferences.songId ?? DEFAULT_SONG_ID);
  const [medleySongIds, setMedleySongIds] = useState<MedleySongIdTuple>(() => initialLivePreferences.medleySongIds ?? DEFAULT_MEDLEY_SONG_IDS);
  const [activeMedleySongSlot, setActiveMedleySongSlot] = useState(0);
  const [medleySongSource, setMedleySongSource] = useState<MedleySongSource>("custom");
  const [preferredMedleyDifficulties, setPreferredMedleyDifficulties] = useState<MedleyDifficultyTuple>(() => (
    initialLivePreferences.medleyDifficulties ?? DEFAULT_MEDLEY_DIFFICULTIES
  ));
  const [preferredDifficulty, setPreferredDifficulty] = useState<BandoriTeamSearchDifficulty>(() => initialLivePreferences.difficulty ?? DEFAULT_DIFFICULTY);
  const [perfectRate, setPerfectRate] = useState(() => initialLivePreferences.perfectRate ?? DEFAULT_PERFECT_RATE);
  const [preferredLiveType, setPreferredLiveType] = useState<LiveType>(() => initialLivePreferences.liveType ?? "multi");
  const liveBoostCount: LiveBoostCountOption = "3";
  const challengeCpCost: ChallengeCpCostOption = "1600";
  const roomPower = "";
  const [otherPlayersAveragePower, setOtherPlayersAveragePower] = useState(() => initialLivePreferences.otherPlayersAveragePower ?? "380000");
  const useSpecialRoomBonus = true;
  const [encoreSkillSource, setEncoreSkillSource] = useState<EncoreSkillSource>(() => initialLivePreferences.encoreSkillSource ?? "self");
  const [otherPlayers, setOtherPlayers] = useState<OtherPlayerDraft[]>(() => initialLivePreferences.otherPlayers ?? DEFAULT_OTHER_PLAYERS);
  const [profileChoice, setProfileChoice] = useState<ProfileChoice | null>(null);
  const [cardPreferences, setCardPreferences] = useState<TeamBuilderCardPreferences>(() => createDefaultCardPreferences());
  const [isCardPickerOpen, setIsCardPickerOpen] = useState(false);
  const [cardPickerValue, setCardPickerValue] = useState<BandoriCardPickerValue | null>(null);
  const [editingTemporaryCard, setEditingTemporaryCard] = useState<TemporaryGameProfileCard | null>(null);
  const cardPickerScrollRef = useRef<HTMLDivElement | null>(null);
  const [target, setTarget] = useState<BandoriTeamSearchTarget>("eventPoint");
  const [singleMode, setSingleMode] = useState<"maximize" | "scoreControl">("maximize");
  const [currentPtText, setCurrentPtText] = useState("0");
  const [targetPtText, setTargetPtText] = useState<string | null>(null);
  const [controlPlacement, setControlPlacement] = useState(() => initialLivePreferences.controlPlacement ?? "4");
  const [allowApproachBoost, setAllowApproachBoost] = useState(() => initialLivePreferences.allowApproachBoost ?? true);
  const [allowAutoFinishBoost, setAllowAutoFinishBoost] = useState(() => initialLivePreferences.allowAutoFinishBoost ?? false);
  const [controlRun, setControlRun] = useState<{
    result: ScoreControlResult;
    eventType: BandoriTeamSearchEventType;
    liveType: LiveType;
    perfectRate: string;
  } | null>(null);
  const [resultCardServer, setResultCardServer] = useState<BandoriServer>(0);
  const [controlStopNotice, setControlStopNotice] = useState<"cancelled" | "incomplete" | null>(null);
  const currentPt = parseNonNegativeInteger(currentPtText);
  const targetPt = parseNonNegativeInteger(targetPtText ?? "");
  const invalidTargetPt = targetPtText !== null && targetPt === null;
  const medleyCalculationMode: MedleyCalculationMode = "maximize";
  const [resultLimit, setResultLimit] = useState("10");
  const [maxSearchDurationSeconds, setMaxSearchDurationSeconds] = useState(DEFAULT_SEARCH_DURATION_SECONDS);
  const [minLeaderScoreUpPercent, setMinLeaderScoreUpPercent] = useState(() => initialLivePreferences.minLeaderScoreUpPercent ?? "");
  const [minTotalPower, setMinTotalPower] = useState(() => initialLivePreferences.minTotalPower ?? "");
  const minLeaderThreshold = parseIntegerMinimum(minLeaderScoreUpPercent);
  const minPowerThreshold = parseIntegerMinimum(minTotalPower);
  const invalidThreshold = minLeaderThreshold === null || minPowerThreshold === null;
  const [pendingCalculation, setPendingCalculation] = useState<"maximize" | "scoreControl" | null>(null);
  const submitting = pendingCalculation !== null;
  const [calculationStartedAt, setCalculationStartedAt] = useState<number | null>(null);
  const [calculationNow, setCalculationNow] = useState<number | null>(null);
  const [result, setResult] = useState<TeamBuilderSearchResponse | null>(null);
  const [medleyProgress, setMedleyProgress] = useState<BandoriMedleyFrontendProgressDto | null>(null);
  const [medleyResultInputSnapshot, setMedleyResultInputSnapshot] = useState<MedleyResultInputSnapshot | null>(null);
  const [resultError, setResultError] = useState("");
  const [resultLiveBoostCount, setResultLiveBoostCount] = useState<LiveBoostCountOption>("3");
  const [resultChallengeCpCost, setResultChallengeCpCost] = useState<ChallengeCpCostOption>("1600");
  const [resultPlacement, setResultPlacement] = useState<ResultPlacementOption>("1");
  const [resultFestivalResult, setResultFestivalResult] = useState<FestivalResultOption>("win");
  const [temporaryCardActionNotice, setTemporaryCardActionNotice] = useState("");
  const [checkedChart, setCheckedChart] = useState<{
    songId: string; difficulty: BandoriTeamSearchDifficulty; warning: SkillChordWarning | null;
  } | null>(null);
  const [preloadState, setPreloadState] = useState<PreloadState>({
    master: "idle",
    chart: "idle",
    eventBonus: "idle",
    profile: "idle",
    message: "",
  });
  const workerRef = useRef<Worker | null>(null);
  const controlRequestRef = useRef<string | null>(null);
  const workerCallbacksRef = useRef(new Map<string, {
    resolve: (response: TeamSearchWorkerResponse) => void;
    reject: (error: Error) => void;
    onProgress?: (response: TeamSearchWorkerProgressResponse) => void;
    cleanup?: () => void;
  }>());
  const [profilePayloadCache, setProfilePayloadCache] = useState(() => new Map<string, UserGameProfilePayload>());
  const loadDataRequestRef = useRef(0);
  const selectedProfileCacheKey = profileChoice ? `${profileChoice.source}:${profileChoice.id}` : "";

  const [referenceNow] = useState(() => Date.now());
  const recommendedEvent = useMemo(() => findRecommendedEvent(data.events, referenceNow), [data.events, referenceNow]);
  const selectedEvent = useMemo(() => {
    if (selectedEventId === "none") {
      return null;
    }
    if (selectedEventId !== null) {
      return data.events.find((event) => String(event.eventId) === selectedEventId) ?? null;
    }
    return recommendedEvent;
  }, [data.events, recommendedEvent, selectedEventId]);
  const eventBonus = selectedEvent?.bonus ?? null;
  const eventBonusLoading = false;
  const eventBonusError = "";
  const selectedEventType = useMemo<BandoriTeamSearchEventType>(() => (
    selectedEvent ? eventTypeFromValue(selectedEvent.eventType) : "none"
  ), [selectedEvent]);
  const isMedleyEvent = selectedEventType === "medley";
  const liveType = resolveLiveType(preferredLiveType, selectedEventType);
  const controlEvent = supportsScoreControl(selectedEventType);
  const controlAvailable = controlEvent && liveType === scoreControlLiveType(selectedEventType);
  const isControl = controlAvailable && singleMode === "scoreControl";
  const fullMedley = isMedleyEvent && !isControl;
  const usesTeamThresholds = !isControl && !isMedleyEvent;
  const medleyFirstSong = isMedleyEvent && isControl;
  const calculationMedleySongIds = useMemo(() => medleyFirstSong ? medleySongIds.slice(0, 1) : medleySongIds, [medleyFirstSong, medleySongIds]);
  const rankedControlRoom = scoreControlLiveType(selectedEventType) === "versus";
  const canAutoLive = isControl && !rankedControlRoom;
  const selectedEventAssetRegion = useMemo<BandoriAssetRegion>(() => (
    selectedEvent ? resolveBandoriEventAssetRegion(selectedEvent) : "cn"
  ), [selectedEvent]);
  const currentEventBonusCardIds = useMemo(
    () => Array.from(new Set(getEventBonusMemberCardIds(eventBonus))),
    [eventBonus],
  );
  const recommendedEventStatus = recommendedEvent ? getEventStatus(recommendedEvent, referenceNow) : "unknown";
  const selectedEventSwitcherId = selectedEventId ?? (recommendedEvent ? String(recommendedEvent.eventId) : "none");
  const availableLiveTypes = useMemo(() => allowedLiveTypes(selectedEventType), [selectedEventType]);
  const liveTypeLabels = useMemo<Record<LiveType, string>>(() => ({
    free: getLiveLabel("free", selectedEventType, liveLabelMap),
    multi: getLiveLabel("multi", selectedEventType, liveLabelMap),
    challenge: getLiveLabel("challenge", selectedEventType, liveLabelMap),
    versus: getLiveLabel("versus", selectedEventType, liveLabelMap),
  }), [liveLabelMap, selectedEventType]);
  const updateLiveType = useCallback((value: LiveType) => {
    setPreferredLiveType(value);
    writeLivePreferences({ liveType: value });
  }, []);
  const updateSongId = useCallback((value: string) => {
    setSongId(value);
    writeLivePreferences({ songId: value });
  }, []);
  const updateDifficulty = useCallback((value: BandoriTeamSearchDifficulty) => {
    setPreferredDifficulty(value);
    writeLivePreferences({ difficulty: value });
  }, []);
  const updateMedleySongId = useCallback((slotIndex: number, value: string) => {
    const next = [...medleySongIds] as MedleySongIdTuple;
    next[slotIndex] = value;
    setMedleySongIds(next);
    setMedleySongSource("custom");
    writeLivePreferences({ medleySongIds: next });
  }, [medleySongIds]);
  const updateMedleyDifficulty = useCallback((slotIndex: number, value: BandoriTeamSearchDifficulty) => {
    const next = [...preferredMedleyDifficulties] as MedleyDifficultyTuple;
    next[slotIndex] = value;
    setPreferredMedleyDifficulties(next);
    writeLivePreferences({ medleyDifficulties: next });
  }, [preferredMedleyDifficulties]);
  const updatePerfectRate = useCallback((value: string) => {
    setPerfectRate(value);
    writeLivePreferences({ perfectRate: value });
  }, []);
  const updateMinLeaderScoreUpPercent = useCallback((value: string) => {
    setMinLeaderScoreUpPercent(value);
    writeLivePreferences({ minLeaderScoreUpPercent: value });
  }, []);
  const updateMinTotalPower = useCallback((value: string) => {
    setMinTotalPower(value);
    writeLivePreferences({ minTotalPower: value });
  }, []);
  const updateOtherPlayersAveragePower = useCallback((value: string) => {
    setOtherPlayersAveragePower(value);
    writeLivePreferences({ otherPlayersAveragePower: value });
  }, []);
  const updateEncoreSkillSource = useCallback((value: EncoreSkillSource) => {
    setEncoreSkillSource(value);
    writeLivePreferences({ encoreSkillSource: value });
  }, []);
  const updateOtherPlayers = useCallback((value: OtherPlayerDraft[]) => {
    setOtherPlayers(value);
    writeLivePreferences({ otherPlayers: value });
  }, []);
  const updateProfileChoice = useCallback((value: ProfileChoice) => {
    setProfileChoice(value);
    writeProfilePreference(userId, value);
  }, [userId]);
  const updateCardPreferences = useCallback((updater: (current: TeamBuilderCardPreferences) => TeamBuilderCardPreferences) => {
    setCardPreferences((current) => {
      const next = normalizeCardPreferences(updater(current));
      if (selectedProfileCacheKey) {
        writeCardPreferences(selectedProfileCacheKey, next);
      }
      return next;
    });
  }, [selectedProfileCacheKey]);
  const toggleExcludedCard = useCallback((cardId: number) => {
    updateCardPreferences((current) => {
      const excluded = new Set(current.excludedCardIds);
      if (excluded.has(cardId)) {
        excluded.delete(cardId);
      } else {
        excluded.add(cardId);
      }
      return { ...current, excludedCardIds: [...excluded] };
    });
  }, [updateCardPreferences]);
  const bulkSetExcludedCards = useCallback((cardIds: number[], isExcluded: boolean) => {
    updateCardPreferences((current) => {
      const excludedCardIds = new Set(current.excludedCardIds);
      cardIds.forEach((cardId) => {
        if (!Number.isFinite(cardId) || cardId <= 0) {
          return;
        }
        const normalizedCardId = Math.trunc(cardId);
        if (isExcluded) {
          excludedCardIds.add(normalizedCardId);
        } else {
          excludedCardIds.delete(normalizedCardId);
        }
      });
      return { ...current, excludedCardIds: [...excludedCardIds] };
    });
  }, [updateCardPreferences]);
  const clearTemporaryCards = useCallback(() => {
    setTemporaryCardActionNotice("");
    updateCardPreferences((current) => ({ ...current, temporaryCards: [] }));
  }, [updateCardPreferences]);
  const updateOwnedCardParameters = useCallback((patch: Partial<OwnedCardParameterPreferences>) => {
    updateCardPreferences((current) => ({
      ...current,
      ownedCardParameters: normalizeOwnedCardParameterPreferences({
        ...current.ownedCardParameters,
        ...patch,
      }),
    }));
  }, [updateCardPreferences]);
  const editTemporaryCard = useCallback((instanceId: string) => {
    const card = cardPreferences.temporaryCards.find((item) => item.instanceId === instanceId);
    if (card) {
      setEditingTemporaryCard(card);
    }
  }, [cardPreferences.temporaryCards]);
  const applyTemporaryCard = useCallback((card: UserGameProfileCardRecord) => {
    if (!editingTemporaryCard) {
      return;
    }
    setTemporaryCardActionNotice("");
    const nextCard: TemporaryGameProfileCard = {
      ...card,
      instanceId: editingTemporaryCard.instanceId,
      isExcluded: false,
    };
    updateCardPreferences((current) => {
      const isExistingCard = current.temporaryCards.some((item) => item.instanceId === nextCard.instanceId);
      return {
        ...current,
        temporaryCards: isExistingCard
          ? current.temporaryCards.map((item) => item.instanceId === nextCard.instanceId ? nextCard : item)
          : [...current.temporaryCards, nextCard],
      };
    });
    setEditingTemporaryCard(null);
    setCardPickerValue(null);
  }, [editingTemporaryCard, updateCardPreferences]);
  const deleteTemporaryCard = useCallback(() => {
    if (!editingTemporaryCard) {
      return;
    }
    setTemporaryCardActionNotice("");
    updateCardPreferences((current) => ({
      ...current,
      temporaryCards: current.temporaryCards.filter((card) => card.instanceId !== editingTemporaryCard.instanceId),
    }));
    setEditingTemporaryCard(null);
    setCardPickerValue(null);
  }, [editingTemporaryCard, updateCardPreferences]);
  const closeTemporaryCardEditor = useCallback(() => {
    setEditingTemporaryCard(null);
    setCardPickerValue(null);
  }, []);
  const showCoopLiveSettings = shouldUseCoopLiveSettings(selectedEventType, liveType);
  const scoreLinkedEventPointTarget = isScoreLinkedEventPointTarget(selectedEventType, liveType);
  const targetOptions: BandoriTeamSearchTarget[] = isMedleyEvent
    ? ["score"]
    : scoreLinkedEventPointTarget ? ["eventPoint"] : ["score", "eventPoint"];
  const targetLabels: Record<BandoriTeamSearchTarget, string> = {
    score: targetLabelsT("score"),
    eventPoint: scoreLinkedEventPointTarget ? targetLabelsT("scoreAndEventPoint") : targetLabelsT("eventPoint"),
  };
  const eventSwitcherEvents = useMemo<BandoriEventSwitcherEvent[]>(() => (
    data.events.map((event) => {
      const status = getEventStatus(event, referenceNow);
      return {
        id: event.eventId,
        name: pickEventDisplayName(event, locale),
        startAt: getEventStartAt(event),
        endAt: getEventEndAt(event),
        hasCn: hasBandoriOfficialCnEventContent(event),
        hasJp: Boolean(event.name.jp),
        typeLabel: eventTypesT(event.eventType),
        statusLabel: getEventStatusLabel(status, eventStatusLabels),
        statusTone: status === "ongoing" ? "emerald" : status === "upcoming" ? "blue" : "muted",
      };
    })
  ), [data.events, eventStatusLabels, eventTypesT, locale, referenceNow]);
  const selectedEventBannerUrl = useMemo(() => {
    if (!selectedEvent) {
      return NO_EVENT_BANNER_URL;
    }
    return buildBandoriPublicAssetUrl(
      lookupBandoriEventBanner(
        eventAssetIndex,
        selectedEvent.eventId,
        selectedEventAssetRegion,
      ),
    ) ?? "";
  }, [eventAssetIndex, selectedEvent, selectedEventAssetRegion]);
  const shouldLimitSongsToEventSongs = selectedEventType === "challenge" && liveType === "challenge";
  const medleyEventSongOptions = useMemo(() => {
    const sources: Array<{ source: "CN" | "JP"; id: MedleySongSource }> = [
      { source: "CN", id: "event-cn" },
      { source: "JP", id: "event-jp" },
    ];
    return sources.flatMap(({ source, id }) => {
      const songIds = getMedleyEventSongIdsForSource(selectedEvent, source);
      if (songIds.length !== MEDLEY_SLOT_COUNT) {
        return [];
      }
      return [{
        id,
        title: labelsT("eventSongSource", { source }),
        sourceLabel: source,
        songIds: songIds.map(String) as MedleySongIdTuple,
      }];
    });
  }, [labelsT, selectedEvent]);
  const useEventMedleySongs = useCallback((source: MedleySongSource) => {
    const option = medleyEventSongOptions.find((item) => item.id === source);
    if (!option) {
      return;
    }
    setMedleySongIds(option.songIds);
    setMedleySongSource(option.id);
    writeLivePreferences({ medleySongIds: option.songIds });
  }, [medleyEventSongOptions]);
  const showEventSongPicker = !isMedleyEvent && canShowEventSongPicker(selectedEventType, liveType);
  const eventSongOptions = useMemo(() => {
    if (!showEventSongPicker) {
      return [];
    }

    return getEventSongIds(selectedEvent).flatMap((eventSongId) => {
      const song = data.songs[String(eventSongId)];
      if (!song) {
        return [];
      }

      const sourceLabels: Array<"JP" | "CN"> = [];
      if (selectedEvent?.musicIds.jp.includes(eventSongId)) {
        sourceLabels.push("JP");
      }
      if (selectedEvent?.musicIds.cn.includes(eventSongId)) {
        sourceLabels.push("CN");
      }

      return [{
        id: String(eventSongId),
        title: pickLocalizedName(song.musicTitle, preferredServer, `#${eventSongId}`),
        sourceLabels,
      }];
    });
  }, [
    data.songs,
    showEventSongPicker,
    preferredServer,
    selectedEvent,
  ]);
  const songOptions = useMemo(() => {
    const normalizedSearch = songSearch.trim().toLowerCase();
    const eventSongIdSet = shouldLimitSongsToEventSongs
      ? new Set(eventSongOptions.map((option) => option.id))
      : null;
    const entries = Object.entries(data.songs)
      .flatMap(([id, song]) => {
        if (!song) {
          return [];
        }
        if (eventSongIdSet && !eventSongIdSet.has(id)) {
          return [];
        }
        const title = pickLocalizedName(song.musicTitle, preferredServer, `#${id}`);
        if (normalizedSearch && !(`${id} ${title}`.toLowerCase().includes(normalizedSearch))) {
          return [];
        }
        return [{ id, song, title }];
      })
      .sort((left, right) => Number(right.id) - Number(left.id));
    return entries;
  }, [
    data.songs,
    eventSongOptions,
    preferredServer,
    shouldLimitSongsToEventSongs,
    songSearch,
  ]);
  const selectedSong = songId ? data.songs[songId] ?? null : null;
  const selectedMedleySongs = useMemo(() => (
    medleySongIds.map((id) => data.songs[id] ?? null)
  ), [data.songs, medleySongIds]);
  const medleyDifficulties = useMemo(() => (
    preferredMedleyDifficulties.map((preferred, index) => resolveDifficulty(
      preferred,
      DIFFICULTIES.filter((item) => getSongDifficulty(selectedMedleySongs[index], item)),
    )) as MedleyDifficultyTuple
  ), [preferredMedleyDifficulties, selectedMedleySongs]);
  const activeMedleySong = selectedMedleySongs[activeMedleySongSlot] ?? null;
  const activeMedleyDifficulty = medleyDifficulties[activeMedleySongSlot];
  const activeMedleySongDifficulties = useMemo(() => (
    DIFFICULTIES.filter((item) => getSongDifficulty(activeMedleySong, item))
  ), [activeMedleySong]);
  const selectedSongDifficulties = useMemo(() => (
    DIFFICULTIES.filter((item) => getSongDifficulty(selectedSong, item))
  ), [selectedSong]);
  const difficulty = resolveDifficulty(preferredDifficulty, selectedSongDifficulties);
  const inspectedSlot = activeStep === "song" ? activeMedleySongSlot : 0;
  const showChartCheck = activeStep === "song" || (activeStep === "calculate" && isControl);
  const inspectedSongId = showChartCheck ? (isMedleyEvent ? medleySongIds[inspectedSlot] : songId) : "";
  const inspectedDifficulty = isMedleyEvent ? medleyDifficulties[inspectedSlot] : difficulty;
  const chartWarning = checkedChart?.songId === inspectedSongId && checkedChart.difficulty === inspectedDifficulty
    ? checkedChart.warning : undefined;
  const autoOnlyChart = chartWarning === "manual" && !rankedControlRoom;
  const chartWarningText = chartWarning && controlT(autoOnlyChart ? "skillChordAutoOnly" : "skillChordUnsuitable");
  const chartWarningColor = autoOnlyChart ? "text-[var(--theme-color-semantic-warning-foreground)]"
    : "text-[var(--theme-color-semantic-danger-foreground)]";
  const songChartNotice = (
    <div className="mt-3 grid text-balance text-sm font-semibold">
      {/* Reserve the longest localized notice at the available width, including wrapped lines. */}
      <span aria-hidden="true" className="invisible col-start-1 row-start-1 select-none">{controlT("skillChordAutoOnly")}</span>
      <div role="status" className="col-start-1 row-start-1">
        {chartWarning === null ? (
          <span className="flex items-center gap-1 text-[var(--theme-color-semantic-success-foreground)]">
            <CheckCircle2 aria-hidden="true" className="size-4 shrink-0" />{controlT("chartSuitable")}
          </span>
        ) : chartWarningText ? <span className={chartWarningColor}>{chartWarningText}</span> : null}
      </div>
    </div>
  );
  const allProfiles = useMemo(() => [
    ...data.cloudProfiles.map((profile) => ({
      type: "cloud" as const,
      id: profile.id,
      name: profile.name,
      server: normalizeBandoriServer(profile.server) ?? 0,
      cardCount: profile.cardCount,
      syncedAt: profile.syncedAt,
      updatedAt: profile.updatedAt,
    })),
    ...data.localProfiles.map((profile) => ({
      type: "local" as const,
      id: profile.id,
      name: profile.name,
      server: normalizeBandoriServer(profile.server) ?? 0,
      cardCount: profile.cardCount,
      syncedAt: profile.syncedAt,
      updatedAt: profile.updatedAt,
    })),
  ], [data.cloudProfiles, data.localProfiles]);
  const selectedProfile = profileChoice
    ? allProfiles.find((profile) => profile.type === profileChoice.source && profile.id === profileChoice.id) ?? null
    : null;
  const selectedProfileLabel = profileChoice
    ? selectedProfile?.name ?? labelsT("selectedProfile")
    : labelsT("unselectedProfile");
  const selectedProfilePayload = selectedProfileCacheKey
    ? profilePayloadCache.get(selectedProfileCacheKey) ?? null
    : null;
  const selectedProfileCards = useMemo(() => selectedProfilePayload ? getGameProfileCards(selectedProfilePayload) : [], [selectedProfilePayload]);
  const selectedProfileCardServer = useMemo(() => (
    normalizeBandoriServer(selectedProfilePayload?.bestdoriProfile.server) ?? 0
  ), [selectedProfilePayload]);
  const profileServer = normalizeBandoriServer(selectedProfilePayload?.bestdoriProfile.server) ?? selectedProfile?.server ?? null;
  const formulaServer = profileServer ?? preferredServer;
  const [autoRemainingText, updateAutoAllowance] = useAutoAllowance(userId, selectedProfileCacheKey, profileServer);
  const enteredAllowance = parseNonNegativeInteger(autoRemainingText);
  const exceedsAutoLimit = canAutoLive && enteredAllowance !== null && enteredAllowance > MAX_AUTO_LIVES;
  const autoRemaining = canAutoLive ? (exceedsAutoLimit ? null : enteredAllowance) : 0;
  const invalidIntegerFields = [
    isControl && currentPt === null && controlT("currentPt"),
    isControl && invalidTargetPt && controlT("targetPt"),
    canAutoLive && enteredAllowance === null && controlT("autoAllowance"),
    usesTeamThresholds && minLeaderThreshold === null && labelsT("minLeaderScoreUp"),
    usesTeamThresholds && minPowerThreshold === null && labelsT("minTotalPower"),
  ].filter((field): field is string => typeof field === "string");
  const eventFormula = getEventPointFormula(selectedEvent, formulaServer);
  const searchSongId = isMedleyEvent ? medleySongIds[0] : songId;
  const searchDifficulty = isMedleyEvent ? medleyDifficulties[0] : difficulty;
  const {
    data: selectedServerCards,
    canonicalData: canonicalCards,
  } = useBandoriCardsMaster(selectedProfileCardServer, true, "jp");
  const profileCardMetadata = (selectedServerCards
    ?? EMPTY_CARD_METADATA) as Record<string, CardMetadata | undefined>;
  const canonicalCardMetadata = (canonicalCards
    ?? EMPTY_CARD_METADATA) as Record<string, CardMetadata | undefined>;
  const resultCardMetadata = useMemo(() => (
    canonicalCards ? materializeBandoriCardsMasterForServerWithJpFallback(canonicalCards, resultCardServer) : EMPTY_CARD_METADATA
  ) as Record<string, CardMetadata | undefined>, [canonicalCards, resultCardServer]);
  const selectTemporaryCard = useCallback((value: BandoriCardPickerValue | null) => {
    setCardPickerValue(value);
    if (!value) {
      return;
    }
    const cardId = Math.trunc(value.cardId);
    const existingCard = cardPreferences.temporaryCards.find((card) => card.cardId === cardId);
    if (existingCard) {
      setEditingTemporaryCard(existingCard);
      return;
    }
    const card = createMaxGameProfileCard(
      cardId,
      profileCardMetadata[String(cardId)],
    );
    setEditingTemporaryCard({ ...card, instanceId: crypto.randomUUID() });
  }, [cardPreferences.temporaryCards, profileCardMetadata]);
  const selectedProfileCharacterBonusesById = useMemo(
    () => selectedProfilePayload
      ? toBandoriCharacterBonusMap(buildBandoriCharacterBonuses(
        getGameProfileCharacterPotentials(selectedProfilePayload),
        getGameProfileCharacterMissionBonuses(selectedProfilePayload),
      ))
      : {},
    [selectedProfilePayload],
  );
  const addCurrentEventBonusTemporaryCards = useCallback(() => {
    if (currentEventBonusCardIds.length === 0) {
      return;
    }

    const cardIds = currentEventBonusCardIds;
    setTemporaryCardActionNotice("");
    const candidateTemporaryCards = cardIds.map((cardId) => ({
      ...createMaxGameProfileCard(cardId, profileCardMetadata[String(cardId)]),
      instanceId: crypto.randomUUID(),
    }));
    const { cardsToAdd, skippedDuplicateCount } = selectMissingTemporaryCards(
      cardPreferences,
      candidateTemporaryCards,
    );
    if (skippedDuplicateCount > 0) {
      setTemporaryCardActionNotice(messagesT("duplicateCardsSkipped", { count: skippedDuplicateCount }));
    }
    if (cardsToAdd.length > 0) {
      updateCardPreferences((current) => ({
        ...current,
        temporaryCards: [...current.temporaryCards, ...cardsToAdd],
      }));
    }
  }, [
    cardPreferences,
    currentEventBonusCardIds,
    messagesT,
    profileCardMetadata,
    updateCardPreferences,
  ]);

  const getTeamSearchWorker = useCallback(() => {
    if (workerRef.current) {
      return workerRef.current;
    }

    const worker = createTeamSearchWorker();
    worker.onmessage = (event: MessageEvent<TeamSearchWorkerResponse>) => {
      const callback = workerCallbacksRef.current.get(event.data.requestId);
      if (!callback) {
        return;
      }
      if (event.data.type === "search-progress") {
        callback.onProgress?.(event.data);
        return;
      }
      workerCallbacksRef.current.delete(event.data.requestId);
      callback.cleanup?.();
      callback.resolve(event.data);
    };
    worker.onerror = (event) => {
      const error = new Error(event.message || messagesT("workerStartFailed"));
      workerCallbacksRef.current.forEach((callback) => {
        callback.cleanup?.();
        callback.reject(error);
      });
      workerCallbacksRef.current.clear();
      worker.terminate();
      if (workerRef.current === worker) {
        workerRef.current = null;
      }
    };
    workerRef.current = worker;
    return worker;
  }, [messagesT]);

  const postTeamSearchWorkerMessage = useCallback((
    message: TeamSearchWorkerMessage,
    options?: {
      onProgress?: (response: TeamSearchWorkerProgressResponse) => void;
    },
  ): Promise<TeamSearchWorkerResponse> => (
    new Promise((resolve, reject) => {
      const worker = getTeamSearchWorker();
      workerCallbacksRef.current.set(message.requestId, {
        resolve,
        reject,
        onProgress: options?.onProgress,
      });
      worker.postMessage(message);
    })
  ), [getTeamSearchWorker]);

  const postPreparationMessage = useCallback((
    message: Exclude<TeamSearchWorkerMessage, { type: "search" }>, isActive: () => boolean,
  ) => postTeamSearchWorkerMessage(message).catch((error: unknown) => {
    // Stopping a synchronous search also terminates queued chart requests.
    if (isActive() && error instanceof DOMException && error.name === "AbortError") return postTeamSearchWorkerMessage(message);
    throw error;
  }), [postTeamSearchWorkerMessage]);

  // A synchronous WASM search cannot service a posted cancellation message.
  function stopControlSearch(reason: "cancelled" | "incomplete") {
    const requestId = controlRequestRef.current;
    if (!requestId || !workerCallbacksRef.current.has(requestId)) return;
    controlRequestRef.current = null;
    if (workerRef.current) {
      workerRef.current.onmessage = null;
      workerRef.current.onerror = null;
      workerRef.current.terminate();
    }
    workerRef.current = null;
    const stopped = new DOMException(reason, "AbortError");
    workerCallbacksRef.current.forEach(callback => {
      callback.cleanup?.();
      callback.reject(stopped);
    });
    workerCallbacksRef.current.clear();
    setControlStopNotice(reason);
  }

  useEffect(() => () => {
    workerRef.current?.terminate();
    workerRef.current = null;
    workerCallbacksRef.current.forEach((callback) => callback.cleanup?.());
    workerCallbacksRef.current.clear();
  }, []);

  useEffect(() => {
    if (!submitting || calculationStartedAt === null) {
      return undefined;
    }
    const intervalId = window.setInterval(() => {
      setCalculationNow(Date.now());
    }, 1000);
    return () => window.clearInterval(intervalId);
  }, [calculationStartedAt, submitting]);

  const loadData = useCallback(async () => {
    const requestId = ++loadDataRequestRef.current;
    if (
      (!masterEventsLoaded && masterEventsError === null)
      || (!masterMusicLoaded && masterMusicError === null)
    ) {
      return;
    }
    if (masterEvents.length === 0 || !masterMusic) {
      setLoading(false);
      setError(masterEventsError?.message || masterMusicError?.message || errorsT("loadFailed"));
      return;
    }
    setLoading(true);
    setError("");
    try {
      const [cloudProfiles, localProfiles, charactersResponse, skillsResponse] = await Promise.all([
        requestJson<CloudGameProfileSummary[]>("/api/account/game-profiles", undefined, true, requestMessages),
        listLocalGameProfiles(),
        requestJson<{ payload: Record<string, CharacterMaster | undefined> }>("/api/bandori/master/characters", undefined, false, requestMessages),
        requestJson<{ payload: Record<string, SkillMaster | undefined> }>("/api/bandori/master/skills", undefined, false, requestMessages),
      ]);
      if (requestId !== loadDataRequestRef.current) return;
      const supportedEvents = masterEvents.filter((event) => SUPPORTED_EVENT_TYPES.has(event.eventType));
      setData({
        cloudProfiles,
        localProfiles,
        events: supportedEvents,
        songs: masterMusic,
        characters: charactersResponse.payload,
        skills: skillsResponse.payload,
      });
      const savedProfile = readProfilePreference(userId);
      setProfileChoice((current) => resolveProfileChoice(current, savedProfile, cloudProfiles, localProfiles));
    } catch (loadError) {
      if (requestId === loadDataRequestRef.current) {
        setError(loadError instanceof Error ? loadError.message : errorsT("loadFailed"));
      }
    } finally {
      if (requestId === loadDataRequestRef.current) setLoading(false);
    }
  }, [
    errorsT,
    masterEvents,
    masterEventsError,
    masterEventsLoaded,
    masterMusic,
    masterMusicError,
    masterMusicLoaded,
    requestMessages,
    userId,
  ]);

  const retryLoadData = useCallback(() => {
    setError("");
    setLoading(true);
    if (masterEvents.length === 0 || !masterMusic) {
      if (masterEvents.length === 0) {
        refreshMasterEvents();
      }
      if (!masterMusic) {
        refreshMasterMusic();
      }
      return;
    }
    void loadData();
  }, [
    loadData,
    masterEvents.length,
    masterMusic,
    refreshMasterEvents,
    refreshMasterMusic,
  ]);

  useEffect(() => {
    // This starts account/master requests; loadData guards commits with a request generation.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadData();
    return () => { loadDataRequestRef.current += 1; };
  }, [loadData]);

  useEffect(() => {
    const requestId = crypto.randomUUID();
    let active = true;
    const preloadSongs = isMedleyEvent
      ? calculationMedleySongIds.map((id, index) => ({ songId: Number(id), difficulty: medleyDifficulties[index] }))
      : undefined;
    const canPreloadCharts = isMedleyEvent
      ? calculationMedleySongIds.every((id) => id && Number.isFinite(Number(id)))
      : Boolean(songId);
    // Mark the new Worker preload pending before accepting its asynchronous response.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPreloadState((current) => ({
      ...current,
      master: current.master === "ready" ? "ready" : "loading",
      chart: canPreloadCharts ? "loading" : "idle",
      eventBonus: "ready",
      message: "",
    }));

    const preload: TeamSearchWorkerMessage = {
      type: "preload",
      requestId,
      messages: workerMessages,
      song: !isMedleyEvent && songId ? { songId: Number(songId), difficulty } : undefined,
      songs: preloadSongs,
    };
    void postPreparationMessage(preload, () => active)
      .then((response) => {
        if (!active || response.type !== "preload") {
          return;
        }
        if (response.ok) {
          setPreloadState((current) => ({
            ...current,
            master: "ready",
            chart: canPreloadCharts ? "ready" : "idle",
            eventBonus: "ready",
            message: "",
          }));
        } else {
          setPreloadState((current) => ({
            ...current,
            master: current.master === "ready" ? "ready" : "error",
            chart: canPreloadCharts ? "error" : "idle",
            eventBonus: "ready",
            message: response.error,
          }));
        }
      })
      .catch((preloadError) => {
        if (!active) {
          return;
        }
        setPreloadState((current) => ({
          ...current,
          master: current.master === "ready" ? "ready" : "error",
          chart: canPreloadCharts ? "error" : "idle",
          eventBonus: "ready",
          message: preloadError instanceof Error ? preloadError.message : errorsT("preloadFailed"),
        }));
      });

    return () => {
      active = false;
    };
  }, [difficulty, errorsT, isMedleyEvent, medleyDifficulties, calculationMedleySongIds, postPreparationMessage, songId, workerMessages]);

  useEffect(() => {
    if (!inspectedSongId) return;
    let active = true;
    const song = { songId: Number(inspectedSongId), difficulty: inspectedDifficulty };
    void postPreparationMessage({ type: "check-chart", requestId: crypto.randomUUID(), song, messages: workerMessages }, () => active)
      .then(response => {
        if (active) setCheckedChart(response.ok && response.type === "check-chart"
          ? { songId: inspectedSongId, difficulty: inspectedDifficulty, warning: response.warning } : null);
      })
      .catch(() => { if (active) setCheckedChart(null); });
    return () => { active = false; };
  }, [inspectedSongId, inspectedDifficulty, postPreparationMessage, workerMessages]);

  useEffect(() => {
    if (!profileChoice) {
      // No profile request can be active without a selection.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setPreloadState((current) => ({ ...current, profile: "idle" }));
      return;
    }

    const cacheKey = `${profileChoice.source}:${profileChoice.id}`;
    if (profilePayloadCache.has(cacheKey)) {
      setPreloadState((current) => ({ ...current, profile: "ready", message: "" }));
      return;
    }

    let active = true;
    setPreloadState((current) => ({ ...current, profile: "loading", message: "" }));
    const profilePayloadPromise = profileChoice.source === "cloud"
      ? requestJson<GameProfilePayloadResponse>(
        `/api/account/game-profiles/${profileChoice.id}/payload`,
        undefined,
        true,
        requestMessages,
      ).then((response) => decodeCompressedGameProfilePayload(response.compressed))
      : readLocalGameProfilePayload(profileChoice.id);

    void profilePayloadPromise
      .then((profilePayload) => {
        if (active) {
          setProfilePayloadCache((current) => new Map(current).set(cacheKey, profilePayload));
          setPreloadState((current) => ({ ...current, profile: "ready", message: "" }));
        }
      })
      .catch((profileError) => {
        if (active) {
          setPreloadState((current) => ({
            ...current,
            profile: "error",
            message: profileError instanceof Error ? profileError.message : errorsT("profileLoadFailed"),
          }));
        }
      });

    return () => {
      active = false;
    };
  }, [errorsT, profileChoice, profilePayloadCache, requestMessages]);

  useEffect(() => {
    // Card preferences live in browser storage and are scoped to the selected profile.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setCardPreferences(readCardPreferences(selectedProfileCacheKey));
    setIsCardPickerOpen(false);
    setCardPickerValue(null);
    setEditingTemporaryCard(null);
  }, [selectedProfileCacheKey]);

  const [previousIsMedleyEvent, setPreviousIsMedleyEvent] = useState(isMedleyEvent);
  if (previousIsMedleyEvent !== isMedleyEvent) {
    setPreviousIsMedleyEvent(isMedleyEvent);
    if (isMedleyEvent) {
      setResultLimit("1");
      setMaxSearchDurationSeconds(DEFAULT_MEDLEY_SEARCH_DURATION_SECONDS);
    } else {
      setResultLimit((current) => (current === "1" ? "10" : current));
      setMaxSearchDurationSeconds((current) => (
        current === DEFAULT_MEDLEY_SEARCH_DURATION_SECONDS ? DEFAULT_SEARCH_DURATION_SECONDS : current
      ));
    }
  }

  if (isMedleyEvent && medleySongSource !== "custom") {
    const option = medleyEventSongOptions.find((item) => item.id === medleySongSource);
    if (!option) {
      setMedleySongSource("custom");
    } else if (option.songIds.some((id, index) => id !== medleySongIds[index])) {
      setMedleySongIds(option.songIds);
    }
  }

  if (!targetOptions.includes(target)) {
    setTarget(targetOptions.includes("eventPoint") ? "eventPoint" : targetOptions[0]);
  }

  if (shouldLimitSongsToEventSongs && eventSongOptions.length > 0
    && !eventSongOptions.some((option) => option.id === songId)) {
    setSongId(eventSongOptions[0].id);
  }

  const resultEventPointMode = useMemo(() => {
    const singleResult = result && !isMedleySearchResponse(result)
      ? result.results.find((item) => item.eventPointOptions.mode !== "none")
      : undefined;
    return singleResult?.eventPointOptions.mode ?? "none";
  }, [result]);
  const resultIsMedley = result !== null && isMedleySearchResponse(result);
  const resultMedleyLiveBoostCount = Number(resultLiveBoostCount) as MedleyLiveBoostCount;
  const isPreloadReady = preloadState.master === "ready"
    && preloadState.chart === "ready"
    && preloadState.eventBonus === "ready"
    && preloadState.profile === "ready";
  const isPreloadLoading = preloadState.master === "loading"
    || preloadState.chart === "loading"
    || preloadState.eventBonus === "loading"
    || preloadState.profile === "loading";
  const preloadStatusMessage = preloadState.message || (
    isPreloadLoading ? statesT("preparingData") : ""
  );
  const calculationElapsedSeconds = submitting && calculationStartedAt !== null && calculationNow !== null
    ? Math.max(0, Math.floor((calculationNow - calculationStartedAt) / 1000))
    : 0;
  const calculationElapsedLabel = formatDurationLabel(calculationElapsedSeconds);
  const medleySearchDurationLabel = formatDurationLabel(Number(
    medleyResultInputSnapshot?.maxSearchDurationSeconds ?? DEFAULT_MEDLEY_SEARCH_DURATION_SECONDS,
  ));
  const displayedResultIsMedley = result !== null && isMedleySearchResponse(result);
  const displayedMedleySongs = useMemo(() => {
    const sourceSongIds = displayedResultIsMedley && medleyResultInputSnapshot
      ? medleyResultInputSnapshot.medleySongIds
      : medleySongIds;
    return sourceSongIds.map((id) => data.songs[id] ?? null);
  }, [data.songs, displayedResultIsMedley, medleyResultInputSnapshot, medleySongIds]);
  const resultProofStatusLabel = result ? getSearchProofStatusLabel(result, proofT) : null;
  const displayedSearchResults = useMemo(() => {
    if (!result) {
      return [];
    }
    return isMedleySearchResponse(result) ? result.candidates.slice(0, 1) : result.results;
  }, [result]);
  const additionalMedleyCandidates = useMemo(() => {
    if (!result || !isMedleySearchResponse(result)) {
      return [];
    }
    return result.candidates.slice(1).filter((candidate) => (
      candidate.rank !== result.maximumScoreCandidate?.rank
    ));
  }, [result]);
  async function handleCalculate() {
    if (!profileChoice) {
      setResultError(errorsT("selectProfile"));
      setActiveStep("profile");
      return;
    }
    if (isMedleyEvent && !calculationMedleySongIds.every((id) => id && Number.isFinite(Number(id)))) {
      setResultError(errorsT(fullMedley ? "selectMedleySongs" : "selectSong"));
      setActiveStep("song");
      return;
    }
    if (!isMedleyEvent && !songId) {
      setResultError(errorsT("selectSong"));
      setActiveStep("song");
      return;
    }

    const searchDurationSeconds = isControl ? 30 : parseSearchDurationSeconds(maxSearchDurationSeconds);
    if (searchDurationSeconds === null) {
      setResultError(errorsT("invalidTimeLimit", {
        min: MIN_SEARCH_DURATION_SECONDS,
        max: MAX_SEARCH_DURATION_SECONDS,
      }));
      setActiveStep("calculate");
      return;
    }

    if (!isPreloadReady) {
      setResultError(preloadStatusMessage || errorsT("dataNotReady"));
      return;
    }
    const profilePayload = profilePayloadCache.get(selectedProfileCacheKey);
    if (!profilePayload) {
      setResultError(errorsT("profileNotReady"));
      return;
    }

    const medleyInputSnapshot: MedleyResultInputSnapshot | null = fullMedley
      ? {
        medleySongIds: [...medleySongIds] as MedleySongIdTuple,
        medleyDifficulties: [...medleyDifficulties] as MedleyDifficultyTuple,
        maxSearchDurationSeconds: String(searchDurationSeconds),
      }
      : null;
    let constraints: TeamSearchWorkerRequest["calculation"]["constraints"];
    if (usesTeamThresholds) {
      const nextConstraints: NonNullable<TeamSearchWorkerRequest["calculation"]["constraints"]> = {};
      if (minLeaderThreshold === null || minPowerThreshold === null) {
        setActiveStep("calculate");
        return;
      }
      if (minLeaderThreshold > 0) nextConstraints.minLeaderScoreUpPercent = minLeaderThreshold;
      if (minPowerThreshold > 0) nextConstraints.minTotalPower = minPowerThreshold;
      constraints = Object.keys(nextConstraints).length > 0 ? nextConstraints : undefined;
    }

    if (isControl && (currentPt === null || targetPt === null || autoRemaining === null)) return;
    const scoreControl: TeamSearchWorkerRequest["calculation"]["scoreControl"] = isControl && currentPt !== null && targetPt !== null && autoRemaining !== null
      ? {
        currentPt, targetPt, finishOnly: !allowApproachBoost, allowAutoFinishBoost: autoRemaining > 0 && allowAutoFinishBoost, autoRemaining,
        versusPlacement: selectedEventType === "versus" ? (controlPlacement === "5" ? 5 : 4) : undefined,
      }
      : undefined;
    const requestId = crypto.randomUUID();
    controlRequestRef.current = scoreControl ? requestId : null;
    const timeout = scoreControl ? window.setTimeout(() => stopControlSearch("incomplete"), searchDurationSeconds * 1000) : null;
    setPendingCalculation(scoreControl ? "scoreControl" : "maximize");
    const startedAt = Date.now();
    setCalculationStartedAt(startedAt);
    setCalculationNow(startedAt);
    setResultError("");
    setResult(null);
    setControlRun(null);
    setResultCardServer(selectedProfileCardServer);
    setControlStopNotice(null);
    setMedleyProgress(null);
    setMedleyResultInputSnapshot(medleyInputSnapshot);
    const shouldShowMedleyProgress = !isMedleyEvent || medleyCalculationMode === "maximize";
    try {
      const response = await postTeamSearchWorkerMessage({
        type: "search",
        requestId,
        messages: workerMessages,
        profilePayload,
        event: {
          eventType: selectedEventType,
          formula: eventFormula,
          baseBonus: eventBonus,
          bonusOverride: undefined,
        },
        live: {
          type: isMedleyEvent ? "free" : liveType,
          roomPower: roomPower.trim() ? Number(roomPower) : undefined,
          otherPlayersAveragePower: otherPlayersAveragePower.trim() ? Number(otherPlayersAveragePower) : undefined,
          useSpecialRoomBonus,
          encoreSkillSource,
          liveBoostCount: Number(liveBoostCount) as TeamSearchWorkerRequest["live"]["liveBoostCount"],
          challengeCpCost: Number(challengeCpCost) as TeamSearchWorkerRequest["live"]["challengeCpCost"],
          otherPlayerSkills: isControl ? undefined : otherPlayers.map((player) => ({
            skillId: Number(player.skillId),
            skillLevel: Number(player.skillLevel),
            conditionSatisfied: player.conditionSatisfied === true,
          })),
        },
        song: {
          songId: Number(searchSongId),
          difficulty: searchDifficulty,
          perfectRate: Math.max(0, Math.min(1, Number(perfectRate) / 100)),
          perfectRatePercentText: perfectRate,
        },
        songs: medleyInputSnapshot
          ? medleyInputSnapshot.medleySongIds.map((id, index) => ({
            songId: Number(id),
            difficulty: medleyInputSnapshot.medleyDifficulties[index],
          }))
          : undefined,
        cards: {
          excludedCardIds: cardPreferences.excludedCardIds,
          ownedCardParameters: cardPreferences.ownedCardParameters,
          temporaryCards: cardPreferences.temporaryCards.map((card) => ({
            ...card,
            cardInstanceKey: `temporary:${card.instanceId}`,
          })),
        },
        calculation: {
          target: isControl ? (rankedControlRoom || medleyFirstSong ? "score" : "eventPoint") : isMedleyEvent ? "score" : target,
          scoreControl,
          resultLimit: isMedleyEvent ? 1 : Number(resultLimit),
          maxSearchDurationMs: searchDurationSeconds * 1000,
          scoreControlDeadlineMs: scoreControl ? startedAt + searchDurationSeconds * 1000 : undefined,
          medleyMode: fullMedley ? medleyCalculationMode : undefined,
          constraints,
        },
      }, {
        onProgress: shouldShowMedleyProgress
          ? (progressResponse) => {
            setMedleyProgress(progressResponse.progress);
            setActiveStep("calculate");
          }
          : undefined,
      });
      if (!response.ok) {
        throw new Error(response.inputIssue ? errorsT(searchInputMessageKey(response.inputIssue)) : response.error);
      }
      if (response.type !== "search") {
        throw new Error(errorsT("invalidWorkerResponse"));
      }
      setResultLiveBoostCount(liveBoostCount);
      setResultChallengeCpCost(challengeCpCost);
      setResultPlacement("1");
      setResultFestivalResult("win");
      if (response.result.kind === "scoreControl") {
        setControlRun({ result: response.result, eventType: selectedEventType, liveType, perfectRate });
      } else {
        setMedleyResultInputSnapshot(isMedleySearchResponse(response.result) ? medleyInputSnapshot : null);
        setResult(response.result);
        setActiveStep("calculate");
      }
      setMedleyProgress(null);
    } catch (calculateError) {
      setResult(null);
      setMedleyProgress(null);
      if (!(calculateError instanceof DOMException && calculateError.name === "AbortError")) {
        setResultError(calculateError instanceof Error ? calculateError.message : errorsT("calculateFailed"));
      }
    } finally {
      if (timeout !== null) window.clearTimeout(timeout);
      controlRequestRef.current = null;
      setPendingCalculation(null);
      setCalculationStartedAt(null);
      setCalculationNow(null);
    }
  }

  if (loading) {
    return <AccountLoadingState message={teamT("loadingPage")} />;
  }
  if (error) {
    return (
      <div className="space-y-4">
        <AccountErrorState message={error} />
        <RetryButton onClick={retryLoadData} />
      </div>
    );
  }

  const isEditingTemporaryCardPersisted = editingTemporaryCard
    ? cardPreferences.temporaryCards.some((card) => card.instanceId === editingTemporaryCard.instanceId)
    : false;

  return (
    <div className="space-y-6">
      <div className="overflow-x-auto border-b border-[var(--theme-color-border-subtle)]">
        <div className="flex min-w-max justify-end gap-1">
          {STEPS.map((step) => (
            <StepButton key={step.id} step={step} active={activeStep === step.id} onClick={() => setActiveStep(step.id)} />
          ))}
        </div>
      </div>

      {activeStep === "event" ? (
        <section className="space-y-5">
          <BandoriEventSwitcher
            title={selectedEvent ? pickEventDisplayName(selectedEvent, locale) : statesT("noEvent")}
            events={eventSwitcherEvents}
            selectedEventId={selectedEventSwitcherId}
            onSelectedEventIdChange={setSelectedEventId}
            bannerUrl={selectedEventBannerUrl}
            bannerLoading={eventAssetIndexLoading}
            bannerError={eventAssetIndexError}
            startText={selectedEvent ? `${formatDate(getEventStartAt(selectedEvent), locale, termsT("notSet"))} (CN)` : null}
            endText={selectedEvent ? `${formatDate(getEventEndAt(selectedEvent), locale, termsT("notSet"))} (CN)` : null}
            recommendedEventId={recommendedEvent ? String(recommendedEvent.eventId) : null}
            recommendedLabel={recommendedEvent ? getEventStatusLabel(recommendedEventStatus, eventStatusLabels) : eventStatusT("recommended")}
            allowNoEvent
            noEventLabel={statesT("noEvent")}
          />
          <EventBonusPanel
            eventType={selectedEventType}
            eventBonus={eventBonus}
            eventBonusLoading={eventBonusLoading}
            eventBonusError={eventBonusError}
            characters={data.characters}
            skills={data.skills}
            cardMetadata={canonicalCardMetadata}
            formulaLabel={`V${eventFormula + 1}`}
          />
        </section>
      ) : null}

      {activeStep === "live" ? (
        <section className="space-y-5">
          <FieldRow label={labelsT("type")}>
            {isMedleyEvent ? (
              <Segment value="medley" options={["medley"]} onChange={() => undefined} labels={{ medley: liveLabelsT("medley") }} />
            ) : (
              <Segment value={liveType} options={availableLiveTypes} onChange={updateLiveType} labels={liveTypeLabels} />
            )}
          </FieldRow>
          {showCoopLiveSettings ? (
            <MultiLiveSettingsPanel
              averagePower={otherPlayersAveragePower}
              onAveragePowerChange={updateOtherPlayersAveragePower}
              encoreSkillSource={encoreSkillSource}
              onEncoreSkillSourceChange={updateEncoreSkillSource}
              otherPlayers={otherPlayers}
              onOtherPlayersChange={updateOtherPlayers}
              skills={data.skills}
            />
          ) : null}
        </section>
      ) : null}

      {activeStep === "song" ? (
        <section className="space-y-5">
          {isMedleyEvent ? (
            <>
              <div className="rounded-2xl border border-[var(--theme-color-semantic-info-border)] bg-[var(--theme-color-panel-background)] p-4 shadow-xs">
                <div className="grid gap-3 lg:grid-cols-3">
                  {medleySongIds.map((slotSongId, index) => {
                    const slotSong = data.songs[slotSongId] ?? null;
                    const active = activeMedleySongSlot === index;
                    return (
                      <button
                        type="button"
                        key={index}
                        onClick={() => setActiveMedleySongSlot(index)}
                        className={`min-h-28 rounded-2xl border p-4 text-left transition ${
                          active
                            ? "border-[var(--theme-color-selection-subtle-ring)] bg-[var(--theme-color-selection-subtle-background)] ring-2 ring-[var(--theme-color-selection-subtle-ring)]"
                            : "border-[var(--theme-color-border-subtle)] bg-[var(--theme-color-control-background)] hover:border-[var(--theme-color-action-secondary-border)]"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-3">
                          <div className="text-xs font-bold text-[var(--theme-color-text-muted)]">{labelsT("firstSong", { index: index + 1 })}</div>
                          <SongDifficultyLevelBadge difficulty={medleyDifficulties[index]} song={slotSong} className="h-6 w-6 text-xs" />
                        </div>
                        <div className="mt-2 flex min-w-0 items-start gap-2">
                          <div className="line-clamp-2 min-w-0 text-base font-bold text-[var(--theme-color-text-default)]">
                            {slotSong
                              ? pickLocalizedName(
                                  slotSong.musicTitle,
                                  preferredServer,
                                  `#${slotSongId}`,
                                )
                              : labelsT("unselectedSong")}
                          </div>
                        </div>
                        <div className="mt-2 text-xs font-semibold text-[var(--theme-color-text-muted)]">#{slotSongId}</div>
                      </button>
                    );
                  })}
                </div>
                <div className="mt-4 grid gap-4 lg:grid-cols-[1fr_16rem] lg:items-end">
                  <div className="space-y-2">
                    <div className="text-xs font-semibold text-[var(--theme-color-text-muted)]">{labelsT("difficulty")}</div>
                    <SongDifficultyPicker
                      value={activeMedleyDifficulty}
                      options={activeMedleySongDifficulties.length ? activeMedleySongDifficulties : DIFFICULTIES}
                      song={activeMedleySong}
                      onChange={(nextDifficulty) => updateMedleyDifficulty(activeMedleySongSlot, nextDifficulty)}
                    />
                  </div>
                  <label className="space-y-2">
                    <span className="block text-xs font-semibold text-[var(--theme-color-text-muted)]">{labelsT("perfectRate")}</span>
                    <TextInput value={perfectRate} onChange={(event) => updatePerfectRate(event.target.value)} inputMode="decimal" />
                  </label>
                </div>
                {songChartNotice}
              </div>
              <FieldRow label={labelsT("songSearchFor", { index: activeMedleySongSlot + 1 })}>
                <TextInput value={songSearch} onChange={(event) => setSongSearch(event.target.value)} placeholder={labelsT("songSearchPlaceholder")} />
              </FieldRow>
              {medleyEventSongOptions.length > 0 ? (
                <FieldRow label={labelsT("eventSongs")}>
                  <MedleyEventSongQuickPicker
                    options={medleyEventSongOptions}
                    selectedSource={medleySongSource}
                    onSelect={useEventMedleySongs}
                  />
                </FieldRow>
              ) : null}
              <div className="grid gap-2 text-sm sm:grid-cols-[9rem_1fr] sm:items-start">
                <span className="font-semibold text-[var(--theme-color-text-muted)]">{labelsT("song")}</span>
                <SongOptionList
                  options={songOptions}
                  selectedSongId={medleySongIds[activeMedleySongSlot]}
                  onSelect={(nextSongId) => updateMedleySongId(activeMedleySongSlot, nextSongId)}
                />
              </div>
            </>
          ) : (
            <>
              <div className="rounded-2xl border border-[var(--theme-color-semantic-info-border)] bg-[var(--theme-color-panel-background)] p-4 shadow-xs">
                <div className="text-lg font-bold text-[var(--theme-color-text-default)]">{selectedSong ? pickLocalizedName(selectedSong.musicTitle, preferredServer, `#${songId}`) : labelsT("unselectedSong")}</div>
                {selectedSong && pickLocalizedName(selectedSong.bandName, preferredServer) ? (
                  <div className="mt-1 text-sm text-[var(--theme-color-text-muted)]">{pickLocalizedName(selectedSong.bandName, preferredServer)}</div>
                ) : null}
                <div className="mt-4 grid gap-4 lg:grid-cols-[1fr_16rem] lg:items-end">
                  <div className="space-y-2">
                    <div className="text-xs font-semibold text-[var(--theme-color-text-muted)]">{labelsT("difficulty")}</div>
                    <SongDifficultyPicker
                      value={difficulty}
                      options={selectedSongDifficulties.length ? selectedSongDifficulties : DIFFICULTIES}
                      song={selectedSong}
                      onChange={updateDifficulty}
                    />
                  </div>
                  <label className="space-y-2">
                    <span className="block text-xs font-semibold text-[var(--theme-color-text-muted)]">{labelsT("perfectRate")}</span>
                    <TextInput value={perfectRate} onChange={(event) => updatePerfectRate(event.target.value)} inputMode="decimal" />
                  </label>
                </div>
                {songChartNotice}
              </div>
              <FieldRow label={labelsT("songSearch")}>
                <TextInput value={songSearch} onChange={(event) => setSongSearch(event.target.value)} placeholder={labelsT("songSearchPlaceholder")} />
              </FieldRow>
              {eventSongOptions.length > 0 ? (
                <FieldRow label={labelsT("eventSongs")}>
                  <EventSongQuickPicker songs={eventSongOptions} selectedSongId={songId} onSelect={updateSongId} />
                </FieldRow>
              ) : null}
              <div className="grid gap-2 text-sm sm:grid-cols-[9rem_1fr] sm:items-start">
                <span className="font-semibold text-[var(--theme-color-text-muted)]">{labelsT("song")}</span>
                <SongOptionList options={songOptions} selectedSongId={songId} onSelect={updateSongId} />
              </div>
            </>
          )}
        </section>
      ) : null}

      {activeStep === "profile" ? (
        <section className="space-y-5">
          <div className="grid gap-3 md:grid-cols-2">
            {allProfiles.map((profile) => {
              const selected = profileChoice?.source === profile.type && profileChoice.id === profile.id;
              return (
                <button
                  type="button"
                  key={`${profile.type}:${profile.id}`}
                  onClick={() => updateProfileChoice({ source: profile.type, id: profile.id })}
                  className={`rounded-2xl border bg-[var(--theme-color-control-background)] p-4 text-left shadow-xs transition ${
                    selected ? "border-[var(--theme-color-selection-subtle-ring)] ring-2 ring-[var(--theme-color-selection-subtle-ring)]" : "border-[var(--theme-color-border-subtle)] hover:border-[var(--theme-color-action-secondary-border)]"
                  }`}
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-2 font-bold text-[var(--theme-color-text-default)]">
                      <BandoriServerIcon
                        server={profile.server}
                        className="h-5 w-5 shadow-[0_1px_3px_rgba(15,23,42,0.18)]"
                      />
                      <span className="min-w-0 wrap-break-word">{profile.name}</span>
                    </div>
                    <span className="rounded-full bg-[var(--theme-color-panel-background)] px-3 py-1 text-xs font-semibold text-[var(--theme-color-text-muted)]">
                      {profile.type === "cloud" ? labelsT("cloud") : labelsT("local")}
                    </span>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-sm text-[var(--theme-color-text-muted)]">
                    <span>{labelsT("cardCount", { count: profile.cardCount })}</span>
                    <span>{labelsT("lastSynced", { date: formatProfileSyncDate(profile.syncedAt ?? profile.updatedAt, locale, statesT("none")) })}</span>
                  </div>
                </button>
              );
            })}
          </div>
          {profileChoice ? (
            <TeamBuilderCardPreferencesPanel
              cacheScopeKey={selectedProfileCacheKey}
              profileCards={selectedProfileCards}
              preferences={cardPreferences}
              cardMetadata={profileCardMetadata}
              canonicalCardMetadata={canonicalCardMetadata}
              characters={data.characters}
              skills={data.skills}
              characterBonusesById={selectedProfileCharacterBonusesById}
              displayServer={selectedProfileCardServer}
              currentEventBonusCardCount={currentEventBonusCardIds.length}
              temporaryCardActionNotice={temporaryCardActionNotice}
              onAddTemporary={() => {
                setTemporaryCardActionNotice("");
                setCardPickerValue(null);
                setIsCardPickerOpen(true);
              }}
              onAddCurrentEventCards={addCurrentEventBonusTemporaryCards}
              onEditTemporary={editTemporaryCard}
              onClearTemporaryCards={clearTemporaryCards}
              onUpdateOwnedCardParameters={updateOwnedCardParameters}
              onToggleExcludedCard={toggleExcludedCard}
              onBulkSetExcludedCards={bulkSetExcludedCards}
            />
          ) : null}
        </section>
      ) : null}

      {activeStep === "calculate" ? (
        <section className="space-y-5">
          <div className="grid gap-3 lg:grid-cols-3">
            <div className="rounded-2xl border border-[var(--theme-color-border-subtle)] bg-[var(--theme-color-panel-background)] p-4">
              <div className="text-xs font-semibold text-[var(--theme-color-text-muted)]">{labelsT("event")}</div>
              <div className="mt-1 font-bold text-[var(--theme-color-text-default)]">{selectedEvent ? pickEventDisplayName(selectedEvent, locale) : statesT("noEvent")}</div>
            </div>
            <div className="rounded-2xl border border-[var(--theme-color-border-subtle)] bg-[var(--theme-color-panel-background)] p-4">
              <div className="text-xs font-semibold text-[var(--theme-color-text-muted)]">{isMedleyEvent ? liveLabelsT("medley") : labelsT("song")}</div>
              {isMedleyEvent ? (
                <div className="mt-2 space-y-1">
                  {calculationMedleySongIds.map((slotSongId, index) => (
                    <div key={index} className="flex min-w-0 items-center gap-2 text-sm">
                      <span className="shrink-0 font-bold text-[var(--theme-color-text-muted)]">{index + 1}</span>
                      <span className="min-w-0 truncate font-bold text-[var(--theme-color-text-default)]">
                        {pickLocalizedName(
                          data.songs[slotSongId]?.musicTitle,
                          preferredServer,
                          `#${slotSongId}`,
                        )}
                      </span>
                      <SongDifficultyLevelBadge
                        difficulty={medleyDifficulties[index]}
                        song={data.songs[slotSongId] ?? null}
                        className="h-6 w-6 text-xs"
                      />
                    </div>
                  ))}
                </div>
              ) : (
                <div className="mt-1 flex min-w-0 items-center gap-2">
                  <div className="min-w-0 truncate font-bold text-[var(--theme-color-text-default)]">{selectedSong ? pickLocalizedName(selectedSong.musicTitle, preferredServer, `#${songId}`) : labelsT("unselected")}</div>
                  {selectedSong ? (
                    <SongDifficultyLevelBadge difficulty={difficulty} song={selectedSong} className="h-6 w-6" />
                  ) : null}
                </div>
              )}
            </div>
            <div className="rounded-2xl border border-[var(--theme-color-border-subtle)] bg-[var(--theme-color-panel-background)] p-4">
              <div className="text-xs font-semibold text-[var(--theme-color-text-muted)]">{labelsT("profile")}</div>
              <div className="mt-1 flex min-w-0 items-center gap-2 font-bold text-[var(--theme-color-text-default)]">
                {selectedProfile ? (
                  <BandoriServerIcon
                    server={selectedProfile.server}
                    className="h-5 w-5 shadow-[0_1px_3px_rgba(15,23,42,0.18)]"
                  />
                ) : null}
                <span className="min-w-0 wrap-break-word">{selectedProfileLabel}</span>
              </div>
            </div>
          </div>
          <div className="grid gap-4 rounded-2xl border border-[var(--theme-color-border-subtle)] bg-[var(--theme-color-panel-background)] p-4">
            <fieldset disabled={submitting} className="grid min-w-0 gap-4">
              <FieldRow label={labelsT("mode")} group>
                {controlEvent ? (
                  <div className="flex">
                    <Segment
                      value={isControl ? "scoreControl" : "maximize"}
                      notice={controlAvailable ? undefined : { option: "scoreControl", message: controlT("freeLiveRequired") }}
                      options={["maximize", "scoreControl"]}
                      onChange={setSingleMode}
                      labels={{ maximize: calculationModesT("maximize"), scoreControl: controlT("mode") }}
                    />
                  </div>
                ) : (
                  <Segment value="maximize" options={["maximize"]} onChange={() => undefined} labels={medleyCalculationModeLabels} />
                )}
              </FieldRow>
              {isControl ? (
                <>
                  {medleyFirstSong || selectedEventType === "festival" || selectedEventType === "live_try" ? (
                    <FieldRow label={controlT("settlement")} group>
                      <span className="font-semibold">
                        {controlT(medleyFirstSong ? "firstSongSettlement" : selectedEventType === "festival" ? "festivalSettlement" : "liveGoalReward")}
                      </span>
                    </FieldRow>
                  ) : null}
                  {selectedEventType === "versus" ? (
                    <FieldRow label={controlT("versusPlacement")} group>
                      <div className="flex items-center gap-1">
                        <Segment value={controlPlacement} options={["4", "5"]} labels={RESULT_PLACEMENT_LABELS}
                          onChange={value => { setControlPlacement(value); writeLivePreferences({ controlPlacement: value }); }} />
                        <BandoriHelpPopover label={controlT("settlement")}>
                          <span className="whitespace-pre-line">{controlT("versus")}</span>
                        </BandoriHelpPopover>
                      </div>
                    </FieldRow>
                  ) : null}
                  <FieldRow label={controlT("currentPt")}>
                    <IntegerInput value={currentPtText} onChange={setCurrentPtText} invalid={currentPt === null} required />
                  </FieldRow>
                  <FieldRow label={controlT("targetPt")}>
                    <IntegerInput value={targetPtText ?? ""} onChange={setTargetPtText} invalid={invalidTargetPt} required />
                  </FieldRow>
                  {canAutoLive ? (
                    <FieldRow label={controlT("autoAllowance")}>
                      <IntegerInput value={autoRemainingText}
                        onChange={updateAutoAllowance}
                        invalid={autoRemaining === null} errorId={exceedsAutoLimit ? AUTO_LIMIT_ERROR_ID : INTEGER_ERROR_ID} required />
                    </FieldRow>
                  ) : null}
                  <div className="grid w-fit max-w-full">
                    <BoostSwitch label={controlT("allowApproachBoost")} checked={allowApproachBoost}
                      onChange={value => { setAllowApproachBoost(value); writeLivePreferences({ allowApproachBoost: value }); }} />
                    {canAutoLive && <BoostSwitch label={controlT("allowAutoFinishBoost")} checked={allowAutoFinishBoost} disabled={autoRemaining === 0}
                      onChange={value => { setAllowAutoFinishBoost(value); writeLivePreferences({ allowAutoFinishBoost: value }); }} />}
                  </div>
                </>
              ) : (
                <>
                  <FieldRow label={labelsT("target")}>
                    <Segment value={target} options={targetOptions} onChange={setTarget} labels={targetLabels} />
                  </FieldRow>
                  <FieldRow label={labelsT("resultLimit")}>
                    {isMedleyEvent ? (
                      <Segment value="1" options={["1"]} onChange={() => undefined} />
                    ) : (
                      <Segment value={resultLimit} options={["10", "20", "50"]} onChange={setResultLimit} />
                    )}
                  </FieldRow>
                  <FieldRow label={labelsT("timeLimit")}>
                    <div className="flex items-center gap-2">
                      <TextInput
                        type="number"
                        value={maxSearchDurationSeconds}
                        onChange={(event) => setMaxSearchDurationSeconds(event.target.value)}
                        inputMode="numeric"
                        min={MIN_SEARCH_DURATION_SECONDS}
                        max={MAX_SEARCH_DURATION_SECONDS}
                        step={1}
                        disabled={submitting}
                      />
                      <span className="shrink-0 text-sm font-semibold text-[var(--theme-color-text-muted)]">{termsT("seconds")}</span>
                    </div>
                  </FieldRow>
                </>
              )}
              {usesTeamThresholds ? (
                <>
                  <FieldRow label={labelsT("minLeaderScoreUp")}>
                    <div className="flex items-center gap-2">
                      <IntegerInput value={minLeaderScoreUpPercent} onChange={updateMinLeaderScoreUpPercent}
                        invalid={minLeaderThreshold === null}
                        placeholder={labelsT("unlimited")}
                        aria-label={labelsT("minLeaderScoreUp")}
                      />
                      <span className="shrink-0 text-sm font-semibold text-[var(--theme-color-text-muted)]">%</span>
                    </div>
                  </FieldRow>
                  <FieldRow label={labelsT("minTotalPower")}>
                    <IntegerInput value={minTotalPower} onChange={updateMinTotalPower}
                      invalid={minPowerThreshold === null}
                      placeholder={labelsT("unlimited")}
                      aria-label={labelsT("minTotalPower")}
                    />
                  </FieldRow>
                </>
              ) : null}
            </fieldset>
            {(invalidIntegerFields.length > 0 || exceedsAutoLimit) && (
              <div role="alert" className="text-sm text-[var(--theme-color-semantic-danger-foreground)]">
                {invalidIntegerFields.length > 0 && <p id={INTEGER_ERROR_ID}>{errorsT("invalidIntegerFields", {
                  fields: new Intl.ListFormat(locale).format(invalidIntegerFields),
                })}</p>}
                {exceedsAutoLimit && <p id={AUTO_LIMIT_ERROR_ID}>{controlT("invalidAutoAllowance", { max: MAX_AUTO_LIVES })}</p>}
              </div>
            )}
            <div className="flex flex-wrap justify-center gap-2">
              <button
                type="button"
                onClick={handleCalculate}
                disabled={submitting || !isPreloadReady || (usesTeamThresholds && invalidThreshold) || (isControl && (currentPt === null || targetPt === null || autoRemaining === null))}
                className="hhwx-action-accent inline-flex items-center gap-2 rounded-full px-6 py-3 text-sm font-bold shadow-xs transition "
              >
                {submitting || isPreloadLoading ? <LoadingSpinner className="text-current" /> : <Calculator className="h-4 w-4" />}
                {isPreloadReady ? (isControl ? controlT("calculate") : actionsT("calculate")) : actionsT("preparing")}
              </button>
              {pendingCalculation === "scoreControl" ? (
                <button type="button" className="hhwx-control rounded-full border px-4 py-2 text-sm font-semibold" onClick={() => stopControlSearch("cancelled")}>
                  {controlT("cancel")}
                </button>
              ) : null}
            </div>
            {!isPreloadReady && preloadStatusMessage ? (
              <div className={`rounded-xl p-3 text-center text-sm font-semibold ${
                preloadState.message ? "bg-[var(--theme-color-semantic-warning-background)] text-[var(--theme-color-semantic-warning-foreground)]" : "bg-[var(--theme-color-panel-background)] text-[var(--theme-color-text-muted)]"
              }`}>
                {preloadStatusMessage}
              </div>
            ) : isPreloadReady && isControl && chartWarningText ? (
              <p role="status" className={`p-3 text-center text-balance text-sm font-semibold ${chartWarningColor}`}>
                {chartWarningText}
              </p>
            ) : null}
            {submitting ? (
              <div className="rounded-xl bg-[var(--theme-color-panel-background)] p-3 text-center text-sm font-semibold text-[var(--theme-color-text-muted)]">
                {actionsT("calculating", { elapsed: calculationElapsedLabel })}
                {pendingCalculation === "scoreControl" ? " / 0:30" : isMedleyEvent ? ` / ${medleySearchDurationLabel}` : ""}
              </div>
            ) : null}
            {resultError ? <div className="whitespace-pre-line rounded-xl bg-[var(--theme-color-semantic-danger-background)] p-3 text-center text-sm font-semibold text-[var(--theme-color-semantic-danger-foreground)]">{resultError}</div> : null}
            {controlStopNotice ? <div role="status" className="rounded-xl bg-[var(--theme-color-panel-background)] p-3 text-center text-sm font-semibold text-[var(--theme-color-text-muted)]">{controlT(controlStopNotice)}</div> : null}
            {medleyProgress ? (
              <div className="whitespace-pre-line rounded-xl bg-[var(--theme-color-semantic-info-background)] p-3 text-center text-sm font-semibold leading-6 text-[var(--theme-color-semantic-info-foreground)]">
                <LoadingSpinner className="mr-1 align-middle" />
                {buildSearchProgressSummary(medleyProgress, proofT)}
              </div>
            ) : result ? (
              <div role="status" className={`whitespace-pre-line rounded-xl p-3 text-center text-sm font-semibold leading-6 ${result.status === "exact"
                ? "bg-[var(--theme-color-semantic-success-background)] text-[var(--theme-color-semantic-success-foreground)]"
                : "bg-[var(--theme-color-semantic-warning-background)] text-[var(--theme-color-semantic-warning-foreground)]"}`}>
                {result.status === "exact" ? <CheckCircle2 className="mr-1 inline h-4 w-4" /> : <CircleAlert className="mr-1 inline h-4 w-4" />}
                {buildSearchCompletionSummary(result, proofT)}
              </div>
            ) : null}
          </div>
          {controlRun ? (
            <ScoreControlRoute result={controlRun.result} perfectRate={controlRun.perfectRate}
              caption={{ mode: controlT("mode"), eventType: eventTypesT(controlRun.eventType), liveType: getLiveLabel(controlRun.liveType, controlRun.eventType, liveLabelMap) }}
              renderCard={(card, slot) => <TeamBuilderCardTile key={getDisplayCardKey(card)}
                card={card} metadata={resultCardMetadata[String(card.cardId)]} characters={data.characters}
                skills={data.skills} displayServer={resultCardServer} badge={slot !== undefined ? String(slot + 1) : undefined}
                leader={slot === 2} showPower={false} />}
            />
          ) : null}
          {medleyProgress ? (
            <div className="space-y-4">
              <h2 className="text-xl font-bold text-[var(--theme-color-text-default)]">{labelsT("results")}</h2>
              <MedleyProgressCard
                progress={medleyProgress}
                cardMetadata={resultCardMetadata}
                characters={data.characters}
                skills={data.skills}
                displayServer={resultCardServer}
                songs={displayedMedleySongs}
              />
            </div>
          ) : null}
          {result && displayedSearchResults.length > 0 ? (
            <div className="space-y-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <h2 className="text-xl font-bold text-[var(--theme-color-text-default)]">{labelsT("results")}</h2>
              </div>
              {resultIsMedley || resultEventPointMode !== "none" ? (
                <div className="flex flex-wrap items-start gap-3 rounded-2xl border border-[var(--theme-color-border-subtle)] bg-[var(--theme-color-panel-background)] p-4 text-sm sm:items-center">
                  {resultIsMedley ? (
                    <ResultOptionControl label="Live Boost">
                      <Segment value={resultLiveBoostCount} options={LIVE_BOOST_OPTIONS} onChange={setResultLiveBoostCount} labels={MEDLEY_LIVE_BOOST_LABELS} />
                    </ResultOptionControl>
                  ) : resultEventPointMode === "liveBoost" || resultEventPointMode === "versus" || resultEventPointMode === "festival" ? (
                    <ResultOptionControl label="Live Boost">
                      <Segment value={resultLiveBoostCount} options={LIVE_BOOST_OPTIONS} onChange={setResultLiveBoostCount} labels={LIVE_BOOST_LABELS} />
                    </ResultOptionControl>
                  ) : null}
                  {resultEventPointMode === "challengeCp" ? (
                    <ResultOptionControl label="CP">
                      <Segment value={resultChallengeCpCost} options={CHALLENGE_CP_OPTIONS} onChange={setResultChallengeCpCost} labels={CHALLENGE_CP_LABELS} />
                    </ResultOptionControl>
                  ) : null}
                  {resultEventPointMode === "versus" || resultEventPointMode === "festival" ? (
                    <ResultOptionControl label={labelsT("teamLiveRank")}>
                      <Segment value={resultPlacement} options={RESULT_PLACEMENT_OPTIONS} onChange={setResultPlacement} labels={RESULT_PLACEMENT_LABELS} />
                    </ResultOptionControl>
                  ) : null}
                  {resultEventPointMode === "festival" ? (
                    <ResultOptionControl label={labelsT("result")}>
                      <Segment value={resultFestivalResult} options={FESTIVAL_RESULT_OPTIONS} onChange={setResultFestivalResult} labels={festivalResultLabels} />
                    </ResultOptionControl>
                  ) : null}
                </div>
              ) : null}
              <div className="flex flex-col gap-3">
                {isMedleySearchResponse(result) && (result.maximumScoreCandidate || additionalMedleyCandidates.length > 0) ? (
                  <div className="order-2 space-y-3">
                    <div>
                      <div className="text-sm font-bold text-[var(--theme-color-text-default)]">{labelsT("evaluatedCandidates")}</div>
                      <div className="mt-1 text-xs font-semibold text-[var(--theme-color-text-muted)]">
                        {labelsT("evaluatedCandidatesDescription")}
                      </div>
                    </div>
                    {result.maximumScoreCandidate ? (
                      <MedleyResultCard
                        key="max-score-candidate"
                        result={result.maximumScoreCandidate}
                        cardMetadata={resultCardMetadata}
                        characters={data.characters}
                        skills={data.skills}
                        displayServer={resultCardServer}
                        songs={displayedMedleySongs}
                        rankLabel={labelsT("candidate")}
                        badgeLabel={labelsT("maxScoreBadge")}
                        description={labelsT("evaluatedCandidateDescription")}
                        liveBoostCount={resultMedleyLiveBoostCount}
                        variant="max-score-candidate"
                      />
                    ) : null}
                    {additionalMedleyCandidates.map((item) => (
                      <MedleyResultCard
                        key={`evaluated-average-${item.rank}`}
                        result={item}
                        cardMetadata={resultCardMetadata}
                        characters={data.characters}
                        skills={data.skills}
                        displayServer={resultCardServer}
                        songs={displayedMedleySongs}
                        rankLabel={labelsT("candidateWithIndex", { index: item.rank })}
                        badgeLabel={labelsT("evaluatedAverageBadge")}
                        description={labelsT("evaluatedCandidateDescription")}
                        liveBoostCount={resultMedleyLiveBoostCount}
                        variant="candidate"
                      />
                    ))}
                  </div>
                ) : null}
                {displayedSearchResults.map((item) => (
                  isMedleySearchResult(item) ? (
                    <MedleyResultCard
                      key={item.rank}
                      result={item}
                      cardMetadata={resultCardMetadata}
                      characters={data.characters}
                      skills={data.skills}
                      displayServer={resultCardServer}
                      songs={displayedMedleySongs}
                      liveBoostCount={resultMedleyLiveBoostCount}
                    />
                  ) : (
                    <ResultCard
                      key={item.rank}
                      result={item}
                      cardMetadata={resultCardMetadata}
                      characters={data.characters}
                      skills={data.skills}
                      displayServer={resultCardServer}
                      displayLiveBoostCount={resultLiveBoostCount}
                      displayChallengeCpCost={resultChallengeCpCost}
                      displayPlacement={resultPlacement}
                      displayFestivalResult={resultFestivalResult}
                    />
                  )
                ))}
              </div>
              <div className="rounded-2xl border border-[var(--theme-color-border-subtle)] bg-[var(--theme-color-panel-background)] p-4 text-sm text-[var(--theme-color-text-muted)]">
                <ListFilter className="mr-2 inline h-4 w-4" />
                {isMedleySearchResponse(result)
                  ? `${labelsT("evaluatedCandidates")}: ${formatNumber(result.candidates.length, locale)}`
                  : `${labelsT("candidateCards", { count: result.stats.candidateCardCount })} / ${labelsT("areaItemConfigurationCount", { count: result.stats.areaItemConfigurationCount })}`}
                {resultProofStatusLabel ? ` / ${resultProofStatusLabel}` : ""}
                {!isMedleySearchResponse(result) && result.stats.supportBandEnabled
                  ? ` / ${labelsT("supportStats", { candidateCount: result.stats.supportCandidateCount, evaluationCount: result.stats.supportEvaluationCount })}`
                  : ""}
              </div>
            </div>
          ) : null}
        </section>
      ) : null}

      {isCardPickerOpen ? (
        <DynamicBandoriCardPickerDialog
          isOpen={isCardPickerOpen}
          title={temporaryCardsT("pickerTitle")}
          closeLabel={temporaryCardsT("close")}
          value={cardPickerValue}
          server={selectedProfileCardServer}
          missingCardFallback="jp"
          scrollElementRef={cardPickerScrollRef}
          cardMetadata={selectedServerCards ?? undefined}
          canonicalCardMetadata={canonicalCards ?? undefined}
          characters={data.characters}
          skills={data.skills}
          onValueChange={selectTemporaryCard}
          onClose={() => {
            if (editingTemporaryCard) return;
            setIsCardPickerOpen(false);
            setCardPickerValue(null);
          }}
        />
      ) : null}

      {editingTemporaryCard ? (
        <DynamicTemporaryCardEditorDialog
          card={editingTemporaryCard}
          baselineCard={isEditingTemporaryCardPersisted ? cardPreferences.temporaryCards.find((card) => card.instanceId === editingTemporaryCard.instanceId) ?? null : null}
          metadata={profileCardMetadata[String(editingTemporaryCard.cardId)]}
          characterName={getCardCharacterLabel(
            profileCardMetadata[String(editingTemporaryCard.cardId)],
            data.characters,
            preferredServer,
            selectedProfileCardServer,
          )}
          bandId={resolveBandoriCardBandId(profileCardMetadata[String(editingTemporaryCard.cardId)], data.characters)}
          characterBonusesById={selectedProfileCharacterBonusesById}
          displayServer={selectedProfileCardServer}
          isExistingCard={isEditingTemporaryCardPersisted}
          onClose={closeTemporaryCardEditor}
          onApply={applyTemporaryCard}
          onDelete={deleteTemporaryCard}
        />
      ) : null}

      <div className="flex flex-col gap-3 border-t border-[var(--theme-color-border-subtle)] pt-5 sm:flex-row sm:items-center sm:justify-end">
        <div className="flex w-full justify-end gap-2">
          {STEPS.map((step, index) => (
            activeStep === step.id && STEPS[index + 1] ? (
              <button
                key={step.id}
                type="button"
                onClick={() => setActiveStep(STEPS[index + 1].id)}
                className="hhwx-control rounded-full border px-4 py-2 text-sm font-semibold"
              >
                {labelsT("nextStep", { step: stepsT(STEPS[index + 1].id) })}
              </button>
            ) : null
          ))}
        </div>
      </div>
    </div>
  );
}

export default function BandoriTeamBuilderPage() {
  const t = useTranslations("bandori.teamBuilder");
  const statesT = useTranslations("bandori.teamBuilder.states");
  const { userId, authReady, profile, loadingProfile, profileError } = useLocalizedAccountProfile();

  return (
    <BandoriAccountShell
      title={t("title")}
      description={null}
      backHref={null}
      hideEyebrow
    >
      {!authReady || loadingProfile ? (
        <AccountLoadingState message={statesT("loadingAccount")} />
      ) : !userId ? (
        <AccountSignInState nextPath="/bandori/teambuilder" />
      ) : profileError ? (
        <AccountErrorState message={profileError} />
      ) : profile?.emailVerified ? (
        <TeamBuilderPanel key={userId} userId={userId} />
      ) : (
        <section className="rounded-2xl border border-[var(--theme-color-semantic-warning-border)] bg-[var(--theme-color-semantic-warning-background)] p-6 shadow-xs">
          <h2 className="text-xl font-semibold text-[var(--theme-color-semantic-warning-foreground)]">{t("verifyTitle")}</h2>
          <p className="mt-2 text-sm leading-6 text-[var(--theme-color-semantic-warning-foreground)]">{t("verifyDescription")}</p>
          <div className="mt-5">
            <Link href="/account/email" className="hhwx-accent-button">
              {t("verifyAction")}
            </Link>
          </div>
        </section>
      )}
    </BandoriAccountShell>
  );
}
