import type { BandoriTeamSearchEventType, BandoriTeamSearchLiveType, BandoriTeamSearchResult } from "./core/types";

export const DEFAULT_AUTO_LIVES = 10;
export const MAX_AUTO_LIVES = 100;

export function supportsScoreControl(type: BandoriTeamSearchEventType): boolean {
  return type === "story" || type === "live_try" || type === "challenge" || type === "mission_live" || type === "versus" || type === "festival" || type === "medley";
}

export function supportsScoreControlLive(type: BandoriTeamSearchEventType, live: BandoriTeamSearchLiveType): boolean {
  return supportsScoreControl(type) && (live === "free" || (live === "versus" && (type === "versus" || type === "festival")));
}

export type ScoreControlSettings = {
  currentPt: number;
  targetPt: number;
  finishOnly: boolean;
  versusPlacement?: 4 | 5;
  allowAutoFinishBoost: boolean;
  autoRemaining: number;
};

export type ScoreControlSegment = {
  phase: "approach" | "finish";
  playMode: "manual" | "auto";
  memberInstanceIds: number[];
  configurationIndex: number;
  totalPower: number;
  pointBonusRate: number;
  modelScore: number;
  minScore: number;
  maxScore: number | null;
  /** AUTO with a power bonus. The original three scores stay in event units. */
  normalScore?: { modelScore: number; window: [number, number] };
  boost: number;
  plays: number;
  ptPerPlay: number;
  endPt: number;
  supportInstanceIds: number[];
  supportPower: number;
};

export type ScoreControlRun = {
  status: "found" | "impossible" | "noEligibleTeam" | "alreadyAtTarget" | "pastTarget" | "incomplete";
  reason: string | null;
  proof?: { kind: "belowMinimum"; minimumPt: number } | { kind: "exhaustive" } | null;
  segments: ScoreControlSegment[];
  plays: number;
  changes: number;
  fireUsed: number;
  autoUsed: number;
};

type DisplayScoreControlSegment = Omit<ScoreControlSegment, "memberInstanceIds" | "configurationIndex" | "supportInstanceIds"> & {
  cards: BandoriTeamSearchResult["cards"];
  areaItems: BandoriTeamSearchResult["areaItemConfiguration"];
  supportCards: BandoriTeamSearchResult["cards"];
};

export type ScoreControlResult = Omit<ScoreControlRun, "segments"> & {
  kind: "scoreControl";
  currentPt: number;
  targetPt: number;
  /** The player's input before this preview, or null in a manual-only room. */
  autoRemaining: number | null;
  segments: DisplayScoreControlSegment[];
};
