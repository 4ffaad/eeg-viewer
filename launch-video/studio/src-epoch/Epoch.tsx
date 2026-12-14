import { CameraMotionBlur } from "@remotion/motion-blur";
import React, { useEffect, useState } from "react";
import {
  AbsoluteFill, Audio, continueRender, delayRender, Easing, interpolate, interpolateColors,
  spring, staticFile, useCurrentFrame, useVideoConfig,
} from "remotion";
import { LINES, type Line } from "./vo";

// Epoch launch reel v2, 9:16. Cinematic pass: a camera that never stops, 3D depth, light,
// grain, slams and shockwaves. Brand from fyp DESIGN.md (dark canvas, #4c9aff, amber dashed
// 4 s window, Instrument Sans + Plex Mono). Every trace, score and timestamp is synthetic.
export const EPOCH_FRAMES = 750;
export const BG = "#05070a", INK = "#eef2f7", BODY = "#c9d2de", MUTED = "#8a94a3";
const ACC = "#4c9aff", AMBER = "#e3b341", PANEL = "#0b1018", HAIR = "rgba(255,255,255,0.10)";
export const AMBER_C = AMBER;
export const SANS = "Instrument Sans", MONO = "IBM Plex Mono";
export const S = {hours: 0, moment: 63, scroll: 128, scroll2: 159, turn: 214, meet: 250, drop: 291, see: 332, score: 378, clock: 436, jump: 504, you: 566, end: 619};
export const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
export const ease = Easing.bezier(0.22, 1, 0.36, 1);
export const inOut = Easing.bezier(0.65, 0, 0.35, 1);
export const lin = (f: number, a: number, b: number, from = 0, to = 1, e = ease) =>
  interpolate(f, [a, b], [from, to], { ...clamp, easing: e });
export const kf = (f: number, ks: [number, number][], e = inOut) =>
  interpolate(f, ks.map((k) => k[0]), ks.map((k) => k[1]), { ...clamp, easing: e });

// ---------- synthetic signal ----------
export function seeded(seed: number) {
  let s = seed % 2147483647; if (s <= 0) s += 2147483646;
  return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
}
export function tracePath(seed: number, width: number, height: number, amp = 0.32, burst?: [number, number], step = 4) {
  const r = seeded(seed);
  const waves = Array.from({ length: 5 }, (_, i) => ({ fr: 0.018 + r() * 0.05 * (i + 1), ph: r() * Math.PI * 2, w: 0.35 + r() * 0.65 }));
  const mid = height / 2, pts: string[] = [];
  for (let x = 0; x <= width; x += step) {
    let y = 0; for (const v of waves) y += Math.sin(x * v.fr + v.ph) * v.w;
    y = (y / waves.length) * 1.6 + (r() - 0.5) * 0.45;
    if (burst) { const t = x / width; if (t > burst[0] && t < burst[1]) { const env = Math.sin(((t - burst[0]) / (burst[1] - burst[0])) * Math.PI); y += Math.sin(x * 0.42) * 1.9 * env + Math.sign(Math.sin(x * 0.21)) * 0.7 * env; } }
    pts.push(`${x === 0 ? "M" : "L"}${x} ${(mid - y * amp * mid).toFixed(1)}`);
  }
  return pts.join("");
}
export const CH = ["Fp1-F7","F7-T3","T3-T5","T5-O1","Fp2-F8","F8-T4","T4-T6","T6-O2","Fp1-F3","F3-C3","C3-P3","P3-O1","Fp2-F4","F4-C4","C4-P4","P4-O2","Fz-Cz","Cz-Pz"];
export const LONG = 4200;
export const longPaths = CH.map((_, i) => tracePath(101 + i * 7, LONG, 60, 0.38, i % 3 !== 2 ? [0.62, 0.7] : undefined));
const UI_W = 880;
const uiPaths = CH.map((_, i) => tracePath(301 + i * 11, UI_W, 40, 0.42, i % 4 !== 3 ? [0.58, 0.72] : undefined, 3));
const TX0 = 130, TW = UI_W - 80;
const BURST_X = TX0 + TW * 0.58, BURST_W = TW * 0.14;

// ---------- fonts ----------
export const useFonts = () => {
  const [h] = useState(() => delayRender("fonts"));
  useEffect(() => {
    const fonts = [
      new FontFace(SANS, `url(${staticFile("epoch/fonts/InstrumentSans-Regular.ttf")})`, { weight: "400" }),
      new FontFace(SANS, `url(${staticFile("epoch/fonts/InstrumentSans-Bold.ttf")})`, { weight: "700" }),
      new FontFace(MONO, `url(${staticFile("epoch/fonts/IBMPlexMono-Regular.ttf")})`, { weight: "400" }),
    ];
    Promise.all(fonts.map((f) => f.load())).then((ls) => { ls.forEach((f) => (document.fonts as any).add(f)); continueRender(h); });
  }, [h]);
};

// ---------- brand mark ----------
// Epoch "Overlap" mark (frontend/src/components/brand/EpochLogo.tsx, docs/design/logo/v2): two 4 s windows,
// the second stepped forward by the 2 s stride, the shared half cut clear. Same split animation as the site.
export const BACK = "M72 72H128A28 28 0 0 0 100 100V156A28 28 0 0 0 128 184H72A28 28 0 0 1 44 156V100A28 28 0 0 1 72 72Z";
export const FRONT = "M184 72H128A28 28 0 0 1 156 100V156A28 28 0 0 1 128 184H184A28 28 0 0 0 212 156V100A28 28 0 0 0 184 72Z";
export const Mark: React.FC<{ size: number; t: number; ink?: string }> = ({ size, t, ink = INK }) => {
  const pop = lin(t, 2, 15);                       // 0.08 s → 0.5 s
  const split = lin(t, 15, 34, 0, 1, inOut);       // 0.5 s → 1.12 s
  const front = interpolate(split, [0, 1], [0, 1]);
  return (
    <svg viewBox="16 16 224 224" width={size} height={size} style={{ overflow: "visible" }}>
      <g opacity={pop} transform={`translate(128 128) scale(${0.86 + 0.14 * pop}) translate(-128 -128)`}>
        <path d={BACK} fill={ink} transform={`translate(${32 * (1 - split)} 0)`} />
        <path d={FRONT} fill={interpolateColors(front, [0, 1], [ink, ACC])} transform={`translate(${-32 * (1 - split)} 0)`} />
      </g>
    </svg>
  );
};

