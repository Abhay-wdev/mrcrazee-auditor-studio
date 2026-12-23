import { NextResponse } from "next/server";

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      videoUrl?: string;
      title?: string;
      description?: string;
      tags?: string[];
      script?: string;
      addCaptions?: boolean;
      privacyStatus?: "private" | "unlisted" | "public";
    };

    const githubToken = process.env.GITHUB_TOKEN?.trim();
    const githubRepo = process.env.GITHUB_REPO?.trim();
    const githubBranch = process.env.GITHUB_BRANCH?.trim() || "main";

    if (!githubToken || !githubRepo) {
      return NextResponse.json(
        {
          error:
            "Missing GITHUB_TOKEN or GITHUB_REPO in environment variables. Configure them in Vercel / .env.local.",
        },
        { status: 500 }
      );
    }

    const videoUrl = body.videoUrl?.trim();
    const title = body.title?.trim();

    if (!videoUrl || !title) {
      return NextResponse.json(
        { error: "Both videoUrl and title are required to trigger auto-upload." },
        { status: 400 }
      );
    }

    const dispatchRes = await fetch(
      `https://api.github.com/repos/${githubRepo}/actions/workflows/polish-and-upload.yml/dispatches`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${githubToken}`,
          Accept: "application/vnd.github+json",
          "X-GitHub-Api-Version": "2022-11-28",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          ref: githubBranch,
          inputs: {
            video_url: videoUrl,
            title: title.slice(0, 100),
            description: (body.description ?? "").slice(0, 4500),
            tags: (body.tags ?? []).join(",").slice(0, 450),
            script: (body.script ?? "").slice(0, 2000),
            add_captions: body.addCaptions ? "true" : "false",
            privacy_status: body.privacyStatus ?? "private",
          },
        }),
      }
    );

    if (!dispatchRes.ok) {
      const errText = await dispatchRes.text();
      return NextResponse.json(
        { error: `GitHub Actions dispatch failed (${dispatchRes.status}): ${errText}` },
        { status: 502 }
      );
    }

    return NextResponse.json({
      ok: true,
      message: `Dispatched polish-and-upload workflow on ${githubRepo} (${githubBranch}).`,
      actionsUrl: `https://github.com/${githubRepo}/actions`,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to dispatch upload.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
