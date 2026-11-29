import { HttpError, type AppConfig, type Camera } from "@ch/core";

const WHATSUPCAMS_SNAPSHOT =
  /^https:\/\/cdn\.whatsupcams\.com\/snapshot\/[A-Za-z0-9_-]+\.jpg$/;
const IPCAMLIVE_SNAPSHOT =
  /^https:\/\/s\d+\.ipcamlive\.com\/streams\/[A-Za-z0-9]+\/snapshot\.jpg$/;

export interface FeedPreview {
  buffer: Buffer;
  contentType: string;
}

async function fetchImage(url: string, cfg: AppConfig): Promise<FeedPreview> {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new HttpError(400, "bad_request", "feed URL is not valid");
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new HttpError(400, "unsupported_scheme", "feed URL must use http or https");
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), cfg.feed.timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { "user-agent": "Mozilla/5.0 (compatible; CameraHistory/1.0)" },
      redirect: "follow",
    });
    if (!res.ok) {
      throw new HttpError(502, "upstream_error", `feed returned HTTP ${res.status}`);
    }
    const contentType = (res.headers.get("content-type") ?? "").split(";")[0]!.trim().toLowerCase();
    if (!contentType.startsWith("image/")) {
      throw new HttpError(
        502,
        "not_an_image",
        `feed returned ${contentType || "an unknown content type"} instead of an image`,
      );
    }
    const declared = Number(res.headers.get("content-length") ?? "0");
    if (Number.isFinite(declared) && declared > cfg.feed.maxBytes) {
      throw new HttpError(502, "feed_too_large", `feed exceeded ${cfg.feed.maxBytes} bytes`);
    }
    const buffer = Buffer.from(await res.arrayBuffer());
    if (buffer.length > cfg.feed.maxBytes) {
      throw new HttpError(502, "feed_too_large", `feed exceeded ${cfg.feed.maxBytes} bytes`);
    }
    if (buffer.length === 0) {
      throw new HttpError(502, "empty_feed", "feed returned an empty response");
    }
    return { buffer, contentType };
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      throw new HttpError(502, "capture_timeout", "feed timed out");
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Fetches a live frame for the admin editor. This is a preview only; nothing is
 * written to the archive. Stream-based feed types stay unsupported until the
 * worker adapters are shared with the API.
 */
export async function previewFeed(camera: Camera, cfg: AppConfig): Promise<FeedPreview> {
  switch (camera.feedType) {
    case "static_url":
      return fetchImage(camera.feedUrl, cfg);
    case "whatsupcams":
      if (WHATSUPCAMS_SNAPSHOT.test(camera.feedUrl)) return fetchImage(camera.feedUrl, cfg);
      throw new HttpError(501, "not_available", "Live preview not available yet");
    case "ipcamlive":
      if (IPCAMLIVE_SNAPSHOT.test(camera.feedUrl)) return fetchImage(camera.feedUrl, cfg);
      throw new HttpError(501, "not_available", "Live preview not available yet");
    case "mjpeg":
    case "hls":
    case "rtsp":
    case "custom":
      throw new HttpError(501, "not_available", "Live preview not available yet");
    default:
      throw new HttpError(501, "not_available", "Live preview not available yet");
  }
}
