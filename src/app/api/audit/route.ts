import { NextResponse } from "next/server";
import { auditVideoFrames } from "@/lib/gemini";
import type { FrameInput } from "@/lib/types";

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      frames?: FrameInput[];
      topic?: string;
      script?: string;
      iteration?: number;
      previousFeedback?: string;
    };

    const frames = body.frames ?? [];
    const topic = body.topic?.trim() || "Untitled YouTube Short";
    const iteration = typeof body.iteration === "number" && body.iteration > 0 ? body.iteration : 1;

    if (!Array.isArray(frames) || frames.length === 0) {
      return NextResponse.json(
        { error: "No video frames provided for auditing." },
        { status: 400 }
      );
    }

    const report = await auditVideoFrames({
      frames,
      topic,
      script: body.script,
      iteration,
      previousFeedback: body.previousFeedback,
    });

    return NextResponse.json({ report });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to audit video.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
