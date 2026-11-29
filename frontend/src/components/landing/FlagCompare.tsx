import { tracePath } from "./signal";

/*
 * Illustrates "a score is a reason to look, not an answer": two four-second
 * windows from the same synthetic recording, one over the review threshold and
 * one under it, both drawn from the full signal. Synthetic data only.
 */

const WIDTH = 260;
const ROW = 26;
const ROWS = 4;

function WindowCard({
  time,
  score,
  flagged,
  seed,
  burst,
  note,
}: {
  time: string;
  score: string;
  flagged: boolean;
  seed: number;
  burst?: readonly [number, number];
  note: string;
}) {
  return (
    <div
      className={`rounded-2xl border p-4 ${
        flagged
          ? "border-[#e3b341]/45 bg-[#e3b341]/[0.06]"
          : "border-white/10 bg-white/[0.02]"
      }`}
    >
      <div className="flex items-baseline justify-between gap-3 text-[13px]">
        <span className="font-mono tabular-nums text-[#c9d2de]">{time}</span>
        <span className={flagged ? "text-[#e3b341]" : "text-[#8a94a3]"}>
          {flagged ? "Flagged" : "Not flagged"} ·{" "}
          <span className="font-mono tabular-nums">{score}</span>
        </span>
      </div>
      <svg
        viewBox={`0 0 ${WIDTH} ${ROW * ROWS}`}
        className="mt-4 block h-auto w-full"
        aria-hidden
      >
        {Array.from({ length: ROWS }, (_, index) => (
          <path
            key={index}
            d={tracePath({
              seed: seed + index * 29,
              width: WIDTH,
              height: ROW,
              amplitude: 0.4,
              burst: index === 3 ? undefined : burst,
            })}
            transform={`translate(0 ${index * ROW})`}
            fill="none"
            stroke={flagged ? "#8cc0ff" : "#a5b4c8"}
            strokeOpacity={flagged ? 0.9 : 0.65}
            strokeWidth="1"
          />
        ))}
      </svg>
      <p className="mt-4 text-pretty text-[14px] leading-6 text-[#8a94a3]">
        {note}
      </p>
    </div>
  );
}

export function FlagCompare() {
  return (
    <figure>
      <div className="grid gap-3 sm:grid-cols-2">
        <WindowCard
          time="00:12:02 – 00:12:06"
          score="0.81"
          flagged
          seed={311}
          burst={[0.15, 0.9]}
          note="Over the review threshold. Open it and read the channels before deciding anything."
        />
        <WindowCard
          time="00:31:40 – 00:31:44"
          score="0.21"
          flagged={false}
          seed={523}
          burst={[0.55, 0.75]}
          note="Under the threshold, with a short burst the model scored low. No flag is not a clean result."
        />
      </div>
      <figcaption className="mt-3 text-[13px] text-[#8a94a3]">
        Synthetic windows and development scores, for illustration.
      </figcaption>
    </figure>
  );
}