// ---------- atmosphere: drifting light, grain, vignette ----------
const Atmosphere: React.FC = () => {
  const f = useCurrentFrame();
  const warm = f >= S.moment && f < S.turn ? 1 : 0;
  const blue = f >= S.meet ? 1 : 0.4;
  const x1 = 540 + Math.sin(f / 70) * 380, y1 = 700 + Math.cos(f / 90) * 420;
  const x2 = 540 + Math.cos(f / 55) * 420, y2 = 1350 + Math.sin(f / 80) * 300;
  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      <div style={{ position: "absolute", left: x1 - 700, top: y1 - 700, width: 1400, height: 1400, borderRadius: "50%", background: `radial-gradient(circle, rgba(76,154,255,${0.14 * blue}) 0%, rgba(76,154,255,0) 60%)` }} />
      <div style={{ position: "absolute", left: x2 - 650, top: y2 - 650, width: 1300, height: 1300, borderRadius: "50%", background: `radial-gradient(circle, rgba(227,179,65,${0.10 * warm + 0.03}) 0%, rgba(227,179,65,0) 60%)` }} />
    </AbsoluteFill>
  );
};
const Grain: React.FC = () => {
  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
            <AbsoluteFill style={{ background: "radial-gradient(ellipse 75% 60% at 50% 50%, rgba(0,0,0,0) 55%, rgba(0,0,0,0.65) 100%)" }} />
    </AbsoluteFill>
  );
};
// light sweep: a soft diagonal band that crosses the frame
const Sweep: React.FC<{ at: number; dur?: number; color?: string; strength?: number }> = ({ at, dur = 26, color = "255,255,255", strength = 0.16 }) => {
  const f = useCurrentFrame(); if (f < at || f > at + dur) return null;
  const p = lin(f, at, at + dur, 0, 1, inOut);
  return <AbsoluteFill style={{ pointerEvents: "none", mixBlendMode: "screen", background: `linear-gradient(115deg, rgba(${color},0) ${p * 160 - 40}%, rgba(${color},${strength}) ${p * 160 - 20}%, rgba(${color},0) ${p * 160}%)` }} />;
};
const Flash: React.FC<{ at: number; len?: number; color?: string; max?: number }> = ({ at, len = 6, color = "255,255,255", max = 0.9 }) => {
  const f = useCurrentFrame(); if (f < at || f > at + len) return null;
  return null; // full-frame flashes read as flicker: removed
};
const Shockwave: React.FC<{ at: number; x: number; y: number; color?: string; size?: number }> = ({ at, x, y, color = ACC, size = 1400 }) => {
  const f = useCurrentFrame(); if (f >= -1) return null; // effects removed: clean look
  const p = lin(f, at, at + 24, 0, 1, Easing.out(Easing.cubic)); const d = 80 + p * size;
  return <div style={{ position: "absolute", left: x - d / 2, top: y - d / 2, width: d, height: d, borderRadius: "50%", border: `${10 * (1 - p) + 2}px solid ${color}`, opacity: 1 - p, pointerEvents: "none" }} />;
};
const Particles: React.FC<{ at: number; x: number; y: number; n?: number; color?: string; spread?: number }> = ({ at, x, y, n = 48, color = ACC, spread = 900 }) => {
  const f = useCurrentFrame(); if (f >= -1) return null; // effects removed: clean look
  const r = seeded(at * 3 + 11); const p = lin(f, at, at + 50, 0, 1, Easing.out(Easing.quad));
  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      {Array.from({ length: n }, (_, i) => {
        const a = r() * Math.PI * 2, d = (0.3 + r() * 0.7) * spread * p, s = 4 + r() * 10;
        return <div key={i} style={{ position: "absolute", left: x + Math.cos(a) * d - s / 2, top: y + Math.sin(a) * d - s / 2, width: s, height: s, borderRadius: s, background: i % 5 === 0 ? INK : color, opacity: (1 - p) * 0.9 }} />;
      })}
    </AbsoluteFill>
  );
};

// ---------- headline: words slam in on the voice, key words get a fill wipe ----------
const KEY: Record<string, string> = { "moment": AMBER, "Not": INK, "anymore.": INK, "case.": ACC, "channel.": ACC, "window.": ACC, "clock.": ACC, "moment.": AMBER, "decide.": ACC, "scrolling.": AMBER,
  "place.": ACC, "encrypted,": ACC, "model.": ACC, "time.": ACC, "threshold.": AMBER, "second.": AMBER, "yours.": ACC, "back.": ACC };
export const Headline: React.FC<{ id: string; y?: number; size?: number; from?: number; to?: number; slam?: number; lines?: Line[] }> = ({ id, y = 300, size = 100, from = 0, to = 99, slam = 1.5, lines = LINES }) => {
  const f = useCurrentFrame(); const { fps } = useVideoConfig();
  const line = lines.find((l) => l.id === id)!;
  return (
    <div style={{ position: "absolute", left: 70, right: 70, top: y, display: "flex", flexWrap: "wrap", justifyContent: "center", columnGap: size * 0.26, rowGap: size * 0.08,
      fontFamily: SANS, fontSize: size, lineHeight: 1.05, letterSpacing: "-0.035em", color: INK }}>
      {line.words.slice(from, to).map((w, i) => {
        const p = spring({ frame: f - (w.f - 3), fps, config: { damping: 12, stiffness: 260, mass: 0.6 } });
        const k = KEY[w.w];
        const fill = k ? lin(f, w.f + 1, w.f + 9) : 0;
        return (
          <span key={i} style={{ position: "relative", display: "inline-block", opacity: Math.min(1, p * 1.4), transform: `translateY(${(1 - p) * 40}px) scale(${slam - (slam - 1) * p})`,
            color: k && k !== INK ? k : INK, fontWeight: k ? 700 : 400 }}>
            {k && k !== INK && <span style={{ position: "absolute", left: -10, right: -10, top: "12%", bottom: "4%", borderRadius: 14, background: k, opacity: 0.16, transform: `scaleX(${fill})`, transformOrigin: "0 50%" }} />}
            <span style={{ position: "relative" }}>{w.w}</span>
          </span>
        );
      })}
    </div>
  );
};

