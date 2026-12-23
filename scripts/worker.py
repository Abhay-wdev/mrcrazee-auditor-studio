import asyncio
import json
import os
import subprocess
import sys
from pathlib import Path

import edge_tts
import requests
from google.oauth2.credentials import Credentials
from googleapiclient.discovery import build
from googleapiclient.http import MediaFileUpload

WORK_DIR = Path("work")
WORK_DIR.mkdir(exist_ok=True)


def run_cmd(cmd: list[str]) -> str:
    proc = subprocess.run(cmd, capture_output=True, text=True)
    if proc.returncode != 0:
        raise RuntimeError(f"Command failed ({' '.join(cmd)}):\n{proc.stderr}")
    return proc.stdout


def download_video(url: str, dest: Path) -> None:
    print(f"Downloading video from {url}...")
    with requests.get(url, stream=True, timeout=120, allow_redirects=True) as resp:
        resp.raise_for_status()
        with dest.open("wb") as f:
            for chunk in resp.iter_content(chunk_size=1024 * 256):
                if chunk:
                    f.write(chunk)
    print(f"Downloaded {dest.stat().st_size / (1024 * 1024):.2f} MB")


def get_video_duration(path: Path) -> float:
    out = run_cmd([
        "ffprobe",
        "-v", "error",
        "-show_entries", "format=duration",
        "-of", "json",
        str(path),
    ])
    data = json.loads(out)
    return float(data["format"]["duration"])


def format_ass_time(seconds: float) -> str:
    total_cs = max(0, int(round(seconds * 100)))
    cs = total_cs % 100
    total_s = total_cs // 100
    s = total_s % 60
    total_m = total_s // 60
    m = total_m % 60
    h = total_m // 60
    return f"{h}:{m:02d}:{s:02d}.{cs:02d}"


async def generate_word_timed_ass(script: str, duration: float, ass_path: Path) -> None:
    """Uses Edge-TTS WordBoundary events to create mobile-safe 2-4 word Hinglish pop captions."""
    words = [w for w in script.split() if w.strip()]
    if not words:
        return

    boundaries: list[tuple[float, float, str]] = []
    communicate = edge_tts.Communicate(script, voice="en-IN-PrabhatNeural")
    async for chunk in communicate.stream():
        if chunk["type"] == "WordBoundary":
            start_s = chunk["offset"] / 10_000_000.0
            dur_s = chunk["duration"] / 10_000_000.0
            boundaries.append((start_s, start_s + dur_s, chunk["text"]))

    if not boundaries:
        # Fallback: uniform timing across video duration
        step = duration / len(words)
        boundaries = [(i * step, (i + 1) * step, w) for i, w in enumerate(words)]
    else:
        tts_total = boundaries[-1][1]
        scale = duration / tts_total if tts_total > 0 else 1.0
        boundaries = [(s * scale, e * scale, t) for s, e, t in boundaries]

    header = """[Script Info]
ScriptType: v4.00+
PlayResX: 1080
PlayResY: 1920
WrapStyle: 2

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Default,DejaVu Sans,74,&H00E6EFF5,&H000000FF,&H00121212,&H80000000,-1,0,0,0,100,100,0,0,1,6,2,2,60,60,310,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
"""
    lines = [header]
    group_size = 3
    for i in range(0, len(boundaries), group_size):
        chunk = boundaries[i : i + group_size]
        start = format_ass_time(chunk[0][0])
        end = format_ass_time(chunk[-1][1])
        text = " ".join(item[2] for item in chunk).replace("{", "").replace("}", "")
        lines.append(f"Dialogue: 0,{start},{end},Default,,0,0,0,,{text}\n")

    ass_path.write_text("".join(lines), encoding="utf-8")


def polish_video(input_mp4: Path, output_mp4: Path, script: str, add_captions: bool) -> None:
    duration = get_video_duration(input_mp4)
    ass_path = WORK_DIR / "captions.ass"

    vf_parts = [
        "scale=1080:1920:force_original_aspect_ratio=decrease",
        "pad=1080:1920:(ow-iw)/2:(oh-ih)/2:color=black",
        "fps=30",
        "format=yuv420p",
    ]

    if add_captions and script.strip():
        asyncio.run(generate_word_timed_ass(script, duration, ass_path))
        if ass_path.exists():
            escaped = str(ass_path).replace("\\", "/").replace(":", "\\:")
            vf_parts.append(f"ass='{escaped}'")

    vf = ",".join(vf_parts)

    run_cmd([
        "ffmpeg", "-y",
        "-i", str(input_mp4),
        "-vf", vf,
        "-af", "silenceremove=start_periods=1:start_silence=0.05:start_threshold=-42dB:stop_periods=-1:stop_duration=0.22:stop_threshold=-42dB,loudnorm=I=-14:TP=-1.5:LRA=11",
        "-c:v", "libx264", "-preset", "medium", "-crf", "19",
        "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-ac", "2",
        "-movflags", "+faststart",
        str(output_mp4),
    ])

    # Verify final MP4 with ffprobe
    run_cmd(["ffprobe", "-v", "error", "-show_streams", "-show_format", str(output_mp4)])
    print(f"Polished video verified: {output_mp4}")


def upload_to_youtube(
    video_path: Path,
    title: str,
    description: str,
    tags: list[str],
    privacy_status: str,
) -> str:
    client_id = os.environ["YOUTUBE_CLIENT_ID"].strip()
    client_secret = os.environ["YOUTUBE_CLIENT_SECRET"].strip()
    refresh_token = os.environ["YOUTUBE_REFRESH_TOKEN"].strip()

    creds = Credentials(
        token=None,
        refresh_token=refresh_token,
        token_uri="https://oauth2.googleapis.com/token",
        client_id=client_id,
        client_secret=client_secret,
        scopes=["https://www.googleapis.com/auth/youtube.upload"],
    )

    youtube = build("youtube", "v3", credentials=creds)
    body = {
        "snippet": {
            "title": title[:100],
            "description": description[:5000],
            "tags": tags[:15],
            "categoryId": "22",
        },
        "status": {
            "privacyStatus": privacy_status,
            "selfDeclaredMadeForKids": False,
        },
    }

    media = MediaFileUpload(str(video_path), chunksize=1024 * 1024 * 4, resumable=True)
    request = youtube.videos().insert(part="snippet,status", body=body, media_body=media)

    response = None
    while response is None:
        status, response = request.next_chunk()
        if status:
            print(f"Upload progress: {int(status.progress() * 100)}%")

    video_id = response["id"]
    print(f"Uploaded successfully! Video ID: {video_id}")
    print(f"URL: https://youtube.com/shorts/{video_id}")
    return video_id


def main() -> int:
    video_url = os.environ["VIDEO_URL"].strip()
    title = os.environ["YT_TITLE"].strip()
    description = os.environ.get("YT_DESCRIPTION", "").strip()
    tags = [t.strip() for t in os.environ.get("YT_TAGS", "").split(",") if t.strip()]
    script = os.environ.get("SCRIPT_TEXT", "").strip()
    add_captions = os.environ.get("ADD_CAPTIONS", "true").lower() == "true"
    privacy_status = os.environ.get("PRIVACY_STATUS", "private").strip()

    raw_mp4 = WORK_DIR / "raw.mp4"
    final_mp4 = WORK_DIR / "final_short.mp4"

    download_video(video_url, raw_mp4)
    polish_video(raw_mp4, final_mp4, script, add_captions)
    upload_to_youtube(final_mp4, title, description, tags, privacy_status)
    return 0


if __name__ == "__main__":
    sys.exit(main())
