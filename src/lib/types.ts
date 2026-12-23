export type StoryCategory = "what-if" | "finance-scam" | "psychology" | "science-history";

export interface ScenePlan {
  sceneNumber: number;
  durationSec: number;
  narrationLine: string;
  emotion: string;
  signageText: string;
  geminiWebPrompt: string;
}

export interface ShortPlan {
  topic: string;
  category: StoryCategory;
  title: string;
  description: string;
  tags: string[];
  hook: string;
  fullScript: string;
  estimatedDurationSec: number;
  scenes: ScenePlan[];
  masterGeminiWebPrompt: string;
}

export interface AuditIssue {
  frameIndex: number;
  timestampHint: string;
  severity: "critical" | "warning";
  problem: string;
  fixInstruction: string;
}

export interface AuditScores {
  framingAndAspect: number;
  characterAndStyle: number;
  signageAndText: number;
  lightingAndClarity: number;
  storyAlignment: number;
}

export interface AuditReport {
  approved: boolean;
  overallScore: number;
  status: "APPROVED" | "NEEDS_REVISION";
  summary: string;
  scores: AuditScores;
  issues: AuditIssue[];
  geminiCorrectionPrompt: string;
}

export interface FrameInput {
  index: number;
  timestampSec: number;
  dataUrl: string;
}