// ---------- opening: brainwaves flying toward camera on a 3D plane ----------
export const WavePlane: React.FC<{ wide?: boolean }> = ({ wide = false }) => {
  const f = useCurrentFrame();
  const rows = 34, rowH = 110;
  const travel = (f * 22) % rowH;
  const shift = (f * 30) % 2400;
  return (
    <AbsoluteFill>
      <div style={{ position: "absolute", left: wide ? -1900 : -900, width: wide ? 4880 : 2880, top: 520, height: rows * rowH, transformOrigin: "50% 0%",
        transform: `perspective(900px) rotateX(${68 + Math.sin(f / 30) * 2}deg) rotateZ(${Math.sin(f / 40) * 3}deg)`,
        WebkitMaskImage: "linear-gradient(to bottom, rgba(0,0,0,0) 0%, rgba(0,0,0,1) 30%)" }}>
        {Array.from({ length: rows }, (_, i) => (
          <svg key={i} width={LONG} height={70} style={{ position: "absolute", top: i * rowH + travel, left: -shift * (i % 2 ? 1 : 0.7) }}>
            <path d={longPaths[i % 18]} fill="none" stroke={i % 6 === 0 ? ACC : BODY} strokeWidth={3} opacity={0.75} />
          </svg>
        ))}
      </div>
    </AbsoluteFill>
  );
};

// ---------- the moment: face-on wall, flag lands, camera dives through it ----------
export const MomentWall: React.FC<{ wide?: boolean }> = ({ wide = false }) => {
  const f = useCurrentFrame();
  const local = f - S.moment;
  const shift = interpolate(local, [0, 26], [1700, 2272], { ...clamp, easing: Easing.out(Easing.cubic) });
  const rowH = 52, top = 700;
  const burstX = LONG * 0.66 - shift;
  const flagAt = LINES[1].words[1].f - 2, flagP = lin(f, flagAt, flagAt + 9); // lands on "moment"
  const dive = lin(f, S.scroll - 16, S.scroll, 0, 1, Easing.in(Easing.cubic));
  const cx = burstX + 40, cy = top + rowH * 9;
  return (
    <AbsoluteFill style={{ transformOrigin: `${cx}px ${cy}px`, transform: `scale(${1 + lin(f, S.moment, S.scroll, 0, 0.06)})` }}>
      <div style={{ position: "absolute", left: wide ? -1200 : 0, top, width: wide ? 3480 : 1080, height: rowH * 18, overflow: "hidden", WebkitMaskImage: wide ? "linear-gradient(90deg, transparent 4%, black 30%, black 64%, transparent 88%)" : undefined }}>
        <svg width={LONG} height={rowH * 18} style={{ transform: `translateX(${-shift + (wide ? 1200 : 0)}px)` }}>
          {longPaths.map((d, i) => <path key={i} d={d} transform={`translate(0 ${i * rowH - 4})`} fill="none" stroke={f >= flagAt ? MUTED : i % 3 !== 2 ? INK : MUTED} strokeWidth={2} opacity={f >= flagAt ? 0.85 - 0.5 * flagP : 0.85} />)}
        </svg>
      </div>
      {f >= flagAt && <div style={{ position: "absolute", top: top - 18, height: rowH * 18 + 36, left: burstX - 150, width: 380, border: `5px dashed ${AMBER}`, borderRadius: 18, opacity: flagP, transform: `scale(${1.6 - 0.6 * flagP})`, background: "rgba(227,179,65,0.10)" }} />}
      {f >= flagAt && <div style={{ position: "absolute", top, left: burstX - 150, width: 380, height: rowH * 18, overflow: "hidden", opacity: flagP }}>
        <svg width={LONG} height={rowH * 18} style={{ transform: `translateX(${-shift - (burstX - 150)}px)` }}>
          {longPaths.map((d, i) => <path key={i} d={d} transform={`translate(0 ${i * rowH - 4})`} fill="none" stroke={AMBER} strokeWidth={3} />)}
        </svg>
      </div>}
      {f >= flagAt && <div style={{ position: "absolute", top: top - 96, left: burstX - 150, width: 380, display: "flex", justifyContent: "center", opacity: lin(f, flagAt + 4, flagAt + 12), transform: `translateY(${(1 - lin(f, flagAt + 4, flagAt + 14)) * 20}px)` }}>
        <span style={{ background: AMBER, color: BG, fontFamily: MONO, fontSize: 30, padding: "8px 18px", borderRadius: 12, whiteSpace: "nowrap" }}>the moment · 02:16:34</span>
      </div>}
      <Shockwave at={flagAt} x={burstX + 40} y={cy} color={AMBER} size={1100} />
    </AbsoluteFill>
  );
};

