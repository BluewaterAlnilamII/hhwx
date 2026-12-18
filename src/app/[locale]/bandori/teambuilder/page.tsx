"use client";
import { RetainedTab } from "@/components/RetainedTab";
import Heading from "@/components/Heading";
import { DetailFieldLabel, DetailRow } from "@/components/DetailLayout";
import { SelectionButton } from "@/components/FilterControls";
import NoticeDialog from "@/components/NoticeDialog";
import { SwitchSetting } from "@/components/Switch";
import { CompactSongDifficultyBadge, CompactSongDifficultySlots } from "@/components/SongDifficultyStrip";

import { Link } from "@/i18n/navigation";
import dynamic from "next/dynamic";
import { type ComponentProps, type ReactNode, useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { BandoriChoiceButton, BandoriChoiceGroup, BandoriNumericInput, BandoriParameterSelect as SelectInput } from "@/components/bandori/BandoriParameterControls";
import { useLocale, useMessages, useTranslations } from "next-intl";
import {
  CircleAlert,
  Calculator,
  CheckCircle2,
  Clock3,
  FileJson,
  ListFilter,
  Music2,
  Square,
  Users,
} from "lucide-react";
import LoadingIndicator, { LoadingSpinner } from "@/components/LoadingIndicator";
import * as Tabs from "@radix-ui/react-tabs";
import LoadingError from "@/components/LoadingError";
import TeamBuilderSongPicker from "./TeamBuilderSongPicker";
import { parseBandoriSongsPageFilter } from "@/lib/bandori/songs/catalog";
import BandoriPageShell from "../BandoriPageShell";
import { useEventKeyboardViewport } from "../events/useEventKeyboardViewport";
import { SectionTab, SectionTabIndicator, SectionTabs } from "@/components/SectionTabs";
import StickyRow from "@/components/StickyRow";
import { useSlidingTabs } from "@/hooks/useSlidingTabs";
import "./team-builder.css";
import BandoriCardTile from "@/components/bandori/BandoriCardTile";
import BandoriEventBonusPanel from "@/components/bandori/BandoriEventBonusPanel";
import BandoriHelpPopover from "@/components/bandori/BandoriHelpPopover";
import BandoriServerIcon from "@/components/bandori/BandoriServerIcon";
import BandoriEventSwitcher from "@/app/[locale]/bandori/BandoriEventSwitcher";
import { AccountLoadingState, AccountSignInState } from "@/app/[locale]/account/AccountShell";
import { getAccessToken, useLocalizedAccountProfile } from "@/app/[locale]/account/useAccountProfile";
import { useBandoriEventChoices } from "../useBandoriEventChoices";
import { useBandoriCardsMaster } from "@/hooks/useBandoriCardsMaster";
import { useBandoriProfileCardEntries } from "@/hooks/useBandoriProfileCardEntries";
import { useBandoriEventsMaster } from "@/hooks/useBandoriEventsMaster";
import { useBandoriMusicMaster } from "@/hooks/useBandoriMusicMaster";
import { getApiErrorMessage, parseApiSuccessData } from "@/lib/api-contracts";
import { decimalInputText, parseIntegerMinimum, parseNonNegativeInteger } from "@/lib/bandori-numeric-input";
import { parsePerfectRatePercent } from "@/lib/bandori/medley-foundation/numeric";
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
import { useCardPickerBrowse } from "@/hooks/useCardPickerBrowse";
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
import { formatLocalizedDate, formatLocalizedInteger } from "@/lib/localized-format";
import { getEventPointFormula } from "@/lib/bandori/team-builder/core/events";
import { DEFAULT_AUTO_LIVES, MAX_AUTO_LIVES, supportsScoreControlLive, supportsScoreControl, type ScoreControlResult } from "@/lib/bandori/team-builder/score-control";
import { useAutoAllowance } from "./useAutoAllowance";
import type { SkillChordWarning } from "@/lib/bandori/medley-foundation/chart";
import { hasExternalSkillScoreCondition } from "@/lib/bandori/medley-foundation/skills";
import { getBandoriPowerDisplayValue, getBandoriTotalPowerDisplayValue } from "@/lib/bandori/power-display";
import { materializeBandoriCardsMasterForServerWithJpFallback } from "@/lib/bandori/cards/api-client";
import { useBandoriPreferredServer } from "@/store/useBandoriPreferencesStore";
import TeamBuilderCardPreferencesPanel from "./CardPreferencesPanel";
import { TeamResultCard, ResultAreaItems, ResultFact, ResultFormation, ResultHeading, ResultMetrics, SupportBandDetails, formatPointBonus } from "./TeamResultCard";
import ScoreControlChecklist from "./ScoreControlChecklist";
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
  SearchPhase,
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
};
type MedleySongSource = "custom" | "event-cn" | "event-jp";
type MedleyCalculationMode = "maximize";
type TeamBuilderSearchResponse = BandoriTeamSearchResponse | BandoriMedleyFrontendFinalDto;
type TeamSearchWorkerProgressResponse = Extract<TeamSearchWorkerResponse, { type: "search-progress" }>;
type MedleyResultInputSnapshot = {
  medleySongIds: MedleySongIdTuple;
  medleyDifficulties: MedleyDifficultyTuple;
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
  rankedLiveType?: "free" | "versus";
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

const STEPS: StepId[] = ["event", "live", "song", "profile", "calculate"];
const STEP_ICONS = { event: Clock3, live: Users, song: Music2, profile: FileJson, calculate: Calculator };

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
const DEFAULT_OTHER_AVERAGE_POWER = 380_000;
const MIN_SEARCH_DURATION_SECONDS = 1;
const MAX_SEARCH_DURATION_SECONDS = 3_600;
const DEFAULT_PERFECT_RATE = "100";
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

function formatProfileSyncDate(value: string | null | undefined, locale: AppLocale, fallback: string): string {
  if (!value) {
    return fallback;
  }
  return formatLocalizedDate(value, locale, fallback);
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
    return ["free", "versus"];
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
  return eventType === "versus" && liveType === "versus";
}

function isScoreLinkedEventPointTarget(eventType: BandoriTeamSearchEventType, liveType: LiveType): boolean {
  return eventType === "medley"
    || eventType === "versus"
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
      rankedLiveType: value.rankedLiveType === "free" || value.rankedLiveType === "versus" ? value.rankedLiveType : undefined,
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
  const seconds = parseNonNegativeInteger(value);
  return seconds !== null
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

function buildMedleyProofSummary(
  medleyResult: BandoriMedleyFrontendFinalDto,
  proofT: TeamBuilderTranslator,
): string {
  const parts: string[] = [];
  const timeToBestScoreMs = medleyResult.stats.timeToBestScoreMs;
  const timeToBestLabel = formatSearchElapsedMs(timeToBestScoreMs);
  if (timeToBestLabel && timeToBestScoreMs !== null) {
    parts.push(proofT("timeToBest", { elapsed: timeToBestLabel }));
    const proofElapsedLabel = formatSearchElapsedMs(medleyResult.stats.elapsedMs - timeToBestScoreMs);
    if (proofElapsedLabel) {
      parts.push(proofT("proofElapsed", { elapsed: proofElapsedLabel }));
    }
  }
  if (medleyResult.maximumScoreCandidate) {
    parts.push(proofT("hasMaxScoreCandidate"));
  }
  return parts.join("\n");
}

const calculationStatusClassName = "whitespace-pre-line rounded-xl p-3 text-center text-sm font-semibold leading-6";

function CalculationOutcome({ tone, elapsed, children, details }: {
  tone: "success" | "warning" | "danger" | "stopped";
  elapsed: string | null;
  children?: ReactNode;
  details?: string;
}) {
  const t = useTranslations("bandori.teamBuilder.proof");
  const colors = {
    success: "bg-[var(--theme-color-semantic-success-background)] text-[var(--theme-color-semantic-success-foreground)]",
    warning: "bg-[var(--theme-color-semantic-warning-background)] text-[var(--theme-color-semantic-warning-foreground)]",
    danger: "bg-[var(--theme-color-semantic-danger-background)] text-[var(--theme-color-semantic-danger-foreground)]",
    stopped: "bg-[var(--theme-color-panel-background)] text-[var(--theme-color-text-muted)]",
  };
  const Icon = tone === "stopped" ? null : tone === "success" ? CheckCircle2 : CircleAlert;
  const timingKey = tone === "stopped" ? "stoppedElapsed" : children ? "elapsed" : "completedElapsed";
  const timing = elapsed && t(timingKey, { elapsed });
  return (
    <div role={tone === "danger" ? "alert" : "status"} className={`${calculationStatusClassName} ${colors[tone]}`}>
      <div className="flex items-start justify-center gap-1">
        {Icon && <span aria-hidden="true" className="flex h-lh shrink-0 items-center"><Icon className="size-4" /></span>}
        <div className="min-w-0">{children || timing}</div>
      </div>
      {children && timing ? <span className="block tabular-nums">{timing}</span> : null}
      {details && <div>{details}</div>}
    </div>
  );
}

function buildSearchProgressSummary(progress: BandoriMedleyFrontendProgressDto, proofT: TeamBuilderTranslator): string {
  const parts: string[] = [];
  const timeToBestLabel = formatSearchElapsedMs(progress.timeToBestScoreMs);
  if (timeToBestLabel) {
    parts.push(proofT("timeToBest", { elapsed: timeToBestLabel }));
  }
  parts.push(proofT("stillProving"));
  return parts.join("\n");
}

function getSearchProofStatusLabel(result: TeamBuilderSearchResponse, proofT: TeamBuilderTranslator): string | null {
  if (result.status === "exact") {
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
    <BandoriChoiceGroup className="team-builder-options">
      {options.map((option) => {
        const opensNotice = notice?.option === option;
        const button = (
          <BandoriChoiceButton
            key={option}
            aria-label={labels?.[option] ?? option}
            aria-pressed={value === option}
            onClick={opensNotice ? undefined : () => onChange(option)}
          >
            {labels?.[option] ?? option}
          </BandoriChoiceButton>
        );
        return opensNotice ? <NoticeDialog key={option} message={notice.message}>{button}</NoticeDialog> : button;
      })}
    </BandoriChoiceGroup>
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
    <div className="team-builder-result-option flex max-w-full flex-wrap items-center gap-x-3 gap-y-1">
      <DetailFieldLabel as="span" className="whitespace-nowrap">{label}</DetailFieldLabel>
      {children}
    </div>
  );
}

function SongDifficultyLevelBadge({
  difficulty,
  song,
}: {
  difficulty: BandoriTeamSearchDifficulty;
  song: SongMaster | null | undefined;
}) {
  const playLevel = getSongDifficulty(song, difficulty)?.playLevel ?? "-";

  return <CompactSongDifficultyBadge game="bandori" difficulty={difficulty} level={playLevel}
    label={`${DIFFICULTY_LABELS[difficulty]} ${playLevel}`} />;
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
    <CompactSongDifficultySlots className="min-h-8 gap-1.5" role="radiogroup" aria-label={t("songDifficulty")}>
      {option => {
        if (!options.includes(option)) return null;
        const selected = option === value;
        const label = `${DIFFICULTY_LABELS[option]} ${getSongDifficulty(song, option)?.playLevel ?? "-"}`;

        return (
          <label className="relative inline-grid shrink-0 overflow-hidden rounded-lg"
            onTouchEnd={event => {
              // Touch targeting can dispatch to a nearby radio even when contact is in the gutter.
              const touch = event.changedTouches[0];
              if (touch && !event.currentTarget.contains(document.elementFromPoint(touch.clientX, touch.clientY))) {
                event.preventDefault();
              }
            }}>
            <input type="radio" name={groupName} value={option} checked={selected} onChange={() => onChange(option)}
              title={label} aria-label={label} className="absolute inset-0 z-10 m-0 size-full rounded-[inherit] opacity-0" />
            <SongDifficultyLevelBadge difficulty={option} song={song} />
          </label>
        );
      }}
    </CompactSongDifficultySlots>
  );
}

function FieldRow({ label, children, group = false, className = "" }: { label: string; children: React.ReactNode; group?: boolean; className?: string }) {
  return (
    <div role={group ? "group" : undefined} aria-label={group ? label : undefined} className={`team-builder-field items-center ${className}`}>
      <DetailFieldLabel as="span">{label}</DetailFieldLabel>
      {children}
    </div>
  );
}

function EventSongOptions({ children }: { children: ReactNode }) {
  const label = useTranslations("bandori.teamBuilder.labels")("eventSongs");
  return <FieldRow label={label} group className="team-builder-event-songs">
    <div className="team-builder-quick-picks">{children}</div>
  </FieldRow>;
}

function QuickPickButtons({
  options,
  selectedId,
  onSelect,
}: {
  options: Array<{ id: string; title: string; badges?: string[] }>;
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  return options.map(option => (
    <SelectionButton
      key={option.id}
      title={[option.title, ...(option.badges ?? [])].join(" ")}
      isSelected={option.id === selectedId}
      onClick={() => onSelect(option.id)}
      className="h-auto min-h-8 max-w-full items-baseline gap-2 px-3 py-1.5 text-start sm:h-auto sm:px-3"
    >
      <span className="min-w-0 wrap-anywhere">{option.title}</span>
      {!!option.badges?.length && <span className="shrink-0 text-xs font-normal text-[var(--theme-color-text-muted)]">{option.badges.join(" / ")}</span>}
    </SelectionButton>
  ));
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
    <QuickPickButtons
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
  options: Array<{ id: MedleySongSource; title: string }>;
  selectedSource: MedleySongSource;
  onSelect: (source: MedleySongSource) => void;
}) {
  return (
    <QuickPickButtons
      options={options}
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
  size,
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
  size?: "compact" | "default";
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
      size={size}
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

function MultiLiveSettingsPanel({
  server,
  averagePower,
  averagePowerError,
  onAveragePowerChange,
  encoreSkillSource,
  onEncoreSkillSourceChange,
  otherPlayers,
  onOtherPlayersChange,
  skills,
}: {
  server: BandoriServer;
  averagePower: string;
  averagePowerError?: string;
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
  const locale = useLocale() as AppLocale;
  const updatePlayer = (index: number, patch: Partial<OtherPlayerDraft>) => {
    onOtherPlayersChange(otherPlayers.map((player, playerIndex) => (
      playerIndex === index ? { ...player, ...patch } : player
    )));
  };

  return (
    <div className="team-builder-live-settings team-builder-inset rounded-2xl border border-[var(--theme-color-border-subtle)]">
      <div className="team-builder-live-group team-builder-room" role="group" aria-label={labelsT("roomSettings")}>
        <FieldRow label={labelsT("averagePower")}>
          <BandoriNumericInput
            aria-label={labelsT("averagePower")}
            value={averagePower}
            onChange={onAveragePowerChange}
            placeholder={formatLocalizedInteger(DEFAULT_OTHER_AVERAGE_POWER, locale)}
            error={averagePowerError}
          />
        </FieldRow>

        <FieldRow label={labelsT("skill6")}>
          <SelectInput className="w-full" aria-label={labelsT("skill6")} value={encoreSkillSource} onChange={(event) => onEncoreSkillSourceChange(event.target.value as EncoreSkillSource)}>
            {ENCORE_SKILL_SOURCE_OPTIONS.map((option) => (
              <option key={option} value={option}>{encoreT(option)}</option>
            ))}
          </SelectInput>
        </FieldRow>
      </div>
      <div className="team-builder-live-group team-builder-leaders" role="group" aria-label={labelsT("otherLeaders")}>
        {otherPlayers.map((player, index) => (
          <div key={index} className="team-builder-player">
            <DetailFieldLabel as="span">{labelsT("leaderWithIndex", { index: index + 2 })}</DetailFieldLabel>
            <SelectInput className="w-full"
              aria-label={labelsT("leaderWithIndex", { index: index + 2 })}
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
            <div className="team-builder-skill-levels">
              <Segment
                value={player.skillLevel}
                options={OTHER_PLAYER_SKILL_LEVEL_OPTIONS}
                onChange={(value) => updatePlayer(index, { skillLevel: value })}
              />
            </div>
            {hasExternalSkillScoreCondition(Number(player.skillId), Number(player.skillLevel), skills[player.skillId], server) && (
              <SwitchSetting
                compact
                className="team-builder-skill-condition w-fit"
                label={labelsT("externalSkillCondition")}
                checked={player.conditionSatisfied === true}
                onCheckedChange={conditionSatisfied => updatePlayer(index, { conditionSatisfied })}
              />
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

function FormationHelp() {
  const labelsT = useTranslations("bandori.teamBuilder.labels");
  return (
    <BandoriHelpPopover label={labelsT("formationHelpLabel")} preferredPlacement="above">
      {labelsT("formationHelp")}
    </BandoriHelpPopover>
  );
}

function ScoreRange({ result }: { result: Pick<BandoriTeamSearchResult, "minScore" | "maxScore"> }) {
  const locale = useLocale() as AppLocale;
  const labelsT = useTranslations("bandori.teamBuilder.labels");
  return (
    <span>
      {labelsT.rich("scoreRangeValues", {
        minimum: formatNumber(result.minScore, locale),
        maximum: formatNumber(result.maxScore, locale),
        value: (chunks) => <span className="inline-block whitespace-nowrap">{chunks}</span>,
      })}
    </span>
  );
}

type ResultScoreProps = {
  result: BandoriTeamSearchResult;
  displayedCards: BandoriTeamSearchResultCard[];
};

function ResultScoreFacts({ result, displayedCards }: ResultScoreProps) {
  const labelsT = useTranslations("bandori.teamBuilder.labels");
  return (
    <dl className="team-builder-facts">
      {result.playerFormation ? <ResultFact label={
        <span className="inline-flex items-center gap-1">
          {labelsT("playerFormation")}
          <FormationHelp />
        </span>
      }>
        {result.playerFormation.map(player => player === 1 ? labelsT("selfPlayer") : labelsT("otherPlayer", { index: player })).join(" / ")}
      </ResultFact> : null}
      <ResultFact label={labelsT("scoreRange")}><ScoreRange result={result} /></ResultFact>
      {result.liveType !== "multi" ? <ScorePlanFacts result={result} displayedCards={displayedCards} /> : null}
    </dl>
  );
}

function ScorePlanFacts({ result, displayedCards }: ResultScoreProps) {
  const locale = useLocale() as AppLocale;
  const labelsT = useTranslations("bandori.teamBuilder.labels");
  const actorT = useTranslations("bandori.teamBuilder.actors");
  const peakFormation = result.peakFormationCardIds && buildSkillOrderDisplay(result.peakFormationCardIds, displayedCards, actorT, undefined, result.peakFormationCardInstanceKeys, " / ");
  const changedFormation = result.peakFormationCardInstanceKeys?.some((key, i) => key !== getDisplayCardKey(displayedCards[i]));
  const formatOrderProbability = (count: number) => <span className="inline-flex items-baseline gap-1 whitespace-nowrap">
    {result.orderModel ? new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 2 }).format(count / result.maxScoreOrderTotal) : null}
    <span className={result.orderModel ? "text-[13px] text-[var(--theme-color-text-muted)]" : undefined}>{labelsT("orderProbabilityFraction", { count, total: result.maxScoreOrderTotal })}</span>
  </span>;
  const peakExpectation = <span className="whitespace-nowrap text-xs">{labelsT("peakExpectation", { score: formatNumber(result.peakAverageScore ?? 0, locale) })}</span>;
  const skillOrderDisplay = buildSkillOrderDisplay(result.skillOrderCardIds, displayedCards, actorT, result.skillOrderActors, result.skillOrderCardInstanceKeys);

  return (
    <>
      <ResultFact label={
        <span className="inline-flex items-center gap-1">
          {labelsT(result.orderModel ? "maximumScorePlan" : "bestSkillOrder")}
          {result.orderModel === "weighted_self" && changedFormation ? <BandoriHelpPopover label={labelsT("peakFormationHelpLabel")} preferredPlacement="above">
            {labelsT("peakFormationHelp")}
          </BandoriHelpPopover> : null}
        </span>
      }>
        {changedFormation ? <div className="flex flex-wrap items-baseline gap-x-1">
          <span className="whitespace-nowrap">{labelsT("peakFormation")}</span>
          <span className="whitespace-nowrap">{peakFormation}</span>
          {peakExpectation}
        </div> : null}
        <div className="flex flex-wrap items-baseline gap-x-1">
          {result.orderModel ? <span className="whitespace-nowrap">{labelsT("activationOrder")}</span> : null}
          <span className="whitespace-nowrap">{skillOrderDisplay}</span>
        </div>
      </ResultFact>
      <ResultFact label={labelsT(result.orderModel ? "maximumScoreProbability" : "bestOrderProbability")}>
        {changedFormation && result.currentMaxScoreOrderCount !== undefined ? <>
          <div><span className="whitespace-nowrap">{labelsT("currentFormation")}</span> {formatOrderProbability(result.currentMaxScoreOrderCount)}</div>
          <div><span className="whitespace-nowrap">{labelsT("peakFormation")}</span> {formatOrderProbability(result.maxScoreOrderCount)}</div>
        </> : formatOrderProbability(result.maxScoreOrderCount)}
      </ResultFact>
    </>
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
      formation={<ResultFormation areaItems={<>
        {result.areaItemConfiguration.bandKey ?? "-"} / {formatAreaItemAttribute(result.areaItemConfiguration.attribute)} /{" "}
        {formatAreaItemParameter(result.areaItemConfiguration.parameter, areaItemParameterLabels)}
      </>} cards={<>
        {displayedCards.map((card, index) => (
          <TeamBuilderCardTile
            size="compact"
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
        {result.orderModel === "weighted_self" ? <FormationHelp /> : null}
      </>}>
        {result.supportBandPower !== null && result.supportCards.length > 0 && (
          <SupportBandDetails power={result.supportBandPower}>
            {result.supportCards.map(card => (
              <TeamBuilderCardTile key={getDisplayCardKey(card)} card={card} metadata={cardMetadata[String(card.cardId)]}
                characters={characters} skills={skills} displayServer={displayServer} showPower={false} />
            ))}
          </SupportBandDetails>
        )}
      </ResultFormation>}>

      <ResultScoreFacts result={result} displayedCards={displayedCards} />
    </TeamResultCard>
  );
}

function MedleyProgressCard({
  progress,
  liveBoostCount,
  cardMetadata,
  characters,
  skills,
  displayServer,
  songs,
}: {
  progress: BandoriMedleyFrontendProgressDto;
  liveBoostCount: MedleyLiveBoostCount;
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
    <article className="@container team-builder-inset rounded-2xl border border-[var(--theme-color-semantic-info-border)] bg-[var(--theme-color-semantic-info-background)]">
      <Heading as="h3" visualRole="subsection">
        {formatNumber(progress.kind === "medley"
          ? calculateMedleyEventPoint(progress.bestSoFar.totalAverageScore, liveBoostCount)
          : progress.displayTargetValue, locale)}
      </Heading>
      <div className={progress.kind === "medley" ? "team-builder-medley-songs" : "mt-3"}>
        {progress.bestSoFar.teams.map((team) => {
          const displayedCards = orderResultCardsWithLeaderCenter(
            team.cards,
            team.leaderCardId,
            team.leaderCardInstanceKey,
          );
          const songTitle = pickLocalizedName(songs[team.slot]?.musicTitle, preferredServer);
          return (
            <section key={team.slot} className={progress.kind === "medley" ? "team-builder-medley-song" : "grid gap-3"}>
              {progress.kind === "medley" && <h4 className="text-sm font-semibold">
                {labelsT("firstSong", { index: team.slot + 1 })}{songTitle && ` / ${songTitle}`}
              </h4>}
              <div className="team-builder-lineup">
                {displayedCards.map((card) => (
                  <TeamBuilderCardTile
                    size="compact"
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
              <ResultMetrics metrics={[{
                label: labelsT("expectedScore"),
                value: formatNumber(team.averageScore, locale),
              }]} />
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
  const targetsT = useTranslations("bandori.teamBuilder.targetLabels");
  const eventTypesT = useTranslations("bandori.teamBuilder.eventTypes");
  const liveLabelsT = useTranslations("bandori.teamBuilder.liveLabels");
  const areaItemParameterLabels = useMemo(() => ({
    performance: labelsT("performance"),
    technique: labelsT("technique"),
    visual: labelsT("visual"),
  }), [labelsT]);
  const badgeClassName = variant === "max-score-candidate"
    ? "rounded-full border border-[var(--theme-color-semantic-success-border)] bg-[var(--theme-color-panel-background)] px-2 py-0.5 font-bold text-[var(--theme-color-semantic-success-foreground)]"
    : "rounded-full border border-[var(--theme-color-semantic-warning-border)] bg-[var(--theme-color-panel-background)] px-2 py-0.5 font-bold text-[var(--theme-color-semantic-warning-foreground)]";
  const sharedAreaItemConfiguration = result.areaItemConfiguration;
  const totalPower = getBandoriTotalPowerDisplayValue(result.songResults.map((songResult) => songResult.totalPower));
  const eventPoint = calculateMedleyEventPoint(result.averageScore, liveBoostCount);
  return (
    <article className="@container team-builder-result team-builder-inset">
      <ResultHeading indexLabel={rankLabel ?? `#${result.rank}`} title={formatNumber(eventPoint, locale)}
        caption={{ mode: targetsT("scoreAndEventPoint"), eventType: eventTypesT("medley"), liveType: liveLabelsT("medley") }} />
      {(badgeLabel || description) && (
        <div className="mt-1 flex flex-wrap items-center gap-2 text-xs">
          {badgeLabel && <span className={badgeClassName}>{badgeLabel}</span>}
          {description && <span className="font-semibold text-[var(--theme-color-text-muted)]">{description}</span>}
        </div>
      )}
      {sharedAreaItemConfiguration && (
        <div className="mt-2">
          <ResultAreaItems>
            {sharedAreaItemConfiguration.bandKey ?? "-"} / {formatAreaItemAttribute(sharedAreaItemConfiguration.attribute)} /{" "}
            {formatAreaItemParameter(sharedAreaItemConfiguration.parameter, areaItemParameterLabels)}
          </ResultAreaItems>
        </div>
      )}

      <div className="team-builder-medley-songs">
        {result.songResults.map((songResult) => {
          const displayedCards = songResult.cards;
          const songNumber = labelsT("firstSong", { index: songResult.songIndex + 1 });
          const songTitle = pickLocalizedName(songs[songResult.songIndex]?.musicTitle, preferredServer);
          return (
            <section key={songResult.songIndex} className="team-builder-medley-song">
              <div className="flex items-start justify-between gap-2">
                <h4 className="text-sm font-semibold">{songNumber}{songTitle && ` / ${songTitle}`}</h4>
                <FormationHelp />
              </div>
              <div className="team-builder-lineup">
                {displayedCards.map((card, index) => (
                  <TeamBuilderCardTile
                    size="compact"
                    key={getDisplayCardKey(card)}
                    badge={String(index + 1)}
                    card={card}
                    metadata={cardMetadata[String(card.cardId)]}
                    characters={characters}
                    skills={skills}
                    displayServer={displayServer}
                    leader={getDisplayCardKey(card) === (songResult.leaderCardInstanceKey ?? `profile:${songResult.leaderCardId}`)}
                  />
                ))}
              </div>
              <div className="team-builder-medley-details min-w-0">
                <ResultMetrics metrics={[
                  { label: labelsT("expectedScore"), value: formatNumber(songResult.averageScore, locale) },
                  { label: labelsT("totalPower"), value: formatNumber(getBandoriPowerDisplayValue(songResult.totalPower), locale) },
                ]} />
                <ResultScoreFacts result={songResult} displayedCards={displayedCards} />
                <p className="mt-2 text-sm leading-6 text-[var(--theme-color-text-muted)]">{labelsT("startCombo", { combo: songResult.startCombo })}</p>
              </div>
            </section>
          );
        })}
      </div>
      <div className="team-builder-medley-total">
        <ResultMetrics metrics={[
          { label: labelsT("expectedScore"), value: formatNumber(result.averageScore, locale) },
          { label: labelsT("eventPoint"), value: formatNumber(eventPoint, locale) },
          { label: labelsT("totalPower"), value: formatNumber(totalPower, locale) },
          { label: labelsT("scoreRange"), value: <ScoreRange result={result} /> },
        ]} />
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

function StepPanel({ visible, children, className, footer, ...props }: ComponentProps<typeof Tabs.Content> & { visible: boolean; footer: ReactNode }) {
  return <Tabs.Content {...props} className="team-builder-step-panel" forceMount hidden={!visible}>
    <RetainedTab visible={visible}>
      <div className={className}>{children}</div>
      {footer}
    </RetainedTab>
  </Tabs.Content>;
}

function StepNavigation({ disabled = false, submitting = false }: { disabled?: boolean; submitting?: boolean }) {
  const t = useTranslations("bandori.teamBuilder.steps");
  return (
    <StickyRow className="-mb-px"><header className="hhwx-page-tabs hhwx-panel border-x border-t">
      <Tabs.List asChild aria-labelledby="team-builder-title">
        <SectionTabs className="max-sm:justify-between max-sm:px-4">
          {STEPS.map((id, index) => (
            <Tabs.Trigger key={id} asChild value={id} disabled={disabled || (submitting && id !== "calculate")} data-team-step={id}>
              <SectionTab label={t(id)} icon={STEP_ICONS[id]}>
                {index === 0 && <SectionTabIndicator />}
              </SectionTab>
            </Tabs.Trigger>
          ))}
        </SectionTabs>
      </Tabs.List>
    </header></StickyRow>
  );
}

function TeamBuilderPanel({ userId }: { userId: string }) {
  useEventKeyboardViewport();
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
  const teamT = useTranslations("bandori.teamBuilder");
  const stepsT = useTranslations("bandori.teamBuilder.steps");
  const gameProfilesT = useTranslations("bandori.gameProfiles.panel");
  const labelsT = useTranslations("bandori.teamBuilder.labels");
  const statesT = useTranslations("bandori.teamBuilder.states");
  const actionsT = useTranslations("bandori.teamBuilder.actions");
  const errorsT = useTranslations("bandori.teamBuilder.errors");
  const messagesT = useTranslations("bandori.teamBuilder.messages");
  const temporaryCardsT = useTranslations("bandori.teamBuilder.temporaryCards");
  const eventTypesT = useTranslations("bandori.teamBuilder.eventTypes");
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
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);
  const [songFilter, setSongFilter] = useState(() => parseBandoriSongsPageFilter(new URLSearchParams()));
  const [songFiltersExpanded, setSongFiltersExpanded] = useState<boolean | null>(null);
  const [songId, setSongId] = useState(() => initialLivePreferences.songId ?? DEFAULT_SONG_ID);
  const [medleySongIds, setMedleySongIds] = useState<MedleySongIdTuple>(() => initialLivePreferences.medleySongIds ?? DEFAULT_MEDLEY_SONG_IDS);
  const [activeMedleySongSlot, setActiveMedleySongSlot] = useState(0);
  const [medleySongSource, setMedleySongSource] = useState<MedleySongSource>("custom");
  const [preferredMedleyDifficulties, setPreferredMedleyDifficulties] = useState<MedleyDifficultyTuple>(() => (
    initialLivePreferences.medleyDifficulties ?? DEFAULT_MEDLEY_DIFFICULTIES
  ));
  const [preferredDifficulty, setPreferredDifficulty] = useState<BandoriTeamSearchDifficulty>(() => initialLivePreferences.difficulty ?? DEFAULT_DIFFICULTY);
  const [perfectRateText, setPerfectRate] = useState(() => initialLivePreferences.perfectRate ?? "");
  const perfectRate = perfectRateText === "" ? DEFAULT_PERFECT_RATE : decimalInputText(perfectRateText)?.replace(/\.$/, "") ?? "";
  const perfectProbability = useMemo(() => {
    try { return parsePerfectRatePercent(perfectRate); }
    catch { return null; }
  }, [perfectRate]);
  const [preferredLiveType, setPreferredLiveType] = useState<LiveType>(() => initialLivePreferences.liveType ?? "multi");
  const [rankedLiveType, setRankedLiveType] = useState(() => initialLivePreferences.rankedLiveType ?? "versus");
  const liveBoostCount: LiveBoostCountOption = "3";
  const challengeCpCost: ChallengeCpCostOption = "1600";
  const roomPower = "";
  const [averagePowerText, setOtherPlayersAveragePower] = useState(() => initialLivePreferences.otherPlayersAveragePower ?? "");
  const otherPlayersAveragePower = averagePowerText === "" ? DEFAULT_OTHER_AVERAGE_POWER : parseNonNegativeInteger(averagePowerText);
  const averagePowerError = otherPlayersAveragePower === null ? errorsT("invalidIntegerFields", { fields: labelsT("averagePower") })
    : otherPlayersAveragePower > 0xffff_ffff ? errorsT("invalidRoomPower") : undefined;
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
  const [currentPtText, setCurrentPtText] = useState("");
  const [targetPtText, setTargetPtText] = useState("");
  const [controlPlacement, setControlPlacement] = useState(() => initialLivePreferences.controlPlacement ?? "4");
  const [allowApproachBoost, setAllowApproachBoost] = useState(() => initialLivePreferences.allowApproachBoost ?? true);
  const [allowAutoFinishBoost, setAllowAutoFinishBoost] = useState(() => initialLivePreferences.allowAutoFinishBoost ?? false);
  const [lastControlRun, setControlRun] = useState<{
    result: ScoreControlResult;
    eventType: BandoriTeamSearchEventType;
    liveType: LiveType;
    perfectRate: string;
  } | null>(null);
  const [resultCardServer, setResultCardServer] = useState<BandoriServer>(0);
  const [stopReason, setStopReason] = useState<"cancelled" | "incomplete" | null>(null);
  const currentPt = parseNonNegativeInteger(currentPtText);
  const targetPt = parseNonNegativeInteger(targetPtText);
  const medleyCalculationMode: MedleyCalculationMode = "maximize";
  const [resultLimit, setResultLimit] = useState("10");
  const [maxSearchDurationSeconds, setMaxSearchDurationSeconds] = useState("");
  const [minLeaderScoreUpPercent, setMinLeaderScoreUpPercent] = useState(() => initialLivePreferences.minLeaderScoreUpPercent ?? "");
  const [minTotalPower, setMinTotalPower] = useState(() => initialLivePreferences.minTotalPower ?? "");
  const minLeaderThreshold = parseIntegerMinimum(minLeaderScoreUpPercent);
  const minPowerThreshold = parseIntegerMinimum(minTotalPower);
  const invalidThreshold = minLeaderThreshold === null || minPowerThreshold === null;
  const [pendingCalculation, setPendingCalculation] = useState<{
    clock: SearchPhase;
    limitSeconds: number;
    fromChecklist: boolean;
  } | null>(null);
  const submitting = pendingCalculation !== null;
  const { root, selectedTab: activeStep, settledTab, selectTab: setActiveStep, isVisible } = useSlidingTabs(STEPS, {
    ready: !loading && !error, allowSwipe: !submitting,
  });
  const [calculationNow, setCalculationNow] = useState(0);
  const [finishedElapsedMs, setFinishedElapsedMs] = useState<number | null>(null);
  const [lastRun, setLastRun] = useState<{ setupKey: string; isControl: boolean } | null>(null);
  const [lastResult, setResult] = useState<TeamBuilderSearchResponse | null>(null);
  const [lastProgress, setMedleyProgress] = useState<BandoriMedleyFrontendProgressDto | null>(null);
  const [medleyResultInputSnapshot, setMedleyResultInputSnapshot] = useState<MedleyResultInputSnapshot | null>(null);
  const [resultError, setResultError] = useState("");
  const [resultLiveBoostCount, setResultLiveBoostCount] = useState<LiveBoostCountOption>("3");
  const [resultChallengeCpCost, setResultChallengeCpCost] = useState<ChallengeCpCostOption>("1600");
  const [resultPlacement, setResultPlacement] = useState<ResultPlacementOption>("1");
  const [resultFestivalResult, setResultFestivalResult] = useState<FestivalResultOption>("win");
  const [temporaryCardActionNotice, setTemporaryCardActionNotice] = useState("");
  const [chartWarnings, setChartWarnings] = useState(() => new Map<string, SkillChordWarning | null>());
  const [preloadState, setPreloadState] = useState<PreloadState>({
    master: "idle",
    chart: "idle",
    eventBonus: "idle",
    profile: "idle",
  });
  const [chartRetry, setChartRetry] = useState(0);
  const [profileRetry, setProfileRetry] = useState(0);
  const workerRef = useRef<Worker | null>(null);
  const readyMedleyRef = useRef<{
    songs: { songId: number; difficulty: BandoriTeamSearchDifficulty }[];
    freshUntil: number;
  } | null>(null);
  const searchRequestRef = useRef<string | null>(null);
  const workerCallbacksRef = useRef(new Map<string, {
    resolve: (response: TeamSearchWorkerResponse) => void;
    reject: (error: Error) => void;
    onProgress?: (response: TeamSearchWorkerProgressResponse) => void;
  }>());
  const [profilePayloadCache, setProfilePayloadCache] = useState(() => new Map<string, UserGameProfilePayload>());
  const loadDataRequestRef = useRef(0);
  const selectedProfileCacheKey = profileChoice ? `${profileChoice.source}:${profileChoice.id}` : "";
  const cardPickerBrowse = useCardPickerBrowse(`${userId}:${selectedProfileCacheKey}`);

  const { allEvents, recommendedEventId } = useBandoriEventChoices(data.events, 3);
  const selectedEventSwitcherId = selectedEventId ?? String(recommendedEventId ?? "none");
  const selectedEvent = useMemo(
    () => data.events.find((event) => String(event.eventId) === selectedEventSwitcherId) ?? null,
    [data.events, selectedEventSwitcherId],
  );
  const eventBonus = selectedEvent?.bonus ?? null;
  const eventBonusLoading = false;
  const eventBonusError = "";
  const selectedEventType = useMemo<BandoriTeamSearchEventType>(() => (
    selectedEvent ? eventTypeFromValue(selectedEvent.eventType) : "none"
  ), [selectedEvent]);
  const isMedleyEvent = selectedEventType === "medley";
  const rankedEvent = selectedEventType === "versus" || selectedEventType === "festival";
  const liveType = rankedEvent ? rankedLiveType : resolveLiveType(preferredLiveType, selectedEventType);
  const controlEvent = supportsScoreControl(selectedEventType);
  const controlAvailable = supportsScoreControlLive(selectedEventType, liveType);
  const isControl = controlAvailable && singleMode === "scoreControl";
  const fullMedley = isMedleyEvent && !isControl;
  const usesTeamThresholds = !isControl && !isMedleyEvent;
  const medleyFirstSong = isMedleyEvent && isControl;
  const calculationMedleySongIds = useMemo(() => medleyFirstSong ? medleySongIds.slice(0, 1) : medleySongIds, [medleyFirstSong, medleySongIds]);
  const rankedControlRoom = liveType === "versus";
  const canAutoLive = isControl && !rankedControlRoom;
  const currentEventBonusCardIds = useMemo(
    () => Array.from(new Set(getEventBonusMemberCardIds(eventBonus))),
    [eventBonus],
  );
  const availableLiveTypes = useMemo(() => allowedLiveTypes(selectedEventType), [selectedEventType]);
  const liveTypeLabels = useMemo<Record<LiveType, string>>(() => ({
    free: getLiveLabel("free", selectedEventType, liveLabelMap),
    multi: getLiveLabel("multi", selectedEventType, liveLabelMap),
    challenge: getLiveLabel("challenge", selectedEventType, liveLabelMap),
    versus: getLiveLabel("versus", selectedEventType, liveLabelMap),
  }), [liveLabelMap, selectedEventType]);
  const updateLiveType = useCallback((value: LiveType) => {
    if (availableLiveTypes.length === 1 || !availableLiveTypes.includes(value)) return;
    if (rankedEvent && (value === "free" || value === "versus")) {
      setRankedLiveType(value);
      writeLivePreferences({ rankedLiveType: value });
      return;
    }
    setPreferredLiveType(value);
    writeLivePreferences({ liveType: value });
  }, [availableLiveTypes, rankedEvent]);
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
  const targetOptions: BandoriTeamSearchTarget[] = scoreLinkedEventPointTarget ? ["eventPoint"] : ["score", "eventPoint"];
  const targetLabels: Record<BandoriTeamSearchTarget, string> = {
    score: targetLabelsT("score"),
    eventPoint: scoreLinkedEventPointTarget ? targetLabelsT("scoreAndEventPoint") : targetLabelsT("eventPoint"),
  };
  const eventTitle = allEvents.find((event) => String(event.id) === selectedEventSwitcherId)?.name ?? statesT("noEvent");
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
  const eventSongOptions = useMemo(() => {
    if (!canShowEventSongPicker(selectedEventType, liveType)) {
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
    selectedEventType,
    liveType,
    preferredServer,
    selectedEvent,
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
  const medleyCharts = useMemo(() => isMedleyEvent
    ? calculationMedleySongIds.map((id, index) => ({ songId: Number(id), difficulty: medleyDifficulties[index] }))
    : undefined, [calculationMedleySongIds, isMedleyEvent, medleyDifficulties]);
  const activeMedleyDifficulty = medleyDifficulties[activeMedleySongSlot];
  const activeMedleySongDifficulties = useMemo(() => (
    DIFFICULTIES.filter((item) => getSongDifficulty(activeMedleySong, item))
  ), [activeMedleySong]);
  const selectedSongDifficulties = useMemo(() => (
    DIFFICULTIES.filter((item) => getSongDifficulty(selectedSong, item))
  ), [selectedSong]);
  const difficulty = resolveDifficulty(preferredDifficulty, selectedSongDifficulties);
  const setupKey = useMemo(() => JSON.stringify({
    event: selectedEventSwitcherId,
    liveType,
    coop: showCoopLiveSettings ? { otherPlayersAveragePower, encoreSkillSource, otherPlayers } : null,
    songs: isMedleyEvent
      ? { medleySongIds, medleyDifficulties, medleySongSource }
      : { songId, difficulty },
    perfectProbability,
    profile: selectedProfileCacheKey,
    ownedCardParameters: cardPreferences.ownedCardParameters,
    excludedCardIds: [...cardPreferences.excludedCardIds].sort((a, b) => a - b),
    // A temporary card can be removed and re-added with the same settings and a new editor ID.
    temporaryCards: [...cardPreferences.temporaryCards].sort((a, b) => a.cardId - b.cardId)
      .map(card => ({ ...card, instanceId: undefined })),
  }), [selectedEventSwitcherId, liveType, showCoopLiveSettings, otherPlayersAveragePower, encoreSkillSource,
    otherPlayers, isMedleyEvent, medleySongIds, medleyDifficulties, medleySongSource,
    songId, difficulty, perfectProbability, selectedProfileCacheKey, cardPreferences]);
  const chartLoadFailed = preloadState.master === "error" || preloadState.chart === "error";
  const profileLoadFailed = preloadState.profile === "error";
  const preloadFailed = chartLoadFailed || profileLoadFailed;
  const showRun = lastRun?.setupKey === setupKey;
  const result = showRun ? lastResult : null;
  const controlRun = showRun ? lastControlRun : null;
  const medleyProgress = showRun ? lastProgress : null;
  const songPanelId = isMedleyEvent ? medleySongIds[activeMedleySongSlot] : songId;
  const songPanelDifficulty = isMedleyEvent ? medleyDifficulties[activeMedleySongSlot] : difficulty;
  const calculationSongId = isMedleyEvent ? medleySongIds[0] : songId;
  const calculationDifficulty = isMedleyEvent ? medleyDifficulties[0] : difficulty;
  const inspectedSongId = activeStep === "song" ? songPanelId : activeStep === "calculate" && isControl ? calculationSongId : "";
  const inspectedDifficulty = activeStep === "song" ? songPanelDifficulty : calculationDifficulty;
  const chartKey = `${inspectedSongId}:${inspectedDifficulty}`;
  const hasChartWarning = chartWarnings.has(chartKey);
  const songWarning = chartWarnings.get(`${songPanelId}:${songPanelDifficulty}`);
  const calculationWarning = chartWarnings.get(`${calculationSongId}:${calculationDifficulty}`);
  const renderChartWarning = (key: "skillChordAutoOnly" | "skillChordUnsuitable") =>
    controlT.rich(key, { phrase: content => <span className="inline-block max-w-full align-top">{content}</span> });
  function warningNotice(warning: SkillChordWarning | null | undefined) {
    if (!warning) return null;
    const autoOnly = warning === "manual" && !rankedControlRoom;
    return {
      color: autoOnly ? "text-[var(--theme-color-semantic-warning-foreground)]" : "text-[var(--theme-color-semantic-danger-foreground)]",
      text: renderChartWarning(autoOnly ? "skillChordAutoOnly" : "skillChordUnsuitable"),
    };
  }
  const songNotice = warningNotice(songWarning);
  const calculationNotice = warningNotice(calculationWarning);
  const songChartControls = (
    <div className="team-builder-chart-controls">
      <div className="space-y-2">
        <DetailFieldLabel as="div">{labelsT("difficulty")}</DetailFieldLabel>
        <SongDifficultyPicker
          value={isMedleyEvent ? activeMedleyDifficulty : difficulty}
          options={isMedleyEvent ? activeMedleySongDifficulties : selectedSongDifficulties}
          song={isMedleyEvent ? activeMedleySong : selectedSong}
          onChange={isMedleyEvent ? value => updateMedleyDifficulty(activeMedleySongSlot, value) : updateDifficulty}
        />
      </div>
      <div className="space-y-2">
        <DetailFieldLabel as="div">{labelsT("perfectRate")}</DetailFieldLabel>
        <BandoriNumericInput className="max-w-24" aria-label={labelsT("perfectRate")} value={perfectRateText}
          onChange={updatePerfectRate} inputMode="decimal" placeholder={DEFAULT_PERFECT_RATE} unit="%"
          unitClassName="text-sm font-semibold text-[var(--theme-color-text-muted)]"
          error={perfectProbability ? undefined : errorsT("invalidPerfectRate")} />
      </div>
    </div>
  );
  const songChartNotice = (
    <div className="mt-3 grid text-balance text-sm font-semibold">
      {/* Reserve the longest localized notice at the available width, including wrapped lines. */}
      <span aria-hidden="true" className="invisible col-start-1 row-start-1 select-none">{renderChartWarning("skillChordAutoOnly")}</span>
      <div role="status" className="col-start-1 row-start-1">
        {songWarning === null ? (
          <span className="flex items-center gap-1 text-[var(--theme-color-semantic-success-foreground)]">
            <CheckCircle2 aria-hidden="true" className="size-4 shrink-0" />{controlT("chartSuitable")}
          </span>
        ) : songNotice ? <span className={songNotice.color}>{songNotice.text}</span> : null}
      </div>
    </div>
  );
  const allProfiles = useMemo(() => [
    ...data.cloudProfiles.map((profile) => ({
      type: "cloud" as const,
      kind: profile.kind,
      id: profile.id,
      name: profile.name,
      server: normalizeBandoriServer(profile.server) ?? 0,
      cardCount: profile.cardCount,
      syncedAt: profile.syncedAt,
      updatedAt: profile.updatedAt,
    })),
    ...data.localProfiles.map((profile) => ({
      type: "local" as const,
      kind: profile.kind,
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
  const enteredAllowance = autoRemainingText === "" ? DEFAULT_AUTO_LIVES : parseNonNegativeInteger(autoRemainingText);
  const autoRemaining = !canAutoLive ? 0 : enteredAllowance !== null && enteredAllowance <= MAX_AUTO_LIVES ? enteredAllowance : null;
  const eventFormula = getEventPointFormula(selectedEvent, formulaServer);
  const searchSongId = isMedleyEvent ? medleySongIds[0] : songId;
  const searchDifficulty = isMedleyEvent ? medleyDifficulties[0] : difficulty;
  const {
    data: selectedServerCards,
    canonicalData: canonicalCards,
    loading: cardsMasterLoading,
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
  const profileCardCollection = useBandoriProfileCardEntries({
    cacheScopeKey: selectedProfileCacheKey,
    isEnabled: Boolean(selectedProfilePayload) && !cardsMasterLoading,
    locale,
    profileCards: selectedProfileCards,
    cardMetadata: profileCardMetadata,
    canonicalCardMetadata,
    characters: data.characters,
    skills: data.skills,
    characterBonusesById: selectedProfileCharacterBonusesById,
    displayServer: selectedProfileCardServer,
    unknownSkillLabel: termsT("unknownSkill"),
  });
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

    readyMedleyRef.current = null;
    const worker = createTeamSearchWorker();
    worker.onmessage = (event: MessageEvent<TeamSearchWorkerResponse>) => {
      const callback = workerCallbacksRef.current.get(event.data.requestId);
      if (!callback) {
        return;
      }
      if (event.data.type === "search-phase") {
        const { clock } = event.data;
        setPendingCalculation(current => current && { ...current, clock });
        setCalculationNow(performance.timeOrigin + performance.now());
        return;
      }
      if (event.data.type === "search-progress") {
        callback.onProgress?.(event.data);
        return;
      }
      workerCallbacksRef.current.delete(event.data.requestId);
      callback.resolve(event.data);
    };
    worker.onerror = (event) => {
      const error = new Error(event.message || messagesT("workerStartFailed"));
      workerCallbacksRef.current.forEach((callback) => {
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

  const postPreparationMessage = useCallback(async (
    message: Exclude<TeamSearchWorkerMessage, { type: "search" }>, isActive: () => boolean,
  ) => {
    for (;;) {
      try {
        return await postTeamSearchWorkerMessage(message);
      } catch (error) {
        // Each stop also interrupts pending chart reads. Resume only the current selection.
        if (!isActive() || !(error instanceof DOMException && error.name === "AbortError")) throw error;
      }
    }
  }, [postTeamSearchWorkerMessage]);

  // A synchronous WASM search cannot service a posted cancellation message.
  function stopSearch(reason: "cancelled" | "incomplete") {
    const requestId = searchRequestRef.current;
    if (!requestId || !workerCallbacksRef.current.has(requestId)) return;
    searchRequestRef.current = null;
    if (workerRef.current) {
      workerRef.current.onmessage = null;
      workerRef.current.onerror = null;
      workerRef.current.terminate();
    }
    workerRef.current = null;
    const stopped = new DOMException(reason, "AbortError");
    workerCallbacksRef.current.forEach(callback => {
      callback.reject(stopped);
    });
    workerCallbacksRef.current.clear();
    setStopReason(reason);
  }

  useEffect(() => () => {
    workerRef.current?.terminate();
    workerRef.current = null;
    const stopped = new DOMException("Unmounted", "AbortError");
    workerCallbacksRef.current.forEach(callback => callback.reject(stopped));
    workerCallbacksRef.current.clear();
  }, []);

  useEffect(() => {
    if (pendingCalculation?.clock.phase !== "searching") {
      return undefined;
    }
    const intervalId = window.setInterval(() => {
      setCalculationNow(performance.timeOrigin + performance.now());
    }, 1000);
    return () => window.clearInterval(intervalId);
  }, [pendingCalculation]);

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
    const canPreloadCharts = isMedleyEvent
      ? calculationMedleySongIds.every((id) => id && Number.isFinite(Number(id)))
      : Boolean(songId);
    // Score control needs only the first chart. Keep the full validation when narrowing to it.
    const ready = readyMedleyRef.current;
    const reuse = workerRef.current !== null && ready !== null && medleyCharts !== undefined
      && Date.now() < ready.freshUntil
      && medleyCharts.every(song => ready.songs.some(
        cached => cached.songId === song.songId && cached.difficulty === song.difficulty,
      ));
    if (!medleyCharts) readyMedleyRef.current = null;
    setPreloadState((current) => reuse && current.chart === "ready" ? current : {
      ...current,
      master: current.master === "ready" ? "ready" : "loading",
      chart: !canPreloadCharts ? "idle" : reuse ? "ready" : "loading",
      eventBonus: "ready",
    });
    if (reuse) return;

    const preload: TeamSearchWorkerMessage = {
      type: "preload",
      requestId,
      messages: workerMessages,
      song: !isMedleyEvent && songId ? { songId: Number(songId), difficulty } : undefined,
      songs: medleyCharts,
    };
    void postPreparationMessage(preload, () => active)
      .then((response) => {
        if (!active || response.type !== "preload") {
          return;
        }
        if (response.ok) {
          if (medleyCharts && canPreloadCharts) {
            readyMedleyRef.current = { songs: medleyCharts, freshUntil: response.freshUntil };
          }
          setPreloadState((current) => ({
            ...current,
            master: "ready",
            chart: canPreloadCharts ? "ready" : "idle",
            eventBonus: "ready",
          }));
        } else {
          setPreloadState((current) => ({
            ...current,
            master: current.master === "ready" ? "ready" : "error",
            chart: canPreloadCharts ? "error" : "idle",
            eventBonus: "ready",
          }));
        }
      })
      .catch(() => {
        if (!active) {
          return;
        }
        setPreloadState((current) => ({
          ...current,
          master: current.master === "ready" ? "ready" : "error",
          chart: canPreloadCharts ? "error" : "idle",
          eventBonus: "ready",
        }));
      });

    return () => {
      active = false;
    };
  }, [chartRetry, difficulty, isMedleyEvent, medleyCharts, calculationMedleySongIds, postPreparationMessage, songId, workerMessages]);

  useEffect(() => {
    if (!inspectedSongId || hasChartWarning) return;
    let active = true;
    const song = { songId: Number(inspectedSongId), difficulty: inspectedDifficulty };
    void postPreparationMessage({ type: "check-chart", requestId: crypto.randomUUID(), song, messages: workerMessages }, () => active)
      .then(response => {
        if (active && response.ok && response.type === "check-chart") {
          setChartWarnings(previous => new Map(previous).set(chartKey, response.warning));
        }
      })
      .catch(() => { /* A failed check can be retried on the next visit. */ });
    return () => { active = false; };
  }, [chartRetry, chartKey, hasChartWarning, inspectedSongId, inspectedDifficulty, postPreparationMessage, workerMessages]);

  useEffect(() => {
    if (!profileChoice) {
      // No profile request can be active without a selection.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setPreloadState((current) => ({ ...current, profile: "idle" }));
      return;
    }

    const cacheKey = `${profileChoice.source}:${profileChoice.id}`;
    if (profilePayloadCache.has(cacheKey)) {
      setPreloadState((current) => ({ ...current, profile: "ready" }));
      return;
    }

    let active = true;
    setPreloadState((current) => ({ ...current, profile: "loading" }));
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
          setPreloadState((current) => ({ ...current, profile: "ready" }));
        }
      })
      .catch(() => {
        if (active) {
          setPreloadState((current) => ({ ...current, profile: "error" }));
        }
      });

    return () => {
      active = false;
    };
  }, [profileRetry, profileChoice, profilePayloadCache, requestMessages]);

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
      setMaxSearchDurationSeconds("");
    } else {
      setResultLimit((current) => (current === "1" ? "10" : current));
      setMaxSearchDurationSeconds((current) => (
        current === DEFAULT_MEDLEY_SEARCH_DURATION_SECONDS ? "" : current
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

  if (scoreLinkedEventPointTarget && target !== "eventPoint") {
    setTarget("eventPoint");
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
  const resultNotice = result && searchOutcomeNotice(result.status, result.incompleteReason,
    resultIsMedley ? result.candidates.length : result.results.length, proofT);
  const resultMedleyLiveBoostCount = Number(resultLiveBoostCount) as MedleyLiveBoostCount;
  const isPreloadReady = preloadState.master === "ready"
    && preloadState.chart === "ready"
    && preloadState.eventBonus === "ready"
    && preloadState.profile === "ready";
  const isPreloadLoading = preloadState.master === "loading"
    || preloadState.chart === "loading"
    || preloadState.eventBonus === "loading"
    || preloadState.profile === "loading";
  function retryPreparation() {
    if (chartLoadFailed) setChartRetry(attempt => attempt + 1);
    if (profileLoadFailed) setProfileRetry(attempt => attempt + 1);
  }
  const finishedElapsed = formatSearchElapsedMs(finishedElapsedMs);
  const defaultSearchDuration = isMedleyEvent ? DEFAULT_MEDLEY_SEARCH_DURATION_SECONDS : DEFAULT_SEARCH_DURATION_SECONDS;
  const searchDurationSeconds = isControl ? 30 : parseSearchDurationSeconds(maxSearchDurationSeconds || defaultSearchDuration);
  const canCalculate = isPreloadReady && perfectProbability !== null && !(showCoopLiveSettings && averagePowerError)
    && searchDurationSeconds !== null && !(usesTeamThresholds && invalidThreshold)
    && !(isControl && (currentPt === null || targetPt === null || autoRemaining === null));
  const showChecklist = pendingCalculation?.fromChecklist
    ?? (isControl && isPreloadReady && !(showRun && lastRun.isControl));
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
    if (!canCalculate || searchDurationSeconds === null) return;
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

    const profilePayload = profilePayloadCache.get(selectedProfileCacheKey);
    if (!profilePayload) {
      setResultError(errorsT("profileNotReady"));
      return;
    }

    const medleyInputSnapshot: MedleyResultInputSnapshot | null = fullMedley
      ? {
        medleySongIds: [...medleySongIds] as MedleySongIdTuple,
        medleyDifficulties: [...medleyDifficulties] as MedleyDifficultyTuple,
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
        versusPlacement: rankedControlRoom && selectedEventType === "versus" ? (controlPlacement === "5" ? 5 : 4) : undefined,
      }
      : undefined;
    const requestId = crypto.randomUUID();
    setLastRun({ setupKey, isControl });
    setResult(null);
    setControlRun(null);
    setStopReason(null);
    setFinishedElapsedMs(null);
    setMedleyProgress(null);
    setResultError("");
    searchRequestRef.current = requestId;
    const timeout = scoreControl ? window.setTimeout(() => stopSearch("incomplete"), searchDurationSeconds * 1000) : null;
    const startedAt = performance.now();
    const clock: SearchPhase = scoreControl
      ? { phase: "searching", startedAt: performance.timeOrigin + startedAt }
      : { phase: "preparing" };
    setPendingCalculation({ clock, limitSeconds: searchDurationSeconds, fromChecklist: showChecklist });
    setCalculationNow(performance.timeOrigin + startedAt);
    setResultLiveBoostCount(liveBoostCount);
    setResultCardServer(selectedProfileCardServer);
    setMedleyResultInputSnapshot(medleyInputSnapshot);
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
          otherPlayersAveragePower: otherPlayersAveragePower ?? undefined,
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
        songs: fullMedley ? medleyCharts : undefined,
        cards: {
          excludedCardIds: cardPreferences.excludedCardIds,
          ownedCardParameters: cardPreferences.ownedCardParameters,
          temporaryCards: cardPreferences.temporaryCards.map((card) => ({
            ...card,
            cardInstanceKey: `temporary:${card.instanceId}`,
          })),
        },
        calculation: {
          target: isControl ? (rankedControlRoom || medleyFirstSong ? "score" : "eventPoint") : target,
          scoreControl,
          resultLimit: isMedleyEvent ? 1 : Number(resultLimit),
          maxSearchDurationMs: searchDurationSeconds * 1000,
          scoreControlDeadlineMs: scoreControl ? Date.now() + searchDurationSeconds * 1000 : undefined,
          medleyMode: fullMedley ? medleyCalculationMode : undefined,
          constraints,
        },
      }, {
        onProgress: (response) => setMedleyProgress(response.progress),
      });
      if (!response.ok || response.type !== "search") {
        setMedleyProgress(null);
        setResultError(response.ok ? errorsT("invalidWorkerResponse")
          : response.inputIssue ? errorsT(searchInputMessageKey(response.inputIssue)) : response.error);
        return;
      }
      // After cancellation a replacement Worker may warm its cache in search, without a preload.
      if (medleyCharts && (fullMedley || !readyMedleyRef.current)) {
        readyMedleyRef.current = { songs: medleyCharts, freshUntil: response.freshUntil };
      }
      setResultChallengeCpCost(challengeCpCost);
      setResultPlacement("1");
      setResultFestivalResult("win");
      if (response.result.kind === "scoreControl") {
        setControlRun({ result: response.result, eventType: selectedEventType, liveType, perfectRate });
      } else {
        setMedleyResultInputSnapshot(isMedleySearchResponse(response.result) ? medleyInputSnapshot : null);
        setResult(response.result);
      }
      setMedleyProgress(null);
    } catch (calculateError) {
      setResult(null);
      if (!(calculateError instanceof DOMException && calculateError.name === "AbortError")) {
        setMedleyProgress(null);
        console.error(calculateError);
        setResultError(errorsT("calculateFailed"));
      }
    } finally {
      if (timeout !== null) window.clearTimeout(timeout);
      searchRequestRef.current = null;
      setFinishedElapsedMs(performance.now() - startedAt);
      setPendingCalculation(null);
    }
  }

  if (loading || error) {
    return <div className="hhwx-panel border">
      {loading ? <AccountLoadingState message={teamT("loadingPage")} /> : <LoadingError onRetry={retryLoadData} className="py-12" />}
    </div>;
  }

  function selectStep(step: StepId) {
    setActiveStep(step);
    root.current?.querySelector<HTMLButtonElement>(`[data-team-step="${step}"]`)?.focus({ preventScroll: true });
  }
  function stepPanel(step: StepId) {
    const next = STEPS[STEPS.indexOf(step) + 1];
    return {
      value: step,
      visible: isVisible(step),
      inert: step !== activeStep,
      "aria-hidden": step !== activeStep,
      footer: next && (
        <div className="flex justify-end py-4 sm:py-2">
          <button type="button" className="hhwx-button hhwx-control min-h-10 rounded-full border px-3 text-sm font-semibold"
            onClick={() => selectStep(next)}>
            {labelsT("nextStep", { step: stepsT(next) })}
          </button>
        </div>
      ),
    };
  }

  const calculationProgress = pendingCalculation && (
    <div role={pendingCalculation.clock.phase === "searching" ? "timer" : "status"} className={`${calculationStatusClassName} bg-[var(--theme-color-panel-background)] tabular-nums text-[var(--theme-color-text-muted)]`}>
      {pendingCalculation.clock.phase === "searching" ? <>
        {actionsT("calculating", { elapsed: formatDurationLabel(Math.max(0, Math.floor((calculationNow - pendingCalculation.clock.startedAt) / 1000))) })}
        {" / "}{formatDurationLabel(pendingCalculation.limitSeconds)}
      </> : statesT(pendingCalculation.clock.phase === "preparing" ? "preparingData" : "preparingResults")}
    </div>
  );
  const isEditingTemporaryCardPersisted = editingTemporaryCard
    ? cardPreferences.temporaryCards.some((card) => card.instanceId === editingTemporaryCard.instanceId)
    : false;

  return (
    <Tabs.Root ref={root} value={activeStep} onValueChange={value => setActiveStep(value as StepId)}>
      <StepNavigation submitting={submitting} />
      <div data-tab-panels>
        <StepPanel {...stepPanel("event")} className="space-y-3">
          <BandoriEventSwitcher
            headingAs="h2"
            server={3}
            events={allEvents}
            selectedEventId={selectedEventSwitcherId}
            onSelectedEventIdChange={setSelectedEventId}
            recommendedEventId={recommendedEventId !== null ? String(recommendedEventId) : null}
            allowNoEvent
          />
          <BandoriEventBonusPanel
            eventTypeLabel={eventTypesT(selectedEventType)}
            eventBonus={eventBonus}
            loading={eventBonusLoading}
            error={eventBonusError}
            characters={data.characters}
            skills={data.skills}
            cardMetadata={canonicalCardMetadata}
            preferredServer={preferredServer}
            showParameter={shouldShowParameterBonus(selectedEventType)}
            scoreFormulaLabel={`V${eventFormula + 1}`}
          />
        </StepPanel>

        <StepPanel {...stepPanel("live")} className="team-builder-step hhwx-panel border">
          <FieldRow label={labelsT("type")} group className="team-builder-live-type team-builder-content-inset">
            <Segment value={liveType} options={availableLiveTypes} onChange={updateLiveType} labels={liveTypeLabels} />
          </FieldRow>
          {showCoopLiveSettings ? (
            <MultiLiveSettingsPanel
              server={formulaServer}
              averagePower={averagePowerText}
              averagePowerError={averagePowerError}
              onAveragePowerChange={updateOtherPlayersAveragePower}
              encoreSkillSource={encoreSkillSource}
              onEncoreSkillSourceChange={updateEncoreSkillSource}
              otherPlayers={otherPlayers}
              onOtherPlayersChange={updateOtherPlayers}
              skills={data.skills}
            />
          ) : null}
        </StepPanel>

        <StepPanel {...stepPanel("song")} className="team-builder-step team-builder-song-step hhwx-panel border">
        <TeamBuilderSongPicker
          music={data.songs}
          preferredServer={preferredServer}
          allowedSongs={shouldLimitSongsToEventSongs ? eventSongOptions : undefined}
          filter={songFilter}
          onFilterChange={(patch) => setSongFilter(current => ({ ...current, ...patch }))}
          onClearFilter={() => setSongFilter(parseBandoriSongsPageFilter(new URLSearchParams()))}
          expanded={songFiltersExpanded}
          onExpandedChange={setSongFiltersExpanded}
          selectedSongId={isMedleyEvent ? medleySongIds[activeMedleySongSlot] : songId}
          onSelect={isMedleyEvent ? (id) => updateMedleySongId(activeMedleySongSlot, id) : updateSongId}
          summary={
            <div className="rounded-2xl border border-[var(--theme-color-semantic-info-border)] bg-[var(--theme-color-panel-background)] team-builder-inset">
              {isMedleyEvent ? (
                <div className="grid gap-1">
                  {medleySongIds.map((slotSongId, index) => {
                    const slotSong = data.songs[slotSongId] ?? null;
                    const slotTitle = slotSong ? pickLocalizedName(slotSong.musicTitle, preferredServer) : "";
                    const active = activeMedleySongSlot === index;
                    return (
                      <button
                        type="button"
                        key={index}
                        onClick={() => setActiveMedleySongSlot(index)}
                        aria-pressed={active}
                        className="hhwx-button hhwx-control team-builder-track"
                      >
                        <span className="text-xs text-[var(--theme-color-text-muted)]">{labelsT("firstSong", { index: index + 1 })}</span>
                        <SongDifficultyLevelBadge difficulty={medleyDifficulties[index]} song={slotSong} />
                        <span className="min-w-0 break-words font-semibold">{slotTitle || (slotSongId ? `#${slotSongId}` : labelsT("unselectedSong"))}</span>
                        {slotTitle && <span className="text-xs tabular-nums text-[var(--theme-color-text-muted)]">#{slotSongId}</span>}
                      </button>
                    );
                  })}
                </div>
              ) : (
                <>
                  <Heading as="h2" visualRole="subsection">{selectedSong ? pickLocalizedName(selectedSong.musicTitle, preferredServer, `#${songId}`) : labelsT("unselectedSong")}</Heading>
                  {selectedSong && pickLocalizedName(selectedSong.bandName, preferredServer) ? (
                    <div className="mt-1 text-sm text-[var(--theme-color-text-muted)]">{pickLocalizedName(selectedSong.bandName, preferredServer)}</div>
                  ) : null}
                </>
              )}
              {songChartControls}
              {songChartNotice}
            </div>
          }
        >
          {isMedleyEvent ? medleyEventSongOptions.length > 0 && (
            <EventSongOptions>
              <MedleyEventSongQuickPicker options={medleyEventSongOptions} selectedSource={medleySongSource} onSelect={useEventMedleySongs} />
            </EventSongOptions>
          ) : eventSongOptions.length > 0 && (
            <EventSongOptions>
              <EventSongQuickPicker songs={eventSongOptions} selectedSongId={songId} onSelect={updateSongId} />
            </EventSongOptions>
          )}
        </TeamBuilderSongPicker>
        </StepPanel>

        <StepPanel {...stepPanel("profile")} className="team-builder-step hhwx-panel border">
          {allProfiles.length === 0 && (
            <div className="team-builder-content-inset flex flex-wrap items-center gap-3 py-3 text-sm">
              <span>{gameProfilesT("list.empty")}</span>
              <Link href="/bandori/game-profiles" className="hhwx-control inline-flex min-h-11 items-center rounded-lg border px-3 font-semibold">{gameProfilesT("title")}</Link>
            </div>
          )}
          <div className="team-builder-profiles">
            {allProfiles.map((profile) => {
              const selected = profileChoice?.source === profile.type && profileChoice.id === profile.id;
              return (
                <button
                  type="button"
                  key={`${profile.type}:${profile.id}`}
                  onClick={() => updateProfileChoice({ source: profile.type, id: profile.id })}
                  aria-pressed={selected}
                  className="hhwx-button hhwx-control team-builder-inset grid min-h-11 min-w-0 grid-cols-[auto_minmax(0,1fr)] content-center items-center gap-x-2 gap-y-1 rounded-2xl border text-left"
                >
                  <BandoriServerIcon server={profile.server} className="size-5" />
                  <span className="min-w-0 wrap-break-word font-bold text-[var(--theme-color-text-default)]">{profile.name}</span>
                  <span className="col-start-2 grid grid-cols-[4rem_minmax(0,1fr)] gap-x-3 text-xs text-[var(--theme-color-text-muted)]">
                    <span>{labelsT("cardCount", { count: profile.cardCount })}</span>
                    <span className="flex flex-wrap gap-x-3 gap-y-1">
                      <span>{labelsT("lastSynced", { date: formatProfileSyncDate(profile.syncedAt ?? profile.updatedAt, locale, statesT("none")) })}</span>
                      {profile.type === "local" && <span>{labelsT("local")}</span>}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
          {profileChoice ? (
            <TeamBuilderCardPreferencesPanel
              isSettled={settledTab === "profile"}
              collection={profileCardCollection}
              profileCards={selectedProfileCards}
              preferences={cardPreferences}
              cardMetadata={profileCardMetadata}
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
        </StepPanel>

        <StepPanel {...stepPanel("calculate")} className="team-builder-step hhwx-panel border">
          <div className="team-builder-setup">
            <dl className="team-builder-summary grid gap-2 rounded-2xl border border-[var(--theme-color-border-subtle)] team-builder-inset sm:grid-cols-3 sm:gap-4">
              <div className="team-builder-summary-row">
                <DetailFieldLabel>{labelsT("event")}</DetailFieldLabel>
                <dd className="font-bold text-[var(--theme-color-text-default)]">{eventTitle}</dd>
              </div>
              <div className="team-builder-summary-row">
                <DetailFieldLabel>{labelsT("song")}</DetailFieldLabel>
                {isMedleyEvent ? (
                  <dd className="space-y-1">
                    {calculationMedleySongIds.map((slotSongId, index) => (
                      <div key={index} className="flex min-w-0 items-center gap-2 text-sm leading-6">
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
                        />
                      </div>
                    ))}
                  </dd>
                ) : (
                  <dd className="flex min-w-0 items-center gap-2">
                    <div className="min-w-0 truncate font-bold text-[var(--theme-color-text-default)]">{selectedSong ? pickLocalizedName(selectedSong.musicTitle, preferredServer, `#${songId}`) : labelsT("unselected")}</div>
                    {selectedSong ? (
                      <SongDifficultyLevelBadge difficulty={difficulty} song={selectedSong} />
                    ) : null}
                  </dd>
                )}
              </div>
              <div className="team-builder-summary-row">
                <DetailFieldLabel>{labelsT("profile")}</DetailFieldLabel>
                <dd className="flex min-w-0 items-center gap-2 font-bold text-[var(--theme-color-text-default)]">
                  {selectedProfile ? (
                    <BandoriServerIcon
                      server={selectedProfile.server}
                      className="size-5 shrink-0"
                    />
                  ) : null}
                  <span className="min-w-0 wrap-break-word">{selectedProfileLabel}</span>
                </dd>
              </div>
            </dl>
            <fieldset disabled={submitting} data-single-column={fullMedley || undefined} className="team-builder-parameters team-builder-inset rounded-2xl border border-[var(--theme-color-border-subtle)]">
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
                  {rankedControlRoom && selectedEventType === "versus" ? (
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
                  <div className="team-builder-pt-pair">
                    <FieldRow label={controlT("currentPt")}>
                      <BandoriNumericInput aria-label={controlT("currentPt")} value={currentPtText} onChange={setCurrentPtText}
                        placeholder={termsT("enterValue")} required error={currentPtText && currentPt === null ? errorsT("invalidIntegerFields", { fields: controlT("currentPt") }) : undefined} />
                    </FieldRow>
                    <FieldRow label={controlT("targetPt")}>
                      <BandoriNumericInput aria-label={controlT("targetPt")} value={targetPtText} onChange={setTargetPtText}
                        placeholder={termsT("enterValue")} required error={targetPtText && targetPt === null ? errorsT("invalidIntegerFields", { fields: controlT("targetPt") }) : undefined} />
                    </FieldRow>
                  </div>
                  {canAutoLive ? (
                    <FieldRow label={controlT("autoAllowance")}>
                      <BandoriNumericInput aria-label={controlT("autoAllowance")} value={autoRemainingText}
                        onChange={updateAutoAllowance} placeholder={String(DEFAULT_AUTO_LIVES)}
                        error={autoRemaining === null ? controlT("invalidAutoAllowance", { max: MAX_AUTO_LIVES }) : undefined} />
                    </FieldRow>
                  ) : null}
                  <div className="team-builder-boost-options grid w-fit max-w-full">
                    <SwitchSetting compact label={controlT("allowApproachBoost")} checked={allowApproachBoost}
                      onCheckedChange={value => { setAllowApproachBoost(value); writeLivePreferences({ allowApproachBoost: value }); }} />
                    {canAutoLive && <SwitchSetting compact label={controlT("allowAutoFinishBoost")} checked={allowAutoFinishBoost} disabled={autoRemaining === 0}
                      onCheckedChange={value => { setAllowAutoFinishBoost(value); writeLivePreferences({ allowAutoFinishBoost: value }); }} />}
                  </div>
                  {medleyFirstSong || (rankedControlRoom && selectedEventType === "festival") || selectedEventType === "live_try" ? (
                    <dl role="group" aria-label={controlT("settlement")} className="team-builder-settlement grid content-center">
                      <DetailRow label={controlT("settlement")} divided={false} className="team-builder-field [&>dd]:items-start [&>dd]:text-start">
                        {controlT(medleyFirstSong ? "firstSongSettlement" : selectedEventType === "festival" ? "festivalSettlement" : "liveGoalReward")}
                      </DetailRow>
                    </dl>
                  ) : null}
                </>
              ) : (
                <>
                  <FieldRow label={labelsT("target")} group>
                    <Segment value={target} options={targetOptions} onChange={setTarget} labels={targetLabels} />
                  </FieldRow>
                  <FieldRow label={labelsT("resultLimit")} group>
                    {isMedleyEvent ? (
                      <Segment value="1" options={["1"]} onChange={() => undefined} />
                    ) : (
                      <Segment value={resultLimit} options={["10", "20", "50"]} onChange={setResultLimit} />
                    )}
                  </FieldRow>
                  <FieldRow label={labelsT("timeLimit")}>
                    <BandoriNumericInput aria-label={labelsT("timeLimit")} value={maxSearchDurationSeconds}
                      onChange={setMaxSearchDurationSeconds} placeholder={defaultSearchDuration}
                      unit={termsT("seconds")} unitClassName="text-sm font-semibold text-[var(--theme-color-text-muted)]"
                      error={searchDurationSeconds === null ? errorsT("invalidTimeLimit", { min: MIN_SEARCH_DURATION_SECONDS, max: MAX_SEARCH_DURATION_SECONDS }) : undefined} />
                  </FieldRow>
                </>
              )}
              {usesTeamThresholds ? (
                <>
                  <FieldRow label={labelsT("minLeaderScoreUp")}>
                    <BandoriNumericInput value={minLeaderScoreUpPercent} onChange={updateMinLeaderScoreUpPercent}
                      error={minLeaderThreshold === null ? errorsT("invalidIntegerFields", { fields: labelsT("minLeaderScoreUp") }) : undefined}
                      placeholder={labelsT("unlimited")} aria-label={labelsT("minLeaderScoreUp")}
                      unit="%" unitClassName="text-sm font-semibold text-[var(--theme-color-text-muted)]" />
                  </FieldRow>
                  <FieldRow label={labelsT("minTotalPower")}>
                    <BandoriNumericInput value={minTotalPower} onChange={updateMinTotalPower}
                      error={minPowerThreshold === null ? errorsT("invalidIntegerFields", { fields: labelsT("minTotalPower") }) : undefined}
                      placeholder={labelsT("unlimited")}
                      aria-label={labelsT("minTotalPower")}
                    />
                  </FieldRow>
                </>
              ) : null}
            </fieldset>
          </div>
          <div className="grid gap-3">
            {!perfectProbability && <button type="button" className="hhwx-title-link justify-self-center text-sm"
              onClick={() => selectStep("song")}>{errorsT("invalidPerfectRate")}</button>}
            {showCoopLiveSettings && averagePowerError && <button type="button" className="hhwx-title-link justify-self-center text-sm"
              onClick={() => selectStep("live")}>{averagePowerError}</button>}
            {isPreloadReady && isControl && calculationNotice && (
              <p role="status" className={`text-center text-balance text-sm font-semibold ${calculationNotice.color}`}>
                {calculationNotice.text}
              </p>
            )}
            {/* Use the checklist's space for progress so Stop stays where Calculate was pressed. */}
            {showChecklist && selectedProfile && selectedProfilePayload && (
              <div className="relative grid min-w-0">
                <div className={`grid min-w-0 ${submitting ? "invisible" : ""}`}>
                  <ScoreControlChecklist
                    key={selectedProfileCacheKey}
                    automatic={selectedProfile.kind === "auto"}
                    syncedAt={selectedProfilePayload.source?.syncedAt}
                    preferences={cardPreferences}
                  />
                </div>
                {submitting && <div className="absolute inset-0 grid place-items-center">{calculationProgress}</div>}
              </div>
            )}
            <button
              type="button"
              onClick={submitting ? () => stopSearch("cancelled") : handleCalculate}
              disabled={!submitting && !canCalculate}
              className={`inline-grid min-h-9 place-items-center justify-self-center rounded-full border px-5 text-sm font-bold ${submitting
                ? "hhwx-button hhwx-control"
                : "hhwx-action-accent border-transparent"}`}
            >
              <span className={`col-start-1 row-start-1 flex items-center gap-2 ${submitting ? "invisible" : ""}`}>
                {!submitting && isPreloadLoading ? <LoadingSpinner className="text-current" /> : <Calculator aria-hidden="true" className="size-4" />}
                {!submitting && isPreloadLoading ? actionsT("preparing") : actionsT("calculate")}
              </span>
              <span className={`col-start-1 row-start-1 flex items-center gap-2 ${submitting ? "" : "invisible"}`}>
                <Square aria-hidden="true" className="size-4" />
                {actionsT("stop")}
              </span>
            </button>
            {!profileChoice ? (
              <button type="button" className="hhwx-title-link justify-self-center py-2 text-sm" onClick={() => selectStep("profile")}>{errorsT("selectProfile")}</button>
            ) : preloadFailed ? (
              <LoadingError onRetry={retryPreparation} className="py-3" />
            ) : isPreloadLoading ? (
              <LoadingIndicator compact label={statesT("preparingData")} className="justify-center py-3" />
            ) : null}
            {!showChecklist && calculationProgress}
            {showRun && resultError ? <CalculationOutcome tone="danger" elapsed={finishedElapsed}><span>{resultError}</span></CalculationOutcome> : null}
            {showRun && !submitting && stopReason ? (
              <CalculationOutcome tone={stopReason === "incomplete" ? "warning" : "stopped"} elapsed={finishedElapsed}>
                {stopReason === "incomplete" && <span>{controlT("incomplete")}</span>}
              </CalculationOutcome>
            ) : null}
            {submitting && medleyProgress ? (
              <div className={`${calculationStatusClassName} bg-[var(--theme-color-semantic-info-background)] text-[var(--theme-color-semantic-info-foreground)]`}>
                <LoadingSpinner className="mr-1 align-middle" />
                {buildSearchProgressSummary(medleyProgress, proofT)}
              </div>
            ) : result ? (
              <CalculationOutcome tone={result.status === "exact" ? "success" : "warning"} elapsed={finishedElapsed}
                details={resultIsMedley && !resultNotice ? buildMedleyProofSummary(result, proofT) : undefined}>
                {resultNotice}
              </CalculationOutcome>
            ) : null}
            {controlRun ? (
              <CalculationOutcome tone={["found", "alreadyAtTarget"].includes(controlRun.result.status) ? "success" : "warning"} elapsed={finishedElapsed}>
                {controlRun.result.status !== "found" && <>
                  <span>{controlRun.result.reason === "invalid_data" ? errorsT("invalidSearchInput") : controlT(controlRun.result.status)}</span>
                  {controlRun.result.proof?.kind === "belowMinimum" && <div>{controlT("belowMinimum", {
                    gap: controlRun.result.targetPt - controlRun.result.currentPt, min: controlRun.result.proof.minimumPt,
                  })}</div>}
                </>}
              </CalculationOutcome>
            ) : null}
          </div>
          {controlRun?.result.status === "found" ? (
            <ScoreControlRoute result={controlRun.result} perfectRate={controlRun.perfectRate}
              caption={{ mode: controlT("mode"), eventType: eventTypesT(controlRun.eventType), liveType: getLiveLabel(controlRun.liveType, controlRun.eventType, liveLabelMap) }}
              renderCard={(card, slot) => <TeamBuilderCardTile key={getDisplayCardKey(card)}
                size={slot === undefined ? "default" : "compact"}
                card={card} metadata={resultCardMetadata[String(card.cardId)]} characters={data.characters}
                skills={data.skills} displayServer={resultCardServer} badge={slot !== undefined ? String(slot + 1) : undefined}
                leader={slot === 2} showPower={false} />}
            />
          ) : null}
          {medleyProgress ? (
            <div className="space-y-4">
              <Heading as="h2" visualRole="section" className="team-builder-content-inset">{labelsT("results")}</Heading>
              <MedleyProgressCard
                progress={medleyProgress}
                liveBoostCount={resultMedleyLiveBoostCount}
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
              <div className="team-builder-content-inset flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <Heading as="h2" visualRole="section">{labelsT("results")}</Heading>
                {resultProofStatusLabel && <span className="text-sm font-semibold text-[var(--theme-color-text-muted)]">{resultProofStatusLabel}</span>}
              </div>
              {resultIsMedley || resultEventPointMode !== "none" ? (
                <div className="team-builder-content-inset flex flex-wrap items-center gap-x-5 gap-y-2 border-y border-[var(--theme-color-border-subtle)] py-2 text-sm">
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
                {isMedleySearchResponse(result) && (result.maximumScoreCandidate || additionalMedleyCandidates.length > 0) ? (
                  <div className="space-y-3">
                    <div className="team-builder-content-inset">
                      <Heading as="h3" visualRole="subsection">{labelsT("evaluatedCandidates")}</Heading>
                      <div className="mt-1 text-sm leading-5 text-[var(--theme-color-text-muted)]">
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
              </div>
              <div className="team-builder-content-inset border-t border-[var(--theme-color-border-subtle)] pt-2 text-xs text-[var(--theme-color-text-muted)]">
                <ListFilter className="mr-2 inline h-4 w-4" />
                {isMedleySearchResponse(result)
                  ? `${labelsT("evaluatedCandidates")}: ${formatNumber(result.candidates.length, locale)}`
                  : `${labelsT("candidateCards", { count: result.stats.candidateCardCount })} / ${labelsT("areaItemConfigurationCount", { count: result.stats.areaItemConfigurationCount })}`}
                {!isMedleySearchResponse(result) && result.stats.supportBandEnabled
                  ? ` / ${labelsT("supportStats", { candidateCount: result.stats.supportCandidateCount, evaluationCount: result.stats.supportEvaluationCount })}`
                  : ""}
              </div>
            </div>
          ) : null}
        </StepPanel>
      </div>
      {isCardPickerOpen ? (
        <DynamicBandoriCardPickerDialog
          browse={cardPickerBrowse}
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

    </Tabs.Root>
  );
}

export default function BandoriTeamBuilderPage() {
  const t = useTranslations("bandori.teamBuilder");
  const statesT = useTranslations("bandori.teamBuilder.states");
  const { userId, authReady, profile, loadingProfile, profileError, loadProfile } = useLocalizedAccountProfile();

  const loadingAccount = !authReady || loadingProfile;
  const canUseCalculator = !!userId && !profileError && !!profile?.emailVerified;

  return (
    <BandoriPageShell spaced={false}>
      <main className="team-builder">
        <h1 className="sr-only" id="team-builder-title">{t("title")}</h1>
        {loadingAccount ? (
          <div className="hhwx-panel border"><AccountLoadingState message={statesT("loadingAccount")} /></div>
        ) : canUseCalculator ? (
          <TeamBuilderPanel key={userId} userId={userId} />
        ) : (
          <Tabs.Root value="event">
            <StepNavigation disabled />
            <Tabs.Content value="event" className="hhwx-panel border">
              {!userId ? (
                <AccountSignInState nextPath="/bandori/teambuilder" />
              ) : profileError ? (
                <LoadingError onRetry={() => void loadProfile()} className="py-12" />
              ) : (
                <section className="m-3 border border-[var(--theme-color-semantic-warning-border)] bg-[var(--theme-color-semantic-warning-background)] p-3 sm:m-6 sm:p-4">
                  <h2 className="text-xl font-semibold text-[var(--theme-color-semantic-warning-foreground)]">{t("verifyTitle")}</h2>
                  <p className="mt-2 text-sm leading-6 text-[var(--theme-color-semantic-warning-foreground)]">{t("verifyDescription")}</p>
                  <div className="mt-5">
                    <Link href="/account/email" className="hhwx-accent-button">
                      {t("verifyAction")}
                    </Link>
                  </div>
                </section>
              )}
            </Tabs.Content>
          </Tabs.Root>
        )}
      </main>
    </BandoriPageShell>
  );
}
