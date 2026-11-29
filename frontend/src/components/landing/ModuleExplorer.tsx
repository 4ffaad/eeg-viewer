"use client";

import { useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  Activity04Icon,
  CheckmarkCircle02Icon,
  Flag02Icon,
  Upload03Icon,
  Video01Icon,
} from "@hugeicons/core-free-icons";
import { tracePath } from "./signal";

const MODULES = [
  {
    id: "intake",
    name: "EEG intake",
    meta: "EDF or Nicolet",
    measure: false,
    icon: Upload03Icon,
    body: "Drop a patient folder. Recordings, an optional report and camera clips land in one case, encrypted on arrival.",
  },
  {
    id: "viewer",
    name: "Signal viewer",
    meta: "18 bipolar channels",
    measure: false,
    icon: Activity04Icon,
    body: "Page through the full recording with readable channels, timing, gaps and annotations. Nothing is trimmed away.",
  },
  {
    id: "flags",
    name: "Flagged windows",
    meta: "4 s · 2 s stride",
    measure: true,
    icon: Flag02Icon,
    body: "Each window gets a score on a timeline under the waveform. High scores are a prompt to look, not a diagnosis.",
  },
  {
    id: "video",
    name: "Video sync",
    meta: "On the EEG clock",
    measure: false,
    icon: Video01Icon,
    body: "Clips are matched to the recording by metadata and play on the EEG clock. Gaps and partial coverage stay visible.",
  },
] as const;

type ModuleId = (typeof MODULES)[number]["id"];

/** Selectable list of the four workspace tools, each with a small preview. */
export function ModuleExplorer() {
  const [active, setActive] = useState<ModuleId>("viewer");
  const reduce = useReducedMotion();
  const current = MODULES.find((item) => item.id === active) ?? MODULES[0];

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_1.35fr] lg:gap-12">
      <ul className="border-t border-white/10">
        {MODULES.map((item) => {
          const selected = item.id === active;
          return (
            <li key={item.id} className="border-b border-white/10">
              <button
                type="button"
                aria-pressed={selected}
                aria-controls="module-preview"
                onClick={() => setActive(item.id)}
                className={`group flex w-full items-center gap-3 py-4 text-left text-[15px] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4c9aff] ${
                  selected
                    ? "text-[#eef2f7]"
                    : "text-[#8a94a3] hover:text-[#c9d2de]"
                }`}
              >
                <span
                  className={`h-5 w-0.5 rounded-full transition-colors ${
                    selected ? "bg-[#4c9aff]" : "bg-transparent"
                  }`}
                  aria-hidden
                />
                <HugeiconsIcon
                  icon={item.icon}
                  className="size-4"
                  strokeWidth={1.6}
                  aria-hidden
                />
                <span>{item.name}</span>
                <span
                  className={`ml-auto text-[13px] text-[#8a94a3] ${item.measure ? "font-mono tabular-nums" : ""}`}
                >
                  {item.meta}
                </span>
              </button>
            </li>
          );
        })}
      </ul>

      <div
        id="module-preview"
        aria-live="polite"
        className="relative min-h-[22rem] overflow-hidden rounded-2xl border border-white/10 bg-[#0b1017] p-6"
      >
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={current.id}
            initial={reduce ? false : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduce ? undefined : { opacity: 0, y: -8 }}
            transition={{ duration: 0.22, ease: "easeOut" }}
            className="flex h-full flex-col gap-6"
          >
            <p className="max-w-md text-pretty text-[15px] leading-6 text-[#8a94a3]">
              <span className="text-[#eef2f7]">{current.name}.</span>{" "}
              {current.body}
            </p>
            <div className="flex flex-1 items-center">
              <ModulePreview id={current.id} />
            </div>
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}

function ModulePreview({ id }: { id: ModuleId }) {
  if (id === "intake") {
    return (
      <div className="w-full rounded-xl border border-dashed border-white/15 p-4 font-mono text-xs text-[#8a94a3]">
        {[
          ["recording_a.edf", "412 MB"],
          ["recording_b.edf", "388 MB"],
          ["camera_01/", "12 clips"],
          ["report.pdf", "optional"],
        ].map(([name, size]) => (
          <div
            key={name}
            className="flex items-center gap-2 border-b border-white/5 py-2 last:border-0"
          >
            <HugeiconsIcon
              icon={CheckmarkCircle02Icon}
              className="size-3.5 text-[#8cc0ff]"
              strokeWidth={1.8}
              aria-hidden
            />
            <span className="text-[#c9d2de]">{name}</span>
            <span className="ml-auto">{size}</span>
          </div>
        ))}
        <p className="pt-3 font-sans text-[13px] text-[#8a94a3]">
          Example names. Files are encrypted before processing.
        </p>
      </div>
    );
  }
  if (id === "viewer") {
    return (
      <svg viewBox="0 0 520 170" className="h-auto w-full" aria-hidden>
        {[0, 1, 2, 3, 4].map((index) => (
          <path
            key={index}
            d={tracePath({ seed: 11 + index * 17, width: 520, height: 34 })}
            transform={`translate(0 ${index * 34})`}
            fill="none"
            stroke="#8cc0ff"
            strokeOpacity={0.9 - index * 0.12}
            strokeWidth="1"
          />
        ))}
      </svg>
    );
  }
  if (id === "flags") {
    const scores = [
      0.1, 0.12, 0.09, 0.15, 0.2, 0.18, 0.31, 0.58, 0.74, 0.66, 0.29, 0.14, 0.1,
      0.12, 0.22, 0.17, 0.11, 0.09,
    ];
    return (
      <div className="w-full">
        <div className="flex h-36 items-end gap-1">
          {scores.map((score, index) => (
            <span
              key={index}
              className={`flex-1 rounded-sm ${score >= 0.5 ? "bg-[#e3b341]" : "bg-[#4c9aff]/45"}`}
              style={{ height: `${score * 100}%` }}
            />
          ))}
        </div>
        <div className="mt-2 border-t border-dashed border-white/20 pt-2 text-[13px] text-[#8a94a3]">
          Development scores; review at{" "}
          <span className="font-mono tabular-nums">0.50</span>
        </div>
      </div>
    );
  }
  if (id === "video") {
    return (
      <div className="w-full space-y-3 text-[13px] text-[#8a94a3]">
        <div className="flex aspect-[16/7] items-center justify-center rounded-lg bg-[#05070a] text-[#8a94a3]">
          <HugeiconsIcon
            icon={Video01Icon}
            className="size-6"
            strokeWidth={1.4}
            aria-hidden
          />
        </div>
        <div className="relative h-2 rounded-full bg-white/5">
          <span className="absolute inset-y-0 left-0 w-[38%] rounded-full bg-[#4c9aff]/70" />
          <span className="absolute inset-y-0 left-[46%] w-[42%] rounded-full bg-[#4c9aff]/70" />
        </div>
        <div className="flex justify-between">
          <span>EEG clock</span>
          <span>Gap kept, 2 clips matched</span>
        </div>
      </div>
    );
  }
  return null;
}
