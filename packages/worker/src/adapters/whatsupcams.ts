import { HttpError } from "@ch/core";
import { fetchJpeg, type FetchJpegOptions } from "./staticUrl.js";

const ID_RE = /^[A-Za-z0-9_-]+$/;
const SNAPSHOT_RE =
  /https:\/\/cdn\.whatsupcams\.com\/snapshot\/([A-Za-z0-9_-]+)\.jpg/;
const CACHE_TTL_MS = 10 * 60 * 1000;
const MAX_PAGE_BYTES = 1_000_000;

interface CachedPage {
  snapshot: string;
  at: number;
}

const pageCache = new Map<string, CachedPage>();

export function clearWhatsupcamsCache(): void {
  pageCache.clear();
}

function snapshotFor(id: string): string {
  return `https://cdn.whatsupcams.com/snapshot/${id}.jpg`;
}

/**
 * Returns the camera id for an id, widget URL or snapshot URL.
 * Returns null for a Whatsupcams camera page that has to be resolved first.
 */
export function whatsupcamsId(input: string): string | null {
  const raw = input.trim();
  if (!raw) throw new HttpError(400, "bad_request", "whatsupcams input is required");
  if (ID_RE.test(raw)) return raw;

  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new HttpError(
      400,
      "bad_request",
      "whatsupcams input must be a camera id, widget URL or camera page",
    );
  }

  const host = url.hostname.toLowerCase();
  if (host === "services.whatsupcams.com") {
    const match = /^\/wgt\/([A-Za-z0-9_-]+)\/?$/.exec(url.pathname);
    if (match) return match[1]!;
    throw new HttpError(400, "bad_request", "whatsupcams widget URL has no camera id");
  }
  if (host === "cdn.whatsupcams.com") {
    const match = /^\/snapshot\/([A-Za-z0-9_-]+)\.jpg$/.exec(url.pathname);
    if (match) return match[1]!;
    throw new HttpError(400, "bad_request", "whatsupcams snapshot URL has no camera id");
  }
  if (host === "whatsupcams.com" || host === "www.whatsupcams.com") {
    return null;
  }
  throw new HttpError(400, "bad_request", "whatsupcams input must point to whatsupcams.com");
}

export async function resolveWhatsupcamsSnapshot(
  input: string,
  opts: FetchJpegOptions,
): Promise<string> {
  const direct = whatsupcamsId(input);
  if (direct) return snapshotFor(direct);

  const cached = pageCache.get(input);
  if (cached && Date.now() - cached.at < CACHE_TTL_MS) return cached.snapshot;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), opts.timeoutMs);
  try {
    const res = await fetch(input, {
      signal: controller.signal,
      headers: { "user-agent": "Mozilla/5.0" },
    });
    if (!res.ok) {
      throw new HttpError(502, "upstream_error", `whatsupcams returned HTTP ${res.status}`);
    }
    const html = await res.text();
    if (html.length > MAX_PAGE_BYTES) {
      throw new HttpError(502, "feed_too_large", "whatsupcams page was unexpectedly large");
    }
    const normalized = html.replace(/\\\//g, "/");
    const match = SNAPSHOT_RE.exec(normalized);
    if (!match) {
      throw new HttpError(
        502,
        "whatsupcams_snapshot_missing",
        "whatsupcams page does not expose a snapshot URL",
      );
    }
    const snapshot = snapshotFor(match[1]!);
    pageCache.set(input, { snapshot, at: Date.now() });
    return snapshot;
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      throw new HttpError(502, "capture_timeout", "whatsupcams page timed out");
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

export async function captureWhatsupcams(
  input: string,
  opts: FetchJpegOptions,
): Promise<Buffer> {
  const snapshot = await resolveWhatsupcamsSnapshot(input, opts);
  return fetchJpeg(snapshot, opts);
}