// ---------- finding it: the moment is one 4 s window among thousands; the row races, then stops dead on it ----------
export const tcOf = (n: number) => [Math.floor(n / 3600), Math.floor((n % 3600) / 60), n % 60].map((v) => String(v).padStart(2, "0")).join(":");
const BOX = 150, STEP = 190, ROW_Y = 1000, MK = 6;
const RACE_V = 150; // px per frame at full speed
const boxTrace = (k: number) => tracePath(900 + k * 13, BOX - 28, 70, 0.5, undefined, 3);
const MOMENT_TRACE = tracePath(77, BOX - 28, 70, 0.42, [0.2, 0.8], 3);
const rowShift = (f: number) => {
  const walk = (STEP / 15); // one window every 15 frames
  let x = MK * STEP;
  for (let g = S.scroll; g < Math.min(f, S.turn); g++) {
    const race = interpolate(g, [S.scroll2, S.scroll2 + 30], [0, 1], { ...clamp, easing: inOut });
    x += walk + (RACE_V - walk) * race;
  }
  return x;
};
const STOP = (() => { const raw = rowShift(S.turn); return { raw, k: Math.round(raw / STEP) + 1 }; })();
export const WindowsScene: React.FC<{ wide?: boolean }> = ({ wide = false }) => {
  const f = useCurrentFrame();
  const stop = lin(f, S.turn, S.turn + 9, 0, 1, Easing.out(Easing.cubic));
  const shift = f < S.turn ? rowShift(f) : STOP.raw + (STOP.k * STEP - STOP.raw) * stop;
  const intro = lin(f, S.scroll, S.scroll + 14); // the highlighted moment shrinks back into the row
  const zoom = 1 + 1.3 * (1 - intro);
  const racing = f >= S.scroll2 && f < S.turn;
  const fall = lin(f, S.turn + 6, S.turn + 24, 0, 1, Easing.in(Easing.cubic));
  const found = lin(f, S.turn + 4, S.turn + 12);
  const reach = wide ? 1900 : 700; const k0 = Math.floor((shift - reach) / STEP), k1 = k0 + Math.ceil((2 * reach) / STEP) + 1;
  const total = 13859;
  // ceil: motion-blur samples within one frame share one number, so digits never smear
  const n = Math.round(total * Math.pow(lin(Math.ceil(f), S.scroll2, S.turn - 2, 0, 1, (x) => x), 1.8));
  // the dot hops box to box: slow while walking, quick while racing, lands on the found box
  const period = racing ? 6 : 15;
  const hopPhase = f < S.turn ? ((f - S.scroll) % period) / period : 0;
  const hop = f < S.turn ? Math.sin(hopPhase * Math.PI) * (racing ? 50 : 80) : Math.sin(Math.min(1, (f - S.turn) / 10) * Math.PI) * 60;
  return (
    <AbsoluteFill style={{ transformOrigin: `540px ${ROW_Y + BOX / 2}px`, transform: `scale(${zoom})` }}>
      {Array.from({ length: k1 - k0 + 1 }, (_, j) => {
        const k = k0 + j; if (k < 0) return null;
        const x = 540 - BOX / 2 + k * STEP - shift;
        const isMoment = k === MK && f < S.scroll2;
        const isFound = k === STOP.k && f >= S.turn;
        const amber = isMoment ? 1 - lin(f, S.scroll + 12, S.scroll + 26) : isFound ? found : 0;
        const dropY = !isFound && f >= S.turn ? fall * 700 : 0;
        const op = !isFound && f >= S.turn ? 1 - fall : 1;
        const col = amber > 0.5 ? AMBER : INK;
        return (
          <div key={k} style={{ position: "absolute", left: x, top: ROW_Y + dropY, width: BOX, height: BOX, borderRadius: 14, opacity: op,
            border: `3px solid ${amber > 0 ? `rgba(227,179,65,${0.35 + 0.65 * amber})` : "rgba(238,242,247,0.55)"}`, background: amber > 0 ? `rgba(227,179,65,${0.10 * amber})` : "transparent" }}>
            <svg width={BOX - 28} height={70} style={{ position: "absolute", left: 11, top: 37, overflow: "visible" }}>
              <path d={(isMoment || isFound) ? MOMENT_TRACE : boxTrace(k)} fill="none" stroke={col} strokeWidth={2.5} opacity={amber > 0.5 ? 1 : 0.6} />
            </svg>
          </div>
        );
      })}
      {/* the hopping dot */}
      <div style={{ position: "absolute", left: 540 - 16, top: ROW_Y - 40 - hop, width: 32, height: 32, borderRadius: 16, background: f >= S.turn ? AMBER : INK, opacity: intro }} />
      {/* labels */}
      <div style={{ position: "absolute", left: 0, right: 0, top: ROW_Y + BOX + 50, textAlign: "center", fontFamily: MONO, fontSize: 34, color: MUTED,
        opacity: f < S.scroll2 ? lin(f, S.scroll + 10, S.scroll + 20) : 0 }}>one window = 4 seconds of EEG</div>
      <div style={{ position: "absolute", left: 0, right: 0, top: ROW_Y + BOX + 50, textAlign: "center", fontFamily: MONO, fontSize: 40, color: INK,
        opacity: f >= S.scroll2 && f < S.turn + 10 ? lin(f, S.scroll2, S.scroll2 + 8) * (1 - lin(f, S.turn, S.turn + 10)) : 0 }}>
        window {n.toLocaleString("en")} of {total.toLocaleString("en")}
      </div>
      <div style={{ position: "absolute", left: 0, right: 0, top: ROW_Y + BOX + 50, textAlign: "center", opacity: found }}>
        <span style={{ background: AMBER, color: BG, fontFamily: MONO, fontSize: 32, padding: "8px 18px", borderRadius: 12 }}>02:16:34</span>
      </div>
    </AbsoluteFill>
  );
};

// ---------- the reveal: burst, rays, mark flies in from depth ----------
export const MeetScene: React.FC = () => {
  const f = useCurrentFrame(); const { fps } = useVideoConfig();
  const local = f - S.meet;
  const fly = spring({ frame: local, fps, config: { damping: 14, stiffness: 120 } });
  const burst = lin(local, 0, 30);
  return (
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "center" }}>
      {false && <div style={{ position: "absolute", width: 2400, height: 2400, left: 540 - 1200, top: 960 - 1200, borderRadius: "50%", opacity: 0.55 * (1 - burst * 0.5),
        background: `repeating-conic-gradient(from ${local * 0.8}deg, rgba(76,154,255,0.0) 0deg, rgba(76,154,255,0.22) 4deg, rgba(76,154,255,0.0) 12deg)`, WebkitMaskImage: "radial-gradient(circle, black 0%, transparent 55%)" }} />}
      <div style={{ fontFamily: SANS, fontSize: 70, color: BODY, letterSpacing: "-0.03em", marginBottom: 50, opacity: lin(f, LINES[4].words[0].f - 3, LINES[4].words[0].f + 5), transform: `translateY(${(1 - lin(f, LINES[4].words[0].f - 3, LINES[4].words[0].f + 8)) * 30}px)` }}>Meet</div>
      <div style={{ display: "flex", alignItems: "center", gap: 34, opacity: Math.min(1, fly * 1.5), transform: `translateY(${(1 - fly) * 40}px) scale(${0.96 + 0.04 * fly})` }}>
        <Mark size={240} t={local} />
        <span style={{ fontFamily: SANS, fontSize: 220, color: INK, letterSpacing: "-0.04em", opacity: lin(local, 28, 40), transform: `translateX(${(1 - lin(local, 28, 42)) * -60}px)` }}>epoch</span>
      </div>
    </AbsoluteFill>
  );
};

// ---------- product UI ----------
const Panel: React.FC<{ children: React.ReactNode; title: string; meta?: string }> = ({ children, title, meta }) => (
  <div style={{ position: "absolute", left: 60, top: 640, width: 960, height: 1120, background: PANEL, border: `2px solid ${HAIR}`, borderRadius: 34, overflow: "hidden", boxShadow: "0 80px 160px rgba(0,0,0,0.7), 0 0 0 1px rgba(76,154,255,0.08)" }}>
    <div style={{ height: 84, display: "flex", alignItems: "center", gap: 18, padding: "0 34px", borderBottom: `2px solid ${HAIR}` }}>
      <svg viewBox="16 16 224 224" width={38} height={38}><path d={BACK} fill={INK} /><path d={FRONT} fill={ACC} /></svg>
      <span style={{ fontFamily: SANS, fontSize: 32, color: INK, letterSpacing: "-0.02em" }}>{title}</span>
      <span style={{ marginLeft: "auto", fontFamily: MONO, fontSize: 24, color: MUTED }}>{meta}</span>
    </div>
    <div style={{ position: "absolute", top: 86, left: 0, right: 0, bottom: 0 }}>{children}</div>
  </div>
);
// panel content enters with a sideways whip
const Swap: React.FC<{ at: number; children: React.ReactNode }> = ({ at, children }) => {
  const f = useCurrentFrame(); const p = lin(f, at, at + 9);
  return <AbsoluteFill style={{ transform: `translateX(${(1 - p) * 260}px)`, opacity: p}}>{children}</AbsoluteFill>;
};

