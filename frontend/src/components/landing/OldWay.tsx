"use client";

import { useRef } from "react";
import type { MotionValue } from "motion/react";
import {
  motion,
  useReducedMotion,
  useScroll,
  useTransform,
} from "motion/react";

/*
 * "The old way": a paragraph that lights up word by word as it scrolls
 * through the viewport, with paper artifacts of manual review drifting at the
 * edges. Every artifact is drawn in HTML/SVG with made-up values.
 */

const BEFORE =
  "For years, reviewing a long EEG has meant paging through hours of trace by hand, then hunting for the matching video by timestamp.";
const AFTER =
  "Epoch puts every flagged window next to the signal and the clip it came from.";

export function OldWay() {
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ["start 0.8", "end 0.45"],
  });
  const driftUp = useTransform(scrollYProgress, [0, 1], [60, -60]);
  const driftDown = useTransform(scrollYProgress, [0, 1], [-40, 50]);

  const words = [
    ...BEFORE.split(" ").map((word) => ({ word, after: false })),
    ...AFTER.split(" ").map((word) => ({ word, after: true })),
  ];
  const step = 1 / words.length;

  return (
    <section
      aria-labelledby="old-way-heading"
      className="relative overflow-hidden py-28 sm:py-40"
    >
      <motion.div
        aria-hidden
        style={reduce ? undefined : { y: driftUp }}
        className="pointer-events-none absolute -left-24 top-24 hidden w-[22rem] lg:block xl:-left-10"
      >
        <LegacyViewer />
      </motion.div>
      <motion.div
        aria-hidden
        style={reduce ? undefined : { y: driftDown }}
        className="pointer-events-none absolute -left-16 bottom-36 hidden w-[17rem] lg:block xl:left-6"
      >
        <TimestampLog />
      </motion.div>
      <motion.div
        aria-hidden
        style={reduce ? undefined : { y: driftDown }}
        className="pointer-events-none absolute -right-28 top-24 hidden w-[24rem] lg:block xl:-right-12"
      >
        <PaperStrip />
      </motion.div>

      <div ref={ref} className="relative mx-auto max-w-2xl px-5">
        <h2
          id="old-way-heading"
          className="flex items-center gap-2 text-[15px] font-medium text-[#b64400]"
        >
          <span className="size-1.5 rounded-full bg-[#b64400]" aria-hidden />
          The old way
        </h2>
        <p className="sr-only">
          {BEFORE} {AFTER}
        </p>
        <p
          aria-hidden
          className="mt-6 text-[clamp(1.7rem,3.6vw,2.6rem)] font-semibold leading-[1.16] tracking-[-0.022em]"
        >
          {words.map(({ word, after }, index) => (
            <span key={index}>
              {after && index === words.findIndex((item) => item.after) && (
                <span className="block h-[0.9em]" />
              )}
              <Word
                progress={scrollYProgress}
                range={[index * step, index * step + step * 2]}
                reduce={!!reduce}
                className={after ? "text-(--l-link)" : "text-(--l-ink)"}
              >
                {word}
              </Word>{" "}
            </span>
          ))}
        </p>
      </div>
    </section>
  );
}

function Word({
  children,
  progress,
  range,
  reduce,
  className,
}: {
  children: string;
  progress: MotionValue<number>;
  range: [number, number];
  reduce: boolean;
  className: string;
}) {
  const opacity = useTransform(progress, range, [0.15, 1]);
  return (
    <motion.span className={className} style={reduce ? undefined : { opacity }}>
      {children}
    </motion.span>
  );
}

