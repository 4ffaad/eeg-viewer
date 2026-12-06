import { expect, test } from "@playwright/test";

test.skip(
  process.env.NEXT_PUBLIC_USE_API_STUB !== "false",
  "Requires real HTTP adapter with NEXT_PUBLIC_AUTH_MODE=stub",
);

const created = "2026-12-07T10:00:00Z";
const pendingCase = {
  case_id: "CASE-SYNTHETIC",
  modalities: ["eeg"],
  latest_created_at: created,
  status: "processing",
  analysis_count: 1,
  flagged_interval_count: 0,
  explanation_ready: false,
};

function session(status: string) {
  return {
    session_id: "SES-SYNTHETIC",
    privacy_method: "metadata-scrub",
    status,
    current_stage: status === "inference" ? "inference" : null,
    created_at: created,
    completed_at: status === "completed" ? created : null,
    progress: {
      total_recordings: 1,
      finished_recordings: status === "completed" ? 1 : 0,
      completed_recordings: status === "completed" ? 1 : 0,
      failed_recordings: 0,
      percent: status === "completed" ? 100 : 0,
    },
    summary: { model_alert_recordings: 0 },
    recordings: [],
  };
}

test("@refresh-api dashboard pauses while hidden, refreshes on return and stops at completion", async ({
  page,
}) => {
  let reads = 0;
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/cases") {
      reads += 1;
      return route.fulfill({
        json: [
          { ...pendingCase, status: reads === 1 ? "processing" : "complete" },
        ],
      });
    }
    return route.fulfill({
      json: path === "/api/video-detection/jobs" ? { jobs: [] } : [],
    });
  });
  await page.goto("/dashboard");
  const row = page.getByRole("row").filter({ hasText: "PT-YNTHETIC" });
  await expect(row.getByText("Processing", { exact: true })).toBeVisible();
  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", {
      configurable: true,
      value: true,
    });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await page.waitForTimeout(4500);
  expect(reads).toBe(1);
  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", {
      configurable: true,
      value: false,
    });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await expect(row.getByText("Ready", { exact: true })).toBeVisible();
  const completedReads = reads;
  await page.waitForTimeout(4500);
  expect(reads).toBe(completedReads);
});

test("@refresh-api EEG reviews wait for each refresh and stop at completion", async ({
  page,
}) => {
  let reads = 0;
  let release: () => void = () => {};
  const response = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/api/sessions", async (route) => {
    reads += 1;
    if (reads === 2) await response;
    await route.fulfill({
      json: [session(reads === 1 ? "inference" : "completed")],
    });
  });
  await page.goto("/sessions");
  await expect(
    page.getByRole("heading", { name: "1 EEG recordings" }),
  ).toBeVisible();
  await expect.poll(() => reads, { timeout: 7000 }).toBe(2);
  await page.waitForTimeout(4500);
  expect(reads).toBe(2);
  release();
  await expect(page.getByText("Complete", { exact: true })).toBeVisible();
  await page.waitForTimeout(4500);
  expect(reads).toBe(2);
});

test("@refresh-api dashboard explains a delayed initial response without asserting its cause", async ({
  page,
}) => {
  let release: () => void = () => {};
  const response = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/cases") await response;
    await route.fulfill({
      json: path === "/api/video-detection/jobs" ? { jobs: [] } : [],
    });
  });
  await page.goto("/dashboard");
  await expect(
    page
      .getByRole("status")
      .filter({ hasText: "The server is taking longer to respond." }),
  ).toBeVisible({ timeout: 12000 });
  release();
  await expect(
    page.getByText(
      "No patient cases yet. Start a new review to add recordings.",
    ),
  ).toBeVisible();
  await expect(
    page.getByText("The server is taking longer", { exact: false }),
  ).toHaveCount(0);
});