const Traces: React.FC<{ from: number; rows?: number; draw?: boolean; top?: number; rowH?: number; dimOthers?: boolean; glow?: boolean }> = ({ from, rows = 18, draw = false, top = 30, rowH = 50, dimOthers = false, glow = false }) => {
  const f = useCurrentFrame();
  return (
    <div style={{ position: "absolute", left: 0, right: 0, top }}>
      {CH.slice(0, rows).map((c, i) => {
        const p = draw ? lin(f, from + i * 1.4, from + i * 1.4 + 14) : 1;
        const burstRow = i % 4 !== 3;
        return (
          <div key={c} style={{ position: "absolute", top: i * rowH, left: 0, height: rowH, width: 960, opacity: draw ? Math.min(1, p * 2) : 1, transform: draw ? `translateX(${(1 - p) * 120}px)` : undefined }}>
            <span style={{ position: "absolute", left: 26, top: rowH / 2 - 14, fontFamily: MONO, fontSize: 20, color: MUTED, width: 110 }}>{c}</span>
            <svg width={UI_W - 80} height={rowH} viewBox={`0 0 ${UI_W} 40`} preserveAspectRatio="none" style={{ position: "absolute", left: 130, overflow: "visible" }}>
              <path d={uiPaths[i]} fill="none" stroke={dimOthers && !burstRow ? "#3a4351" : glow && i % 5 === 0 ? ACC : BODY} strokeWidth={1.7} pathLength={1}
                strokeDasharray={1} strokeDashoffset={1 - p} vectorEffect="non-scaling-stroke" />
            </svg>
          </div>
        );
      })}
    </div>
  );
};

const DropScene: React.FC = () => {
  const f = useCurrentFrame(); const { fps } = useVideoConfig();
  const land = S.drop + 11;
  const fall = spring({ frame: f - (land - 9), fps, config: { damping: 10, stiffness: 170 } });
  const squash = f >= land && f < land + 8 ? 1 - 0.12 * Math.sin(((f - land) / 8) * Math.PI) : 1;
  const lit = lin(f, land, land + 5);
  return (
    <AbsoluteFill>
      <div style={{ position: "absolute", left: 80, right: 80, top: 80, height: 560, border: `3px dashed ${lit > 0.5 ? ACC : "rgba(255,255,255,0.18)"}`, borderRadius: 28, background: `rgba(76,154,255,${0.10 * lit})` }} />
      <div style={{ position: "absolute", left: 300, top: 150, width: 360, height: 280, transformOrigin: "50% 100%", transform: `translateY(${(1 - fall) * -900}px) rotate(${(1 - fall) * -14}deg) scale(${1 / squash}, ${squash})` }}>
        <svg viewBox="0 0 280 220" width={360} height={280}>
          <path d="M14 40a18 18 0 0 1 18-18h76l26 24h114a18 18 0 0 1 18 18v124a18 18 0 0 1-18 18H32a18 18 0 0 1-18-18Z" fill="#1a2433" stroke={ACC} strokeWidth={4} />
          <path d="M14 78h252" stroke={ACC} strokeWidth={3} opacity={0.5} />
        </svg>
        <div style={{ position: "absolute", left: 0, right: 0, top: 150, textAlign: "center", fontFamily: MONO, fontSize: 28, color: BODY }}>case_0142</div>
      </div>
      <Shockwave at={land} x={480} y={410} size={900} />
      {(() => { const p = spring({ frame: f - (land + 24), fps, config: { damping: 9, stiffness: 200 } }); return (
        <div style={{ position: "absolute", left: 0, right: 0, top: 720, display: "flex", justifyContent: "center", opacity: Math.min(1, p * 2), transform: `scale(${2 - p})` }}>
          <div style={{ display: "flex", alignItems: "center", gap: 18, padding: "22px 36px", borderRadius: 999, background: "rgba(76,154,255,0.14)", border: `2px solid rgba(76,154,255,0.45)` }}>
            <svg width={34} height={38} viewBox="0 0 30 34"><rect x="3" y="14" width="24" height="18" rx="4" fill={ACC} /><path d={`M8 14V${10 - lin(f, land + 30, land + 36) * -0}a7 7 0 0 1 14 0v4`} stroke={ACC} strokeWidth={3.5} fill="none" /></svg>
            <span style={{ fontFamily: SANS, fontSize: 36, color: INK }}>Encrypted on arrival</span>
            <span style={{ fontFamily: MONO, fontSize: 24, color: MUTED }}>AES-GCM</span>
          </div>
        </div>); })()}
    </AbsoluteFill>
  );
};

const ScoreStrip: React.FC<{ from: number; top: number; flagged: number }> = ({ from, top, flagged }) => {
  const f = useCurrentFrame(); const { fps } = useVideoConfig();
  const n = 15; const r = seeded(77);
  const scores = Array.from({ length: n }, (_, i) => (i === flagged ? 0.91 : i === flagged - 1 || i === flagged + 1 ? 0.55 + r() * 0.1 : 0.08 + r() * 0.22));
  const bw = TW / n;
  return (
    <div style={{ position: "absolute", left: 0, right: 0, top, height: 120 }}>
      <div style={{ position: "absolute", left: TX0, width: TW, top: 100, height: 2, background: HAIR }} />
      {scores.map((s, i) => {
        const p = spring({ frame: f - (from + i * 2), fps, config: { damping: 9, stiffness: 220 } });
        const flag = i === flagged;
        return <div key={i} style={{ position: "absolute", left: TX0 + i * bw + 4, width: bw - 8, top: 100 - s * 90 * p, height: Math.max(0, s * 90 * p), borderRadius: 6, background: flag ? AMBER : s > 0.5 ? "#7d8fa8" : "#3a4556", boxShadow: flag ? `0 0 30px rgba(227,179,65,0.6)` : undefined }} />;
      })}
    </div>
  );
};
const FlagBox: React.FC<{ at: number; top: number; height: number; label?: boolean }> = ({ at, top, height, label = true }) => {
  const f = useCurrentFrame(); const p = lin(f, at, at + 9);
  return (
    <>
      <div style={{ position: "absolute", left: BURST_X - 8, width: BURST_W + 16, top, height, border: `4px dashed ${AMBER}`, borderRadius: 14, background: "rgba(227,179,65,0.08)", opacity: p, transform: `scale(${1.4 - 0.4 * p})`, boxShadow: `0 0 ${50 * p}px rgba(227,179,65,0.25)` }} />
      {label && <div style={{ position: "absolute", left: BURST_X - 140, width: BURST_W + 280, top: top - 54, textAlign: "center", opacity: p, fontFamily: MONO, fontSize: 26, color: AMBER }}>review · 0.91</div>}
    </>
  );
};

