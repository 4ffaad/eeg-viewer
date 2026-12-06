"use client";

import { useEffect, useRef, useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  File01Icon,
  LockIcon,
  PlayIcon,
  Video01Icon,
  WaveIcon,
} from "@hugeicons/core-free-icons";
import { EpochMark } from "@/components/brand/EpochLogo";
import { Reveal } from "./Reveal";

/*
 * The four workspace tools as tiles, in workflow order. Each tile shows a
 * small working version of the screen: real labels and synthetic values, with
 * CSS loops (`tile-*` in globals.css) that pause off-screen and stop under
 * reduced motion. Art is drawn on a fixed 360 px stage so the wire paths line
 * up; narrow tiles zoom the stage down.
 */

const TILES: { title: string; text: string; art: ReactNode }[] = [
  {
    title: "EEG intake",
    text: "Drop a patient folder. Recordings, clips and an optional report become one case, encrypted on arrival.",
    art: <IntakeArt />,
  },
  {
    title: "Signal viewer",
    text: "Page through the whole recording on 18 channels, with timing, gaps and annotations kept.",
    art: <ViewerArt />,
  },
  {
    title: "Flagged windows",
    text: "Every four-second window gets a score. High scores are a prompt to look, not a diagnosis.",
    art: <FlagsArt />,
  },
  {
    title: "Video sync",
    text: "Clips play on the EEG clock. Where no camera was recording, the gap stays visible.",
    art: <VideoArt />,
  },
];

