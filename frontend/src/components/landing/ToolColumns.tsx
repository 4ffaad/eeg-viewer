"use client";

import { useRef } from "react";
import type { CSSProperties, ReactNode } from "react";
import Image from "next/image";
import { motion, useScroll, useTransform } from "motion/react";
import type { MotionValue } from "motion/react";
import { HugeiconsIcon } from "@hugeicons/react";
import { PlayIcon } from "@hugeicons/core-free-icons";

/*
 * The four workspace tools as cards that stack as you scroll: each sticks a
 * little lower than the last, and the ones underneath shrink back as the
 * next slides over them. Intake and the viewer are real screenshots of the
 * app; flags and video sync are drawn with synthetic values, because the
 * local model run has no scores to show. Loops (`tile-*` in globals.css)
 * only run while the section is on screen and stop under reduced motion.
 */

const TILES: { tag: string; title: string; text: string; art: ReactNode }[] = [
  {
    tag: "Intake",
    title: "EEG intake",
    text: "Choose one patient folder. Recordings, clips and an optional report become one case, encrypted on arrival.",
    art: <Shot src="/landing/intake.webp" width={1400} height={503} />,
  },
  {
    tag: "Review",
    title: "Signal viewer",
    text: "Page through the whole recording on its bipolar channels, with timing, gaps and annotations kept.",
    art: <Shot src="/landing/viewer-trace.webp" width={1200} height={568} />,
  },
  {
    tag: "Scores",
    title: "Flagged windows",
    text: "Every four-second window gets a score. High scores are a prompt to look, not a diagnosis.",
    art: <FlagsArt />,
  },
  {
    tag: "Video",
    title: "Video sync",
    text: "Clips play on the EEG clock. Where no camera was recording, the gap stays visible.",
    art: <VideoArt />,
  },
];

export function ToolColumns() {
  const ref = useRef<HTMLOListElement>(null);
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ["start start", "end end"],
  });

  return (
    <ol ref={ref} data-play className="tile-grid relative">
      {TILES.map((tile, index) => (
        <StackCard
          key={tile.title}
          tile={tile}
          index={index}
          progress={scrollYProgress}
        />
      ))}
    </ol>
  );
}

function StackCard({
  tile,
  index,
  progress,
}: {
  tile: (typeof TILES)[number];
  index: number;
  progress: MotionValue<number>;
}) {
  const count = TILES.length;
  // Cards under the top one shrink a little more for each card above them.
  const scale = useTransform(
    progress,
    [index / count, 1],
    [1, 1 - (count - 1 - index) * 0.04],
  );

  return (
    <li
      className="sticky h-[min(46rem,92svh)] pt-[var(--stack-top)] md:h-[40rem]"
      style={
        { "--stack-top": `${5 + index * 1.1}rem`, top: 0 } as CSSProperties
      }
    >
      <motion.article
        style={{ scale }}
        className="grid origin-top overflow-hidden rounded-[28px] bg-white shadow-[0_0_0_1px_rgba(0,0,0,0.05),0_-12px_40px_-24px_rgba(0,0,0,0.18)] md:h-[30rem] md:grid-cols-[1fr_1.15fr]"
      >
        <div className="flex flex-col p-8 sm:p-10">
          <span className="inline-flex w-max items-center gap-2 rounded-[10px] border border-[#1d1d1f] px-3 py-1 text-[13px] font-medium text-[#1d1d1f]">
            <span className="size-2 rounded-[2px] bg-[#1d1d1f]" />
            {String(index + 1).padStart(2, "0")} · {tile.tag}
          </span>
          <h3 className="mt-8 text-[clamp(1.6rem,2.6vw,2.1rem)] font-semibold leading-tight tracking-[-0.02em] text-[#1d1d1f] md:mt-auto">
            {tile.title}
          </h3>
          <p className="mt-3 max-w-sm text-pretty text-[17px] leading-[1.47] tracking-[-0.022em] text-[#6e6e73]">
            {tile.text}
          </p>
        </div>
        <div
          aria-hidden
          className="relative h-[17rem] bg-[#f5f5f7] bg-[radial-gradient(rgba(0,0,0,0.12)_1px,transparent_1px)] [background-size:16px_16px] md:h-auto"
        >
          {tile.art}
        </div>
      </motion.article>
    </li>
  );
}

