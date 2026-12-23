import type { AuditReport, FrameInput, ShortPlan, StoryCategory } from "./types";

const GEMINI_MODEL = process.env.GEMINI_MODEL?.trim() || "gemini-3.5-flash-lite";
const GEMINI_API_BASE = "https://generativelanguage.googleapis.com/v1beta/models";

function getGeminiApiKey(): string {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key) {
    throw new Error(
      "GEMINI_API_KEY is not configured. Add it to .env.local or Vercel Environment Variables."
    );
  }
  return key;
}

async function callGeminiJson<T>(parts: Array<Record<string, unknown>>): Promise<T> {
  const apiKey = getGeminiApiKey();
  const url = `${GEMINI_API_BASE}/${GEMINI_MODEL}:generateContent?key=${encodeURIComponent(apiKey)}`;

  let response: Response | null = null;
  let lastErrText = "";

  for (let attempt = 0; attempt < 3; attempt++) {
    response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ role: "user", parts }],
        generationConfig: {
          temperature: 0.4,
          responseMimeType: "application/json",
        },
      }),
    });

    if (response.ok) {
      break;
    }

    lastErrText = await response.text();
    if ((response.status === 503 || response.status === 429) && attempt < 2) {
      await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)));
      continue;
    }
    throw new Error(`Gemini API error (${response.status}): ${lastErrText}`);
  }

  if (!response || !response.ok) {
    throw new Error(`Gemini API error (${response?.status ?? 500}): ${lastErrText}`);
  }

  const payload = (await response.json()) as {
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string }> };
    }>;
  };

  const rawText = payload.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!rawText) {
    throw new Error("Gemini API returned an empty response.");
  }

  try {
    return JSON.parse(rawText) as T;
  } catch {
    throw new Error(`Failed to parse Gemini JSON output: ${rawText.slice(0, 300)}`);
  }
}

export async function generateShortPlan(
  topic: string,
  category: StoryCategory
): Promise<ShortPlan> {
  const prompt = `You are the Creative Director for the YouTube Shorts channel "@MR-Crazee".
Channel Style:
- Language: Natural conversational Hindi/Hinglish written in clean Devanagari script for Hindi words (so Indian TTS pronounces every word naturally) mixed with common English/Indian terms (like UPI, WhatsApp, ₹40,000, ATM, bank, notice).
- Content: Jaw-dropping "What If" scenarios, real-life Indian finance/legal awareness stories (UPI, bank rules, rent agreements, refunds), or mind-bending psychology/science facts.
- Storytelling & Multi-Character Dialogue: Break the narration into dramatic narrator lines + short character dialogues (e.g. Landlord, Friend, Bank Officer, Customer) so the voiceover switches voices and tones dynamically like a radio-drama Short!
- Visual Signature: 9:16 vertical animated storytelling featuring expressive 2D cartoon / stick-limbed round-headed characters inside rich, warm, 3D-lit Indian environments (tea stalls, banks, offices, streets, living rooms) with clear diegetic Indian signage (2-4 words max so AI renders text cleanly).
- Pacing: 45-55 seconds total (110-140 words), ultra-strong 3-second curiosity hook, fast payoff, crisp ending.

Task: Create a complete production plan for this topic:
Topic: "${topic}"
Category: "${category}"

Return ONLY valid JSON matching this exact schema:
{
  "topic": string,
  "category": "${category}",
  "title": "Catchy YouTube Shorts title in Hinglish/Hindi with #shorts and 1-2 relevant hashtags",
  "description": "Short SEO description in Hinglish with hashtags",
  "tags": ["string", ... 6 to 10 tags],
  "hook": "Opening 0-3 sec spoken hook",
  "fullScript": "Complete 45-55 sec narration script (110-140 words, punchy sentences)",
  "dialogueLines": [
    {
      "speaker": "narrator" | "character_male_1" | "character_male_2" | "character_female_1",
      "characterName": "Narrator" | "Makaan Malik" | "Dost" | etc.,
      "tone": "energetic" | "stern" | "casual" | "shocked" | "calm",
      "text": "Spoken line for this character/narrator in natural Devanagari Hindi + English terms"
    }
  ],
  "estimatedDurationSec": number,
  "masterGeminiWebPrompt": "One cohesive prompt the user can paste into Gemini Web to generate the 9:16 animated story in @MR-Crazee style",
  "scenes": [
    {
      "sceneNumber": 1,
      "durationSec": 8,
      "narrationLine": "Spoken Hinglish line for this scene",
      "emotion": "shocked / curious / relieved / greedy",
      "signageText": "2-3 word readable Indian sign text or NONE",
      "geminiWebPrompt": "Detailed 9:16 vertical animation prompt for Gemini Web Veo: 2D expressive cartoon stick-limbed character in a rich 3D-lit Indian setting, camera framing, lighting, action, and exact signageText"
    }
  ]
}
Include 4 to 5 scenes.`;

  return callGeminiJson<ShortPlan>([{ text: prompt }]);
}

