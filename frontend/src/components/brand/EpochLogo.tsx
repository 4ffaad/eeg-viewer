import { cn } from "@/lib/utils";

/*
 * Epoch "Half-step" mark: the current window (accent) has stepped forward by
 * half its width; the half it left behind is the previous window. That is the
 * model's reading: four-second windows, two-second stride. Masters live in
 * docs/design/logo/kit/ (256 grid; this is the same geometry).
 */
export const EPOCH_BACK =
  "M60 68H92V188H60A30 30 0 0 1 30 158V98A30 30 0 0 1 60 68Z";
export const EPOCH_FRONT =
  "M136 68H196A30 30 0 0 1 226 98V158A30 30 0 0 1 196 188H136A30 30 0 0 1 106 158V98A30 30 0 0 1 136 68Z";

/**
 * `animate` plays the stride once: the window appears where the previous one
 * was, then steps right and uncovers the half it leaves behind. CSS only
 * (keyframes in globals.css); static under prefers-reduced-motion.
 */
export function EpochMark({
  className,
  animate = false,
  accent = "var(--epoch-accent, #4c9aff)",
}: {
  className?: string;
  animate?: boolean;
  accent?: string;
}) {
  return (
    <svg
      viewBox="16 16 224 224"
      className={cn("shrink-0", className)}
      aria-hidden
    >
      <path
        d={EPOCH_BACK}
        fill="currentColor"
        className={animate ? "epoch-back" : undefined}
      />
      <path
        d={EPOCH_FRONT}
        fill={accent}
        className={animate ? "epoch-front" : undefined}
      />
    </svg>
  );
}

/** Mark plus lowercase wordmark. */
export function EpochLogo({
  className,
  markClassName,
  animate = false,
}: {
  className?: string;
  markClassName?: string;
  animate?: boolean;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-2 font-medium tracking-[-0.04em]",
        className,
      )}
    >
      <EpochMark className={cn("size-7", markClassName)} animate={animate} />
      <span className={animate ? "epoch-word" : undefined}>epoch</span>
    </span>
  );
}
