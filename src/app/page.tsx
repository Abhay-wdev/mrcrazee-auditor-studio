"use client";

import { useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCopy,
  Download,
  Film,
  Loader2,
  RefreshCw,
  Rocket,
  ShieldCheck,
  Sparkles,
  Upload,
  Volume2,
  Youtube,
} from "lucide-react";
import { extractFramesFromVideoFile } from "@/lib/frame-extractor";
import type {
  AuditReport,
  FrameInput,
  ShortPlan,
  StoryCategory,
} from "@/lib/types";

const PRESET_TOPICS: Array<{ label: string; topic: string; category: StoryCategory }> = [
  {
    label: "UPI Wrong Transfer Rule",
    topic: "Wrong UPI transfer ho jaye toh 20 minute me paisa wapas kaise aata hai (NPCI rule)",
    category: "finance-scam",
  },
  {
    label: "What If: Mind Reading",
    topic: "Agar aap 24 ghante sabka mann padh sako toh aapki life kaisi hogi",
    category: "what-if",
  },
  {
    label: "11-Month Rent Rule",
    topic: "11 month ka rent agreement hi kyu banta hai 12 month ka kyu nahi",
    category: "finance-scam",
  },
  {
    label: "What If: No Lying",
    topic: "Agar duniya me 24 ghante jhooth bolna impossible ho jaye toh kya hoga",
    category: "psychology",
  },
];

interface AuditHistoryEntry {
  iteration: number;
  report: AuditReport;
}

