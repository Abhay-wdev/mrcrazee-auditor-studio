import { NextResponse } from "next/server";
import { MsEdgeTTS, OUTPUT_FORMAT } from "msedge-tts";

const ALLOWED_VOICES = new Set([
  "hi-IN-MadhurNeural",
  "hi-IN-SwaraNeural",
  "en-IN-PrabhatNeural",
  "en-IN-NeerjaNeural",
]);

export async function POST(req: Request) {
  const tts = new MsEdgeTTS();
  try {
    const body = (await req.json()) as { text?: string; voice?: string };
    const text = body.text?.trim();
    const voice = ALLOWED_VOICES.has(body.voice ?? "")
      ? (body.voice as string)
      : "hi-IN-MadhurNeural";

    if (!text || text.length < 3) {
      return NextResponse.json(
        { error: "Please provide script text to synthesize." },
        { status: 400 }
      );
    }

    await tts.setMetadata(voice, OUTPUT_FORMAT.AUDIO_24KHZ_96KBITRATE_MONO_MP3);
    const { audioStream } = tts.toStream(text.slice(0, 3000));

    const chunks: Buffer[] = [];
    for await (const chunk of audioStream) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    }

    const audioBuffer = Buffer.concat(chunks);
    return new NextResponse(audioBuffer, {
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
  } finally {
    tts.close();
  }
}