const Pose: React.FC<{ jerk: number }> = ({ jerk }) => {
  const f = useCurrentFrame();
  const a = Math.sin(f * 0.9) * 12 * jerk, b = Math.cos(f * 1.1) * 10 * jerk, idle = Math.sin(f * 0.08) * 2;
  const J = { head: [250, 150 + idle], neck: [300, 160], hip: [520, 180], lh: [380 + a, 95], le: [340, 120], rh: [400 - b, 240], re: [350, 215], lk: [620, 140 + b], lf: [720, 150 + a * 0.6], rk: [620, 220 - a], rf: [720, 210] } as Record<string, number[]>;
  const bones = [["head", "neck"], ["neck", "hip"], ["neck", "le"], ["le", "lh"], ["neck", "re"], ["re", "rh"], ["hip", "lk"], ["lk", "lf"], ["hip", "rk"], ["rk", "rf"]];
  return (
    <svg width={860} height={340} viewBox="0 0 860 340">
      <rect x="160" y="70" width="640" height="200" rx="22" fill="#121a26" stroke={jerk > 0.5 ? AMBER : HAIR} strokeWidth={jerk > 0.5 ? 3 : 2} />
      {bones.map(([p, q], i) => <line key={i} x1={J[p][0]} y1={J[p][1]} x2={J[q][0]} y2={J[q][1]} stroke={ACC} strokeWidth={6} strokeLinecap="round" />)}
      {Object.values(J).map(([x, y], i) => <circle key={i} cx={x} cy={y} r={9} fill={INK} />)}
    </svg>
  );
};

const ClockScene: React.FC<{ jumping: boolean }> = ({ jumping }) => {
  const f = useCurrentFrame(); const { fps } = useVideoConfig();
  const click = S.jump + 12;
  const zip = jumping ? lin(f, click, click + 10, 0, 1, Easing.bezier(0.7, 0, 0.2, 1)) : 0;
  const startX = TX0 + TW * 0.18 + (S.jump - S.clock) * 0.9;
  const px = jumping ? startX + (BURST_X + BURST_W / 2 - startX) * zip : TX0 + TW * 0.18 + (f - S.clock) * 0.9;
  const secs = Math.round(8048 + ((px - TX0) / TW) * 600);
  const appear = spring({ frame: f - S.clock, fps, config: { damping: 13 } });
  const cur = jumping ? { x: interpolate(f, [S.jump, click], [760, BURST_X + BURST_W / 2], { ...clamp, easing: ease }), y: interpolate(f, [S.jump, click], [1020, 720], { ...clamp, easing: ease }) } : null;
  const press = jumping ? 1 - 0.2 * Math.max(0, 1 - Math.abs(f - click) / 3) : 1;
  const pulse = 0.5 + 0.5 * Math.sin(f * 0.5);
  return (
    <AbsoluteFill>
      <div style={{ position: "absolute", left: 50, top: 24, opacity: appear, transform: `translateY(${(1 - appear) * -80}px) scale(${0.9 + 0.1 * appear})` }}>
        <Pose jerk={zip} />
        <div style={{ position: "absolute", left: 180, top: 86, fontFamily: MONO, fontSize: 22, color: INK, background: "rgba(5,7,10,0.75)", padding: "4px 10px", borderRadius: 8 }}>CAM 1 · {tcOf(secs)}</div>
      </div>
      {/* link between the video clock and the EEG playhead */}
      <svg width={960} height={420} style={{ position: "absolute", left: 0, top: 0, pointerEvents: "none" }}>
        <path d={`M ${240} 290 C ${240} 340, ${px} 320, ${px} 372`} stroke={ACC} strokeWidth={3} fill="none" strokeDasharray="8 8" strokeDashoffset={-f * 2} opacity={0.5 + 0.5 * pulse} />
      </svg>
      <Traces from={0} rows={9} top={400} rowH={50} glow />
      <ScoreStrip from={S.clock - 60} top={860} flagged={8} />
      <FlagBox at={S.clock - 30} top={390} height={590} label={false} />
      <div style={{ position: "absolute", left: px - 2, width: 4, top: 372, height: 618, background: INK, borderRadius: 2 }} />
      <div style={{ position: "absolute", left: px - 100, width: 200, top: 336, textAlign: "center", fontFamily: MONO, fontSize: 24, color: INK }}>EEG · {tcOf(secs)}</div>
      {cur && (
        <svg width={60} height={70} viewBox="0 0 54 64" style={{ position: "absolute", left: cur.x - 6, top: cur.y - 4, transform: `scale(${press})`, transformOrigin: "0 0" }}>
          <path d="M4 3l42 25-19 5-9 18Z" fill={INK} stroke={BG} strokeWidth={3} strokeLinejoin="round" />
        </svg>
      )}
      {jumping && <Shockwave at={click} x={BURST_X + BURST_W / 2} y={720} color={AMBER} size={500} />}
    </AbsoluteFill>
  );
};