export default function AuditorStudioPage() {
  const [activeTab, setActiveTab] = useState<"director" | "auditor" | "publish">("director");

  // Step 1: Director state
  const [topic, setTopic] = useState("");
  const [category, setCategory] = useState<StoryCategory>("what-if");
  const [planLoading, setPlanLoading] = useState(false);
  const [planError, setPlanError] = useState<string | null>(null);
  const [plan, setPlan] = useState<ShortPlan | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Voiceover state
  const [voiceName, setVoiceName] = useState("hi-IN-MadhurNeural");
  const [voiceLoading, setVoiceLoading] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [voiceUrl, setVoiceUrl] = useState<string | null>(null);

  // Step 2: Auditor state
  const [frames, setFrames] = useState<FrameInput[]>([]);
  const [videoFileName, setVideoFileName] = useState<string | null>(null);
  const [extracting, setExtracting] = useState(false);
  const [auditing, setAuditing] = useState(false);
  const [auditError, setAuditError] = useState<string | null>(null);
  const [auditHistory, setAuditHistory] = useState<AuditHistoryEntry[]>([]);

  // Step 3: Publish state
  const [videoUrl, setVideoUrl] = useState("");
  const [publishTitle, setPublishTitle] = useState("");
  const [publishDescription, setPublishDescription] = useState("");
  const [publishTags, setPublishTags] = useState("");
  const [publishScript, setPublishScript] = useState("");
  const [addCaptions, setAddCaptions] = useState(true);
  const [privacyStatus, setPrivacyStatus] = useState<"private" | "unlisted" | "public">("private");
  const [publishing, setPublishing] = useState(false);
  const [publishResult, setPublishResult] = useState<{
    ok?: boolean;
    message?: string;
    actionsUrl?: string;
    error?: string;
  } | null>(null);

  const latestAudit = auditHistory.length > 0 ? auditHistory[auditHistory.length - 1].report : null;

  async function copyText(id: string, text: string) {
    await navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1800);
  }

  async function handleGeneratePlan(e: React.FormEvent) {
    e.preventDefault();
    if (!topic.trim()) return;
    setPlanLoading(true);
    setPlanError(null);

    try {
      const res = await fetch("/api/director", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ topic, category }),
      });
      const data = (await res.json()) as { plan?: ShortPlan; error?: string };
      if (!res.ok || !data.plan) {
        throw new Error(data.error || "Failed to generate Short plan.");
      }
      setPlan(data.plan);
      setPublishTitle(data.plan.title);
      setPublishDescription(data.plan.description);
      setPublishTags(data.plan.tags.join(", "));
      setPublishScript(data.plan.fullScript);
    } catch (err) {
      setPlanError(err instanceof Error ? err.message : "Unknown error.");
    } finally {
      setPlanLoading(false);
    }
  }

  async function handleGenerateVoice() {
    if (!plan?.fullScript) return;
    setVoiceLoading(true);
    setVoiceError(null);
    if (voiceUrl) {
      URL.revokeObjectURL(voiceUrl);
      setVoiceUrl(null);
    }

    try {
      const res = await fetch("/api/voice", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: plan.fullScript,
          voice: voiceName,
          dialogueLines: plan.dialogueLines,
        }),
      });
      if (!res.ok) {
        const errData = (await res.json()) as { error?: string };
        throw new Error(errData.error || "Voice generation failed.");
      }
      const blob = await res.blob();
      setVoiceUrl(URL.createObjectURL(blob));
    } catch (err) {
      setVoiceError(err instanceof Error ? err.message : "Voice generation failed.");
    } finally {
      setVoiceLoading(false);
    }
  }

  async function handleVideoSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setExtracting(true);
    setAuditError(null);
    setVideoFileName(file.name);

    try {
      const extracted = await extractFramesFromVideoFile(file, 6);
      setFrames(extracted);
    } catch (err) {
      setAuditError(err instanceof Error ? err.message : "Frame extraction failed.");
    } finally {
      setExtracting(false);
    }
  }

  async function handleRunAudit() {
    if (frames.length === 0) return;
    setAuditing(true);
    setAuditError(null);

    const nextIteration = auditHistory.length + 1;
    const previousFeedback = latestAudit?.summary;

    try {
      const res = await fetch("/api/audit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          frames,
          topic: plan?.topic || topic || "MR-Crazee Short",
          script: plan?.fullScript || publishScript || undefined,
          iteration: nextIteration,
          previousFeedback,
        }),
      });
      const data = (await res.json()) as { report?: AuditReport; error?: string };
      if (!res.ok || !data.report) {
        throw new Error(data.error || "Audit failed.");
      }
      setAuditHistory((prev) => [...prev, { iteration: nextIteration, report: data.report! }]);
    } catch (err) {
      setAuditError(err instanceof Error ? err.message : "Unknown error.");
    } finally {
      setAuditing(false);
    }
  }

  async function handlePublish(e: React.FormEvent) {
    e.preventDefault();
    setPublishing(true);
    setPublishResult(null);

    try {
      const res = await fetch("/api/publish", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          videoUrl,
          title: publishTitle,
          description: publishDescription,
          tags: publishTags
            .split(",")
            .map((t) => t.trim())
            .filter(Boolean),
          script: publishScript,
          addCaptions,
          privacyStatus,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        message?: string;
        actionsUrl?: string;
        error?: string;
      };
      setPublishResult(data);
    } catch (err) {
      setPublishResult({
        error: err instanceof Error ? err.message : "Failed to dispatch workflow.",
      });
    } finally {
      setPublishing(false);
    }
  }

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100">
      {/* Header */}
      <header className="border-b border-zinc-800/80 bg-zinc-950/90 backdrop-blur sticky top-0 z-20">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-lg font-bold tracking-tight flex items-center gap-2">
                MR-Crazee AI Auditor Studio
                <span className="text-[11px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30">
                  Cloud Free Stack
                </span>
              </h1>
              <p className="text-xs text-zinc-400">
                Gemini Director &rarr; Gemini Web Video &rarr; Vision Quality Auditor &rarr; GitHub Actions Auto-Upload
              </p>
            </div>
          </div>

          <a
            href="/api/auth/youtube"
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold bg-red-600/15 hover:bg-red-600/25 text-red-300 border border-red-500/30 transition"
          >
            <Youtube className="h-4 w-4" />
            Connect YouTube OAuth
          </a>
        </div>

        {/* Navigation Tabs */}
        <div className="max-w-6xl mx-auto px-4 sm:px-6 flex gap-2 pb-3">
          {[
            { id: "director", label: "1. Gemini Director (Prompts)", icon: Sparkles },
            { id: "auditor", label: "2. Vision Auditor (QC Loop)", icon: ShieldCheck },
            { id: "publish", label: "3. Auto-Polish & Upload", icon: Rocket },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as typeof activeTab)}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs sm:text-sm font-medium transition ${
                  active
                    ? "bg-amber-500 text-zinc-950 font-semibold shadow-sm"
                    : "bg-zinc-900 text-zinc-400 hover:text-zinc-200 border border-zinc-800"
                }`}
              >
                <Icon className="h-4 w-4" />
                {tab.label}
              </button>
            );
          })}
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-8">
        {/* TAB 1: DIRECTOR */}
        {activeTab === "director" && (
          <div className="space-y-6">
            <section className="rounded-2xl bg-zinc-900/70 border border-zinc-800 p-6">
              <h2 className="text-base font-semibold mb-1">
                Generate @MR-Crazee Style Script & Gemini Web Prompts
              </h2>
              <p className="text-xs text-zinc-400 mb-4">
                Topic daalein — Gemini Director Hinglish script, Indian signage, aur Gemini Web ke liye exact 9:16 prompts banayega.
              </p>

              <div className="flex flex-wrap gap-2 mb-4">
                {PRESET_TOPICS.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => {
                      setTopic(preset.topic);
                      setCategory(preset.category);
                    }}
                    className="text-xs px-3 py-1.5 rounded-full bg-zinc-800 hover:bg-zinc-700 text-zinc-300 border border-zinc-700 transition"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>

              <form onSubmit={handleGeneratePlan} className="grid gap-4 sm:grid-cols-[1fr_200px_auto]">
                <input
                  type="text"
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  placeholder="e.g. Agar bank ATM se nakli note nikle toh kya karein?"
                  className="w-full rounded-xl bg-zinc-950 border border-zinc-800 px-4 py-2.5 text-sm focus:outline-none focus:border-amber-500"
                />
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as StoryCategory)}
                  className="rounded-xl bg-zinc-950 border border-zinc-800 px-3 py-2.5 text-sm focus:outline-none focus:border-amber-500"
                >
                  <option value="what-if">What If Scenario</option>
                  <option value="finance-scam">Finance / Legal India</option>
                  <option value="psychology">Psychology</option>
                  <option value="science-history">Science / History</option>
                </select>
                <button
                  type="submit"
                  disabled={planLoading || !topic.trim()}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-zinc-950 font-semibold text-sm px-5 py-2.5 transition"
                >
                  {planLoading ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Generating...
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-4 w-4" />
                      Generate Plan
                    </>
                  )}
                </button>
              </form>

              {planError && (
                <div className="mt-4 rounded-xl bg-rose-500/10 border border-rose-500/30 p-3 text-xs text-rose-300">
                  {planError}
                </div>
              )}
            </section>

            {plan && (
              <div className="space-y-6">
                {/* Master Prompt & Script */}
                <div className="grid gap-6 md:grid-cols-2">
                  <div className="rounded-2xl bg-zinc-900/70 border border-zinc-800 p-5 space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-semibold text-amber-300">
                        Master Gemini Web Prompt (Paste in Gemini)
                      </h3>
                      <button
                        type="button"
                        onClick={() => copyText("master", plan.masterGeminiWebPrompt)}
                        className="inline-flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-200"
                      >
                        <ClipboardCopy className="h-3.5 w-3.5" />
                        {copiedId === "master" ? "Copied!" : "Copy"}
                      </button>
                    </div>
                    <p className="text-xs leading-relaxed text-zinc-300 bg-zinc-950 p-3.5 rounded-xl border border-zinc-800">
                      {plan.masterGeminiWebPrompt}
                    </p>
                    <div className="text-xs text-zinc-400">
                      <span className="font-semibold text-zinc-200">Title:</span> {plan.title}
                    </div>
                  </div>

                  <div className="rounded-2xl bg-zinc-900/70 border border-zinc-800 p-5 space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-semibold text-emerald-300">
                        Hinglish Voiceover Script (~{plan.estimatedDurationSec}s)
                      </h3>
                      <button
                        type="button"
                        onClick={() => copyText("script", plan.fullScript)}
                        className="inline-flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-200"
                      >
                        <ClipboardCopy className="h-3.5 w-3.5" />
                        {copiedId === "script" ? "Copied!" : "Copy"}
                      </button>
                    </div>
                    {plan.dialogueLines && plan.dialogueLines.length > 0 ? (
                      <div className="bg-zinc-950 p-3.5 rounded-xl border border-zinc-800 space-y-2 max-h-60 overflow-y-auto">
                        {plan.dialogueLines.map((line, i) => (
                          <div key={i} className="text-xs leading-relaxed">
                            <span
                              className={`inline-block font-semibold mr-2 px-1.5 py-0.5 rounded text-[10px] uppercase ${
                                line.speaker === "narrator"
                                  ? "bg-zinc-800 text-zinc-300"
                                  : line.speaker === "character_female_1"
                                  ? "bg-pink-500/20 text-pink-300"
                                  : "bg-amber-500/20 text-amber-300"
                              }`}
                            >
                              {line.characterName} • {line.tone}
                            </span>
                            <span className="text-zinc-200">{line.text}</span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-xs leading-relaxed text-zinc-300 bg-zinc-950 p-3.5 rounded-xl border border-zinc-800 whitespace-pre-wrap">
                        {plan.fullScript}
                      </p>
                    )}

                    <div className="pt-2 border-t border-zinc-800/80 space-y-2.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <select
                          value={voiceName}
                          onChange={(e) => setVoiceName(e.target.value)}
                          className="rounded-lg bg-zinc-950 border border-zinc-800 px-2.5 py-1.5 text-xs focus:outline-none focus:border-emerald-500"
                        >
                          <option value="hi-IN-MadhurNeural">Madhur (Hindi/Hinglish Male)</option>
                          <option value="hi-IN-SwaraNeural">Swara (Hindi/Hinglish Female)</option>
                          <option value="en-IN-PrabhatNeural">Prabhat (Indian English Male)</option>
                          <option value="en-IN-NeerjaNeural">Neerja (Indian English Female)</option>
                        </select>
                        <button
                          type="button"
                          onClick={handleGenerateVoice}
                          disabled={voiceLoading}
                          className="inline-flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-zinc-950 font-semibold transition"
                        >
                          {voiceLoading ? (
                            <>
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              Generating Voice...
                            </>
                          ) : (
                            <>
                              <Volume2 className="h-3.5 w-3.5" />
                              Generate Voiceover (.mp3)
                            </>
                          )}
                        </button>
                      </div>
                      {voiceError && (
                        <p className="text-[11px] text-rose-400">{voiceError}</p>
                      )}
                      {voiceUrl && (
                        <div className="flex flex-wrap items-center gap-3 bg-zinc-950 p-2.5 rounded-xl border border-zinc-800">
                          <audio controls src={voiceUrl} className="h-8 flex-1 min-w-[180px]" />
                          <a
                            href={voiceUrl}
                            download="mrcrazee-voiceover.mp3"
                            className="inline-flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-100 font-medium"
                          >
                            <Download className="h-3.5 w-3.5" />
                            Download MP3
                          </a>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Scene Breakdown */}
                <div className="rounded-2xl bg-zinc-900/70 border border-zinc-800 p-5">
                  <div className="flex items-center justify-between mb-4">
                    <h3 className="text-sm font-semibold">Scene-by-Scene Prompts</h3>
                    <button
                      type="button"
                      onClick={() => setActiveTab("auditor")}
                      className="text-xs font-semibold text-amber-400 hover:text-amber-300"
                    >
                      Video ban gaya? Step 2: Audit Karein &rarr;
                    </button>
                  </div>

                  <div className="grid gap-4 md:grid-cols-2">
                    {plan.scenes.map((scene) => (
                      <div
                        key={scene.sceneNumber}
                        className="rounded-xl bg-zinc-950 border border-zinc-800 p-4 space-y-2.5"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-amber-400">
                            Scene {scene.sceneNumber} ({scene.durationSec}s • {scene.emotion})
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              copyText(`scene-${scene.sceneNumber}`, scene.geminiWebPrompt)
                            }
                            className="inline-flex items-center gap-1 text-[11px] px-2 py-1 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-200"
                          >
                            <ClipboardCopy className="h-3 w-3" />
                            {copiedId === `scene-${scene.sceneNumber}` ? "Copied" : "Copy Prompt"}
                          </button>
                        </div>
                        <p className="text-xs text-zinc-200">
                          <span className="text-zinc-500">Narration:</span> {scene.narrationLine}
                        </p>
                        {scene.signageText && scene.signageText !== "NONE" && (
                          <p className="text-[11px] text-emerald-400">
                            Signage: <code className="bg-zinc-900 px-1.5 py-0.5 rounded">{scene.signageText}</code>
                          </p>
                        )}
                        <p className="text-[11px] leading-relaxed text-zinc-400 border-t border-zinc-800/80 pt-2">
                          {scene.geminiWebPrompt}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 2: AUDITOR */}
        {activeTab === "auditor" && (
          <div className="space-y-6">
            <section className="rounded-2xl bg-zinc-900/70 border border-zinc-800 p-6">
              <div className="flex flex-wrap items-start justify-between gap-4 mb-4">
                <div>
                  <h2 className="text-base font-semibold">
                    AI Vision Quality Auditor (Self-Correction Loop)
                  </h2>
                  <p className="text-xs text-zinc-400 mt-1">
                    Gemini Web se bana video (MP4/MOV) ya screenshot upload karein. Auditor 6 frames nikal kar check karega aur agar kuch galat hai toh exact fix prompt dega.
                  </p>
                </div>
                {auditHistory.length > 0 && (
                  <span className="text-xs px-3 py-1 rounded-full bg-zinc-800 text-zinc-300 border border-zinc-700">
                    Audit Iterations: {auditHistory.length}
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-4">
                <label className="cursor-pointer inline-flex items-center gap-2 rounded-xl bg-zinc-950 hover:bg-zinc-800 border border-dashed border-zinc-700 px-5 py-3 text-sm font-medium transition">
                  <Upload className="h-4 w-4 text-amber-400" />
                  <span>{videoFileName ? `Selected: ${videoFileName}` : "Upload Gemini Video / Image"}</span>
                  <input
                    type="file"
                    accept="video/*,image/*"
                    onChange={handleVideoSelect}
                    className="hidden"
                  />
                </label>

                <button
                  type="button"
                  disabled={frames.length === 0 || auditing || extracting}
                  onClick={handleRunAudit}
                  className="inline-flex items-center gap-2 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-zinc-950 font-semibold text-sm px-5 py-3 transition"
                >
                  {auditing ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Auditing Frames...
                    </>
                  ) : auditHistory.length > 0 ? (
                    <>
                      <RefreshCw className="h-4 w-4" />
                      Re-Audit (Iteration #{auditHistory.length + 1})
                    </>
                  ) : (
                    <>
                      <ShieldCheck className="h-4 w-4" />
                      Run AI Audit
                    </>
                  )}
                </button>
              </div>

              {extracting && (
                <p className="mt-3 text-xs text-amber-300 flex items-center gap-2">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Extracting 6 frames in browser...
                </p>
              )}

              {auditError && (
                <div className="mt-4 rounded-xl bg-rose-500/10 border border-rose-500/30 p-3 text-xs text-rose-300">
                  {auditError}
                </div>
              )}

              {/* Extracted Frames Strip */}
              {frames.length > 0 && (
                <div className="mt-5">
                  <p className="text-xs font-medium text-zinc-400 mb-2 flex items-center gap-1.5">
                    <Film className="h-3.5 w-3.5" />
                    Extracted Contact Sheet ({frames.length} frames)
                  </p>
                  <div className="grid grid-cols-3 sm:grid-cols-6 gap-2.5">
                    {frames.map((frame) => (
                      <div
                        key={frame.index}
                        className="rounded-lg overflow-hidden border border-zinc-800 bg-zinc-950"
                      >
                        <img
                          src={frame.dataUrl}
                          alt={`Frame ${frame.index + 1}`}
                          className="w-full aspect-[9/16] object-cover"
                        />
                        <div className="text-[10px] text-center py-1 text-zinc-400">
                          {frame.timestampSec.toFixed(1)}s
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </section>

            {/* Latest Audit Result */}
            {latestAudit && (
              <section
                className={`rounded-2xl border p-6 space-y-5 ${
                  latestAudit.approved
                    ? "bg-emerald-950/20 border-emerald-500/40"
                    : "bg-rose-950/20 border-rose-500/40"
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    {latestAudit.approved ? (
                      <CheckCircle2 className="h-7 w-7 text-emerald-400" />
                    ) : (
                      <AlertTriangle className="h-7 w-7 text-rose-400" />
                    )}
                    <div>
                      <h3 className="text-base font-bold">
                        {latestAudit.approved ? "APPROVED FOR YOUTUBE" : "NEEDS REVISION"}
                      </h3>
                      <p className="text-xs text-zinc-300">{latestAudit.summary}</p>
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-2xl font-black">
                      {latestAudit.overallScore.toFixed(1)}
                      <span className="text-sm font-normal text-zinc-400">/10</span>
                    </div>
                    <div className="text-[11px] text-zinc-400">Pass Threshold: 8.0</div>
                  </div>
                </div>

                {/* 5 Metric Bars */}
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                  {[
                    { label: "9:16 Framing", val: latestAudit.scores.framingAndAspect },
                    { label: "Character Style", val: latestAudit.scores.characterAndStyle },
                    { label: "Signage & Text", val: latestAudit.scores.signageAndText },
                    { label: "Lighting", val: latestAudit.scores.lightingAndClarity },
                    { label: "Story Match", val: latestAudit.scores.storyAlignment },
                  ].map((m) => (
                    <div key={m.label} className="rounded-xl bg-zinc-950/80 border border-zinc-800 p-3">
                      <div className="text-[11px] text-zinc-400">{m.label}</div>
                      <div className="text-base font-bold mt-0.5">{m.val}/10</div>
                    </div>
                  ))}
                </div>

                {/* Issues List */}
                {latestAudit.issues.length > 0 && (
                  <div className="space-y-2">
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                      Detected Issues
                    </h4>
                    <div className="space-y-2">
                      {latestAudit.issues.map((issue, idx) => (
                        <div
                          key={idx}
                          className="rounded-xl bg-zinc-950/90 border border-zinc-800 p-3 text-xs space-y-1"
                        >
                          <div className="flex items-center gap-2">
                            <span
                              className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase ${
                                issue.severity === "critical"
                                  ? "bg-rose-500/20 text-rose-300"
                                  : "bg-amber-500/20 text-amber-300"
                              }`}
                            >
                              {issue.severity}
                            </span>
                            <span className="text-zinc-400">
                              Frame #{issue.frameIndex + 1} ({issue.timestampHint})
                            </span>
                          </div>
                          <p className="text-zinc-200">{issue.problem}</p>
                          <p className="text-emerald-300">Fix: {issue.fixInstruction}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Copyable Correction Prompt */}
                {!latestAudit.approved ? (
                  <div className="rounded-xl bg-zinc-950 border border-amber-500/40 p-4 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-amber-300">
                        Paste this Correction Prompt back into Gemini Web:
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          copyText("correction", latestAudit.geminiCorrectionPrompt)
                        }
                        className="inline-flex items-center gap-1.5 text-xs px-3 py-1 rounded-lg bg-amber-500 text-zinc-950 font-semibold"
                      >
                        <ClipboardCopy className="h-3.5 w-3.5" />
                        {copiedId === "correction" ? "Copied!" : "Copy Fix Prompt"}
                      </button>
                    </div>
                    <p className="text-xs leading-relaxed text-zinc-300">
                      {latestAudit.geminiCorrectionPrompt}
                    </p>
                  </div>
                ) : (
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => setActiveTab("publish")}
                      className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-semibold text-sm px-5 py-2.5 transition"
                    >
                      <Rocket className="h-4 w-4" />
                      Proceed to Auto-Polish & YouTube Upload &rarr;
                    </button>
                  </div>
                )}
              </section>
            )}
          </div>
        )}

        {/* TAB 3: PUBLISH */}
        {activeTab === "publish" && (
          <section className="rounded-2xl bg-zinc-900/70 border border-zinc-800 p-6 max-w-3xl">
            <h2 className="text-base font-semibold mb-1">
              Auto-Polish (Captions + FFmpeg) & YouTube Upload
            </h2>
            <p className="text-xs text-zinc-400 mb-5">
              Ye GitHub Actions workflow trigger karega jo video download karke bold Hinglish captions burn karega aur YouTube Data API v3 se upload karega.
            </p>

            <form onSubmit={handlePublish} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1">
                  Approved Video Direct URL (Google Drive / R2 / Dropbox direct link)
                </label>
                <input
                  type="url"
                  required
                  value={videoUrl}
                  onChange={(e) => setVideoUrl(e.target.value)}
                  placeholder="https://drive.google.com/uc?export=download&id=..."
                  className="w-full rounded-xl bg-zinc-950 border border-zinc-800 px-3.5 py-2.5 text-sm focus:outline-none focus:border-amber-500"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1">
                  YouTube Short Title
                </label>
                <input
                  type="text"
                  required
                  value={publishTitle}
                  onChange={(e) => setPublishTitle(e.target.value)}
                  placeholder="e.g. Wrong UPI Transfer? 20 Min Me Paisa Wapas! #shorts"
                  className="w-full rounded-xl bg-zinc-950 border border-zinc-800 px-3.5 py-2.5 text-sm focus:outline-none focus:border-amber-500"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1">
                  Description
                </label>
                <textarea
                  rows={3}
                  value={publishDescription}
                  onChange={(e) => setPublishDescription(e.target.value)}
                  className="w-full rounded-xl bg-zinc-950 border border-zinc-800 px-3.5 py-2.5 text-sm focus:outline-none focus:border-amber-500"
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1">
                    Tags (comma separated)
                  </label>
                  <input
                    type="text"
                    value={publishTags}
                    onChange={(e) => setPublishTags(e.target.value)}
                    placeholder="shorts, hindi, upi, facts"
                    className="w-full rounded-xl bg-zinc-950 border border-zinc-800 px-3.5 py-2.5 text-sm focus:outline-none focus:border-amber-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1">
                    Privacy Status
                  </label>
                  <select
                    value={privacyStatus}
                    onChange={(e) =>
                      setPrivacyStatus(e.target.value as "private" | "unlisted" | "public")
                    }
                    className="w-full rounded-xl bg-zinc-950 border border-zinc-800 px-3.5 py-2.5 text-sm focus:outline-none focus:border-amber-500"
                  >
                    <option value="private">Private (Safe / Unaudited App)</option>
                    <option value="unlisted">Unlisted</option>
                    <option value="public">Public (Requires YouTube Audit)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1">
                  Hinglish Script (Used for Auto-Synced Captions)
                </label>
                <textarea
                  rows={3}
                  value={publishScript}
                  onChange={(e) => setPublishScript(e.target.value)}
                  className="w-full rounded-xl bg-zinc-950 border border-zinc-800 px-3.5 py-2.5 text-sm focus:outline-none focus:border-amber-500"
                />
              </div>

              <label className="flex items-center gap-2.5 text-xs text-zinc-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={addCaptions}
                  onChange={(e) => setAddCaptions(e.target.checked)}
                  className="rounded border-zinc-700 bg-zinc-950 text-amber-500"
                />
                Burn bold Hinglish pop captions & normalize audio (-14 LUFS) via GitHub Actions FFmpeg
              </label>

              <button
                type="submit"
                disabled={publishing}
                className="inline-flex items-center gap-2 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-zinc-950 font-semibold text-sm px-5 py-2.5 transition"
              >
                {publishing ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Dispatching GitHub Action...
                  </>
                ) : (
                  <>
                    <Rocket className="h-4 w-4" />
                    Start Auto-Polish & YouTube Upload
                  </>
                )}
              </button>
            </form>

            {publishResult && (
              <div
                className={`mt-5 rounded-xl border p-4 text-xs ${
                  publishResult.ok
                    ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-300"
                    : "bg-rose-500/10 border-rose-500/30 text-rose-300"
                }`}
              >
                {publishResult.ok ? (
                  <div className="space-y-1">
                    <p className="font-semibold">{publishResult.message}</p>
                    {publishResult.actionsUrl && (
                      <a
                        href={publishResult.actionsUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="underline text-amber-300 inline-block"
                      >
                        View Live GitHub Actions Progress &rarr;
                      </a>
                    )}
                  </div>
                ) : (
                  <p>{publishResult.error}</p>
                )}
              </div>
            )}
          </section>
        )}
      </main>
    </div>
  );
}
