import { expect, test, type Page } from "@playwright/test";

// Exercise the real HTTP adapter with synthetic responses, rather than the browser stub.
test.skip(
  process.env.NEXT_PUBLIC_USE_API_STUB !== "false",
  "Requires NEXT_PUBLIC_USE_API_STUB=false and NEXT_PUBLIC_AUTH_MODE=stub",
);

const overview = {
  duration_seconds: 120,
  buckets: Array.from({ length: 10 }, (_, index) => ({
    start_seconds: index * 12,
    end_seconds: (index + 1) * 12,
  })),
  channels: [
    { label: "Fp1-F7", min: Array(10).fill(-1e-5), max: Array(10).fill(1e-5) },
  ],
  segments: [{ source_start_seconds: 0, source_end_seconds: 120 }],
};

async function mockRecording(
  page: Page,
  options: {
    overviewState?: () => string;
    onOverview?: () => void;
    onPrepare?: () => void;
    onSignal?: (start: number) => Promise<void> | void;
  } = {},
) {
  await page.route("**/api/**", async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname.endsWith("/signal/overview")) {
      options.onOverview?.();
      const state = options.overviewState?.() ?? "ready";
      return route.fulfill({
        json: { state, overview: state === "ready" ? overview : null },
      });
    }
    if (url.pathname.endsWith("/signal/prepare")) {
      options.onPrepare?.();
      return route.fulfill({
        status: 202,
        json: { state: "preparing", overview: null },
      });
    }
    if (url.pathname.endsWith("/signal")) {
      const start = Number(url.searchParams.get("start_seconds"));
      await options.onSignal?.(start);
      const times = Array.from(
        { length: 3072 },
        (_, index) => start + index / 256,
      );
      try {
        await route.fulfill({
          json: {
            record_id: "REC-SYNTHETIC",
            representation: "original-source",
            sampling_rate: 256,
            channels: [
              {
                label: "Fp1-F7",
                samples: times.map((time) => Math.sin(time * 10) * 1e-5),
              },
            ],
            time_seconds: times,
            segments: [
              { source_start_seconds: start, source_end_seconds: start + 12 },
            ],
            flagged_intervals: [],
          },
        });
      } catch {
        /* Obsolete requests may already have been aborted by seeking. */
      }
      return;
    }
    if (url.pathname === "/api/recordings/REC-SYNTHETIC") {
      return route.fulfill({
        json: {
          record_id: "REC-SYNTHETIC",
          sequence_index: 1,
          status: "failed",
          source_available: true,
          source_format: "edf",
          duration_seconds: 120,
          sampling_rate: 256,
          channel_count: 1,
        },
      });
    }
    return route.fulfill({
      status: 404,
      json: { detail: "Synthetic route unavailable." },
    });
  });
  await page.goto("/results/REC-SYNTHETIC");
  await expect(page.getByTestId("eeg-waveform-canvas")).toHaveAttribute(
    "data-view-start",
    "0",
  );
}

test("@waveform-api prepared overview seeks, prefetches, reuses pages and ignores obsolete reads", async ({
  page,
}) => {
  const reads: number[] = [];
  const prefetched = page.waitForResponse((response) => {
    const url = new URL(response.url());
    return (
      url.pathname.endsWith("/signal") &&
      url.searchParams.get("start_seconds") === "12"
    );
  });
  let releaseObsolete: () => void = () => {};
  const obsolete = new Promise<void>((resolve) => {
    releaseObsolete = resolve;
  });
  await mockRecording(page, {
    onSignal: async (start) => {
      reads.push(start);
      if (start === 84) await obsolete;
    },
  });
  const canvas = page.getByTestId("eeg-waveform-canvas");
  await expect(
    page.getByText("Overview · Fp1-F7", { exact: true }),
  ).toBeVisible();
  await (await prefetched).finished();
  await page.getByRole("button", { name: "Next EEG page" }).click();
  await expect(canvas).toHaveAttribute("data-view-start", "12");
  expect(reads.filter((start) => start === 12)).toHaveLength(1);

  const seek = page.getByRole("slider", { name: "Seek through recording" });
  await seek.fill("84");
  await expect.poll(() => reads.includes(84)).toBe(true);
  const canceled = page.waitForEvent("requestfailed", {
    predicate: (request) => {
      const url = new URL(request.url());
      return (
        url.pathname.endsWith("/signal") &&
        url.searchParams.get("start_seconds") === "84"
      );
    },
  });
  await seek.fill("36");
  await canceled;
  await expect(canvas).toHaveAttribute("data-view-start", "36");
  releaseObsolete();
  await expect(canvas).toHaveAttribute("data-view-start", "36");
  await seek.fill("0");
  await expect(canvas).toHaveAttribute("data-view-start", "0");
  expect(reads.filter((start) => start === 0)).toHaveLength(1);
  await page.screenshot({
    path: "test-results/prepared-waveform-desktop.png",
    fullPage: true,
  });
});

