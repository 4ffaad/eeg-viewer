"use client";

import { motion } from "motion/react";

/*
 * One recording, scored: KPI tiles, the window score across 24 h (draws
 * in), and the flagged windows as a table. The window count is plain
 * arithmetic (4 s windows every 2 s over 24 h); the score line and flags
 * are synthetic, and the caption says so. Pattern after React Bits Pro
 * "Stats 20"; written here, no code copied.
 */

const HOURS = 24;
const WINDOW_S = 4;
const STRIDE_S = 2;
const WINDOWS = (HOURS * 3600 - WINDOW_S) / STRIDE_S + 1; // 43,199
const POINTS = 240;
const THRESHOLD = 0.5;

const PEAKS = [
  { at: 0.11, score: 0.81, from: "02:38:14", to: "02:38:18" },
  { at: 0.57, score: 0.66, from: "13:41:06", to: "13:41:10" },
  { at: 0.8, score: 0.58, from: "19:12:42", to: "19:12:46" },
];

const KPIS = [
  {
    value: WINDOWS.toLocaleString("en-US"),
    label: "Windows scored",
    note: "4 s windows, 2 s stride, 24 h",
  },
  {
    value: String(PEAKS.length),
    label: "Windows flagged",
    note: "Score at or above 0.50",
  },
  {
    value: `${PEAKS.length * WINDOW_S} s`,
    label: "EEG to read first",
    note: `${PEAKS.length} flagged windows × 4 s each`,
  },
  {
    value: Math.max(...PEAKS.map((peak) => peak.score)).toFixed(2),
    label: "Highest score",
    note: `At ${PEAKS[0].from}`,
  },
];

function scores() {
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  return Array.from({ length: POINTS }, (_, i) => {
    const t = i / (POINTS - 1);
    let value = 0.16 + Math.sin(t * 19) * 0.03 + (random() - 0.5) * 0.09;
    for (const peak of PEAKS)
      value += (peak.score - 0.18) * Math.exp(-(((t - peak.at) / 0.008) ** 2));
    return Math.max(0.03, Math.min(0.95, value));
  });
}

const W = 720;
const H = 240;
const PAD = 36; // room for the y-axis labels
const x = (t: number) => PAD + t * (W - PAD);
const y = (v: number) => H - v * H;
const LINE = scores()
  .map(
    (v, i) =>
      `${i ? "L" : "M"}${x(i / (POINTS - 1)).toFixed(1)} ${y(v).toFixed(1)}`,
  )
  .join(" ");

const ease = [0.22, 1, 0.36, 1] as const;