/** A real app screenshot entering from the lower right of the card. */
function Shot({
  src,
  width,
  height,
}: {
  src: string;
  width: number;
  height: number;
}) {
  return (
    <div className="absolute bottom-0 left-8 right-0 top-8 overflow-hidden rounded-tl-[14px] shadow-[0_0_0_1px_rgba(0,0,0,0.07)] sm:left-9">
      <Image
        src={src}
        alt=""
        width={width}
        height={height}
        sizes="(min-width: 768px) 520px, 90vw"
        className="h-auto w-[34rem] max-w-none"
      />
    </div>
  );
}

const SCORES = [
  0.12, 0.16, 0.1, 0.18, 0.22, 0.2, 0.34, 0.62, 0.81, 0.77, 0.4, 0.18, 0.14,
  0.2, 0.16, 0.11,
];

function FlagsArt() {
  return (
    <div className="absolute inset-x-8 bottom-8 top-14 sm:inset-x-9">
      <div className="relative flex h-full items-end gap-[5px] border-b border-[#d2d2d7]">
        <span className="absolute inset-x-0 top-1/2 border-t border-dashed border-[#d2d2d7]" />
        <span className="absolute right-0 top-1/2 -translate-y-full pb-1 text-[12px] text-[#6e6e73]">
          Review at 0.50
        </span>
        {SCORES.map((score, i) => (
          <span
            key={i}
            className={`tile-bar flex-1 rounded-t-[3px] ${score >= 0.5 ? "bg-[#c97a00]" : "bg-[#0071e3]/25"}`}
            style={{ height: `${score * 100}%`, "--i": i } as CSSProperties}
          />
        ))}
        <span className="tile-flagbox absolute bottom-[-4px] left-[41%] top-[-14px] w-[20%] rounded-md border border-dashed border-[#c97a00]" />
      </div>
      <span className="tile-pop absolute left-[54%] top-[-2.6rem] flex -translate-x-1/2 items-center gap-1.5 whitespace-nowrap rounded-full bg-[#1d1d1f] px-3 py-1.5 text-[12px] font-medium text-white">
        <span className="size-1.5 rounded-full bg-[#ffb340]" />
        00:12:02
        <span className="font-normal text-white/60">score 0.81</span>
      </span>
      <p className="absolute -bottom-6 left-0 text-[12px] text-[#6e6e73]">
        Synthetic development scores
      </p>
    </div>
  );
}

function VideoArt() {
  return (
    <div className="absolute inset-x-8 bottom-6 top-6 sm:inset-x-9">
      <div className="tile-frame relative mx-auto h-[6.5rem] w-[11.5rem] overflow-hidden rounded-[12px] bg-[#1d1d1f]">
        <span className="absolute left-2.5 top-2 text-[11px] text-white/70">
          Camera 1 · clip 07
        </span>
        <span className="absolute inset-0 grid place-items-center">
          <span className="grid size-9 place-items-center rounded-full bg-white/15 text-white">
            <HugeiconsIcon icon={PlayIcon} className="size-4" strokeWidth={2} />
          </span>
        </span>
      </div>
      <span className="tile-gap absolute left-1/2 top-9 -translate-x-1/2 whitespace-nowrap rounded-full bg-white px-3 py-1.5 text-[12px] font-medium text-[#1d1d1f] shadow-[0_0_0_1px_rgba(0,0,0,0.08)]">
        No video here
      </span>
      <div className="relative mt-5">
        <div className="flex items-center gap-2">
          <span className="w-10 text-[12px] text-[#6e6e73]">EEG</span>
          <span className="h-2 flex-1 rounded-full bg-[#0071e3]/70" />
        </div>
        <div className="mt-2.5 flex items-center gap-2">
          <span className="w-10 text-[12px] text-[#6e6e73]">Video</span>
          <span className="relative h-2 flex-1">
            <span className="absolute inset-y-0 left-0 w-[44%] rounded-full bg-[#1d1d1f]/55" />
            <span className="absolute inset-y-0 left-[44%] w-[16%] border-y border-dashed border-[#d2d2d7]" />
            <span className="absolute inset-y-0 left-[60%] right-0 rounded-full bg-[#1d1d1f]/55" />
          </span>
        </div>
        <div className="pointer-events-none absolute -bottom-1.5 -top-1.5 left-12 right-0">
          <span className="tile-playhead absolute inset-y-0 left-0 w-px bg-[#1d1d1f]">
            <span className="absolute -left-[3px] -top-1 size-[7px] rounded-full bg-[#1d1d1f]" />
          </span>
        </div>
      </div>
      <p className="mt-4 flex justify-between text-[12px] text-[#6e6e73]">
        <span>On the EEG clock</span>
        <span className="tabular-nums">00:12:03</span>
      </p>
    </div>
  );
}
