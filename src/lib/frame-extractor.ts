import type { FrameInput } from "./types";

/**
 * Extracts up to `count` evenly spaced JPEG frames from a browser File (video)
 * or converts uploaded image files into normalized FrameInput payloads.
 */
export async function extractFramesFromVideoFile(
  file: File,
  count = 6
): Promise<FrameInput[]> {
  if (file.type.startsWith("image/")) {
    const dataUrl = await resizeImageFileToDataUrl(file, 540);
    return [{ index: 0, timestampSec: 0, dataUrl }];
  }

  const objectUrl = URL.createObjectURL(file);
  const video = document.createElement("video");
  video.preload = "metadata";
  video.muted = true;
  video.playsInline = true;
  video.src = objectUrl;

  try {
    await new Promise<void>((resolve, reject) => {
      video.onloadedmetadata = () => resolve();
      video.onerror = () => reject(new Error("Could not decode the uploaded video file."));
    });

    const duration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 5;
    const targetCount = Math.max(1, Math.min(count, 6));
    const canvas = document.createElement("canvas");
    const targetWidth = Math.min(540, video.videoWidth || 540);
    const aspect = (video.videoHeight || 960) / (video.videoWidth || 540);
    canvas.width = targetWidth;
    canvas.height = Math.round(targetWidth * aspect);

    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("Canvas 2D context is unavailable.");
    }

    const frames: FrameInput[] = [];
    for (let i = 0; i < targetCount; i++) {
      const ratio = targetCount === 1 ? 0.5 : (i + 0.5) / targetCount;
      const timestampSec = Math.min(duration - 0.05, Math.max(0, duration * ratio));

      await new Promise<void>((resolve, reject) => {
        const onSeeked = () => {
          video.removeEventListener("seeked", onSeeked);
          resolve();
        };
        const onError = () => {
          video.removeEventListener("error", onError);
          reject(new Error(`Failed seeking to ${timestampSec.toFixed(2)}s`));
        };
        video.addEventListener("seeked", onSeeked);
        video.addEventListener("error", onError);
        video.currentTime = timestampSec;
      });

      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL("image/jpeg", 0.78);
      frames.push({ index: i, timestampSec, dataUrl });
    }

    return frames;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

async function resizeImageFileToDataUrl(file: File, maxWidth: number): Promise<string> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Could not load image file."));
      el.src = objectUrl;
    });

    const scale = Math.min(1, maxWidth / (img.width || maxWidth));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round((img.width || maxWidth) * scale);
    canvas.height = Math.round((img.height || maxWidth) * scale);
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas 2D context is unavailable.");
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", 0.82);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
