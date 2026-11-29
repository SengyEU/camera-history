import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  captureWhatsupcams,
  clearWhatsupcamsCache,
  whatsupcamsId,
} from "../src/adapters/whatsupcams.js";

const JPG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x01, 0x00]);
const opts = { timeoutMs: 2000, maxBytes: 1_000_000 };

beforeEach(() => {
  clearWhatsupcamsCache();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("Whatsupcams input parsing", () => {
  it("accepts an id, widget URL and snapshot URL", () => {
    expect(whatsupcamsId("si_vogel3")).toBe("si_vogel3");
    expect(whatsupcamsId("https://services.whatsupcams.com/wgt/si_vogel3")).toBe("si_vogel3");
    expect(
      whatsupcamsId("https://cdn.whatsupcams.com/snapshot/hr_valbiska01.jpg"),
    ).toBe("hr_valbiska01");
  });

  it("marks a camera page for async resolution", () => {
    expect(
      whatsupcamsId(
        "https://www.whatsupcams.com/en/webcams/croatia/primorje-gorski-kotar/krk/valbiska-ferry-port-webcam/",
      ),
    ).toBeNull();
  });

  it("rejects another host", () => {
    expect(() => whatsupcamsId("https://example.com/cam.jpg")).toThrow(/whatsupcams/);
  });
});

describe("captureWhatsupcams", () => {
  it("fetches a snapshot from a camera id", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url === "https://cdn.whatsupcams.com/snapshot/si_vogel3.jpg") {
        return new Response(JPG, { status: 200, headers: { "content-type": "image/jpeg" } });
      }
      return new Response("not found", { status: 404 });
    });
    vi.stubGlobal("fetch", fetchMock);

    const buf = await captureWhatsupcams("si_vogel3", opts);
    expect(buf).toEqual(JPG);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("resolves a camera page through its og:image", async () => {
    const page =
      '<meta property="og:image" content="https://cdn.whatsupcams.com/snapshot/hr_valbiska01.jpg?123" />';
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith("/valbiska-ferry-port-webcam/")) {
        return new Response(page, { status: 200 });
      }
      if (url === "https://cdn.whatsupcams.com/snapshot/hr_valbiska01.jpg") {
        return new Response(JPG, { status: 200, headers: { "content-type": "image/jpeg" } });
      }
      return new Response("not found", { status: 404 });
    });
    vi.stubGlobal("fetch", fetchMock);

    const buf = await captureWhatsupcams(
      "https://www.whatsupcams.com/en/webcams/croatia/primorje-gorski-kotar/krk/valbiska-ferry-port-webcam/",
      opts,
    );
    expect(buf).toEqual(JPG);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("fails clearly when a page has no snapshot", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("<html>no camera</html>", { status: 200 })),
    );
    await expect(
      captureWhatsupcams(
        "https://www.whatsupcams.com/en/webcams/croatia/primorje-gorski-kotar/krk/webcam-krk/",
        opts,
      ),
    ).rejects.toMatchObject({ status: 502, title: "whatsupcams_snapshot_missing" });
  });
});
