// Request and response shapes shared by the client and the server.

import type { HintKind, HintResult } from './hints';
import type { Difficulty } from './scoring';
import type { Puzzle } from './solver';
import type { Placement } from './wishes';

export type PostKind = 'daily' | 'community';

export type PostInfo = {
  postId: string;
  kind: PostKind;
  /** Daily number ("#12"); 0 for community posts. */
  number: number;
  dateKey: string;
  weekday: string;
  /** "Capybara Onsen #12" or "The Sleepy Yuzu Spring". */
  label: string;
  springTitle: string | null;
  /** Username of the player who built the spring, if any. */
  builtBy: string | null;
  difficulty: Difficulty;
};

export type MeInfo = {
  loggedIn: boolean;
  username: string | null;
  streak: number;
  best: number;
  totalSolved: number;
  tutorialDone: boolean;
  subscribed: boolean;
};

export type ResultInfo = {
  timeMs: number;
  moves: number;
  hints: number;
  score: number;
  /** 1-based position among solvers of this post; null when logged out. */
  rank: number | null;
  /** Where a logged-out solve would have placed. */
  wouldRank: number | null;
  solvers: number;
  topPercent: number | null;
  streak: number;
  best: number;
  streakCounted: boolean;
  shareLine: string;
  commented: boolean;
  flair: string | null;
};

export type ProgressInfo = {
  state: 'new' | 'started' | 'solved';
  startedAt: number | null;
  hintsUsed: HintKind[];
  result: ResultInfo | null;
};

export type ClockInfo = {
  serverNow: number;
  nextResetAt: number;
  todayKey: string;
};

export type InitResponse = {
  post: PostInfo;
  puzzle: Puzzle;
  me: MeInfo;
  progress: ProgressInfo;
  solvers: number;
  clock: ClockInfo;
  countsForStreak: boolean;
  subredditName: string;
};

export type StartResponse = { startedAt: number };

export type HintRequest = { kind: HintKind; placement: Placement };
export type HintResponse = { hint: HintResult; hintsUsed: HintKind[] };

export type SolveRequest = {
  placement: Placement;
  moves: number;
  activeMs: number;
  /** Only read for logged-out players, whose hints are not stored. */
  hintsUsed?: HintKind[];
};
export type SolveResponse = { result: ResultInfo };

export type CommentResponse = { ok: true; commentId: string; url: string | null };
export type SubscribeResponse = { ok: true };
export type OkResponse = { ok: true };
export type ErrorResponse = { error: string };

export type MigrateRequest = {
  placement: Placement;
  moves: number;
  activeMs: number;
  hintsUsed: HintKind[];
};

// Community springs ---------------------------------------------------------

export type SpringSummary = {
  id: string;
  title: string;
  author: string;
  createdAt: number;
  difficulty: Difficulty;
  guests: number;
  wishes: number;
  puffs: number;
  plays: number;
  puffedByMe: boolean;
  solvedByMe: boolean;
  /** Date key of the Sunday it was featured, if it was. */
  featuredOn: string | null;
};

export type SpringSort = 'top' | 'new';

export type SpringsResponse = { springs: SpringSummary[]; sort: SpringSort };

export type SpringDetailResponse = { spring: SpringSummary; puzzle: Puzzle };

export type SubmitSpringRequest = {
  puzzle: Puzzle;
  title: { adj: number; noun: number };
};

export type SubmitSpringResponse = { spring: SpringSummary };

export type PuffResponse = { puffs: number; puffedByMe: boolean };

export type SpringSolveRequest = { placement: Placement; moves: number; activeMs: number };
export type SpringSolveResponse = { plays: number; timeMs: number };
