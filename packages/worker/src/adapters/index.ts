import { HttpError, type AppConfig, type Camera } from "@ch/core";
import { fetchJpeg } from "./staticUrl.js";
import { captureMjpeg } from "./mjpeg.js";
import { captureHls, captureRtsp } from "./ffmpeg.js";
import { captureCustom } from "./custom.js";
import { captureIpcamlive } from "./ipcamlive.js";
import { captureWhatsupcams } from "./whatsupcams.js";

export async function captureBuffer(cam: Camera, cfg: AppConfig): Promise<Buffer> {
  switch (cam.feedType) {
    case "static_url":
      return fetchJpeg(cam.feedUrl, { timeoutMs: cfg.feed.timeoutMs, maxBytes: cfg.feed.maxBytes });
    case "mjpeg":
      return captureMjpeg(cam.feedUrl, { timeoutMs: cfg.feed.timeoutMs, maxBytes: cfg.feed.maxBytes });
    case "hls":
      return captureHls(cam.feedUrl, { timeoutMs: cfg.feed.timeoutMs, maxBytes: cfg.feed.maxBytes });
    case "rtsp":
      return captureRtsp(cam.feedUrl, { timeoutMs: cfg.feed.timeoutMs, maxBytes: cfg.feed.maxBytes });
    case "custom":
      return captureCustom(cam.feedUrl, { timeoutMs: cfg.feed.timeoutMs, maxBytes: cfg.feed.maxBytes });
    case "ipcamlive":
      return captureIpcamlive(cam.feedUrl, {
        timeoutMs: cfg.feed.timeoutMs,
        maxBytes: cfg.feed.maxBytes,
      });
    case "whatsupcams":
      return captureWhatsupcams(cam.feedUrl, {
        timeoutMs: cfg.feed.timeoutMs,
        maxBytes: cfg.feed.maxBytes,
      });
    default:
      throw new HttpError(501, "not_implemented", `feed type "${cam.feedType}" is not implemented yet`);
  }
}
