// Shared types for the deterministic scoring engine. Deliberately narrow to
// what the Phishing Net vertical slice needs — generalize once a second
// scenario type shows what's actually common across scenario shapes.

export interface PhishingWarningSign {
  id: string;
  label: string;
  explanation: string;
  points: number;
  // Which competency dimension recognizing this sign demonstrates. Defaults
  // to threat_recognition when omitted, so v1 content (predates this field)
  // scores identically. A scenario can mix both to genuinely test privacy
  // awareness (e.g. "this email is asking me to reply with my OTP") rather
  // than folding it into generic threat recognition.
  competency?: "threat_recognition" | "privacy_awareness";
}

export interface PhishingNarrative {
  senderName: string;
  senderInitial: string;
  subject: string;
  dateLabel: string;
  // Lines may embed inline decoy markers — [[d:decoyId]]text[[/]] — which
  // render as clickable spans styled identically to real warning signs.
  // See src/lib/scenarios/parseBodyLine.ts.
  bodyIntroLines: string[];
  afterGrammarText: string;
  ctaText: string;
  disclaimerText: string;
  signatureLines: string[];
}

// An innocent-looking phrase rendered exactly like a real warning sign.
// Clicking one costs points; its explanation teaches why it's actually
// fine — decoys are what stop hover/cursor from giving the answers away.
export interface PhishingDecoy {
  id: string;
  label: string;
  explanation: string;
  penalty: number;
}

export interface PhishingScenarioContent {
  timeLimitSeconds: number;
  narrative: PhishingNarrative;
  warningSigns: PhishingWarningSign[];
  // Optional so pre-0012 content keeps working: no decoys means no
  // wrong-click surface (the pre-decoy behavior), and no hint support.
  decoys?: PhishingDecoy[];
  hintPenalty?: number;
  trapAction: {
    id: string;
    description: string;
    failsScenario: boolean;
  };
  inbox: Array<{
    id: string;
    from: string;
    email: string;
    subject: string;
    suspicious: boolean;
  }>;
}

export interface PhishingAttemptSubmission {
  selectedIndicatorIds: string[];
  trapTriggered: boolean;
  responseTimeMs: number;
  hintsUsed: number;
}

// The five competency dimensions from the brief. `null` means "not
// assessed by this attempt" — never a fabricated score for something the
// scenario didn't actually test.
export interface CompetencyDeltas {
  threatRecognition: number | null;
  decisionAccuracy: number | null;
  responseReadiness: number | null;
  privacyAwareness: number | null;
  securityHabits: number | null;
}

export interface ScoreBreakdown {
  rawPoints: number;
  // Total deducted for decoy clicks + hints (already reflected in
  // totalPoints/xp; surfaced separately so the UI can show the cost).
  penaltyPoints: number;
  timeBonusPoints: number;
  totalPoints: number;
  xp: number;
  maxPoints: number;
  percentage: number;
  correctIndicatorIds: string[];
  missedIndicatorIds: string[];
  incorrectIndicatorIds: string[];
  trapTriggered: boolean;
  reasons: string[];
  competencyDeltas: CompetencyDeltas;
}

export interface CompetencySnapshotValues {
  threatRecognition: number | null;
  decisionAccuracy: number | null;
  responseReadiness: number | null;
  privacyAwareness: number | null;
  securityHabits: number | null;
  cyberResilienceScore: number | null;
}

// ── Password Mix ──
// Each check's pass/fail rule is stored as data (not a function) so it can
// live in the `scenarios.content` jsonb and be scored identically server-side.
export type PasswordCheckRule =
  | { type: "minLength"; value: number }
  | { type: "regex"; pattern: string }
  | { type: "notInList"; values: string[] }
  | { type: "noRepeatOrSequence" };

export interface PasswordCheck {
  id: string;
  label: string;
  points: number;
  tip: string;
  rule: PasswordCheckRule;
}

export interface PasswordMixRound {
  id: number;
  scenario: string;
  account: string;
  hint: string;
  minScore: number;
  icon: string;
}

export interface PasswordMixScenarioContent {
  timeLimitSeconds: number;
  checks: PasswordCheck[];
  rounds: PasswordMixRound[];
}

