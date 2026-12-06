"use client";

import { useState } from "react";
import type { ReactNode } from "react";
import { motion, useReducedMotion } from "motion/react";

/*
 * Blueprint-style exploded view of one Epoch case, drawn as isometric plates.
 * Each plate is a 200×200 plane mapped to the screen with an isometric matrix,
 * so its contents are plain 2D drawings. Plates start stacked and separate
 * when the figure scrolls into view. The layer list beside the figure picks
 * which plate is lifted.
 */

const COS = 0.866;
const SIN = 0.5;
const SIZE = 200;
const CX = 430;
const GAP = 100;
const TOP = 70;

type Layer = {
  id: string;
  label: string;
  note: string;
  draw: (active: boolean) => ReactNode;
};

const ink = "#1f6feb";

function waves(rows: number, amplitude: number) {
  return Array.from({ length: rows }, (_, row) => {
    const y = 30 + row * (140 / (rows - 1));
    let d = `M18 ${y}`;
    for (let x = 18; x <= 182; x += 6) {
      const wobble =
        Math.sin(x * 0.19 + row * 1.7) * amplitude +
        Math.sin(x * 0.53 + row) * amplitude * 0.45;
      d += ` L${x} ${(y + wobble).toFixed(1)}`;
    }
    return d;
  });
}

const CHANNEL_PATHS = waves(8, 4.5);

const LAYERS: Layer[] = [
  {
    id: "envelope",
    label: "Encrypted envelope",
    note: "AES-GCM, outside the database",
    draw: () => (
      <>
        <rect x="16" y="16" width="168" height="168" rx="10" />
        <rect x="78" y="92" width="44" height="36" rx="5" />
        <path d="M88 92 V80 a12 12 0 0 1 24 0 V92" />
      </>
    ),
  },
  {
    id: "video",
    label: "Camera clips",
    note: "matched to the EEG clock",
    draw: () => (
      <>
        {[22, 82, 142].map((x) => (
          <g key={x}>
            <rect x={x} y="60" width="40" height="80" rx="4" />
            <path d={`M${x + 14} 88 L${x + 28} 100 L${x + 14} 112 Z`} />
          </g>
        ))}
      </>
    ),
  },
  {
    id: "scores",
    label: "Flagged windows",
    note: "development scores, for review",
    draw: (active) => (
      <>
        {[18, 26, 20, 34, 30, 92, 128, 104, 40, 24, 18, 28].map((h, i) => (
          <rect
            key={i}
            x={14 + i * 14.5}
            y={180 - h}
            width="10"
            height={h}
            rx="2"
            fill={h > 60 ? ink : active ? "rgba(31,111,235,0.12)" : "none"}
          />
        ))}
        <path d="M10 100 H190" strokeDasharray="4 4" />
      </>
    ),
  },
  {
    id: "windows",
    label: "4 s windows",
    note: "2 s stride, 50% overlap",
    draw: () => (
      <>
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <rect
            key={i}
            x={14 + i * 26}
            y={44 + (i % 2) * 14}
            width="52"
            height="98"
            rx="8"
          />
        ))}
      </>
    ),
  },
  {
    id: "channels",
    label: "18 bipolar channels",
    note: "resampled to 256 Hz",
    draw: () => (
      <>
        {CHANNEL_PATHS.map((d, i) => (
          <path key={i} d={d} />
        ))}
      </>
    ),
  },
  {
    id: "recording",
    label: "Source recording",
    note: "EDF or Nicolet, kept whole",
    draw: () => (
      <>
        <path d="M14 40 H70 L82 26 H186 V186 H14 Z" />
        <rect x="34" y="62" width="132" height="104" rx="6" />
        <path d="M50 92 H150 M50 114 H150 M50 136 H120" />
      </>
    ),
  },
];

/** Screen position of plane point (x, y) on a plate whose origin is `top`. */
function project(x: number, y: number, top: number) {
  return { x: CX + (x - y) * COS, y: top + (x + y) * SIN };
}

