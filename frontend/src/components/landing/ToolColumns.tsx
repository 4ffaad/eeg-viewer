"use client";

import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { Reveal } from "./Reveal";

/*
 * The four workspace tools side by side, in workflow order. Each column has a
 * small looping line drawing of what that tool does. The loops are CSS
 * keyframes (`tool-*` in globals.css); they pause off-screen and are static
 * under reduced motion.
 */

const LINE = "#c9d2de";
const DIM = "#3a4452";
const BLUE = "#4c9aff";
const AMBER = "#e3b341";

const TOOLS: { label: string; title: string; art: ReactNode }[] = [
  {
    label: "EEG intake",
    title: "Drop a patient folder. It becomes one case, encrypted on arrival.",
    art: <IntakeArt />,
  },
  {
    label: "Signal viewer",
    title: "Page through the whole recording, with nothing trimmed away.",
    art: <ViewerArt />,
  },
  {
    label: "Flagged windows",
    title: "Every four-second window is scored. High scores ask you to look.",
    art: <FlagsArt />,
  },
  {
    label: "Video sync",
    title: "Clips play on the EEG clock, with gaps left visible.",
    art: <VideoArt />,
  },
];

export function ToolColumns() {
  const ref = useRef<HTMLDivElement>(null);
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
    <div
      ref={ref}
      data-play={playing || undefined}
      className="tool-art grid border-white/10 sm:grid-cols-2 lg:grid-cols-4 lg:border-l"
    >
      {TOOLS.map((tool, index) => (
        <Reveal
          key={tool.label}
          delay={index * 0.08}
          className="flex flex-col border-t border-white/10 py-8 sm:px-6 lg:border-r lg:border-t-0 lg:py-2"
        >
          <p className="text-[13px] text-[#8a94a3]">{tool.label}</p>
          <h3 className="mt-2 text-pretty text-[18px] font-medium leading-snug tracking-[-0.01em] text-[#eef2f7]">
            {tool.title}
          </h3>
          <div className="mt-10 lg:mt-auto lg:pt-16">
            <svg
              viewBox="0 0 240 150"
              className="h-auto w-full"
              fill="none"
              stroke={LINE}
              strokeWidth="1.25"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden
            >
              {tool.art}
            </svg>
          </div>
        </Reveal>
      ))}
    </div>
  );
}

function Cursor({ className }: { className: string }) {
  return (
    <path
      className={className}
      d="M0 0 V15 L4 11.5 L7 18 L9.6 16.8 L6.8 10.5 H12 Z"
      fill="#eef2f7"
      stroke="#05070a"
      strokeWidth="1"
    />
  );
}

function Doc({ x, className }: { x: number; className: string }) {
  return (
    <g className={className}>
      <rect x={x} y="8" width="26" height="32" rx="3" fill="#05070a" />
      <path
        d={`M${x + 6} 18 H${x + 20} M${x + 6} 24 H${x + 20} M${x + 6} 30 H${x + 15}`}
      />
    </g>
  );
}

function IntakeArt() {
  return (
    <>
      <Doc x={76} className="tool-drop tool-drop-1" />
      <Doc x={107} className="tool-drop tool-drop-2" />
      <Doc x={138} className="tool-drop tool-drop-3" />
      <path d="M52 72 H96 L104 62 H188 V136 H52 Z" fill="#05070a" />
      <path d="M52 82 H188" stroke={DIM} />
      <g className="tool-lock" stroke={BLUE}>
        <rect x="109" y="102" width="22" height="18" rx="3" />
        <path d="M114 102 V97 a6 6 0 0 1 12 0 V102" />
      </g>
    </>
  );
}

function trace(seed: number, width: number) {
  let d = "M0 0";
  for (let x = 0; x <= width; x += 4) {
    const y =
      Math.sin(x * 0.21 + seed) * 4 +
      Math.sin(x * 0.57 + seed * 2.1) * 2.2 +
      (Math.sin(x * 0.05 + seed) > 0.85 ? Math.sin(x * 0.9) * 6 : 0);
    d += ` L${x} ${y.toFixed(1)}`;
  }
  return d;
}

const TRACES = [0, 1, 2, 3].map((row) => trace(row * 1.9 + 0.4, 360));

function ViewerArt() {
  return (
    <>
      <rect x="16" y="14" width="208" height="122" rx="8" />
      <path d="M16 32 H224" stroke={DIM} />
      <circle cx="28" cy="23" r="2" stroke={DIM} />
      <circle cx="36" cy="23" r="2" stroke={DIM} />
      <clipPath id="tool-viewer-clip">
        <rect x="24" y="38" width="192" height="92" />
      </clipPath>
      <g clipPath="url(#tool-viewer-clip)">
        {TRACES.map((d, row) => (
          <g key={row} transform={`translate(24 ${52 + row * 22})`}>
            <path
              className="tool-scroll"
              d={d}
              strokeOpacity={1 - row * 0.15}
            />
          </g>
        ))}
      </g>
      <path d="M120 38 V130" stroke={DIM} strokeDasharray="2 4" />
    </>
  );
}

const BARS = [12, 16, 10, 18, 22, 44, 62, 54, 24, 14, 18, 12, 16, 10];

function FlagsArt() {
  return (
    <>
      <path d="M14 126 H226" />
      <path d="M14 82 H226" stroke={DIM} strokeDasharray="3 4" />
      {BARS.map((h, i) => (
        <rect
          key={i}
          className="tool-bar"
          style={{ animationDelay: `${i * 0.07}s` }}
          x={22 + i * 14.5}
          y={126 - h - 2}
          width="8"
          height={h}
          rx="1.5"
          stroke={h > 40 ? AMBER : LINE}
          fill={h > 40 ? "rgba(227,179,65,0.18)" : "none"}
        />
      ))}
      <rect
        className="tool-flagbox"
        x="85"
        y="50"
        width="57"
        height="80"
        rx="4"
        stroke={AMBER}
        strokeDasharray="4 3"
      />
      <g transform="translate(150 96)">
        <Cursor className="tool-cursor" />
      </g>
    </>
  );
}

function VideoArt() {
  return (
    <>
      <g className="tool-frame">
        <rect x="64" y="10" width="112" height="66" rx="6" />
        <path d="M112 32 L130 43 L112 54 Z" />
      </g>
      <path
        d="M20 100 L44 100 L48 94 L52 106 L56 100 L120 100 L124 92 L128 108 L132 100 L220 100"
        stroke={BLUE}
      />
      <rect x="20" y="118" width="88" height="8" rx="2" />
      <rect x="138" y="118" width="82" height="8" rx="2" />
      <path d="M112 122 H134" stroke={DIM} strokeDasharray="2 3" />
      <g className="tool-playhead">
        <path d="M20 88 V136" stroke="#eef2f7" />
        <circle cx="20" cy="88" r="2.5" fill="#eef2f7" stroke="none" />
      </g>
    </>
  );
}