const YouScene: React.FC = () => {
  const f = useCurrentFrame(); const { fps } = useVideoConfig();
  const p = spring({ frame: f - (S.you + 6), fps, config: { damping: 13 } });
  const press = S.you + 40;
  return (
    <AbsoluteFill>
      <div style={{ opacity: 0.35 }}><Traces from={0} rows={9} top={60} rowH={50} /></div>
      <FlagBox at={S.you - 40} top={50} height={470} label={false} />
      <div style={{ position: "absolute", left: 90, right: 90, top: 600, padding: "40px 44px", borderRadius: 26, background: "#101826", border: `2px solid ${HAIR}`, opacity: p, transform: `translateY(${(1 - p) * 120}px)` }}>
        <div style={{ fontFamily: MONO, fontSize: 24, color: AMBER }}>window 03:41:08 · score 0.91</div>
        <div style={{ fontFamily: SANS, fontSize: 46, color: INK, letterSpacing: "-0.03em", marginTop: 16, lineHeight: 1.15 }}>A prompt to look,<br />not a diagnosis.</div>
        <div style={{ display: "flex", gap: 16, marginTop: 30 }}>
          {["Reviewed", "Needs a second look"].map((t, i) => (
            <div key={t} style={{ padding: "16px 26px", borderRadius: 14, fontFamily: SANS, fontSize: 28, color: i === 0 ? BG : INK, background: i === 0 ? ACC : "transparent", border: i === 0 ? "none" : `2px solid ${HAIR}`,
              transform: i === 0 ? `scale(${1 - 0.08 * Math.max(0, 1 - Math.abs(f - press) / 4)})` : undefined }}>{f > press && i === 0 ? "✓ Reviewed" : t}</div>
          ))}
        </div>
      </div>
    </AbsoluteFill>
  );
};

// floating card in the 3D camera space, off the panel
const Float: React.FC<{ at: number; until: number; x: number; y: number; z: number; children: React.ReactNode; from?: "l" | "r" }> = ({ at, until, x, y, z, children, from = "r" }) => {
  const f = useCurrentFrame(); const { fps } = useVideoConfig();
  if (f < at || f > until) return null;
  const p = spring({ frame: f - at, fps, config: { damping: 12, stiffness: 160 } });
  const out = lin(f, until - 6, until);
  const bob = Math.sin((f - at) / 9) * 8;
  return (
    <div style={{ position: "absolute", left: x, top: y + bob, transform: `translateZ(${z}px) translateX(${(1 - p) * (from === "r" ? 400 : -400)}px) rotateY(${(1 - p) * (from === "r" ? -40 : 40)}deg)`, opacity: Math.min(1, p * 2) * (1 - out),
      padding: "18px 26px", borderRadius: 18, background: "rgba(16,24,38,0.92)", border: `2px solid rgba(76,154,255,0.35)`, boxShadow: "0 30px 80px rgba(0,0,0,0.6)", whiteSpace: "nowrap" }}>
      {children}
    </div>
  );
};
const FT = (a: string, b: string, c = INK) => (<><div style={{ fontFamily: SANS, fontSize: 32, color: c }}>{a}</div><div style={{ fontFamily: MONO, fontSize: 21, color: MUTED, marginTop: 4 }}>{b}</div></>);

// ---------- shot wrapper: punch-in on the cut ----------
const Shot: React.FC<{ from: number; to: number; children: React.ReactNode; punch?: number; cut?: boolean }> = ({ from, to, children, punch = 0.08, cut = false }) => {
  const f = useCurrentFrame();
  if (f < from || f >= to) return null;
  const inP = cut ? 1 : lin(f, from, from + 8);
  const sc = 1 + punch * (1 - inP);
  return <AbsoluteFill style={{ transform: sc !== 1 ? `scale(${sc})` : undefined, opacity: inP < 1 ? Math.min(1, inP * 1.8) : undefined}}>{children}</AbsoluteFill>;
};

