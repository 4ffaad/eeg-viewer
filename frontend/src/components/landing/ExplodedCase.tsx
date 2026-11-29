"use client";

import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { motion, useReducedMotion } from "motion/react";

/*
 * Blueprint-style exploded view of one Epoch case, drawn as isometric plates.
 * Each plate is a 200×200 plane mapped to the screen with an isometric matrix,
 * so its contents are plain 2D drawings. Plates start stacked and separate
 * when the figure scrolls into view; hovering or focusing a label lifts it.
 */

const COS = 0.866;
const SIN = 0.5;
const SIZE = 200;
const CX = 430;
const GAP = 128;
const TOP = 70;

type Layer = {
  id: string;
  label: string;
  note: string;
  side: "left" | "right";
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
    side: "right",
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
    side: "left",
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
    side: "right",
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
    side: "left",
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
    side: "right",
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
    side: "left",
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

export function ExplodedCase() {
  const reduce = useReducedMotion();
  const [active, setActive] = useState<string>("scores");
  const [narrow, setNarrow] = useState(false);
  const height = TOP + GAP * (LAYERS.length - 1) + SIZE + 40;
  const current = LAYERS.find((layer) => layer.id === active) ?? LAYERS[0];

  // On phones the side labels would render at ~4 px: crop to the plates and
  // describe the selected layer in HTML under the figure instead.
  useEffect(() => {
    const query = window.matchMedia("(max-width: 767px)");
    const update = () => setNarrow(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);

  return (
    <figure className="mx-auto w-full max-w-4xl">
      <svg
        viewBox={narrow ? `236 40 388 ${height - 40}` : `0 0 860 ${height}`}
        className="h-auto w-full"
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
            const corner =
              layer.side === "left"
                ? project(0, SIZE, top)
                : project(SIZE, 0, top);
            const labelX = layer.side === "left" ? 18 : 842;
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
                  animate={{ y: isActive && !reduce ? -10 : 0 }}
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
                <g
                  fontFamily="var(--font-instrument), ui-sans-serif, sans-serif"
                  fontSize="14"
                  fill={ink}
                  display={narrow ? "none" : undefined}
                >
                  <path
                    d={`M${layer.side === "left" ? labelX + 175 : labelX - 175} ${corner.y} H${corner.x + (layer.side === "left" ? -8 : 8)}`}
                    stroke={ink}
                    strokeWidth="1"
                    markerEnd="url(#epoch-arrow)"
                  />
                  <text
                    x={labelX}
                    y={corner.y - 6}
                    textAnchor={layer.side === "left" ? "start" : "end"}
                  >
                    {layer.label}
                  </text>
                  <text
                    x={labelX}
                    y={corner.y + 16}
                    textAnchor={layer.side === "left" ? "start" : "end"}
                    fill="#4f5b6c"
                    fontSize="13"
                  >
                    {layer.note}
                  </text>
                </g>
              </motion.g>
            );
          })}
        <defs>
          <marker
            id="epoch-arrow"
            viewBox="0 0 8 8"
            refX="7"
            refY="4"
            markerWidth="7"
            markerHeight="7"
            orient="auto-start-reverse"
          >
            <path d="M0 0 L8 4 L0 8 Z" fill={ink} />
          </marker>
        </defs>
      </svg>
      <figcaption className="mt-4 flex flex-wrap justify-center gap-2">
        {LAYERS.map((layer) => (
          <button
            key={layer.id}
            type="button"
            aria-pressed={layer.id === active}
            onClick={() => setActive(layer.id)}
            onFocus={() => setActive(layer.id)}
            className="rounded-full border border-[#1f6feb]/25 px-3 py-1.5 text-[13px] text-[#1f5fcc] transition-colors hover:bg-[#1f6feb]/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1f6feb] aria-pressed:bg-[#1f6feb] aria-pressed:text-white"
          >
            {layer.label}
          </button>
        ))}
      </figcaption>
      <p className="mt-4 text-center text-[15px] text-[#3a4556] md:hidden">
        <span className="font-medium text-[#0b1220]">{current.label}:</span>{" "}
        {current.note}
      </p>
    </figure>
  );
}
