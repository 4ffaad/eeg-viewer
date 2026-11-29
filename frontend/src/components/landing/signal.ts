/**
 * Deterministic synthetic EEG-like traces for the landing page mocks.
 * Not derived from any recording; the same seed always draws the same path.
 */

function seeded(seed: number) {
  let state = seed % 2147483647;
  if (state <= 0) state += 2147483646;
  return () => {
    state = (state * 16807) % 2147483647;
    return (state - 1) / 2147483646;
  };
}

type TraceOptions = {
  seed: number;
  width: number;
  height: number;
  step?: number;
  amplitude?: number;
  /** Fraction range [start, end] of the width drawn as a high-amplitude burst. */
  burst?: readonly [number, number];
};

/** Return an SVG path `d` for one synthetic channel. */
export function tracePath({
  seed,
  width,
  height,
  step = 3,
  amplitude = 0.32,
  burst,
}: TraceOptions): string {
  const random = seeded(seed);
  const waves = Array.from({ length: 5 }, (_, index) => ({
    frequency: 0.018 + random() * 0.05 * (index + 1),
    phase: random() * Math.PI * 2,
    weight: 0.35 + random() * 0.65,
  }));
  const mid = height / 2;
  const points: string[] = [];
  for (let x = 0; x <= width; x += step) {
    let y = 0;
    for (const wave of waves)
      y += Math.sin(x * wave.frequency + wave.phase) * wave.weight;
    y = (y / waves.length) * 1.6 + (random() - 0.5) * 0.45;
    if (burst) {
      const t = x / width;
      if (t > burst[0] && t < burst[1]) {
        const local = (t - burst[0]) / (burst[1] - burst[0]);
        const envelope = Math.sin(local * Math.PI);
        y +=
          Math.sin(x * 0.42) * 1.9 * envelope +
          Math.sign(Math.sin(x * 0.21)) * 0.7 * envelope;
      }
    }
    const py = mid - y * amplitude * mid;
    points.push(`${x === 0 ? "M" : "L"}${x.toFixed(1)} ${py.toFixed(1)}`);
  }
  return points.join("");
}
