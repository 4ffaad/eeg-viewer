"use client";

import { useEffect, useState } from "react";
import { BouncingDots } from "loading-dev";

const IS_HOSTED_DEMO = process.env.NEXT_PUBLIC_DEMO_MODE === "true";
/** How long a request may take before the cold-start note appears. */
const WAKE_HINT_AFTER_MS = 2500;

/**
 * Shared wait state for anything that is waiting on the backend.
 *
 * On the hosted demo the free backend sleeps after inactivity, so a wait that
 * runs past a few seconds explains the cold start and counts the seconds.
 */
export function BackendLoader({
  label,
  layout = "stacked",
  size = 48,
  className = "",
}: {
  label: string;
  layout?: "stacked" | "inline";
  size?: number;
  className?: string;
}) {
  const [waitedMs, setWaitedMs] = useState(0);

  useEffect(() => {
    if (!IS_HOSTED_DEMO) return;
    const started = Date.now();
    const timer = window.setInterval(
      () => setWaitedMs(Date.now() - started),
      1000,
    );
    return () => window.clearInterval(timer);
  }, []);

  const waking = IS_HOSTED_DEMO && waitedMs >= WAKE_HINT_AFTER_MS;
  const stacked = layout === "stacked";

  return (
    <div
      role="status"
      aria-live="polite"
      className={`flex ${stacked ? "flex-col items-center text-center" : "items-center gap-3"} ${className}`}
    >
      <BouncingDots
        duration={470}
        size={stacked ? size : Math.min(size, 28)}
        className="text-teal"
      />
      <div className={stacked ? "mt-5" : ""}>
        <p className="text-sm font-medium text-ink">{label}</p>
        {waking && (
          <p className="mt-2 max-w-sm text-sm leading-6 text-ink-muted">
            The demo server sleeps when nobody is using it and is starting up
            now. This can take up to a minute.{" "}
            <span className="tabular-nums text-ink-faint">
              {Math.round(waitedMs / 1000)} s
            </span>
          </p>
        )}
      </div>
    </div>
  );
}