export const EpochShort: React.FC = () => (
  <AbsoluteFill style={{ background: BG }}>
    <Audio src={staticFile("epoch/mix.wav")} />
    <CameraMotionBlur shutterAngle={180} samples={6}><EpochShortPicture /></CameraMotionBlur>
  </AbsoluteFill>
);
const EpochShortPicture: React.FC = () => {
  useFonts();
  const f = useCurrentFrame();
  // global camera shake on hits
  const hit = (at: number, amp: number, len = 9) => (f >= at && f < at + len ? Math.sin(((f - at) / len) * Math.PI) * amp * 0.8 : 0);
  const sh = 0 * hit(0, 0); // camera-shake hits read as flicker: removed
  // product camera: swings in 3D between beats, never fully still
  const ry = kf(f, [[S.drop, 38], [S.drop + 16, -6], [S.see, -10], [S.see + 14, -20], [S.score, -16], [S.score + 14, 3], [S.clock, 6], [S.clock + 16, -7], [S.jump, -8], [S.jump + 12, 0], [S.you, 2], [S.end, -5]]);
  const rx = kf(f, [[S.drop, 18], [S.drop + 16, 6], [S.see, 8], [S.see + 14, 12], [S.score, 10], [S.score + 14, 2], [S.clock, 2], [S.clock + 16, 9], [S.jump, 8], [S.jump + 12, 2], [S.you, 3], [S.end, 6]]);
  const tz = kf(f, [[S.drop, -900], [S.drop + 16, -60], [S.see, 0], [S.see + 14, 40], [S.score, 90], [S.score + 14, -40], [S.score + 34, 40], [S.clock, 60], [S.clock + 16, -80], [S.jump, -40], [S.jump + 14, 260], [S.you, 300], [S.you + 16, -60], [S.end, 0]]);
  // zoom target during the jump: toward the flag
  const jumpZoomX = kf(f, [[S.jump, 0], [S.jump + 14, -120], [S.you, -120], [S.you + 16, 0]]);
  const jumpZoomY = kf(f, [[S.jump, 0], [S.jump + 14, 60], [S.you, 60], [S.you + 16, 0]]);
  const panelMeta = f < S.see ? "new case" : f < S.clock ? "18 ch · 256 Hz" : f < S.you ? "EEG + video · synced" : "your call";
  return (
    <AbsoluteFill style={{ background: BG, overflow: "hidden" }}>
      <AbsoluteFill style={{ transform: `translate(${sh}px, ${sh * 0.5}px)` }}>
        {/* 1. hours of brainwaves: the plane rushes toward camera */}
        <Shot from={S.hours} to={S.moment} punch={0}>
          <WavePlane />
          <Headline id="l1_hours" y={260} size={120} />
        </Shot>
        {/* 2. one moment: wall stops, flag lands, camera dives in */}
        <Shot from={S.moment} to={S.scroll} punch={0.15}>
          <MomentWall />
          <Headline id="l2_moment" y={260} size={110} />
        </Shot>
        {/* 3. finding it? hours of scrolling */}
        <Shot from={S.scroll} to={S.turn} punch={0} cut>
          <WindowsScene />
          <Headline id="l3_old" y={300} size={120} />
        </Shot>
        {/* 4. not anymore */}
        <Shot from={S.turn} to={S.meet} punch={0} cut>
          <WindowsScene />
          <Headline id="l4_turn" y={360} size={170} slam={1.6} />
        </Shot>
        {/* 5. meet epoch */}
        <Shot from={S.meet} to={S.drop} punch={0.3}>
          <MeetScene />
          <Particles at={S.meet} x={540} y={1000} n={70} spread={1100} />
          <Shockwave at={S.meet} x={540} y={1000} size={2000} />
          <Shockwave at={S.meet + 8} x={540} y={1000} size={1500} color={INK} />
        </Shot>
        {/* 6-11. the product, in a moving 3D camera */}
        <Shot from={S.drop} to={S.end} punch={0}>
          <AbsoluteFill>
            <AbsoluteFill style={{ transformOrigin: "50% 1200px", transform: `perspective(1700px) translate3d(${jumpZoomX}px, ${jumpZoomY}px, ${tz}px) rotateX(${rx}deg) rotateY(${ry}deg)` }}>
              <Panel title="Case 0142" meta={panelMeta}>
                {f < S.see && <DropScene />}
                {f >= S.see && f < S.score && <Swap at={S.see}><Traces from={S.see + 2} draw rowH={54} top={20} glow /></Swap>}
                {f >= S.score && f < S.clock && (
                  <Swap at={S.score}>
                    <Traces from={0} rows={14} rowH={50} top={20} dimOthers={f > S.score + 32} />
                    <ScoreStrip from={S.score + 4} top={730} flagged={8} />
                    <FlagBox at={S.score + 32} top={12} height={710} />
                    {(() => { const sx = lin(f, S.score + 2, S.score + 32, TX0, TX0 + TW - TW / 7.5, inOut); return f < S.score + 34 ? <div style={{ position: "absolute", left: sx, width: TW / 7.5, top: 12, height: 830, border: `2px solid ${ACC}`, borderRadius: 10, background: "rgba(76,154,255,0.12)" }} /> : null; })()}
                    <Shockwave at={S.score + 32} x={BURST_X + BURST_W / 2} y={360} color={AMBER} size={700} />
                    <div style={{ position: "absolute", left: 0, right: 0, top: 880, textAlign: "center", fontFamily: MONO, fontSize: 24, color: MUTED }}>4 s windows · 2 s stride</div>
                  </Swap>
                )}
                {f >= S.clock && f < S.jump && <Swap at={S.clock}><ClockScene jumping={false} /></Swap>}
                {f >= S.jump && f < S.you && <ClockScene jumping />}
                {f >= S.you && <Swap at={S.you}><YouScene /></Swap>}
              </Panel>
              {/* floating cards at depth */}
              <Float at={S.drop + 30} until={S.see} x={60} y={560} z={200} from="l">{FT("EEG", "EDF · 18 ch")}</Float>
              <Float at={S.drop + 35} until={S.see} x={640} y={600} z={220}>{FT("Video", "AVI · 2 clips")}</Float>
              <Float at={S.drop + 40} until={S.see} x={600} y={1640} z={160}>{FT("Report", "PDF")}</Float>
              <Float at={S.see + 10} until={S.score} x={580} y={560} z={220}>{FT("18 channels", "bipolar · 256 Hz")}</Float>
              <Float at={S.score + 34} until={S.clock} x={520} y={560} z={220}>{FT("Look here", "score 0.91 · 4 s window", AMBER)}</Float>
              <Float at={S.clock + 18} until={S.jump} x={70} y={1640} z={200} from="l">{FT("Same clock", "video ↔ EEG · gaps kept")}</Float>
            </AbsoluteFill>
          </AbsoluteFill>
        </Shot>
        <Shot from={S.drop} to={S.see}><Headline id="l6_drop" y={330} size={110} /></Shot>
        <Shot from={S.see} to={S.score}><Headline id="l7_see" y={330} size={110} /></Shot>
        <Shot from={S.score} to={S.clock}><Headline id="l8_score" y={330} size={110} /></Shot>
        <Shot from={S.clock} to={S.jump}><Headline id="l9_clock" y={230} size={96} /></Shot>
        <Shot from={S.jump} to={S.you}><Headline id="l10_jump" y={230} size={100} /></Shot>
        <Shot from={S.you} to={S.end}><Headline id="l11_you" y={300} size={124} /></Shot>
        {/* 12. end card */}
        <Shot from={S.end} to={EPOCH_FRAMES} punch={0.25}>
          <MeetEnd />
        </Shot>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

export const MeetEnd: React.FC = () => {
  const f = useCurrentFrame(); const { fps } = useVideoConfig();
  const local = f - S.end;
  const footer = lin(f, 690, 704);
  return (
    <AbsoluteFill>
      <Shockwave at={S.end} x={540} y={840} size={1600} />
      <Particles at={S.end} x={540} y={840} n={40} spread={800} />
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", transform: `scale(${1 + local * 0.0006})` }}>
        <div style={{ display: "flex", alignItems: "center", gap: 30, marginTop: -120 }}>
          <Mark size={200} t={local} />
          <span style={{ fontFamily: SANS, fontSize: 184, color: INK, letterSpacing: "-0.04em", opacity: lin(local, 28, 40), transform: `translateX(${(1 - lin(local, 28, 42)) * -50}px)` }}>epoch</span>
        </div>
        <div style={{ display: "flex", gap: 22, marginTop: 70, fontFamily: SANS, fontSize: 80, letterSpacing: "-0.035em" }}>
          {LINES[11].words.slice(1).map((w, i) => {
            const p = spring({ frame: f - (w.f - 3), fps, config: { damping: 12, stiffness: 240, mass: 0.6 } });
            return <span key={i} style={{ opacity: Math.min(1, p * 1.4), transform: `translateY(${(1 - p) * 36}px) scale(${1.4 - 0.4 * p})`, color: w.w === "look." ? AMBER : INK, fontWeight: w.w === "look." ? 700 : 400 }}>{w.w}</span>;
          })}
        </div>
      </AbsoluteFill>
      <div style={{ position: "absolute", left: 0, right: 0, bottom: 150, textAlign: "center", opacity: footer, fontFamily: SANS, fontSize: 30, color: MUTED, lineHeight: 1.5 }}>
        Research prototype. Not a diagnosis.<br />
        <span style={{ fontFamily: MONO, fontSize: 22 }}>all data shown is synthetic</span>
      </div>
    </AbsoluteFill>
  );
};