export async function auditVideoFrames(params: {
  frames: FrameInput[];
  topic: string;
  script?: string;
  iteration: number;
  previousFeedback?: string;
}): Promise<AuditReport> {
  const { frames, topic, script, iteration, previousFeedback } = params;

  if (!frames.length) {
    throw new Error("At least 1 extracted video frame is required for auditing.");
  }

  const auditPrompt = `You are a strict, professional YouTube Shorts Quality Auditor for the "@MR-Crazee" channel.
Your job is to inspect the extracted video frames (in chronological order) and decide if this video is ready for YouTube Shorts or if Gemini Web must regenerate/fix it.

Context:
- Topic: "${topic}"
- Audit Iteration: #${iteration}
${script ? `- Intended Script: "${script}"` : ""}
${previousFeedback ? `- Previous Audit Feedback Given: "${previousFeedback}"` : ""}

Evaluate strictly on these 5 criteria (0 to 10 each):
1. framingAndAspect: Is it vertical 9:16, with the main character centered in the middle safe zone (not cut off by top/bottom/right YouTube Shorts UI)?
2. characterAndStyle: Are the characters expressive 2D cartoon / stick-limbed figures inside a rich 3D-lit environment (matching @MR-Crazee style), with consistent proportions and no extra limbs/glitches?
3. signageAndText: Is any visible text/signage in the scene clean, correctly spelled, and readable (no garbled AI text)? (Score 9-10 if no garbled text exists.)
4. lightingAndClarity: Is the lighting high-contrast, cinematic, vibrant, and sharp (not muddy, dark, or blurry)?
5. storyAlignment: Do the visuals clearly tell the story of "${topic}" with strong visual hook and emotion?

Approval Rule:
- Compute overallScore as the average of the 5 scores (rounded to 1 decimal place).
- Set "approved": true and "status": "APPROVED" ONLY if overallScore >= 8.0 AND no critical issues exist.
- Otherwise set "approved": false and "status": "NEEDS_REVISION".
- Write "geminiCorrectionPrompt": a crystal-clear, copy-pasteable prompt the user can paste straight into Gemini Web to fix every issue found while keeping the good parts.

Frame timestamps: ${frames.map((f) => `Frame ${f.index + 1} @ ${f.timestampSec.toFixed(1)}s`).join(", ")}

Return ONLY valid JSON matching this schema:
{
  "approved": boolean,
  "overallScore": number,
  "status": "APPROVED" | "NEEDS_REVISION",
  "summary": "2-3 sentence Hinglish/English verdict explaining why it passed or what failed",
  "scores": {
    "framingAndAspect": number,
    "characterAndStyle": number,
    "signageAndText": number,
    "lightingAndClarity": number,
    "storyAlignment": number
  },
  "issues": [
    {
      "frameIndex": number,
      "timestampHint": "e.g. 00:04",
      "severity": "critical" | "warning",
      "problem": "Exact visual defect observed",
      "fixInstruction": "How to fix it"
    }
  ],
  "geminiCorrectionPrompt": "Ready-to-paste correction prompt for Gemini Web"
}`;

  const parts: Array<Record<string, unknown>> = [{ text: auditPrompt }];

  for (const frame of frames.slice(0, 6)) {
    const match = frame.dataUrl.match(/^data:(image\/[a-zA-Z+]+);base64,(.+)$/);
    if (!match) {
      throw new Error(`Invalid image data URL on frame ${frame.index}`);
    }
    parts.push({
      inlineData: {
        mimeType: match[1],
        data: match[2],
      },
    });
  }

  return callGeminiJson<AuditReport>(parts);
}
