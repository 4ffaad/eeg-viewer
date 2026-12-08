import { cn } from "@/lib/utils";

/*
 * Epoch "Overlap" mark: two equal windows, the second stepped forward by half
 * its width. The half they share is cut clear, so the mark is three equal
 * thirds: previous window, shared two seconds, current window (accent). That
 * is the model's reading: four-second windows, two-second stride. Masters
 * live in docs/design/logo/v2/kit/ (256 grid; same geometry).
 */
export const EPOCH_BACK =
  "M72 72H128A28 28 0 0 0 100 100V156A28 28 0 0 0 128 184H72A28 28 0 0 1 44 156V100A28 28 0 0 1 72 72Z";
export const EPOCH_FRONT =
  "M184 72H128A28 28 0 0 1 156 100V156A28 28 0 0 1 128 184H184A28 28 0 0 0 212 156V100A28 28 0 0 0 184 72Z";

/**
 * `animate` plays the split once: a single ink window appears, then the two
 * halves step apart by the stride, the front one takes the accent and the
 * shared half opens up between them. CSS only (keyframes in globals.css);
 * static under prefers-reduced-motion.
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
      <g className={animate ? "epoch-pop" : undefined}>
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
      </g>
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
