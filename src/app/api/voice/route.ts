import { NextResponse } from "next/server";
import { MsEdgeTTS, OUTPUT_FORMAT } from "msedge-tts";
import type { DialogueLine, SpeakerRole, VoiceTone } from "@/lib/types";

const ALLOWED_VOICES = new Set([
  "hi-IN-MadhurNeural",
  "hi-IN-SwaraNeural",
  "en-IN-PrabhatNeural",
  "en-IN-NeerjaNeural",
]);

function getVoiceProfile(
  speaker: SpeakerRole,
  tone: VoiceTone,
  defaultVoice: string
): { voice: string; pitch: string; rate: string } {
  // Choose distinct voice per character role
  let voice = defaultVoice;
  let pitchHz = 0;
  let ratePct = 4;

  switch (speaker) {
    case "narrator":
      voice = defaultVoice;
      pitchHz = 0;
      ratePct = 6;
      break;
    case "character_male_1":
      // Deeper, authoritative / older male character (e.g. Landlord, Officer)
      voice = "hi-IN-MadhurNeural";
      pitchHz = -14;
      ratePct = -4;
      break;
    case "character_male_2":
      // Younger / expressive male friend or protagonist
      voice = "en-IN-PrabhatNeural";
      pitchHz = 8;
      ratePct = 5;
      break;
    case "character_female_1":
      voice = "hi-IN-SwaraNeural";
      pitchHz = 4;
      ratePct = 4;
      break;
  }

  // Adjust tone modifiers
  if (tone === "stern") {
    pitchHz -= 4;
    ratePct -= 4;
  } else if (tone === "shocked") {
    pitchHz += 8;
    ratePct += 6;
  } else if (tone === "energetic") {
    pitchHz += 3;
    ratePct += 6;
  } else if (tone === "casual") {
    ratePct += 2;
  } else if (tone === "calm") {
    pitchHz -= 2;
    ratePct -= 4;
  }

  return {
    voice,
    pitch: `${pitchHz >= 0 ? "+" : ""}${pitchHz}Hz`,
    rate: `${ratePct >= 0 ? "+" : ""}${ratePct}%`,
  };
}

async function synthesizeSegment(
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

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      text?: string;
      voice?: string;
      dialogueLines?: DialogueLine[];
    };

    const defaultVoice = ALLOWED_VOICES.has(body.voice ?? "")
      ? (body.voice as string)
      : "hi-IN-MadhurNeural";

    const lines = Array.isArray(body.dialogueLines)
      ? body.dialogueLines.filter((l) => l.text?.trim())
      : [];

    let audioBuffer: Buffer;

    if (lines.length > 0) {
      const segments: Buffer[] = [];
      for (const line of lines.slice(0, 30)) {
        const profile = getVoiceProfile(
          line.speaker || "narrator",
          line.tone || "energetic",
          defaultVoice
        );
        const seg = await synthesizeSegment(
          line.text.trim().slice(0, 500),
          profile.voice,
          profile.pitch,
          profile.rate
        );
        segments.push(seg);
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
      audioBuffer = await synthesizeSegment(
        text.slice(0, 3000),
        defaultVoice,
        "+0Hz",
        "+6%"
      );
    }

    return new NextResponse(new Uint8Array(audioBuffer), {
      status: 200,
      headers: {
        "Content-Type": "audio/mpeg",
        "Content-Disposition": 'attachment; filename="mrcrazee-voiceover.mp3"',
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to generate voiceover.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
