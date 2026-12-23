# MR-Crazee AI Auditor Studio

Cloud Web App (**Vercel** + **GitHub Actions**) that acts as an **AI Creative Director & Quality Auditor** for Gemini Web YouTube Shorts workflows, with automated FFmpeg caption polishing and **YouTube Data API v3** upload.

## Architecture
1. **Gemini Director (`/api/director`)**: Generates `@MR-Crazee` style Hinglish hooks, scripts, Indian signage text, and scene-by-scene Gemini Web prompts (`gemini-2.5-flash` free tier).
2. **Gemini Vision Auditor (`/api/audit`)**: Extracts 6 frames from your Gemini Web video in-browser, scores 5 quality dimensions (9:16 framing, character style, signage text, lighting, story alignment), and outputs a copy-pasteable **Correction Prompt** until the video scores **8.0+/10**.
3. **GitHub Actions Worker (`.github/workflows/polish-and-upload.yml`)**: Downloads the approved video, burns mobile-safe Hinglish pop captions (`edge-tts` + `ffmpeg`), normalizes audio to `-14 LUFS`, verifies with `ffprobe`, and uploads to YouTube.

## Setup (100% Free Stack)

### 1. Environment Variables (Vercel & `.env.local`)
Copy `.env.example` to `.env.local` (or add in Vercel Project Settings):
- `GEMINI_API_KEY`: Free key from [Google AI Studio](https://aistudio.google.com/apikey)
- `YOUTUBE_CLIENT_ID` & `YOUTUBE_CLIENT_SECRET`: From Google Cloud Console (enable **YouTube Data API v3** and create OAuth 2.0 Web Client)
- `YOUTUBE_REDIRECT_URI`: `https://your-vercel-app.vercel.app/api/auth/youtube/callback` (or `http://localhost:3000/api/auth/youtube/callback` locally)
- `GITHUB_TOKEN`: GitHub Personal Access Token (`repo` + `workflow` permissions)
- `GITHUB_REPO`: `your-username/your-repo-name`
- `GITHUB_BRANCH`: `main`

### 2. Connect YouTube OAuth
1. Open the app and click **Connect YouTube OAuth**.
2. Authorize your YouTube channel.
3. Copy the displayed `YOUTUBE_REFRESH_TOKEN`.

### 3. GitHub Repository Secrets
In your GitHub repo **Settings → Secrets and variables → Actions**, add:
- `YOUTUBE_CLIENT_ID`
- `YOUTUBE_CLIENT_SECRET`
- `YOUTUBE_REFRESH_TOKEN`

### 4. Run Locally
```bash
npm install
npm run dev
```