export function ToolColumns() {
  const ref = useRef<HTMLUListElement>(null);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const observer = new IntersectionObserver(([entry]) =>
      setPlaying(entry.isIntersecting),
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  return (
    <ul
      ref={ref}
      data-play={playing || undefined}
      className="tile-grid grid gap-3 md:grid-cols-2"
    >
      {TILES.map((tile, index) => (
        <li key={tile.title}>
          <Reveal
            delay={(index % 2) * 0.08}
            className="flex h-full min-h-[25rem] flex-col overflow-hidden rounded-2xl bg-[#0d1117] bg-[radial-gradient(120%_70%_at_0%_0%,rgba(255,255,255,0.035),transparent_60%)] shadow-[inset_0_1px_0_rgba(255,255,255,0.04),inset_0_0_0_1px_rgba(255,255,255,0.05)]"
          >
            <div className="px-6 pt-6 sm:px-7 sm:pt-7">
              <h3 className="text-[18px] font-medium tracking-[-0.01em] text-[#eef2f7]">
                {tile.title}
              </h3>
              <p className="mt-2 max-w-sm text-pretty text-[15px] leading-6 text-[#8a94a3]">
                {tile.text}
              </p>
            </div>
            <div
              aria-hidden
              className="tile-stage-wrap mt-auto flex justify-center px-4 pb-6 pt-8 [container-type:inline-size]"
            >
              <div className="tile-stage relative h-[190px] w-[360px] shrink-0">
                {tile.art}
              </div>
            </div>
          </Reveal>
        </li>
      ))}
    </ul>
  );
}

/* Shared pieces ---------------------------------------------------------- */

function Pulse({ path, i }: { path: string; i: number }) {
  return (
    <span
      className="tile-pulse"
      style={{ offsetPath: `path("${path}")`, "--i": i } as CSSProperties}
    />
  );
}

function Pill({
  children,
  className = "",
  style,
}: {
  children: ReactNode;
  className?: string;
  style?: CSSProperties;
}) {
  return (
    <span
      style={style}
      className={`absolute flex items-center gap-1.5 whitespace-nowrap rounded-full bg-[#eef2f7] px-2.5 py-1 text-[11.5px] font-medium text-[#05070a] shadow-[0_8px_20px_-8px_rgba(0,0,0,0.8)] ${className}`}
    >
      {children}
    </span>
  );
}

function Wires({ paths }: { paths: string[] }) {
  return (
    <svg
      viewBox="0 0 360 190"
      className="absolute inset-0 h-full w-full"
      fill="none"
      stroke="rgba(255,255,255,0.12)"
      strokeWidth="1"
    >
      {paths.map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  );
}

const card =
  "rounded-[10px] bg-[#161c25] shadow-[inset_0_1px_0_rgba(255,255,255,0.06),0_0_0_1px_rgba(255,255,255,0.07),0_18px_40px_-18px_rgba(0,0,0,0.9)]";

/* EEG intake: three sources run into the hub, then into the case. ------- */

const INTAKE_IN = ["M44 42 L150 95", "M34 95 L150 95", "M44 148 L150 95"];
const INTAKE_OUT = "M210 95 L236 95";

function IntakeArt() {
  const sources = [
    { icon: WaveIcon, x: 44, y: 42 },
    { icon: Video01Icon, x: 34, y: 95 },
    { icon: File01Icon, x: 44, y: 148 },
  ];
  return (
    <>
      <Wires paths={[...INTAKE_IN, INTAKE_OUT]} />
      {INTAKE_IN.map((d, i) => (
        <Pulse key={d} path={d} i={i} />
      ))}
      <Pulse path={INTAKE_OUT} i={3} />
      {sources.map(({ icon, x, y }, i) => (
        <span
          key={i}
          className="tile-coin absolute grid size-9 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-[#161c25] text-[#c9d2de] shadow-[inset_0_0_0_1px_rgba(255,255,255,0.12)]"
          style={{ left: x, top: y, "--i": i } as CSSProperties}
        >
          <HugeiconsIcon icon={icon} className="size-4" strokeWidth={1.6} />
        </span>
      ))}
      <span
        className={`absolute left-[150px] top-[65px] grid size-[60px] place-items-center ${card}`}
      >
        <EpochMark className="size-8 text-[#eef2f7]" />
      </span>
      <div
        className={`absolute left-[236px] top-[38px] w-[118px] p-2.5 ${card}`}
      >
        <p className="text-[10px] text-[#8a94a3]">Case 01</p>
        {[
          ["Recordings", "2"],
          ["Clips", "12"],
          ["Report", "1"],
        ].map(([label, value], i) => (
          <p
            key={label}
            className="tile-fact mt-1.5 flex justify-between rounded-md bg-white/[0.04] px-2 py-1 text-[11px] text-[#c9d2de]"
            style={{ "--i": i } as CSSProperties}
          >
            {label}
            <span className="text-[#8a94a3]">{value}</span>
          </p>
        ))}
      </div>
      <Pill className="tile-lock left-[250px] top-[158px]">
        <HugeiconsIcon icon={LockIcon} className="size-3" strokeWidth={2} />
        Encrypted
      </Pill>
    </>
  );
}

/* Signal viewer: a mini viewer with labelled channels scrolling. ------- */

const CHANNELS = ["Fp1-F7", "F7-T3", "T3-T5", "T5-O1", "Fp2-F8", "F8-T4"];

function trace(seed: number, width: number, spike = false) {
  let d = "M0 8";
  for (let x = 0; x <= width; x += 3) {
    const burst = spike && x % 240 > 120 && x % 240 < 175;
    const y =
      8 +
      Math.sin(x * 0.23 + seed) * 2.2 +
      Math.sin(x * 0.61 + seed * 2.3) * 1.3 +
      (burst ? Math.sin(x * 0.9) * 5 : 0);
    d += ` L${x} ${y.toFixed(1)}`;
  }
  return d;
}

const TRACES = CHANNELS.map((_, row) => trace(row * 1.7 + 0.3, 520, true));

function ViewerArt() {
  return (
    <div className={`absolute inset-x-2 top-0 overflow-hidden ${card}`}>
      <div className="flex items-center justify-between border-b border-white/[0.07] px-3 py-2 text-[10.5px] text-[#8a94a3]">
        <span className="text-[#c9d2de]">Recording 2 of 3</span>
        <span className="font-mono tabular-nums">00:11:58</span>
      </div>
      <div className="relative py-1.5">
        <span className="tile-window absolute inset-y-0 left-[46%] w-[22%] border-x border-dashed border-[#e3b341]/70 bg-[#e3b341]/[0.08]" />
        {CHANNELS.map((name, row) => (
          <div key={name} className="flex h-[20px] items-center">
            <span className="w-[52px] shrink-0 pl-3 font-mono text-[9px] text-[#8a94a3]">
              {name}
            </span>
            <div className="relative h-4 flex-1 overflow-hidden">
              <svg
                viewBox="0 0 520 16"
                preserveAspectRatio="none"
                className="tile-scroll absolute left-0 top-0 h-4 w-[520px]"
              >
                <path
                  d={TRACES[row]}
                  fill="none"
                  stroke="#8cc0ff"
                  strokeOpacity={0.95 - row * 0.08}
                  strokeWidth="1"
                />
              </svg>
            </div>
          </div>
        ))}
      </div>
      <div className="flex justify-between border-t border-white/[0.07] px-3 py-1.5 text-[10px] text-[#8a94a3]">
        <span>10 s page</span>
        <span>18 ch · 256 Hz</span>
      </div>
    </div>
  );
}

/* Flagged windows: scores rise, the high run is outlined and picked. --- */

const SCORES = [
  0.12, 0.16, 0.1, 0.18, 0.22, 0.2, 0.34, 0.62, 0.81, 0.77, 0.4, 0.18, 0.14,
  0.2, 0.16, 0.11,
];

function FlagsArt() {
  return (
    <>
      <div className="absolute inset-x-4 bottom-6 top-12 flex items-end gap-[5px] border-b border-white/15">
        <span className="absolute inset-x-0 top-[50%] border-t border-dashed border-white/20" />
        <span className="absolute right-0 top-[50%] -translate-y-full pb-0.5 text-[10px] text-[#8a94a3]">
          Review at 0.50
        </span>
        {SCORES.map((score, i) => (
          <span
            key={i}
            className={`tile-bar flex-1 rounded-t-[3px] ${score >= 0.5 ? "bg-[#e3b341]" : "bg-[#4c9aff]/40"}`}
            style={{ height: `${score * 100}%`, "--i": i } as CSSProperties}
          />
        ))}
        <span className="tile-flagbox absolute bottom-[-4px] left-[41%] top-[-14px] w-[20%] rounded-md border border-dashed border-[#e3b341]" />
      </div>
      <Pill className="tile-pop left-[54%] top-0 -translate-x-1/2">
        <span className="size-1.5 rounded-full bg-[#e3b341]" />
        00:12:02
        <span className="font-normal text-[#4f5b6c]">score 0.81</span>
      </Pill>
      <p className="absolute bottom-0 left-4 text-[10px] text-[#8a94a3]">
        Development scores
      </p>
    </>
  );
}

/* Video sync: the playhead runs across EEG and clips, dimming in the gap. */

function VideoArt() {
  return (
    <>
      <div
        className={`tile-frame absolute left-1/2 top-0 h-[96px] w-[170px] -translate-x-1/2 overflow-hidden ${card}`}
      >
        <div className="absolute inset-0 bg-[radial-gradient(60%_80%_at_50%_100%,rgba(76,154,255,0.16),transparent)]" />
        <span className="absolute left-2 top-2 text-[10px] text-[#c9d2de]">
          Camera 1 · clip 07
        </span>
        <span className="absolute inset-0 grid place-items-center text-[#eef2f7]">
          <span className="grid size-8 place-items-center rounded-full bg-white/10">
            <HugeiconsIcon
              icon={PlayIcon}
              className="size-3.5"
              strokeWidth={2}
            />
          </span>
        </span>
      </div>
      <Pill className="tile-gap left-1/2 top-[38px] -translate-x-1/2">
        No video here
      </Pill>
      <div className="absolute inset-x-4 top-[118px]">
        <div className="flex items-center gap-2">
          <span className="w-9 text-[10px] text-[#8a94a3]">EEG</span>
          <span className="h-2 flex-1 rounded-full bg-[#4c9aff]/60" />
        </div>
        <div className="mt-2 flex items-center gap-2">
          <span className="w-9 text-[10px] text-[#8a94a3]">Video</span>
          <span className="relative h-2 flex-1">
            <span className="absolute inset-y-0 left-0 w-[44%] rounded-full bg-[#c9d2de]/50" />
            <span className="absolute inset-y-0 left-[44%] w-[16%] border-y border-dashed border-white/15" />
            <span className="absolute inset-y-0 left-[60%] right-0 rounded-full bg-[#c9d2de]/50" />
          </span>
        </div>
        <div className="pointer-events-none absolute -top-2 bottom-7 left-11 right-0">
          <span className="tile-playhead absolute inset-y-0 left-0 w-px bg-[#eef2f7]">
            <span className="absolute -left-[3px] -top-1 size-[7px] rounded-full bg-[#eef2f7]" />
          </span>
        </div>
        <p className="mt-4 flex justify-between text-[10px] text-[#8a94a3]">
          <span>On the EEG clock</span>
          <span className="font-mono tabular-nums">00:12:03</span>
        </p>
      </div>
    </>
  );
}
