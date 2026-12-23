import { NextResponse } from "next/server";
import { MsEdgeTTS, OUTPUT_FORMAT } from "msedge-tts";
import type { DialogueLine, SpeakerRole, VoiceTone } from "@/lib/types";

const ALLOWED_EDGE_VOICES = new Set([
  "hi-IN-MadhurNeural",
  "hi-IN-SwaraNeural",
  "en-IN-PrabhatNeural",
  "en-IN-NeerjaNeural",
]);

// User's curated Indian Hindi/Hinglish ElevenLabs voice cast
const INDIAN_ELEVENLABS_CAST = {
  narrator: "3OUAuH7CeDSQhCCijs1Y", // Bunty - Fun Podcast Host
  male1Dramatic: "CN3wrf4wja2qO5yPhs0E", // Viraj - Dramatic, Powerful and Epic
  male1Angry: "07wOZZYjn8FIrTIEDQsc", // Vikram - Intense Angry Character
  male2Annoyed: "m5FhT9sHR5LhnjO9zFtk", // Devrath - Irritated & Annoyed Guy
  male2Angry: "SFOUR4eYVddkydV15p4f", // Bunty - Angry Young Man
  femaleExpressive: "ri8liP1yqCYGPK0bBNlt", // Anika - Expressive & Punchy Ads
  femaleCalm: "U05hO0X5Y4TnTclUk0k7", // Noorie - Calm-Firm Recovery Agent
  femaleDramatic: "AYVi6Nqm6tERIdzX91I0", // Tia Mirza - Dramatic, Angry Villain
} as const;

function pickElevenLabsVoice(speaker: SpeakerRole, tone: VoiceTone): string {
  switch (speaker) {
    case "narrator":
      return INDIAN_ELEVENLABS_CAST.narrator;
    case "character_male_1":
      return tone === "stern" || tone === "shocked"
        ? INDIAN_ELEVENLABS_CAST.male1Angry
        : INDIAN_ELEVENLABS_CAST.male1Dramatic;
    case "character_male_2":
      return tone === "stern" || tone === "shocked"
        ? INDIAN_ELEVENLABS_CAST.male2Angry
        : INDIAN_ELEVENLABS_CAST.male2Annoyed;
    case "character_female_1":
      if (tone === "stern" || tone === "shocked") {
        return INDIAN_ELEVENLABS_CAST.femaleDramatic;
      }
      if (tone === "calm") {
        return INDIAN_ELEVENLABS_CAST.femaleCalm;
      }
      return INDIAN_ELEVENLABS_CAST.femaleExpressive;
  }
}

function getEdgeVoiceProfile(
  speaker: SpeakerRole,
  tone: VoiceTone,
  defaultVoice: string
): { voice: string; pitch: string; rate: string } {
  let voice = defaultVoice;
  let pitchHz = 0;
  let ratePct = 5;

  switch (speaker) {
    case "narrator":
      voice = defaultVoice;
      pitchHz = 0;
      ratePct = 6;
      break;
    case "character_male_1":
      voice = "hi-IN-MadhurNeural";
      pitchHz = -5;
      ratePct = -2;
      break;
    case "character_male_2":
      voice = "hi-IN-MadhurNeural";
      pitchHz = 3;
      ratePct = 6;
      break;
    case "character_female_1":
      voice = "hi-IN-SwaraNeural";
      pitchHz = 2;
      ratePct = 4;
      break;
  }

  if (tone === "stern") {
    pitchHz -= 2;
    ratePct -= 3;
  } else if (tone === "shocked") {
    pitchHz += 3;
    ratePct += 4;
  } else if (tone === "energetic") {
    pitchHz += 1;
    ratePct += 4;
  } else if (tone === "casual") {
    ratePct += 2;
  } else if (tone === "calm") {
    pitchHz -= 1;
    ratePct -= 3;
  }

  return {
    voice,
    pitch: `${pitchHz >= 0 ? "+" : ""}${pitchHz}Hz`,
    rate: `${ratePct >= 0 ? "+" : ""}${ratePct}%`,
  };
}