export function ExplodedCase({ intro }: { intro?: ReactNode }) {
  const reduce = useReducedMotion();
  const [active, setActive] = useState<string>("scores");
  const height = TOP + GAP * (LAYERS.length - 1) + SIZE + 40;

  return (
    <div className="grid items-center gap-10 lg:grid-cols-[1.05fr_1fr] lg:gap-16">
      <figure className="mx-auto w-full max-w-md lg:max-w-none">
        <svg
          viewBox={`236 40 388 ${height - 40}`}
          className="mx-auto h-auto max-h-[30rem] w-full lg:max-h-[44rem]"
          role="img"
          aria-label="Exploded view of an Epoch case. From top to bottom: encrypted envelope, camera clips, flagged windows, four-second windows, 18 bipolar channels and the source recording."
        >
          {/* Alignment guides through the plate corners. */}
          <g stroke={ink} strokeOpacity="0.35" strokeDasharray="3 6">
            <path
              d={`M${CX - SIZE * COS} ${TOP + SIZE * SIN} V${height - 40 - SIZE / 2 + 6}`}
            />
            <path
              d={`M${CX + SIZE * COS} ${TOP + SIZE * SIN} V${height - 40 - SIZE / 2 + 6}`}
            />
            <path d={`M${CX} ${TOP + SIZE} V${height - 34}`} />
          </g>

          {/* Paint bottom-up so each upper plate sits over the one below. */}
          {LAYERS.map((layer, index) => ({ layer, index }))
            .reverse()
            .map(({ layer, index }) => {
              const top = TOP + index * GAP;
              const stacked =
                TOP +
                (LAYERS.length - 1) * GAP -
                (LAYERS.length - 1 - index) * 10;
              const isActive = layer.id === active;
              return (
                <motion.g
                  key={layer.id}
                  initial={reduce ? false : { y: stacked - top }}
                  whileInView={{ y: 0 }}
                  viewport={{ once: true, amount: 0.35 }}
                  transition={{
                    duration: 1.1,
                    delay: (LAYERS.length - index) * 0.08,
                    ease: [0.22, 1, 0.36, 1],
                  }}
                >
                  <motion.g
                    animate={{ y: isActive && !reduce ? -12 : 0 }}
                    transition={{ type: "spring", stiffness: 260, damping: 24 }}
                    onMouseEnter={() => setActive(layer.id)}
                    style={{ cursor: "pointer" }}
                  >
                    {/* Plate thickness. */}
                    <path
                      d={`M${CX - SIZE * COS} ${top + SIZE * SIN} v6 L${CX} ${top + SIZE + 6} L${CX + SIZE * COS} ${top + SIZE * SIN + 6} v-6`}
                      fill="#e9eef7"
                      stroke={ink}
                      strokeWidth="1"
                    />
                    <g
                      transform={`matrix(${COS} ${SIN} ${-COS} ${SIN} ${CX} ${top})`}
                      stroke={ink}
                      strokeWidth="1.2"
                      strokeLinejoin="round"
                      fill="none"
                    >
                      <rect
                        width={SIZE}
                        height={SIZE}
                        rx="14"
                        fill={isActive ? "#8fb4ff" : "#ffffff"}
                        fillOpacity={isActive ? 0.55 : 0.92}
                        vectorEffect="non-scaling-stroke"
                      />
                      <g vectorEffect="non-scaling-stroke">
                        {layer.draw(isActive)}
                      </g>
                    </g>
                  </motion.g>
                </motion.g>
              );
            })}
        </svg>
      </figure>

      <div className="order-first lg:order-none">
        {intro}
        <ol className="mt-8 border-t border-[#d5dbe3]">
          {LAYERS.map((layer, index) => {
            const selected = layer.id === active;
            return (
              <li key={layer.id} className="border-b border-[#d5dbe3]">
                <button
                  type="button"
                  aria-pressed={selected}
                  onClick={() => setActive(layer.id)}
                  onFocus={() => setActive(layer.id)}
                  onMouseEnter={() => setActive(layer.id)}
                  className="grid w-full grid-cols-[1.75rem_1fr] items-baseline py-3.5 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1f6feb]"
                >
                  <span
                    className={`text-[13px] tabular-nums ${selected ? "text-[#1f6feb]" : "text-[#4f5b6c]"}`}
                  >
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  <span>
                    <span
                      className={`block text-[16px] transition-colors ${selected ? "text-[#1f6feb]" : "text-[#0b1220]"}`}
                    >
                      {layer.label}
                    </span>
                    <span className="block text-[14px] text-[#4f5b6c]">
                      {layer.note}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}