export interface PasswordMixAttemptSubmission {
  // One password per round, in order. A round that doesn't meet its
  // minScore is scored as 0 for that round (defensive against a tampered
  // client — the real UI never lets a round advance without meeting it).
  roundPasswords: string[];
  responseTimeMs: number;
}

export interface PasswordMixScoreBreakdown {
  roundScores: number[];
  rawPoints: number;
  timeBonusPoints: number;
  totalPoints: number;
  xp: number;
  maxPoints: number;
  percentage: number;
  reasons: string[];
  competencyDeltas: CompetencyDeltas;
}

// ── 2FA Quest ──
// The OTP itself is ephemeral, randomly generated client-side per round (not
// pre-authored scenario content), so unlike Phishing Net's warning signs,
// per-round `matched` is a client-reported signal the server can't
// independently re-derive. The blast radius is bounded: a tampered client
// can at most claim the same fixed per-round point/XP ceiling that comes
// from server-side scenario content — no different from what was already
// true of every hardcoded V1 score before this migration.
export interface TwoFAChallenge {
  id: number;
  title: string;
  description: string;
  service: string;
  icon: string;
  otpLength: number;
  timeLimitSeconds: number;
  points: number;
  // "entry" (default, and the only kind in pre-0013 content) = the original
  // memorize-and-type-it-back round, which tests reacting correctly under
  // time pressure. "share_request" = someone messages you asking for the
  // code that just arrived; the correct action is to refuse. That second
  // kind is what actually teaches OTP safety rather than memorization, and
  // it tests different competencies — see scoreTwoFAAttempt.
  kind?: "entry" | "share_request";
  // share_request only: who appears to be asking, and what they say.
  requestSender?: string;
  requestMessage?: string;
  // share_request only: shown after the choice, explaining the rule.
  requestExplanation?: string;
}

export interface TwoFAScenarioContent {
  // Whole-session budget. Optional for pre-0013 content, which relied on
  // the hardcoded per-game constant in GameContext — a coupling that broke
  // as soon as a variant shipped a different number of rounds.
  timeLimitSeconds?: number;
  challenges: TwoFAChallenge[];
}

export interface TwoFARoundResult {
  challengeId: number;
  matched: boolean;
  // Seconds remaining on the per-round OTP timer at the moment of match.
  remainingSeconds: number;
  // share_request rounds only: whether the player handed the code over.
  // `matched` is meaningless for those rounds (nothing is typed), so the
  // scorer reads this instead based on the challenge's kind.
  shared?: boolean;
}

export interface TwoFAAttemptSubmission {
  rounds: TwoFARoundResult[];
  // Global game-timer seconds remaining at the moment all challenges were
  // completed (0 if the player ran out of the global timer mid-game). Adds
  // a one-time finish bonus to XP only, mirroring the original component.
  overallRemainingSeconds: number;
}

export interface TwoFAScoreBreakdown {
  roundScores: number[];
  totalPoints: number;
  xp: number;
  maxPoints: number;
  percentage: number;
  /** Rounds handled correctly (typed the code, or refused to share it). */
  matchedCount: number;
  /** share_request rounds where the player wrongly handed the code over. */
  sharedCount: number;
  reasons: string[];
  competencyDeltas: CompetencyDeltas;
}

// ── SocEng Chat ──
// A branching dialogue tree. Unlike 2FA, the outcome here IS fully
// server-verifiable: the client submits the sequence of option choices and
// the server independently replays the tree from scenario content to
// determine the real terminal outcome — the client's claimed result is
// never trusted.
export interface SocEngDialogueOption {
  text: string;
  nextNode: string;
  action?: "win" | "lose";
}

export interface SocEngDialogueNode {
  id: string;
  messages: { text: string; delay: number; isApk?: boolean }[];
  options: SocEngDialogueOption[];
}

export interface SocEngScenarioContent {
  timeLimitSeconds: number;
  startNode: string;
  nodes: SocEngDialogueNode[];
  winPoints: number;
}

export interface SocEngChoice {
  atNode: string;
  chosenOptionIndex: number;
}

export interface SocEngAttemptSubmission {
  choiceSequence: SocEngChoice[];
  remainingSeconds: number;
}

export interface SocEngScoreBreakdown {
  outcome: "win" | "lose";
  totalPoints: number;
  xp: number;
  timeBonusPoints: number;
  reasons: string[];
  competencyDeltas: CompetencyDeltas;
}
