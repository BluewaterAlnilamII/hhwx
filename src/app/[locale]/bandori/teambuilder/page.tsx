"use client";
import Heading from "@/components/Heading";
import { DetailFieldLabel, DetailRow } from "@/components/DetailLayout";
import { SelectionButton } from "@/components/FilterControls";
import NoticeDialog from "@/components/NoticeDialog";
import { SwitchSetting } from "@/components/Switch";
import { CompactSongDifficultyBadge, CompactSongDifficultySlots } from "@/components/SongDifficultyStrip";

import { Link } from "@/i18n/navigation";
import dynamic from "next/dynamic";
import { type ReactNode, useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { BandoriChoiceButton, BandoriChoiceGroup, BandoriParameterInput as TextInput, BandoriParameterSelect as SelectInput } from "@/components/bandori/BandoriParameterControls";
import { useLocale, useMessages, useTranslations } from "next-intl";
import {
  CircleAlert,
  Calculator,
  CheckCircle2,
  Clock3,
  FileJson,
  ListFilter,
  Music2,
  Users,
} from "lucide-react";
import LoadingIndicator, { LoadingSpinner } from "@/components/LoadingIndicator";
import * as Tabs from "@radix-ui/react-tabs";
import LoadingError from "@/components/LoadingError";
import BandoriPageShell from "../BandoriPageShell";
import { useEventKeyboardViewport } from "../events/useEventKeyboardViewport";
import { SectionTab, SectionTabIndicator, SectionTabs } from "@/components/SectionTabs";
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
import { groupedIntegerInputProps, parseIntegerMinimum, parseNonNegativeInteger } from "@/lib/grouped-integer-input";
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
import { formatLocalizedDate, formatLocalizedInteger } from "@/lib/localized-format";
import { getEventPointFormula } from "@/lib/bandori/team-builder/core/events";
import { MAX_AUTO_LIVES, scoreControlLiveType, supportsScoreControl, type ScoreControlResult } from "@/lib/bandori/team-builder/score-control";
import { useAutoAllowance } from "./useAutoAllowance";
import type { SkillChordWarning } from "@/lib/bandori/medley-foundation/chart";
import { hasExternalSkillScoreCondition } from "@/lib/bandori/medley-foundation/skills";
import { getBandoriPowerDisplayValue, getBandoriTotalPowerDisplayValue } from "@/lib/bandori/power-display";
import { materializeBandoriCardsMasterForServerWithJpFallback } from "@/lib/bandori/cards/api-client";
import { useBandoriPreferredServer } from "@/store/useBandoriPreferencesStore";
import TeamBuilderCardPreferencesPanel from "./CardPreferencesPanel";
import { TeamResultCard, ResultAreaItems, ResultFact, ResultFormation, ResultHeading, ResultMetrics, SupportBandDetails, formatPointBonus } from "./TeamResultCard";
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
  return eventType === "versus";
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
          <label className="relative inline-grid shrink-0 cursor-pointer overflow-hidden rounded-lg"
            onTouchEnd={event => {
              // Touch targeting can dispatch to a nearby radio even when contact is in the gutter.
              const touch = event.changedTouches[0];
              if (touch && !event.currentTarget.contains(document.elementFromPoint(touch.clientX, touch.clientY))) {
                event.preventDefault();
              }
            }}>
            <input type="radio" name={groupName} value={option} checked={selected} onChange={() => onChange(option)}
              title={label} aria-label={label} className="absolute inset-0 z-10 m-0 size-full cursor-pointer rounded-[inherit] opacity-0" />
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

  useEffect(() => {
    const container = containerRef.current;
    const selectedOption = container?.querySelector<HTMLButtonElement>('[aria-pressed="true"]');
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
    <div ref={containerRef} className="max-h-72 overflow-y-auto rounded-2xl border border-[var(--theme-color-border-subtle)] p-1">
      {options.map((option) => {
        const selected = option.id === selectedSongId;
        return (
          <SelectionButton
            key={option.id}
            title={option.title === `#${option.id}` ? option.title : `${option.title} #${option.id}`}
            isSelected={selected}
            onClick={() => onSelect(option.id)}
            className="flex h-auto w-full justify-between gap-3 rounded-xl px-3 py-1.5 text-left aria-[pressed=false]:not-hover:border-transparent aria-[pressed=false]:not-hover:bg-transparent sm:h-auto sm:px-3"
          >
            <span className="min-w-0 truncate font-semibold">{option.title}</span>
            {option.title !== `#${option.id}` && <span className="shrink-0 text-xs font-semibold text-[var(--theme-color-text-muted)]">#{option.id}</span>}
          </SelectionButton>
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
    <div className="min-w-0">
      <div className="flex flex-wrap gap-2">
        {options.map((option) => {
          const selected = option.id === selectedId;
          return (
            <SelectionButton
              key={option.id}
              title={[option.title, ...(option.badges ?? [])].join(" ")}
              isSelected={selected}
              onClick={() => onSelect(option.id)}
              className="h-auto min-h-8 max-w-full items-baseline gap-2 px-3 py-1.5 text-start sm:h-auto sm:px-3"
            >
              <span className="min-w-0 wrap-anywhere">{option.title}</span>
              {!!option.badges?.length && <span className="shrink-0 text-xs font-normal text-[var(--theme-color-text-muted)]">{option.badges.join(" / ")}</span>}
            </SelectionButton>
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
  options: Array<{ id: MedleySongSource; title: string }>;
  selectedSource: MedleySongSource;
  onSelect: (source: MedleySongSource) => void;
}) {
  return (
    <QuickPickerPanel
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
  onAveragePowerChange,
  encoreSkillSource,
  onEncoreSkillSourceChange,
  otherPlayers,
  onOtherPlayersChange,
  skills,
}: {
  server: BandoriServer;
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
    <div className="team-builder-live-settings team-builder-inset rounded-2xl border border-[var(--theme-color-border-subtle)]">
      <FieldRow label={labelsT("averagePower")}>
        <TextInput
          aria-label={labelsT("averagePower")}
          value={averagePower}
          onChange={(event) => onAveragePowerChange(event.target.value)}
          inputMode="numeric"
        />
      </FieldRow>

      <FieldRow label={labelsT("skill6")}>
        <SelectInput className="w-full" aria-label={labelsT("skill6")} value={encoreSkillSource} onChange={(event) => onEncoreSkillSourceChange(event.target.value as EncoreSkillSource)}>
          {ENCORE_SKILL_SOURCE_OPTIONS.map((option) => (
            <option key={option} value={option}>{encoreT(option)}</option>
          ))}
        </SelectInput>
      </FieldRow>

      {otherPlayers.map((player, index) => (
        <div key={index} className="team-builder-player sm:px-3">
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
          <div className="col-span-full max-sm:justify-self-end sm:col-span-1">
            <Segment
              value={player.skillLevel}
              options={OTHER_PLAYER_SKILL_LEVEL_OPTIONS}
              onChange={(value) => updatePlayer(index, { skillLevel: value })}
            />
          </div>
          {hasExternalSkillScoreCondition(Number(player.skillId), Number(player.skillLevel), skills[player.skillId], server) && (
            <SwitchSetting
              compact
              className="col-span-full w-fit max-sm:justify-self-end sm:col-start-2"
              label={labelsT("externalSkillCondition")}
              checked={player.conditionSatisfied === true}
              onCheckedChange={conditionSatisfied => updatePlayer(index, { conditionSatisfied })}
            />
          )}
        </div>
      ))}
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
    <span className={result.orderModel ? "text-[13px] text-[var(--theme-color-text-muted)]" : undefined}>{labelsT("orderProbabilityFraction", { count, total: result.maxScoreOrderTotal })}</span>
  </span>;
  const peakExpectation = <span className="whitespace-nowrap text-xs">{labelsT("peakExpectation", { score: formatNumber(result.peakAverageScore ?? 0, locale) })}</span>;
  const skillOrderDisplay = buildSkillOrderDisplay(result.skillOrderCardIds, displayedCards, actorT, result.skillOrderActors, result.skillOrderCardInstanceKeys);
  const targetLabel = isScoreLinkedEventPointTarget(result.eventType, result.liveType) && result.target === "eventPoint"
    ? targetsT("scoreAndEventPoint")
    : targetsT(result.target);

  return (
    <TeamResultCard kind="score" indexLabel={`#${result.rank}`} title={formatNumber(displayedTargetValue, locale)}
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
        {result.orderModel === "weighted_self" ? <BandoriHelpPopover label={labelsT("formationHelpLabel")} preferredPlacement="above">
          {labelsT("formationHelp")}
        </BandoriHelpPopover> : null}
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

      <dl className="team-builder-facts">
        {result.playerFormation ? <ResultFact label={
          <span className="inline-flex items-center gap-1">
            {labelsT("playerFormation")}
            <BandoriHelpPopover label={labelsT("formationHelpLabel")} preferredPlacement="above">
              {labelsT("formationHelp")}
            </BandoriHelpPopover>
          </span>
        }>
          {result.playerFormation.map(player => player === 1 ? labelsT("selfPlayer") : labelsT("otherPlayer", { index: player })).join(" / ")}
        </ResultFact> : null}
        <ResultFact label={labelsT("scoreRange")}>
          <span>
            {labelsT.rich("scoreRangeValues", {
              minimum: formatNumber(result.minScore, locale),
              maximum: formatNumber(result.maxScore, locale),
              value: (chunks) => <span className="inline-block whitespace-nowrap">{chunks}</span>,
            })}
          </span>
        </ResultFact>
        {result.liveType !== "multi" ? <>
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
        </> : null}
      </dl>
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
    <article className="@container team-builder-inset rounded-2xl border border-[var(--theme-color-semantic-info-border)] bg-[var(--theme-color-semantic-info-background)]">
      <Heading as="h3" visualRole="subsection">
        {formatNumber(progress.bestSoFar.totalAverageScore, locale)}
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
                label: labelsT(progress.kind === "single" ? "expectedScore" : "averageScore"),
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
  const eventTypesT = useTranslations("bandori.teamBuilder.eventTypes");
  const liveLabelsT = useTranslations("bandori.teamBuilder.liveLabels");
  const actorT = useTranslations("bandori.teamBuilder.actors");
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
      <ResultHeading kind="score" indexLabel={rankLabel ?? `#${result.rank}`} title={formatNumber(result.score, locale)}
        caption={{ mode: labelsT("scoreAndEventPoint"), eventType: eventTypesT("medley"), liveType: liveLabelsT("medley") }} />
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
          const displayedCards = orderResultCardsWithLeaderCenter(songResult.cards, songResult.leaderCardId, songResult.leaderCardInstanceKey);
          const songNumber = labelsT("firstSong", { index: songResult.songIndex + 1 });
          const songTitle = pickLocalizedName(songs[songResult.songIndex]?.musicTitle, preferredServer);
          const skillOrderDisplay = buildSkillOrderDisplay(songResult.skillOrderCardIds, displayedCards, actorT, songResult.skillOrderActors, songResult.skillOrderCardInstanceKeys);
          return (
            <section key={songResult.songIndex} className="team-builder-medley-song">
              <h4 className="text-sm font-semibold">
                {songNumber}{songTitle && ` / ${songTitle}`}
              </h4>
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
                    leader={getDisplayCardKey(card) === (songResult.leaderCardInstanceKey ?? `profile:${songResult.leaderCardId}`)}
                  />
                ))}
              </div>
              <div className="min-w-0">
                <ResultMetrics metrics={[
                  { label: labelsT("averageScore"), value: formatNumber(songResult.averageScore, locale) },
                  { label: labelsT("totalPower"), value: formatNumber(getBandoriPowerDisplayValue(songResult.totalPower), locale) },
                ]} />
                <dl className="team-builder-facts">
                  <ResultFact label={labelsT("scoreRange")}>
                    {formatNumber(songResult.minScore, locale)} / {formatNumber(songResult.averageScore, locale)} / {formatNumber(songResult.maxScore, locale)}
                  </ResultFact>
                  <ResultFact label={labelsT("bestSkillOrder")}>{skillOrderDisplay}</ResultFact>
                  <ResultFact label={labelsT("bestOrderProbability")}>{songResult.maxScoreOrderCount}/{songResult.maxScoreOrderTotal}</ResultFact>
                </dl>
                <p className="mt-2 text-sm leading-6 text-[var(--theme-color-text-muted)]">{labelsT("startCombo", { combo: songResult.startCombo })}</p>
              </div>
            </section>
          );
        })}
      </div>
      <div className="team-builder-medley-total">
        <ResultMetrics metrics={[
          { label: labelsT("averageScore"), value: formatNumber(result.averageScore, locale) },
          { label: labelsT("eventPoint"), value: formatNumber(eventPoint, locale) },
          { label: labelsT("totalPower"), value: formatNumber(totalPower, locale) },
          { label: labelsT("scoreRange"), value: `${formatNumber(result.minScore, locale)} / ${formatNumber(result.averageScore, locale)} / ${formatNumber(result.maxScore, locale)}` },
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

type TeamBuilderPanelProps = {
  userId: string;
  activeStep: StepId;
  setActiveStep: (step: StepId) => void;
  selectStep: (step: StepId) => void;
};

function TeamBuilderPanel({ userId, activeStep, setActiveStep, selectStep }: TeamBuilderPanelProps) {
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
  const [lastControlRun, setControlRun] = useState<{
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
  const [lastChartKey, setLastChartKey] = useState<string | null>(null);
  const [lastResult, setResult] = useState<TeamBuilderSearchResponse | null>(null);
  const [lastProgress, setMedleyProgress] = useState<BandoriMedleyFrontendProgressDto | null>(null);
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
  });
  const [chartRetry, setChartRetry] = useState(0);
  const [profileRetry, setProfileRetry] = useState(0);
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
  const chartSelection = isMedleyEvent
    ? calculationMedleySongIds.map((id, index) => [id, medleyDifficulties[index]])
    : [[songId, difficulty]];
  const chartKey = JSON.stringify(chartSelection);
  const chartLoadFailed = preloadState.master === "error" || preloadState.chart === "error";
  const profileLoadFailed = preloadState.profile === "error";
  const preloadFailed = chartLoadFailed || profileLoadFailed;
  const showRun = lastChartKey === chartKey && !preloadFailed;
  const result = showRun ? lastResult : null;
  const controlRun = showRun ? lastControlRun : null;
  const medleyProgress = showRun ? lastProgress : null;
  const inspectedSlot = activeStep === "song" ? activeMedleySongSlot : 0;
  const showChartCheck = activeStep === "song" || (activeStep === "calculate" && isControl);
  const inspectedSongId = showChartCheck ? (isMedleyEvent ? medleySongIds[inspectedSlot] : songId) : "";
  const inspectedDifficulty = isMedleyEvent ? medleyDifficulties[inspectedSlot] : difficulty;
  const chartWarning = checkedChart?.songId === inspectedSongId && checkedChart.difficulty === inspectedDifficulty
    ? checkedChart.warning : undefined;
  const autoOnlyChart = chartWarning === "manual" && !rankedControlRoom;
  const renderChartWarning = (key: "skillChordAutoOnly" | "skillChordUnsuitable") =>
    controlT.rich(key, { phrase: content => <span className="inline-block max-w-full align-top">{content}</span> });
  const chartWarningText = chartWarning && renderChartWarning(autoOnlyChart ? "skillChordAutoOnly" : "skillChordUnsuitable");
  const chartWarningColor = autoOnlyChart ? "text-[var(--theme-color-semantic-warning-foreground)]"
    : "text-[var(--theme-color-semantic-danger-foreground)]";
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
        <div className="flex items-center gap-2">
          <TextInput className="max-w-24" aria-label={labelsT("perfectRate")} value={perfectRate}
            onChange={event => updatePerfectRate(event.target.value)} inputMode="decimal" />
          <span className="shrink-0 text-sm font-semibold text-[var(--theme-color-text-muted)]">%</span>
        </div>
      </div>
    </div>
  );
  const songChartNotice = (
    <div className="mt-3 grid text-balance text-sm font-semibold">
      {/* Reserve the longest localized notice at the available width, including wrapped lines. */}
      <span aria-hidden="true" className="invisible col-start-1 row-start-1 select-none">{renderChartWarning("skillChordAutoOnly")}</span>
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
  }, [chartRetry, difficulty, isMedleyEvent, medleyDifficulties, calculationMedleySongIds, postPreparationMessage, songId, workerMessages]);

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
  }, [chartRetry, inspectedSongId, inspectedDifficulty, postPreparationMessage, workerMessages]);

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
  function retryPreparation() {
    if (chartLoadFailed) setChartRetry(attempt => attempt + 1);
    if (profileLoadFailed) setProfileRetry(attempt => attempt + 1);
  }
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
    setLastChartKey(chartKey);
    setResult(null);
    setControlRun(null);
    setControlStopNotice(null);
    setMedleyProgress(null);
    setResultError("");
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
    setResultCardServer(selectedProfileCardServer);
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

  if (loading || error) {
    return <Tabs.Content value={activeStep} className="hhwx-panel border">
      {loading ? <AccountLoadingState message={teamT("loadingPage")} /> : <LoadingError onRetry={retryLoadData} className="py-12" />}
    </Tabs.Content>;
  }

  const isEditingTemporaryCardPersisted = editingTemporaryCard
    ? cardPreferences.temporaryCards.some((card) => card.instanceId === editingTemporaryCard.instanceId)
    : false;

  return (
    <>
      <Tabs.Content value="event" className="space-y-3 focus-visible:-outline-offset-2">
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
      </Tabs.Content>

      <Tabs.Content value="live" className="team-builder-step hhwx-panel border">
          <FieldRow label={labelsT("type")} group className="team-builder-content-inset">
            {isMedleyEvent ? (
              <span className="font-semibold">{liveLabelsT("medley")}</span>
            ) : (
              <Segment value={liveType} options={availableLiveTypes} onChange={updateLiveType} labels={liveTypeLabels} />
            )}
          </FieldRow>
          {showCoopLiveSettings ? (
            <MultiLiveSettingsPanel
              server={formulaServer}
              averagePower={otherPlayersAveragePower}
              onAveragePowerChange={updateOtherPlayersAveragePower}
              encoreSkillSource={encoreSkillSource}
              onEncoreSkillSourceChange={updateEncoreSkillSource}
              otherPlayers={otherPlayers}
              onOtherPlayersChange={updateOtherPlayers}
              skills={data.skills}
            />
          ) : null}
      </Tabs.Content>

      <Tabs.Content value="song" className="team-builder-step team-builder-song-step hhwx-panel border">
          {isMedleyEvent ? (
            <>
              <div className="rounded-2xl border border-[var(--theme-color-semantic-info-border)] bg-[var(--theme-color-panel-background)] team-builder-inset">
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
                        className="hhwx-control team-builder-track"
                      >
                        <span className="text-xs text-[var(--theme-color-text-muted)]">{labelsT("firstSong", { index: index + 1 })}</span>
                        <SongDifficultyLevelBadge difficulty={medleyDifficulties[index]} song={slotSong} />
                        <span className="min-w-0 break-words font-semibold">{slotTitle || (slotSongId ? `#${slotSongId}` : labelsT("unselectedSong"))}</span>
                        {slotTitle && <span className="text-xs tabular-nums text-[var(--theme-color-text-muted)]">#{slotSongId}</span>}
                      </button>
                    );
                  })}
                </div>
                {songChartControls}
                {songChartNotice}
              </div>
              <div className="team-builder-song-picker team-builder-content-inset">
                <FieldRow label={labelsT("songSearchFor", { index: activeMedleySongSlot + 1 })}>
                  <TextInput aria-label={labelsT("songSearchFor", { index: activeMedleySongSlot + 1 })} value={songSearch} onChange={(event) => setSongSearch(event.target.value)} placeholder={labelsT("songSearchPlaceholder")} />
                </FieldRow>
                {medleyEventSongOptions.length > 0 ? (
                  <FieldRow label={labelsT("eventSongs")} group className="team-builder-event-songs">
                    <MedleyEventSongQuickPicker
                      options={medleyEventSongOptions}
                      selectedSource={medleySongSource}
                      onSelect={useEventMedleySongs}
                    />
                  </FieldRow>
                ) : null}
                <div className="grid gap-2 text-sm sm:grid-cols-[9rem_1fr] sm:items-start">
                  <DetailFieldLabel as="span">{labelsT("song")}</DetailFieldLabel>
                  <SongOptionList
                    options={songOptions}
                    selectedSongId={medleySongIds[activeMedleySongSlot]}
                    onSelect={(nextSongId) => updateMedleySongId(activeMedleySongSlot, nextSongId)}
                  />
                </div>
              </div>
            </>
          ) : (
            <>
              <div className="rounded-2xl border border-[var(--theme-color-semantic-info-border)] bg-[var(--theme-color-panel-background)] team-builder-inset">
                <Heading as="h2" visualRole="subsection">{selectedSong ? pickLocalizedName(selectedSong.musicTitle, preferredServer, `#${songId}`) : labelsT("unselectedSong")}</Heading>
                {selectedSong && pickLocalizedName(selectedSong.bandName, preferredServer) ? (
                  <div className="mt-1 text-sm text-[var(--theme-color-text-muted)]">{pickLocalizedName(selectedSong.bandName, preferredServer)}</div>
                ) : null}
                {songChartControls}
                {songChartNotice}
              </div>
              <div className="team-builder-song-picker team-builder-content-inset">
                <FieldRow label={labelsT("songSearch")}>
                  <TextInput aria-label={labelsT("songSearch")} value={songSearch} onChange={(event) => setSongSearch(event.target.value)} placeholder={labelsT("songSearchPlaceholder")} />
                </FieldRow>
                {eventSongOptions.length > 0 ? (
                  <FieldRow label={labelsT("eventSongs")} group className="team-builder-event-songs">
                    <EventSongQuickPicker songs={eventSongOptions} selectedSongId={songId} onSelect={updateSongId} />
                  </FieldRow>
                ) : null}
                <div className="grid gap-2 text-sm sm:grid-cols-[9rem_1fr] sm:items-start">
                  <DetailFieldLabel as="span">{labelsT("song")}</DetailFieldLabel>
                  <SongOptionList options={songOptions} selectedSongId={songId} onSelect={updateSongId} />
                </div>
              </div>
            </>
          )}
      </Tabs.Content>

      <Tabs.Content value="profile" className="team-builder-step hhwx-panel border">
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
                  className="hhwx-control team-builder-inset grid min-h-11 min-w-0 grid-cols-[auto_minmax(0,1fr)] content-center items-center gap-x-2 gap-y-1 rounded-2xl border text-left"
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
      </Tabs.Content>

      <Tabs.Content value="calculate" className="team-builder-step hhwx-panel border">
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
                  <div className="team-builder-pt-pair">
                    <FieldRow label={controlT("currentPt")}>
                      <IntegerInput aria-label={controlT("currentPt")} value={currentPtText} onChange={setCurrentPtText} invalid={currentPt === null} required />
                    </FieldRow>
                    <FieldRow label={controlT("targetPt")}>
                      <IntegerInput aria-label={controlT("targetPt")} value={targetPtText ?? ""} onChange={setTargetPtText} invalid={invalidTargetPt} required />
                    </FieldRow>
                  </div>
                  {canAutoLive ? (
                    <FieldRow label={controlT("autoAllowance")}>
                      <IntegerInput aria-label={controlT("autoAllowance")} value={autoRemainingText}
                        onChange={updateAutoAllowance}
                        invalid={autoRemaining === null} errorId={exceedsAutoLimit ? AUTO_LIMIT_ERROR_ID : INTEGER_ERROR_ID} required />
                    </FieldRow>
                  ) : null}
                  <div className="team-builder-boost-options grid w-fit max-w-full">
                    <SwitchSetting compact label={controlT("allowApproachBoost")} checked={allowApproachBoost}
                      onCheckedChange={value => { setAllowApproachBoost(value); writeLivePreferences({ allowApproachBoost: value }); }} />
                    {canAutoLive && <SwitchSetting compact label={controlT("allowAutoFinishBoost")} checked={allowAutoFinishBoost} disabled={autoRemaining === 0}
                      onCheckedChange={value => { setAllowAutoFinishBoost(value); writeLivePreferences({ allowAutoFinishBoost: value }); }} />}
                  </div>
                  {medleyFirstSong || selectedEventType === "festival" || selectedEventType === "live_try" ? (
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
                    <div className="flex items-center gap-2">
                      <TextInput
                        type="number"
                        aria-label={labelsT("timeLimit")}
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
          </div>
          <div className="grid gap-3">
            {(invalidIntegerFields.length > 0 || exceedsAutoLimit) && (
              <div role="alert" className="team-builder-content-inset text-sm text-[var(--theme-color-semantic-danger-foreground)]">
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
                className="hhwx-action-accent inline-flex min-h-9 items-center gap-2 rounded-full px-5 text-sm font-bold"
              >
                {submitting || isPreloadLoading ? <LoadingSpinner className="text-current" /> : <Calculator className="h-4 w-4" />}
                {isPreloadLoading ? actionsT("preparing") : isControl ? controlT("calculate") : actionsT("calculate")}
              </button>
              {pendingCalculation === "scoreControl" ? (
                <button type="button" className="hhwx-control rounded-full border px-4 py-2 text-sm font-semibold" onClick={() => stopControlSearch("cancelled")}>
                  {controlT("cancel")}
                </button>
              ) : null}
            </div>
            {!profileChoice ? (
              <button type="button" className="hhwx-title-link justify-self-center py-2 text-sm" onClick={() => selectStep("profile")}>{errorsT("selectProfile")}</button>
            ) : preloadFailed ? (
              <LoadingError onRetry={retryPreparation} className="py-3" />
            ) : isPreloadLoading ? (
              <LoadingIndicator compact label={statesT("preparingData")} className="justify-center py-3" />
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
            {showRun && resultError ? <div className="whitespace-pre-line rounded-xl bg-[var(--theme-color-semantic-danger-background)] p-3 text-center text-sm font-semibold text-[var(--theme-color-semantic-danger-foreground)]">{resultError}</div> : null}
            {showRun && controlStopNotice ? <div role="status" className="rounded-xl bg-[var(--theme-color-panel-background)] p-3 text-center text-sm font-semibold text-[var(--theme-color-text-muted)]">{controlT(controlStopNotice)}</div> : null}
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
      </Tabs.Content>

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

      {STEPS.map((step, index) => activeStep === step && STEPS[index + 1] && (
        <div key={step} className="flex justify-end py-4 sm:py-2">
          <button type="button" className="hhwx-control min-h-10 rounded-full border px-3 text-sm font-semibold"
            onClick={() => selectStep(STEPS[index + 1])}>
            {labelsT("nextStep", { step: stepsT(STEPS[index + 1]) })}
          </button>
        </div>
      ))}
    </>
  );
}

export default function BandoriTeamBuilderPage() {
  const t = useTranslations("bandori.teamBuilder");
  const stepsT = useTranslations("bandori.teamBuilder.steps");
  const statesT = useTranslations("bandori.teamBuilder.states");
  const { userId, authReady, profile, loadingProfile, profileError, loadProfile } = useLocalizedAccountProfile();

  const [activeStep, setActiveStep] = useState<StepId>("event");
  const tabsRef = useRef<HTMLDivElement>(null);
  function selectStep(step: StepId) {
    setActiveStep(step);
    tabsRef.current?.querySelector<HTMLButtonElement>(`[data-team-step="${step}"]`)?.focus();
  }
  const canUseCalculator = authReady && !loadingProfile && !!userId && !profileError && !!profile?.emailVerified;

  return (
    <BandoriPageShell spaced={false}>
      <main className="team-builder">
        <Tabs.Root value={activeStep} onValueChange={(value) => setActiveStep(value as StepId)}>
          <header className="hhwx-panel border border-b-0">
            <h1 className="sr-only" id="team-builder-title">{t("title")}</h1>
            <Tabs.List asChild ref={tabsRef} aria-labelledby="team-builder-title">
              <SectionTabs className="border-b-0 max-sm:justify-between max-sm:px-4">
                {STEPS.map((id, index) => (
                  <Tabs.Trigger key={id} asChild value={id} disabled={!canUseCalculator} data-team-step={id}>
                    <SectionTab label={stepsT(id)} icon={STEP_ICONS[id]}>
                      {index === 0 && <SectionTabIndicator selection={activeStep} />}
                    </SectionTab>
                  </Tabs.Trigger>
                ))}
              </SectionTabs>
            </Tabs.List>
          </header>
          {canUseCalculator ? (
            <TeamBuilderPanel key={userId} userId={userId} activeStep={activeStep} setActiveStep={setActiveStep} selectStep={selectStep} />
          ) : (
            <Tabs.Content value={activeStep} className="hhwx-panel border">
              {!authReady || loadingProfile ? (
                <AccountLoadingState message={statesT("loadingAccount")} />
              ) : !userId ? (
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
          )}
        </Tabs.Root>
      </main>
    </BandoriPageShell>
  );
}