async function synthesizeEdgeSegment(
  text: string,
  voice: string,
  pitch: string,
  rate: string
): Promise<Buffer> {
  const tts = new MsEdgeTTS();
  try {
    await tts.setMetadata(voice, OUTPUT_FORMAT.AUDIO_24KHZ_96KBITRATE_MONO_MP3);
    const { audioStream } = tts.toStream(text, { pitch, rate });
    const chunks: Buffer[] = [];
    for await (const chunk of audioStream) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    }
    return Buffer.concat(chunks);
  } finally {
    tts.close();
  }
}

async function synthesizeElevenLabsSegment(
  apiKey: string,
  text: string,
  speaker: SpeakerRole,
  tone: VoiceTone
): Promise<Buffer> {
  const voiceId = pickElevenLabsVoice(speaker, tone);
  const stability = tone === "stern" || tone === "calm" ? 0.65 : 0.4;
  const style = tone === "shocked" || tone === "energetic" ? 0.45 : 0.25;

  const res = await fetch(
    `https://api.elevenlabs.io/v1/text-to-speech/${voiceId}?output_format=mp3_44100_128`,
    {
      method: "POST",
      headers: {
        "xi-api-key": apiKey,
        "Content-Type": "application/json",
        Accept: "audio/mpeg",
      },
      body: JSON.stringify({
        text,
        model_id: "eleven_multilingual_v2",
        voice_settings: {
          stability,
          similarity_boost: 0.78,
          style,
          use_speaker_boost: true,
        },
      }),
    }
  );

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`ElevenLabs API error (${res.status}): ${errText}`);
  }

  return Buffer.from(await res.arrayBuffer());
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      text?: string;
      voice?: string;
      provider?: "auto" | "edge" | "elevenlabs";
      dialogueLines?: DialogueLine[];
    };

    const elevenLabsKey = process.env.ELEVENLABS_API_KEY?.trim();
    const useElevenLabs =
      body.provider === "elevenlabs"
        ? Boolean(elevenLabsKey)
        : body.provider !== "edge" && Boolean(elevenLabsKey);

    if (body.provider === "elevenlabs" && !elevenLabsKey) {
      return NextResponse.json(
        { error: "ELEVENLABS_API_KEY is not configured in Vercel Environment Variables." },
        { status: 400 }
      );
    }

    const defaultEdgeVoice = ALLOWED_EDGE_VOICES.has(body.voice ?? "")
      ? (body.voice as string)
      : "hi-IN-MadhurNeural";

    const lines = Array.isArray(body.dialogueLines)
      ? body.dialogueLines.filter((l) => l.text?.trim())
      : [];

    let audioBuffer: Buffer;

    if (lines.length > 0) {
      const segments: Buffer[] = [];
      for (const line of lines.slice(0, 30)) {
        const speaker = line.speaker || "narrator";
        const tone = line.tone || "energetic";
        const cleanText = line.text.trim().slice(0, 500);

        if (useElevenLabs && elevenLabsKey) {
          segments.push(
            await synthesizeElevenLabsSegment(elevenLabsKey, cleanText, speaker, tone)
          );
        } else {
          const profile = getEdgeVoiceProfile(speaker, tone, defaultEdgeVoice);
          segments.push(
            await synthesizeEdgeSegment(cleanText, profile.voice, profile.pitch, profile.rate)
          );
        }
      }
      audioBuffer = Buffer.concat(segments);
    } else {
      const text = body.text?.trim();
      if (!text || text.length < 3) {
        return NextResponse.json(
          { error: "Please provide script text or dialogueLines to synthesize." },
          { status: 400 }
        );
      }

      if (useElevenLabs && elevenLabsKey) {
        audioBuffer = await synthesizeElevenLabsSegment(
          elevenLabsKey,
          text.slice(0, 2500),
          "narrator",
          "energetic"
        );
      } else {
        audioBuffer = await synthesizeEdgeSegment(
          text.slice(0, 3000),
          defaultEdgeVoice,
          "+0Hz",
          "+6%"
        );
      }
    }

    return new NextResponse(new Uint8Array(audioBuffer), {
      status: 200,
      headers: {
        "Content-Type": "audio/mpeg",
        "Content-Disposition": 'attachment; filename="mrcrazee-voiceover.mp3"',
        "X-Voice-Engine": useElevenLabs ? "elevenlabs" : "edge-tts",
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to generate voiceover.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
