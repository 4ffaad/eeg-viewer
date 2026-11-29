import { tracePath } from "./signal";

/* The 18 bipolar channels of the model contract (double banana). */
const CHANNELS = [
  "Fp1-F7",
  "F7-T3",
  "T3-T5",
  "T5-O1",
  "Fp2-F8",
  "F8-T4",
  "T4-T6",
  "T6-O2",
  "Fp1-F3",
  "F3-C3",
  "C3-P3",
  "P3-O1",
  "Fp2-F4",
  "F4-C4",
  "C4-P4",
  "P4-O2",
  "Fz-Cz",
  "Cz-Pz",
] as const;

/*
 * One 10 s page, 00:11:58 to 00:12:08. The highlighted 4 s window is
 * 00:12:02 to 00:12:06, i.e. 40% to 80% of the page, and matches the top flag.
 * The synthetic burst runs a little either side of it.
 */
const WINDOW = [0.4, 0.8] as const;
const BURST = [0.36, 0.86] as const;

/** Development scores for every window of the recording (synthetic). */
const SCORES = [
  0.08, 0.11, 0.07, 0.14, 0.1, 0.09, 0.18, 0.12, 0.2, 0.16, 0.13, 0.22, 0.19,
  0.34, 0.62, 0.81, 0.77, 0.46, 0.21, 0.15, 0.12, 0.09, 0.11, 0.08,
] as const;
/** Windows that start on this page: 11:58, 12:00, 12:02, 12:04. */
const ON_PAGE = [13, 16] as const;

const FLAGS = [
  ["00:12:02", "00:12:06", "0.81"],
  ["00:12:04", "00:12:08", "0.77"],
  ["00:12:00", "00:12:04", "0.62"],
] as const;

function Traces({
  channels,
  width,
  row,
  label,
  fontSize,
}: {
  channels: readonly string[];
  width: number;
  row: number;
  label: number;
  fontSize: number;
}) {
  const height = channels.length * row;
  return (
    <svg
      viewBox={`0 0 ${width + label} ${height}`}
      className="block h-auto w-full"
      aria-hidden
    >
      <rect
        x={label + width * WINDOW[0]}
        y={0.5}
        width={width * (WINDOW[1] - WINDOW[0])}
        height={height - 1}
        fill="rgba(227,179,65,0.1)"
        stroke="rgba(227,179,65,0.6)"
        strokeDasharray="4 4"
      />
      {channels.map((name, index) => (
        <g key={name} transform={`translate(0 ${index * row})`}>
          <text
            x={6}
            y={row / 2 + fontSize / 3}
            fill="#8a94a3"
            fontSize={fontSize}
            fontFamily="var(--font-plex-mono), ui-monospace, monospace"
          >
            {name}
          </text>
          <path
            d={tracePath({
              seed: 97 + index * 31,
              width,
              height: row,
              amplitude: 0.36,
              burst: index % 4 === 3 ? undefined : BURST,
            })}
            transform={`translate(${label} 0)`}
            fill="none"
            stroke={index < 4 ? "#8cc0ff" : "#a5b4c8"}
            strokeOpacity={index < 4 ? 0.95 : 0.55}
            strokeWidth="1"
          />
        </g>
      ))}
    </svg>
  );
}

/**
 * A static, synthetic picture of the review workspace: waveform with the
 * flagged window, the recording's score strip and the flag list. The times,
 * window width and channel count agree with each other. No patient data.
 */
export function ProductMock() {
  return (
    <div
      className="overflow-hidden rounded-2xl border border-white/10 bg-[#0b1017]"
      role="img"
      aria-label="Illustration of the Epoch review workspace: 18 synthetic EEG channels on a 10-second page, the flagged window from 00:12:02 to 00:12:06 highlighted, and a list of development scores"
    >
      <div className="flex items-center gap-3 border-b border-white/10 px-4 py-3 text-[13px]">
        <span className="hidden gap-1.5 sm:flex" aria-hidden>
          <i className="size-2.5 rounded-full bg-white/15" />
          <i className="size-2.5 rounded-full bg-white/15" />
          <i className="size-2.5 rounded-full bg-white/15" />
        </span>
        <span className="whitespace-nowrap text-[#eef2f7]">Demo case 01</span>
        <span className="hidden whitespace-nowrap text-[#8a94a3] sm:inline">
          / Recording 2 of 3
        </span>
        <span className="ml-auto whitespace-nowrap rounded-full border border-[#e3b341]/40 px-2.5 py-1 text-[12px] leading-none text-[#e3b341]">
          <span className="sm:hidden">Synthetic</span>
          <span className="hidden sm:inline">Synthetic development scores</span>
        </span>
      </div>

      <div className="grid md:grid-cols-[1fr_15rem]">
        <div className="min-w-0 border-white/10 md:border-r">
          <div className="flex items-center gap-4 border-b border-white/10 px-4 py-2 font-mono text-[12px] tabular-nums text-[#8a94a3]">
            <span>00:11:58</span>
            <span className="hidden sm:inline">10 s page</span>
            <span className="hidden sm:inline">18 ch · 256 Hz</span>
            <span className="sm:hidden">6 of 18 ch</span>
            <span className="ml-auto">00:12:08</span>
          </div>
          <div className="hidden sm:block">
            <Traces
              channels={CHANNELS}
              width={720}
              row={20}
              label={60}
              fontSize={10}
            />
          </div>
          <div className="sm:hidden">
            <Traces
              channels={CHANNELS.slice(0, 6)}
              width={300}
              row={30}
              label={52}
              fontSize={11}
            />
          </div>
          <div className="border-t border-white/10 px-4 py-3">
            <div className="flex h-10 items-end gap-[3px]" aria-hidden>
              {SCORES.map((score, index) => (
                <span
                  key={index}
                  className={`flex-1 rounded-sm ${
                    score >= 0.5 ? "bg-[#e3b341]" : "bg-[#4c9aff]/45"
                  } ${
                    index >= ON_PAGE[0] && index <= ON_PAGE[1]
                      ? "outline outline-1 outline-offset-1 outline-white/40"
                      : ""
                  }`}
                  style={{ height: `${Math.max(score * 100, 8)}%` }}
                />
              ))}
            </div>
            <div className="mt-2 flex justify-between gap-4 text-[12px] text-[#8a94a3]">
              <span>Window scores, whole recording; outlined on this page</span>
              <span className="hidden whitespace-nowrap sm:inline">
                Review at <span className="font-mono tabular-nums">0.50</span>
              </span>
            </div>
          </div>
        </div>

        <aside className="hidden flex-col gap-3 p-4 text-[13px] md:flex">
          <p className="text-[#eef2f7]">Flagged for review</p>
          {FLAGS.map(([start, end, score], index) => (
            <div
              key={start}
              className={
                index === 0
                  ? "rounded-xl border border-[#e3b341]/40 bg-[#e3b341]/10 p-3"
                  : "rounded-xl border border-white/10 p-3"
              }
            >
              <p className="font-mono tabular-nums text-[#c9d2de]">
                {start} – {end}
              </p>
              <p className="mt-1 text-[#8a94a3]">
                Score{" "}
                <span className="font-mono tabular-nums text-[#e3b341]">
                  {score}
                </span>
              </p>
            </div>
          ))}
          <p className="mt-auto leading-5 text-[#8a94a3]">
            Scores are uncalibrated. Check each window against the signal.
          </p>
        </aside>
      </div>
    </div>
  );
}
