import { NextResponse } from "next/server";
import { generateShortPlan } from "@/lib/gemini";
import type { StoryCategory } from "@/lib/types";

const VALID_CATEGORIES = new Set<StoryCategory>([
  "what-if",
  "finance-scam",
  "psychology",
  "science-history",
]);

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as { topic?: string; category?: string };
    const topic = body.topic?.trim();
    const category: StoryCategory = VALID_CATEGORIES.has(body.category as StoryCategory)
      ? (body.category as StoryCategory)
      : "what-if";

    if (!topic || topic.length < 3) {
      return NextResponse.json(
        { error: "Please provide a topic (at least 3 characters)." },
        { status: 400 }
      );
    }

    const plan = await generateShortPlan(topic, category);
    return NextResponse.json({ plan });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to generate plan.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