test("@waveform-api seek timing waits for an uncached response and drawn page, then reuses a cached page", async ({
  page,
}, testInfo) => {
  const reads: number[] = [];
  let release: () => void = () => {};
  const pending = new Promise<void>((resolve) => {
    release = resolve;
  });
  const isTarget = (url: URL) =>
    url.pathname.endsWith("/signal") &&
    url.searchParams.get("start_seconds") === "84";
  await mockRecording(page, {
    onSignal: async (start) => {
      reads.push(start);
      if (start === 84) await pending;
    },
  });
  const canvas = page.getByTestId("eeg-waveform-canvas");
  const seek = page.getByRole("slider", { name: "Seek through recording" });
  const drawnPage = async (start: number) => {
    await expect(canvas).toHaveAttribute("data-view-start", String(start));
    await expect(canvas).toHaveAttribute("data-view-end", String(start + 12));
    await expect(canvas).toHaveAttribute("data-sampling-rate", "256");
    await expect(canvas).toHaveAttribute("data-channel-count", "1");
    // This attribute is written by the drawing effect after it draws samples.
    await expect(canvas).toHaveAttribute("data-visible-samples", "3072");
    await page.evaluate(
      () =>
        new Promise<void>((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
        ),
    );
  };
  await drawnPage(0);
  expect(reads).not.toContain(84);
  const requested = page.waitForRequest((request) =>
    isTarget(new URL(request.url())),
  );
  const responded = page.waitForResponse((response) =>
    isTarget(new URL(response.url())),
  );
  const started = performance.now();
  try {
    await seek.fill("84");
    await requested;
    // A changed seek control alone must not count as a completed page seek.
    await expect(seek).toHaveValue("84");
    await expect(canvas).toHaveCount(0);
  } finally {
    release();
  }
  const response = await responded;
  expect(response.ok()).toBe(true);
  expect(await response.finished()).toBeNull();
  const responseFinishedMs = performance.now() - started;
  await drawnPage(84);
  const uncachedPageReadyMs = performance.now() - started;
  expect(reads.filter((start) => start === 84)).toHaveLength(1);

  const revisitStarted = performance.now();
  await seek.fill("0");
  await drawnPage(0);
  const cachedPageReadyMs = performance.now() - revisitStarted;
  // Observe beyond the foreground seek debounce to catch an unwanted refetch.
  await page.waitForTimeout(250);
  expect(reads.filter((start) => start === 0)).toHaveLength(1);
  await testInfo.attach("synthetic-seek-timing", {
    contentType: "application/json",
    body: JSON.stringify({
      scope:
        "Synthetic HTTP-adapter fixture; includes Playwright assertions and a controlled response gate, not hosted API performance or an SLO.",
      responseFinishedMs,
      uncachedPageReadyMs,
      cachedPageReadyMs,
    }),
  });
});

test("@waveform-api preparation is explicit, pauses hidden polling and stops at ready", async ({
  page,
}) => {
  let state = "not_prepared";
  let overviewReads = 0;
  let preparePosts = 0;
  await mockRecording(page, {
    overviewState: () => state,
    onOverview: () => {
      overviewReads++;
    },
    onPrepare: () => {
      preparePosts++;
      state = "preparing";
    },
  });
  expect(preparePosts).toBe(0);
  await page.clock.install();
  await page.getByRole("button", { name: "Prepare faster viewing" }).click();
  await expect(
    page
      .getByRole("status")
      .filter({ hasText: "Preparing faster waveform viewing" }),
  ).toBeVisible();
  await expect.poll(() => overviewReads).toBeGreaterThan(1);
  expect(preparePosts).toBe(1);
  await page.evaluate(() =>
    Object.defineProperty(document, "hidden", {
      configurable: true,
      get: () => true,
    }),
  );
  const hiddenReads = overviewReads;
  await page.clock.fastForward(12000);
  expect(overviewReads).toBe(hiddenReads);
  state = "ready";
  await page.evaluate(() =>
    Object.defineProperty(document, "hidden", {
      configurable: true,
      get: () => false,
    }),
  );
  await page.clock.runFor(4000);
  await expect(
    page.getByText("Overview · Fp1-F7", { exact: true }),
  ).toBeVisible();
  const terminalReads = overviewReads;
  await page.clock.runFor(8000);
  expect(overviewReads).toBe(terminalReads);
  await expect(
    page.getByRole("button", { name: "Prepare faster viewing" }),
  ).toHaveCount(0);
});
