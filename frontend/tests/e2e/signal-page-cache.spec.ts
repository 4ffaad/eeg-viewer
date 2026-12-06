import { expect, test } from "@playwright/test";
import { SignalPageCache } from "../../src/lib/signal-page-cache";
import type { SignalPreview } from "../../src/lib/types";

const preview = (samples = 3): SignalPreview => ({
  recordId: "REC-SYNTHETIC",
  representation: "original-source",
  samplingRate: 256,
  channels: [{ label: "Fp1-F7", samples: Array(samples).fill(0) }],
  timeSeconds: [],
  segments: [],
  flaggedIntervals: [],
});

test("waveform cache keeps eight pages and refreshes least-recently-used order", () => {
  const cache = new SignalPageCache();
  for (let page = 0; page < 8; page++) cache.set(String(page), preview());
  expect(cache.get("0")).toBeDefined();
  cache.set("8", preview());
  expect(cache.get("1")).toBeUndefined();
  expect(cache.get("0")).toBeDefined();
  cache.clear();
  expect(cache.get("0")).toBeUndefined();
  expect(cache.get("8")).toBeUndefined();
});

test("waveform cache enforces its byte budget and refuses oversized pages", () => {
  const cache = new SignalPageCache();
  cache.set("first", preview(400_000));
  cache.set("second", preview(400_000));
  cache.set("third", preview(400_000));
  expect(cache.get("first")).toBeUndefined();
  expect(cache.get("second")).toBeDefined();
  cache.set("oversized", preview(2_000_000));
  expect(cache.get("oversized")).toBeUndefined();
  expect(cache.get("third")).toBeDefined();
});
