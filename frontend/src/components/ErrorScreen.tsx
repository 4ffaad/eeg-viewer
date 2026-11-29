import type { ReactNode } from "react";
import { EPOCH_BACK, EPOCH_FRONT } from "@/components/brand/EpochLogo";
import { cn } from "@/lib/utils";

/**
 * Shared layout for the app's error pages (404, runtime error, root crash).
 * Light workspace style so it sits naturally inside the dashboard chrome.
 * The drawing reuses the Half-step mark: the current window is missing (404)
 * or knocked out of line (errors). Never show error messages or stack traces
 * here; only the opaque digest, which matches the server log.
 */
export function ErrorScreen({
  code,
  title,
  body,
  kind,
  actions,
  reference,
  className,
}: {
  code: string;
  title: string;
  body: ReactNode;
  kind: "missing" | "broken";
  actions: ReactNode;
  reference?: string;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "mx-auto grid min-h-[60vh] w-full max-w-3xl items-center gap-10 px-6 py-16 sm:grid-cols-[auto_1fr] sm:gap-14",
        className,
      )}
    >
      <ErrorMark kind={kind} />
      <div>
        <p className="font-mono text-sm tabular-nums text-ink-faint">
          Error {code}
        </p>
        <h1 className="mt-2 text-balance text-[clamp(1.8rem,4vw,2.5rem)] font-semibold leading-tight tracking-[-0.035em] text-ink">
          {title}
        </h1>
        <div className="mt-4 max-w-[60ch] space-y-3 text-[0.98rem] leading-7 text-ink-muted">
          {body}
        </div>
        <div className="mt-8 flex flex-wrap gap-3">{actions}</div>
        {reference && (
          <p className="mt-8 text-xs leading-5 text-ink-faint">
            Reference for the server log:{" "}
            <code className="font-mono select-all">{reference}</code>
          </p>
        )}
      </div>
    </div>
  );
}

function ErrorMark({ kind }: { kind: "missing" | "broken" }) {
  return (
    <svg
      viewBox="16 16 224 224"
      className="size-28 text-ink sm:size-36"
      aria-hidden
    >
      <path d={EPOCH_BACK} fill="currentColor" />
      {kind === "missing" ? (
        <path
          d={EPOCH_FRONT}
          fill="none"
          stroke="var(--color-teal, #3978bd)"
          strokeWidth="7"
          strokeDasharray="16 13"
          transform="translate(3.5 3.5) scale(0.966)"
        />
      ) : (
        <path
          d={EPOCH_FRONT}
          fill="var(--color-teal, #3978bd)"
          transform="rotate(14 166 188) translate(4 6)"
        />
      )}
    </svg>
  );
}
