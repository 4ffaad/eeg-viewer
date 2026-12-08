"use client";

import { useEffect, useState } from "react";
import type { CSSProperties } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  Activity01Icon,
  Delete02Icon,
  ShieldCheckIcon,
  SquareLock02Icon,
  ViewOffIcon,
} from "@hugeicons/core-free-icons";

/*
 * Privacy guarantees on a slow orbit, one spotlighted at a time in the
 * centre. Pattern adapted from shadcn-space "orbiting circles 03". The
 * orbit (`privacy-orbit` in globals.css) stops under reduced motion; the
 * spotlight keeps cycling, as a fade only.
 */

const GUARANTEES: {
  Icon: typeof SquareLock02Icon;
  title: string;
  text: string;
}[] = [
  {
    Icon: SquareLock02Icon,
    title: "Encrypted at rest",
    text: "Recordings, clips and reports are AES-GCM encrypted outside the database.",
  },
  {
    Icon: ShieldCheckIcon,
    title: "Checked against its owner",
    text: "Every media, result and download request, every time.",
  },
  {
    Icon: ViewOffIcon,
    title: "No paths exposed",
    text: "API responses carry no filenames, paths or patient references.",
  },
  {
    Icon: Delete02Icon,
    title: "Plaintext removed",
    text: "Temporary copies are deleted after each read or processing step.",
  },
  {
    Icon: Activity01Icon,
    title: "One fixed model input",
    text: "18 bipolar channels at 256 Hz, in four-second windows.",
  },
];

const RADIUS = 150;
const CYCLE_MS = 2800;

export function PrivacyOrbit() {
  const [active, setActive] = useState(0);

  useEffect(() => {
    const timer = setInterval(
      () => setActive((value) => (value + 1) % GUARANTEES.length),
      CYCLE_MS,
    );
    return () => clearInterval(timer);
  }, []);

  return (
    <div className="relative flex h-[25rem] w-full items-center justify-center overflow-hidden">
      <svg
        aria-hidden
        className="pointer-events-none absolute inset-0 size-full"
      >
        <circle
          cx="50%"
          cy="50%"
          r={RADIUS}
          fill="none"
          className="stroke-[#d2d2d7]"
          strokeDasharray="3 5"
        />
      </svg>

      <div
        className="relative grid w-48 place-items-center text-center"
        aria-live="polite"
      >
        {GUARANTEES.map(({ Icon, title, text }, index) => (
          <div
            key={title}
            aria-hidden={index !== active}
            className={`col-start-1 row-start-1 flex flex-col items-center gap-2 transition-[opacity,scale] duration-700 ease-out ${
              index === active
                ? "scale-100 opacity-100 delay-150"
                : "scale-95 opacity-0"
            }`}
          >
            <span className="grid size-12 place-items-center rounded-full bg-[#1d1d1f] text-white">
              <HugeiconsIcon icon={Icon} className="size-5" strokeWidth={1.8} />
            </span>
            <p className="text-[15px] font-semibold tracking-[-0.01em] text-[#1d1d1f]">
              {title}
            </p>
            <p className="text-[13px] leading-[1.4] text-[#6e6e73]">{text}</p>
          </div>
        ))}
      </div>

      {GUARANTEES.map(({ Icon, title }, index) => (
        <div
          key={title}
          aria-hidden
          className="privacy-orbit absolute"
          style={
            {
              "--angle": `${(360 / GUARANTEES.length) * index}deg`,
              "--radius": `${RADIUS}px`,
            } as CSSProperties
          }
        >
          <span
            className={`grid size-11 place-items-center rounded-full border bg-white transition-[scale,color,border-color,box-shadow] duration-500 ${
              index === active
                ? "scale-110 border-[#0071e3] text-[#0071e3] shadow-[0_0_0_4px_rgba(0,113,227,0.14)]"
                : "border-[#d2d2d7] text-[#6e6e73]"
            }`}
          >
            <HugeiconsIcon icon={Icon} className="size-5" strokeWidth={1.8} />
          </span>
        </div>
      ))}
    </div>
  );
}