export function StatsStory() {
  return (
    <div>
      <div className="grid gap-6 lg:grid-cols-[1.2fr_1fr] lg:items-end">
        <h2 className="text-balance text-[clamp(2.2rem,4.6vw,3.5rem)] font-semibold leading-[1.07] tracking-[-0.025em] text-(--l-ink)">
          24 hours of EEG. 12 seconds to read first.
        </h2>
        <p className="max-w-md text-pretty text-[17px] leading-[1.47] tracking-[-0.02em] text-(--l-muted)">
          One day-long recording, scored window by window. A score is a reason
          to look, not an answer: an unflagged window is not a clean result, and
          every window stays readable.
        </p>
      </div>

      <dl className="mt-12 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {KPIS.map((kpi) => (
          <div
            key={kpi.label}
            className="rounded-[20px] bg-(--l-card) p-5 sm:p-6"
          >
            <dt className="text-[13px] font-medium text-(--l-muted)">
              {kpi.label}
            </dt>
            <dd className="mt-2 text-[clamp(1.8rem,3.4vw,2.5rem)] font-semibold leading-none tracking-[-0.03em] tabular-nums text-(--l-ink)">
              {kpi.value}
            </dd>
            <dd className="mt-2 text-[12px] text-(--l-muted)">{kpi.note}</dd>
          </div>
        ))}
      </dl>

      <div className="mt-3 grid gap-3 lg:grid-cols-[1.7fr_1fr]">
        <figure className="rounded-[20px] bg-(--l-card) p-5 sm:p-7">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-[15px] font-semibold text-(--l-ink)">
              Window score over 24 h
            </p>
            <div className="flex items-center gap-4 text-[12px] text-(--l-muted)">
              <span className="flex items-center gap-1.5">
                <span className="h-0.5 w-4 rounded bg-[#0071e3]" /> Score
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-4 border-t border-dashed border-[#c97a00]" />
                Review threshold
              </span>
              <span className="flex items-center gap-1.5">
                <span className="size-2 rounded-full bg-[#c97a00]" /> Flagged
              </span>
            </div>
          </div>
          <svg
            viewBox={`0 -14 ${W + 8} ${H + 44}`}
            className="mt-5 w-full overflow-visible"
            role="img"
            aria-label="Synthetic window score across a 24-hour recording. Three windows cross the 0.50 review threshold, at 02:38, 13:41 and 19:12."
          >
            {[0, 0.5, 1].map((tick) => (
              <g key={tick}>
                <line
                  x1={PAD}
                  x2={W}
                  y1={y(tick)}
                  y2={y(tick)}
                  className={
                    tick === THRESHOLD
                      ? "stroke-[#c97a00]"
                      : "stroke-(--l-hair)"
                  }
                  strokeDasharray={tick === THRESHOLD ? "4 5" : undefined}
                />
                <text
                  x={PAD - 8}
                  y={y(tick) + 4}
                  textAnchor="end"
                  className="fill-(--l-muted) text-[12px] tabular-nums"
                >
                  {tick.toFixed(1)}
                </text>
              </g>
            ))}
            {["00:00", "06:00", "12:00", "18:00", "24:00"].map((label, i) => (
              <text
                key={label}
                x={x(i / 4)}
                y={H + 24}
                textAnchor={i === 0 ? "start" : i === 4 ? "end" : "middle"}
                className="fill-(--l-muted) text-[12px] tabular-nums"
              >
                {label}
              </text>
            ))}
            <motion.path
              d={LINE}
              fill="none"
              strokeWidth={1.75}
              strokeLinejoin="round"
              className="stroke-[#0071e3]"
              initial={{ pathLength: 0 }}
              whileInView={{ pathLength: 1 }}
              viewport={{ once: true, amount: 0.5 }}
              transition={{ duration: 1.8, ease }}
            />
            {PEAKS.map((peak) => (
              <motion.g
                key={peak.from}
                initial={{ opacity: 0, y: 6 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.5 }}
                transition={{ delay: 0.5 + peak.at * 1.4, duration: 0.4, ease }}
              >
                <circle
                  cx={x(peak.at)}
                  cy={y(peak.score)}
                  r={4.5}
                  className="fill-[#c97a00]"
                />
                <text
                  x={x(peak.at)}
                  y={y(peak.score) - 10}
                  textAnchor="middle"
                  className="fill-(--l-ink) text-[12px] font-medium tabular-nums"
                >
                  {peak.score.toFixed(2)}
                </text>
              </motion.g>
            ))}
          </svg>
        </figure>

        <div className="rounded-[20px] bg-(--l-card) p-5 sm:p-7">
          <p className="text-[15px] font-semibold text-(--l-ink)">
            Flagged windows
          </p>
          <table className="mt-4 w-full text-left text-[14px] tabular-nums">
            <thead>
              <tr className="text-[12px] text-(--l-muted)">
                <th className="pb-2 font-medium">#</th>
                <th className="pb-2 font-medium">Window</th>
                <th className="pb-2 text-right font-medium">Score</th>
              </tr>
            </thead>
            <tbody>
              {[...PEAKS]
                .sort((a, b) => b.score - a.score)
                .map((peak, i) => (
                  <tr key={peak.from} className="border-t border-(--l-hair)">
                    <td className="py-3 text-(--l-muted)">{i + 1}</td>
                    <td className="py-3 text-(--l-ink)">
                      {peak.from}
                      <span className="text-(--l-muted)"> to {peak.to}</span>
                    </td>
                    <td className="py-3 text-right font-semibold text-[#c97a00]">
                      {peak.score.toFixed(2)}
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
          <p className="mt-4 border-t border-(--l-hair) pt-4 text-[13px] leading-[1.45] text-(--l-muted)">
            Highest score first. Each row opens the window on all 18 channels,
            with any matched video.
          </p>
        </div>
      </div>

      <p className="mt-4 text-[12px] text-(--l-muted)">
        Illustration with synthetic development scores, not a measured result.
        The window count is arithmetic: 4 s windows every 2 s over 24 h.
      </p>
    </div>
  );
}