/** An old desktop review window, crowded with trace. */
function LegacyViewer() {
  return (
    <div className="-rotate-6 overflow-hidden rounded-[3px] border border-[#9aa3ad] bg-[#d4d7db] shadow-[0_30px_60px_-20px_rgba(0,0,0,0.22)]">
      <div className="flex items-center justify-between bg-[linear-gradient(90deg,#24467e,#5a7fb8)] px-2 py-1 text-[11px] text-white">
        <span>Review, page 341 of 1,800</span>
        <span className="flex gap-0.5">
          {[0, 1, 2].map((i) => (
            <span
              key={i}
              className="size-3 border border-[#7d848c] bg-[#d4d7db]"
            />
          ))}
        </span>
      </div>
      <div className="flex gap-3 px-2 py-1 text-[10px] text-[#2d3238]">
        <span>File</span>
        <span>Montage</span>
        <span>Page</span>
        <span>Video</span>
      </div>
      <svg
        viewBox="0 0 320 170"
        className="m-1.5 mt-0 block w-[calc(100%-12px)] border border-[#7d848c] bg-(--l-card)"
      >
        {Array.from({ length: 16 }, (_, row) => (
          <path
            key={row}
            d={jagged(row, 320, 3.2)}
            transform={`translate(0 ${8 + row * 10})`}
            fill="none"
            stroke="#1c1f24"
            strokeWidth="0.6"
          />
        ))}
      </svg>
    </div>
  );
}

/** A handwritten list of timestamps to cross-check. */
function TimestampLog() {
  const rows = [
    ["01:12:44", "clip 07?"],
    ["01:31:02", "no video"],
    ["02:05:18", "check again"],
    ["02:48:51", "clip 11"],
  ];
  return (
    <div className="rotate-3 rounded-[2px] bg-[#f4f1ea] p-4 pb-5 font-[family-name:var(--font-hand)] text-[19px] leading-7 text-[#2b3a67] shadow-[0_30px_60px_-20px_rgba(0,0,0,0.22)] [background-image:linear-gradient(#b9c6dd_1px,transparent_1px)] [background-position:0_10px] [background-size:100%_28px]">
      {rows.map(([time, note], index) => (
        <div key={time} className="flex justify-between gap-4">
          <span className={index === 1 ? "line-through" : undefined}>
            {time}
          </span>
          <span>{note}</span>
        </div>
      ))}
    </div>
  );
}

/** A strip of printed EEG paper with a sticky note on top. */
function PaperStrip() {
  return (
    <div className="relative rotate-6">
      <div className="overflow-hidden rounded-[2px] bg-[#fbfaf6] shadow-[0_30px_60px_-20px_rgba(0,0,0,0.22)] [background-image:linear-gradient(#f2c9c4_1px,transparent_1px),linear-gradient(90deg,#f2c9c4_1px,transparent_1px)] [background-size:12px_12px]">
        <svg viewBox="0 0 360 220" className="block w-full">
          {Array.from({ length: 9 }, (_, row) => (
            <path
              key={row}
              d={jagged(row + 20, 360, row === 4 ? 8 : 4)}
              transform={`translate(0 ${20 + row * 22})`}
              fill="none"
              stroke="#22252b"
              strokeWidth="0.9"
            />
          ))}
          <ellipse
            cx="214"
            cy="108"
            rx="46"
            ry="30"
            fill="none"
            stroke="#c2412d"
            strokeWidth="1.6"
            transform="rotate(-6 214 108)"
          />
        </svg>
      </div>
      <div className="absolute -bottom-10 left-6 w-40 -rotate-[9deg] bg-[#f5d76e] p-3 font-[family-name:var(--font-hand)] text-[20px] leading-6 text-[#3b3320] shadow-[0_18px_30px_-12px_rgba(0,0,0,0.2)]">
        Find the video for 00:12:02
      </div>
    </div>
  );
}

function jagged(seed: number, width: number, amplitude: number) {
  let d = "M0 0";
  for (let x = 0; x <= width; x += 3) {
    const y =
      Math.sin(x * 0.31 + seed * 1.3) * amplitude * 0.6 +
      Math.sin(x * 0.83 + seed) * amplitude * 0.4;
    d += ` L${x} ${y.toFixed(1)}`;
  }
  return d;
}
