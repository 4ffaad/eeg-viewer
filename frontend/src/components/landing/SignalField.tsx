"use client";

import { useEffect, useRef } from "react";

/*
 * Hero background drawn from the product's own idea: faint synthetic EEG
 * traces scroll slowly while a four-second window steps across them at the
 * two-second stride (half a window per step). One animation loop, paused
 * off-screen, a single still frame under prefers-reduced-motion. Synthetic
 * signal only; no recording is involved.
 */

const ROWS = 12;
const SECONDS_ON_SCREEN = 20; // the window is 4 s wide, so 1/5 of the width
const STEP_EVERY_MS = 1600; // one 2 s stride per step on screen
const STEP_MS = 520; // how long each step takes
const SCROLL_PX_PER_S = 14;

function seeded(seed: number) {
  let state = seed;
  return () => {
    state = (state * 16807) % 2147483647;
    return state / 2147483647;
  };
}

type Row = { waves: { f: number; p: number; w: number }[]; noise: number[] };

function makeRows(): Row[] {
  const random = seeded(4099);
  return Array.from({ length: ROWS }, () => ({
    waves: Array.from({ length: 4 }, (_, index) => ({
      f: 0.012 + random() * 0.03 * (index + 1),
      p: random() * Math.PI * 2,
      w: 0.4 + random() * 0.6,
    })),
    noise: Array.from({ length: 512 }, () => random() - 0.5),
  }));
}

const easeInOut = (t: number) =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

const TONES = {
  dark: {
    trace: "140, 192, 255",
    strong: 0.16,
    soft: 0.09,
    window: "227, 179, 65",
    fill: 0.05,
    edge: 0.32,
  },
  light: {
    trace: "29, 29, 31",
    strong: 0.13,
    soft: 0.06,
    window: "201, 122, 0",
    fill: 0.06,
    edge: 0.5,
  },
} as const;

export function SignalField({
  className,
  tone = "dark",
}: {
  className?: string;
  tone?: keyof typeof TONES;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context) return;
    const reduce = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    const rows = makeRows();
    const colors = TONES[tone];
    let width = 0;
    let height = 0;
    let frame = 0;
    let visible = true;
    let stopped = false;
    const started = performance.now();

    const resize = () => {
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      width = rect.width;
      height = rect.height;
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
    };

    const draw = (now: number) => {
      const elapsed = reduce ? 0 : now - started;
      const offset = (elapsed / 1000) * SCROLL_PX_PER_S;
      const band = height / (ROWS + 1);
      context.clearRect(0, 0, width, height);

      // Traces.
      context.lineWidth = 1;
      rows.forEach((row, index) => {
        const mid = band * (index + 1);
        context.strokeStyle = `rgba(${colors.trace}, ${index % 4 === 0 ? colors.strong : colors.soft})`;
        context.beginPath();
        for (let x = 0; x <= width; x += 3) {
          const u = x + offset;
          let y = 0;
          for (const wave of row.waves)
            y += Math.sin(u * wave.f + wave.p) * wave.w;
          y = y / row.waves.length + row.noise[Math.floor(u / 3) % 512] * 0.35;
          const py = mid - y * band * 0.42;
          if (x === 0) context.moveTo(x, py);
          else context.lineTo(x, py);
        }
        context.stroke();
      });

      // The stepping window: 4 s wide, moves half its width per step.
      const windowWidth = width / (SECONDS_ON_SCREEN / 4);
      const strideWidth = windowWidth / 2;
      const steps = Math.floor(elapsed / STEP_EVERY_MS);
      const within = Math.min(1, (elapsed % STEP_EVERY_MS) / STEP_MS);
      const positions = Math.max(
        1,
        Math.floor((width - windowWidth) / strideWidth) + 1,
      );
      const from = steps % positions;
      const to = (steps + 1) % positions;
      const start = reduce
        ? Math.floor(positions / 2) * strideWidth
        : to === 0
          ? from * strideWidth
          : (from + easeInOut(within) * (to - from)) * strideWidth;
      const x = Math.round(start) + 0.5;
      context.fillStyle = `rgba(${colors.window}, ${colors.fill})`;
      context.fillRect(x, 0, windowWidth, height);
      context.setLineDash([5, 5]);
      context.strokeStyle = `rgba(${colors.window}, ${colors.edge})`;
      context.strokeRect(x, 0.5, windowWidth, height - 1);
      context.setLineDash([]);

      if (!reduce && visible && !stopped) frame = requestAnimationFrame(draw);
    };

    const restart = () => {
      cancelAnimationFrame(frame);
      if (!stopped) draw(performance.now());
    };

    resize();
    restart();
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      restart();
    });
    observer.observe(canvas);
    const onResize = () => {
      resize();
      restart();
    };
    window.addEventListener("resize", onResize);
    return () => {
      stopped = true;
      cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener("resize", onResize);
    };
  }, [tone]);

  return <canvas ref={canvasRef} className={className} aria-hidden />;
}
