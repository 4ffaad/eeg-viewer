import React from "react";
import { AbsoluteFill, Audio, Easing, interpolate, staticFile, useCurrentFrame } from "remotion";
import { LINES25 } from "./vo25";
import { BACK, FRONT, CH, MONO, SANS, clamp, inOut, lin, seeded, tcOf, tracePath, useFonts } from "./Epoch";

// Epoch launch film v3 (~40 s, 9:16). Launch-film grammar: problem -> reveal + tagline triad ->
// titled feature tour on large, used UI -> trust beat -> close. Calm: one hue + accent, slow
// drift, no shake/flash/grain. One white line threads the whole film (match-cut device).
// All traces, scores and timestamps are synthetic. Timing is driven by the voice (vo40.ts).
export const LAUNCH_FRAMES = 1071;
const BG = "#05070a", INK = "#eef2f7", BODY = "#c9d2de", MUTED = "#8a94a3";
const ACC = "#4c9aff", AMBER = "#e3b341", PANEL = "#0b1119", HAIR = "rgba(255,255,255,0.09)";
const L = (id: string) => LINES25.find((l) => l.id === id)!;
const W = (id: string, i: number) => L(id).words[i].f;
const cut = (id: string) => L(id).start - 6;
const sm = Easing.bezier(0.33, 0, 0.15, 1);    // smooth, no overshoot
const lsm = (f: number, a: number, b: number, from = 0, to = 1) => lin(f, a, b, from, to, sm);

// smooth synthetic signal as a function (a dot can ride it)
const sig = (x: number, seed = 1, burstAt = 1e9) => {
  const r = seeded(seed); let y = 0;
  for (let i = 0; i < 5; i++) { const fr = 0.006 + r() * 0.02 * (i + 1), ph = r() * 6.28, w = 0.4 + r() * 0.6; y += Math.sin(x * fr + ph) * w; }
  const d = (x - burstAt) / 170; const env = Math.abs(d) < 1 ? Math.cos((d * Math.PI) / 2) ** 2 : 0;
  return y / 3 + env * (Math.sin(x * 0.12) * 1.6 + Math.sign(Math.sin(x * 0.06)) * 0.6);
};
const pathOf = (fn: (x: number) => number, x0: number, x1: number, step = 5) => {
  let d = ""; for (let x = x0; x <= x1; x += step) d += `${x === x0 ? "M" : "L"}${(x - x0).toFixed(0)} ${fn(x).toFixed(1)}`; return d;
};

// ---------- calm atmosphere ----------
const Atmos: React.FC = () => {
  const f = useCurrentFrame();
  const warm = lsm(f, cut("l2_moment"), cut("l2_moment") + 20) * (1 - lsm(f, cut("l4_turn"), cut("l4_turn") + 10));
  const blue = Math.max(0.25, lsm(f, cut("l5_name"), cut("l5_name") + 30));
  return (
    <AbsoluteFill>
      <div style={{ position: "absolute", left: 540 - 800 + Math.sin(f / 140) * 160, top: 900 - 800 + Math.cos(f / 170) * 200, width: 1600, height: 1600, borderRadius: "50%", background: `radial-gradient(circle, rgba(76,154,255,${0.11 * blue}) 0%, rgba(76,154,255,0) 62%)` }} />
      <div style={{ position: "absolute", left: 540 - 700, top: 1000 - 700, width: 1400, height: 1400, borderRadius: "50%", background: `radial-gradient(circle, rgba(227,179,65,${0.08 * warm}) 0%, rgba(227,179,65,0) 60%)` }} />
      <AbsoluteFill style={{ background: "radial-gradient(ellipse 80% 65% at 50% 48%, rgba(0,0,0,0) 55%, rgba(0,0,0,0.55) 100%)" }} />
    </AbsoluteFill>
  );
};

// ---------- titles: soft per-word rise, key word two-tone or in a pill ----------
type Key = { word: string; color?: string; pill?: boolean };
const Title: React.FC<{ id: string; y: number; size?: number; keys?: Key[]; from?: number; align?: "center" | "left"; out?: number }> = ({ id, y, size = 92, keys = [], from = 0, align = "center", out }) => {
  const f = useCurrentFrame();
  const o = out ? 1 - lsm(f, out - 8, out) : 1;
  return (
    <div style={{ position: "absolute", left: 70, right: 70, top: y, display: "flex", flexWrap: "wrap", justifyContent: align === "center" ? "center" : "flex-start", columnGap: size * 0.25, rowGap: size * 0.12,
      fontFamily: SANS, fontSize: size, lineHeight: 1.08, letterSpacing: "-0.035em", color: INK, opacity: o }}>
      {L(id).words.slice(from).filter((w) => !w.h).map((w, i) => {
        const p = lsm(f, w.f - 4, w.f + 8);
        const k = keys.find((x) => w.w.toLowerCase().startsWith(x.word));
        const pill = k?.pill ? lsm(f, w.f + 2, w.f + 12) : 0;
        return (
          <span key={i} style={{ position: "relative", display: "inline-block", opacity: p, transform: `translateY(${(1 - p) * 26}px)`, filter: p < 1 ? `blur(${(1 - p) * 6}px)` : undefined,
            color: k ? (k.pill ? BG : k.color ?? ACC) : INK }}>
            {k?.pill && <span style={{ position: "absolute", left: -14, right: -14, top: "6%", bottom: "-2%", borderRadius: size * 0.3, background: k.color ?? AMBER, transform: `scaleX(${pill})`, transformOrigin: "0 50%" }} />}
            <span style={{ position: "relative", color: k?.pill ? (pill > 0.5 ? BG : INK) : undefined }}>{w.w}</span>
          </span>
        );
      })}
    </div>
  );
};

// ================= ACT 1: the thread (problem -> reveal -> tagline) =================
const BURST = 3000;
const ThreadAct: React.FC = () => {
  const f = useCurrentFrame();
  const cB = cut("l2_moment"), cC = cut("l3_old"), cD = cut("l4_turn"), cE = cut("l5_name"), cF = cut("l6_tag"), cG = cut("l7_drop");
  const mWord = W("l2_moment", 1);
  // horizontal offset of the signal (screen x 540 = signal x off+540)
  const off = f < cB ? f * 5
    : f < cC ? interpolate(f, [cB, cB + 26], [cB * 5, BURST - 540], { ...clamp, easing: sm })
    : BURST - 540 + Math.pow(Math.max(0, f - cC), 2) * 0.9 + (f >= cD ? 0 : 0);
  const tilt = f < cB ? lsm(f, 22, cB, 0, 48) : lsm(f, cB, cB + 18, 48, 0);
  const fan = f < cB ? lsm(f, 20, cB - 4) : f < cC ? 1 - lsm(f, cB, cB + 16) : f < cD ? lsm(f, cC, cC + 12) : 1 - lsm(f, cD, cD + 10);
  const spread = f < cC ? 64 : 58;
  const amp = 120 * (1 - lsm(f, cD + 4, cD + 14));
  const drawIn = lsm(f, 0, 26);
  // reveal: the flatline contracts to the centre while the mark draws
  const shrink = lsm(f, cE, cE + 14);
  const lineW = 1080 * (1 - shrink);
  const rows = 18;
  const show = f < cE + 16;
  const ring = lsm(f, mWord, mWord + 14);
  const dotY = 900 + sig(off + 540, 2, BURST) * amp;
  const counter = f >= cC && f < cD ? Math.min(27736, Math.round(Math.pow((f - cC) / (cD - cC - 6), 2.2) * 27736)) : f >= cD ? 27736 : 0;
  // logo + tagline
  const mk = f - cE;
  const logoUp = lsm(f, cF, cF + 18);
  const dive = lsm(f, cG - 14, cG + 2, 0, 1);
  return (
    <AbsoluteFill>
      {show && (
        <AbsoluteFill>
          <div style={{ position: "absolute", left: 0, top: 0, width: 1080, height: 1920, transformOrigin: "50% 900px", transform: `perspective(1100px) rotateX(${tilt}deg)` }}>
            {Array.from({ length: rows }, (_, i) => {
              const k = i - (rows - 1) / 2; const main = k === 0.5 || (rows % 2 === 1 && k === 0);
              const center = i === 9;
              const op = center ? 1 : fan * (0.55 - Math.abs(k) * 0.025);
              if (op <= 0.01) return null;
              const y = 900 + (center ? 0 : (k < 0 ? k : k) * spread * fan);
              void main;
              return (
                <svg key={i} width={1080} height={400} style={{ position: "absolute", top: y - 200, left: 0, opacity: op, clipPath: center ? `inset(0 ${(1 - drawIn) * 100}% 0 0)` : undefined }}>
                  <path d={pathOf((x) => 200 + sig(x, center ? 2 : 30 + i, center || i % 3 ? BURST : 1e9) * amp * (center ? 1 : 0.7), off + (center ? 0 : i * 131), off + (center ? 0 : i * 131) + 1080, 4)}
                    transform={`translate(${(1080 - lineW) / 2} 0) scale(${Math.max(0.001, lineW / 1080)} 1)`} stroke={center && f >= mWord && f < cC ? INK : "#e9edf2"} strokeWidth={center ? 3.4 : 2.2} fill="none" strokeLinejoin="round" />
                </svg>
              );
            })}
          </div>
          {/* the dot that rides the line */}
          {f >= 18 && f < cD + 10 && <div style={{ position: "absolute", left: 540 - 12, top: dotY - 12, width: 24, height: 24, borderRadius: 12, background: f >= mWord && f < cC ? AMBER : INK, opacity: lsm(f, 18, 26) * (1 - lsm(f, cD, cD + 10)), boxShadow: f >= mWord && f < cC ? "0 0 30px rgba(227,179,65,0.8)" : undefined }} />}
          {f >= mWord && f < cC + 8 && <div style={{ position: "absolute", left: 540 - 210, top: 900 - 210, width: 420, height: 420, borderRadius: "50%", border: `3px solid ${AMBER}`, opacity: ring * (1 - lsm(f, cC, cC + 8)), transform: `scale(${1.5 - 0.5 * ring})`, background: "radial-gradient(circle, rgba(227,179,65,0.10) 0%, rgba(227,179,65,0) 70%)" }} />}
          {f >= cC && f < cD + 30 && (
            <div style={{ position: "absolute", left: 0, right: 0, top: 1360, textAlign: "center", fontFamily: MONO, fontSize: 112, letterSpacing: "-0.03em", color: f >= cD ? MUTED : INK, opacity: lsm(f, cC, cC + 10) * (1 - lsm(f, cD + 14, cD + 30)) }}>
              {tcOf(counter)}<div style={{ fontSize: 30, color: MUTED, letterSpacing: 0, marginTop: 8 }}>of 07:42:16 · by hand</div>
            </div>
          )}
        </AbsoluteFill>
      )}
      {/* titles of act 1 */}
      {f < cB && <Title id="l1_hours" y={330} size={110} out={cB} />}
      {f >= cB && f < cC && <Title id="l2_moment" y={330} size={110} keys={[{ word: "moment", pill: true }]} out={cC} />}
      {f >= cC && f < cD && <Title id="l3_old" y={330} size={110} keys={[{ word: "scrolling", color: AMBER }]} out={cD} />}
      {f >= cD && f < cE && <Title id="l4_turn" y={1080} size={130} out={cE} />}
      {/* reveal: mark draws from the flatline, wordmark slides in */}
      {f >= cE && f < cG + 4 && (
        <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", transform: `translateY(${-210 * logoUp}px) scale(${1 - 0.18 * logoUp})` }}>
          <div style={{ position: "absolute", width: 1300, height: 1300, borderRadius: "50%", background: `radial-gradient(circle, rgba(76,154,255,${0.22 * lsm(mk, 6, 30)}) 0%, rgba(76,154,255,0) 60%)` }} />
          <div style={{ fontFamily: SANS, fontSize: 60, color: MUTED, letterSpacing: "-0.02em", marginBottom: 46, opacity: lsm(f, W("l5_name", 0) - 4, W("l5_name", 0) + 6) * (1 - logoUp) }}>Meet</div>
          <div style={{ display: "flex", alignItems: "center", gap: 36 }}>
            <svg viewBox="16 16 224 224" width={240} height={240} style={{ overflow: "visible" }}>
              <path d={BACK} fill={INK} fillOpacity={lsm(mk, 14, 22)} stroke={INK} strokeWidth={3} pathLength={1} strokeDasharray={1} strokeDashoffset={1 - lsm(mk, 2, 16)} />
              <path d={FRONT} fill={ACC} fillOpacity={lsm(mk, 16, 24)} stroke={mk > 18 ? ACC : INK} strokeWidth={3} pathLength={1} strokeDasharray={1} strokeDashoffset={1 - lsm(mk, 4, 18)} />
            </svg>
            <span style={{ fontFamily: SANS, fontSize: 200, color: INK, letterSpacing: "-0.04em", opacity: lsm(mk, 16, 28), transform: `translateX(${(1 - lsm(mk, 16, 30)) * -40}px)` }}>epoch</span>
          </div>
          {/* tagline triad */}
          <div style={{ position: "absolute", top: 1180, left: 0, right: 0, display: "flex", justifyContent: "center", gap: 34, fontFamily: SANS, fontSize: 84, letterSpacing: "-0.035em" }}>
            {L("l6_tag").words.map((w, i) => {
              const p = lsm(f, w.f - 4, w.f + 8); const next = L("l6_tag").words[i + 1]?.f ?? 9999;
              const active = f >= w.f && f < next + 4;
              return <span key={i} style={{ opacity: p, transform: `translateY(${(1 - p) * 24}px)`, color: active ? ACC : INK, transition: "none" }}>{w.w}</span>;
            })}
          </div>
        </AbsoluteFill>
      )}
      {/* match cut: the blue window grows into the product panel */}
      {f >= cG - 14 && f < cG + 14 && (
        <div style={{ position: "absolute", left: interpolate(dive, [0, 1], [596, 50]), top: interpolate(dive, [0, 1], [700, 560]), width: interpolate(dive, [0, 1], [110, 980]), height: interpolate(dive, [0, 1], [110, 1240]),
          borderRadius: interpolate(dive, [0, 1], [26, 36]), background: `rgb(${interpolate(dive, [0, 1], [76, 11])},${interpolate(dive, [0, 1], [154, 17])},${interpolate(dive, [0, 1], [255, 25])})`, opacity: 1 - lsm(f, cG + 2, cG + 14) }} />
      )}
    </AbsoluteFill>
  );
};

// ================= ACT 2: titled feature tour on used UI =================
const UI_W = 900, TX0 = 140, TW = UI_W - 70;
const uiPaths = CH.map((_, i) => tracePath(301 + i * 11, UI_W, 40, 0.42, i % 4 !== 3 ? [0.58, 0.72] : undefined, 3));
const BURST_X = TX0 + TW * 0.58, BURST_W = TW * 0.14;
const GAP = [0.3, 0.355];

const Cursor: React.FC<{ keys: [number, number, number][]; click?: number[] }> = ({ keys, click = [] }) => {
  const f = useCurrentFrame();
  if (f < keys[0][0] || f > keys[keys.length - 1][0] + 30) return null;
  const x = interpolate(f, keys.map((k) => k[0]), keys.map((k) => k[1]), { ...clamp, easing: inOut });
  const y = interpolate(f, keys.map((k) => k[0]), keys.map((k) => k[2]), { ...clamp, easing: inOut });
  const press = click.reduce((m, c) => Math.max(m, Math.max(0, 1 - Math.abs(f - c) / 4)), 0);
  const ringC = click.find((c) => f >= c && f < c + 16);
  const op = lsm(f, keys[0][0], keys[0][0] + 6) * (1 - lsm(f, keys[keys.length - 1][0] + 14, keys[keys.length - 1][0] + 26));
  return (
    <>
      {ringC !== undefined && <div style={{ position: "absolute", left: x - 40 * lsm(f, ringC, ringC + 16, 0.3, 1), top: y - 40 * lsm(f, ringC, ringC + 16, 0.3, 1), width: 80 * lsm(f, ringC, ringC + 16, 0.3, 1), height: 80 * lsm(f, ringC, ringC + 16, 0.3, 1), borderRadius: "50%", border: `3px solid ${INK}`, opacity: (1 - lsm(f, ringC, ringC + 16)) * op }} />}
      <svg width={58} height={68} viewBox="0 0 54 64" style={{ position: "absolute", left: x - 6, top: y - 4, transform: `scale(${1 - 0.16 * press})`, transformOrigin: "6px 4px", opacity: op, filter: "drop-shadow(0 6px 10px rgba(0,0,0,0.5))" }}>
        <path d="M4 3l42 25-19 5-9 18Z" fill={INK} stroke={BG} strokeWidth={3} strokeLinejoin="round" />
      </svg>
    </>
  );
};

const Traces: React.FC<{ from?: number; rows?: number; top: number; rowH: number; draw?: boolean; dim?: (i: number) => boolean; blueRow?: boolean }> = ({ from = 0, rows = 18, top, rowH, draw = false, dim, blueRow }) => {
  const f = useCurrentFrame();
  return (
    <div style={{ position: "absolute", left: 0, right: 0, top }}>
      {CH.slice(0, rows).map((c, i) => {
        const p = draw ? lsm(f, from + i * 1.5, from + i * 1.5 + 16) : 1;
        const d = dim?.(i);
        return (
          <div key={c} style={{ position: "absolute", top: i * rowH, left: 0, height: rowH, width: 980, opacity: draw ? Math.min(1, p * 2) : 1 }}>
            <span style={{ position: "absolute", left: 30, top: rowH / 2 - 13, fontFamily: MONO, fontSize: 19, color: MUTED }}>{c}</span>
            <svg width={TW} height={rowH} viewBox={`0 0 ${UI_W} 40`} preserveAspectRatio="none" style={{ position: "absolute", left: TX0, overflow: "visible" }}>
              <path d={uiPaths[i]} fill="none" stroke={d ? "#39414d" : blueRow && i % 6 === 0 ? ACC : BODY} strokeWidth={2.4} pathLength={1} strokeDasharray={1} strokeDashoffset={1 - p} vectorEffect="non-scaling-stroke" />
            </svg>
          </div>
        );
      })}
    </div>
  );
};
const SCORES = (() => { const r = seeded(77); return Array.from({ length: 15 }, (_, i) => (i === 8 ? 0.91 : i === 7 || i === 9 ? 0.55 + r() * 0.1 : 0.08 + r() * 0.22)); })();
const Scores: React.FC<{ top: number; grow: (i: number) => number; flag: number }> = ({ top, grow, flag }) => {
  const bw = TW / 15;
  return (
    <div style={{ position: "absolute", left: 0, right: 0, top, height: 120 }}>
      <div style={{ position: "absolute", left: TX0, width: TW, top: 100, height: 2, background: HAIR }} />
      {SCORES.map((s, i) => { const h = s * 92 * grow(i); const isF = i === 8;
        return <div key={i} style={{ position: "absolute", left: TX0 + i * bw + 5, width: bw - 10, top: 100 - h, height: h, borderRadius: 6, background: isF && flag > 0 ? `rgb(${interpolate(flag, [0, 1], [125, 227])},${interpolate(flag, [0, 1], [143, 179])},${interpolate(flag, [0, 1], [168, 65])})` : s > 0.5 ? "#7d8fa8" : "#3a4556", boxShadow: isF && flag > 0 ? `0 0 ${30 * flag}px rgba(227,179,65,0.55)` : undefined }} />; })}
    </div>
  );
};
const Pose: React.FC<{ jerk: number; hot: boolean }> = ({ jerk, hot }) => {
  const f = useCurrentFrame();
  const a = Math.sin(f * 0.9) * 12 * jerk, b = Math.cos(f * 1.1) * 10 * jerk, idle = Math.sin(f * 0.08) * 2;
  const J: Record<string, number[]> = { head: [250, 150 + idle], neck: [300, 160], hip: [520, 180], lh: [380 + a, 95], le: [340, 120], rh: [400 - b, 240], re: [350, 215], lk: [620, 140 + b], lf: [720, 150 + a * 0.6], rk: [620, 220 - a], rf: [720, 210] };
  const bones = [["head", "neck"], ["neck", "hip"], ["neck", "le"], ["le", "lh"], ["neck", "re"], ["re", "rh"], ["hip", "lk"], ["lk", "lf"], ["hip", "rk"], ["rk", "rf"]];
  return (
    <svg width={880} height={330} viewBox="0 0 880 330">
      <rect x="40" y="10" width="800" height="300" rx="24" fill="#111a27" stroke={hot ? AMBER : HAIR} strokeWidth={hot ? 3 : 2} />
      <g transform="translate(60 10)">
        {bones.map(([p, q], i) => <line key={i} x1={J[p][0]} y1={J[p][1]} x2={J[q][0]} y2={J[q][1]} stroke={ACC} strokeWidth={6} strokeLinecap="round" />)}
        {Object.values(J).map(([x, y], i) => <circle key={i} cx={x} cy={y} r={9} fill={INK} />)}
      </g>
    </svg>
  );
};
const Lock: React.FC<{ close: number }> = ({ close }) => (
  <svg width={220} height={260} viewBox="0 0 220 260">
    <path d={`M55 120 V${80 - 40 * (1 - close)} a55 55 0 0 1 110 0 V${120 - 34 * (1 - close)}`} stroke={ACC} strokeWidth={20} fill="none" strokeLinecap="round" />
    <rect x="20" y="115" width="180" height="135" rx="28" fill={ACC} />
    <circle cx="110" cy="172" r="16" fill={BG} /><rect x="103" y="176" width="14" height="36" rx="7" fill={BG} />
  </svg>
);

const ProductAct: React.FC = () => {
  const f = useCurrentFrame();
  const cG = cut("l7_drop"), cH = cut("l8_see"), cI = cut("l9_score"), cJ = cut("l10_flag"), cK = cut("l11_clock"), cL = cut("l12_jump"), cM = cut("l13_private"), cN = cut("l14_you"), cO = cut("l15_end");
  // camera: slow drift, never still, never jittery
  const ry = Math.sin((f - cG) / 160) * 3, rx = 6 + Math.sin(f / 140) * 0.8;
  const tz = interpolate(f, [cG, cM, cM + 20, cN, cN + 20, cO], [0, 70, -120, -120, 0, 30], { ...clamp, easing: inOut });
  const collapse = lsm(f, cO - 4, cO + 10);
  const sub = (a: number, b: number) => ({ on: f >= a && f < b, p: lsm(f, a, a + 12) });
  const drop = sub(cG, cH), see = sub(cH, cI), score = sub(cI, cK), clock = sub(cK, cM), priv = sub(cM, cN), you = sub(cN, cO + 12);
  const meta = f < cH ? "new case" : f < cK ? "18 ch · 256 Hz" : f < cM ? "EEG + video · one clock" : f < cN ? "encrypted · owner-only" : "your call";
  // drop: cursor drags the case into the zone, lands on "case"
  const landF = W("l7_drop", 3);
  const flagF = W("l10_flag", 5);         // "light"
  const sweep0 = W("l9_score", 1), sweep1 = W("l9_score", 5) + 4;
  const clickF = W("l12_jump", 0) + 8;
  const decideF = W("l14_you", 2) + 2;
  const zip = lsm(f, clickF, clickF + 12);
  const startX = TX0 + TW * 0.2 + (cL - cK) * 0.8;
  const px = f < cL ? TX0 + TW * 0.2 + (f - cK) * 0.8 : startX + (BURST_X + BURST_W / 2 - startX) * zip;
  const secs = Math.round(8048 + ((px - TX0) / TW) * 600);
  const sync = Math.max(0, 1 - Math.abs(f - W("l11_clock", 5)) / 10);
  return (
    <AbsoluteFill>
      <AbsoluteFill style={{ transformOrigin: "50% 1180px", transform: `perspective(1800px) translateZ(${tz}px) rotateX(${rx}deg) rotateY(${ry}deg) scaleY(${1 - collapse * 0.996})` }}>
        <div style={{ position: "absolute", left: 50, top: 560, width: 980, height: 1240, background: PANEL, border: `2px solid ${HAIR}`, borderRadius: 36, overflow: "hidden", boxShadow: "0 80px 160px rgba(0,0,0,0.7), 0 0 0 1px rgba(76,154,255,0.06)" }}>
          <div style={{ height: 88, display: "flex", alignItems: "center", gap: 18, padding: "0 36px", borderBottom: `2px solid ${HAIR}` }}>
            <svg viewBox="16 16 224 224" width={40} height={40}><path d={BACK} fill={INK} /><path d={FRONT} fill={ACC} /></svg>
            <span style={{ fontFamily: SANS, fontSize: 34, color: INK, letterSpacing: "-0.02em" }}>Case 0142</span>
            <span style={{ marginLeft: "auto", fontFamily: MONO, fontSize: 23, color: MUTED }}>{meta}</span>
          </div>
          <div style={{ position: "absolute", top: 90, left: 0, right: 0, bottom: 0 }}>
            {/* --- drop in a case --- */}
            {drop.on && (
              <AbsoluteFill style={{ opacity: drop.p }}>
                {(() => { const lit = lsm(f, landF, landF + 6); return <div style={{ position: "absolute", left: 70, right: 70, top: 60, height: 420, border: `3px dashed ${lit > 0.5 ? ACC : "rgba(255,255,255,0.2)"}`, borderRadius: 28, background: `rgba(76,154,255,${0.09 * lit})` }}>
                  <div style={{ position: "absolute", left: 0, right: 0, top: 300, textAlign: "center", fontFamily: SANS, fontSize: 30, color: MUTED, opacity: 1 - lit }}>Drop a patient folder</div>
                </div>; })()}
                {(() => { // the dragged folder follows the cursor, then settles
                  const x = interpolate(f, [cG + 4, landF], [700, 330], { ...clamp, easing: inOut }), y = interpolate(f, [cG + 4, landF], [980, 140], { ...clamp, easing: inOut });
                  const settle = lsm(f, landF, landF + 8);
                  return <div style={{ position: "absolute", left: x, top: y, width: 300, height: 230, transform: `rotate(${(1 - settle) * -6}deg) scale(${1.06 - 0.06 * settle})`, filter: `drop-shadow(0 ${24 * (1 - settle) + 6}px ${30 * (1 - settle) + 8}px rgba(0,0,0,0.5))` }}>
                    <svg viewBox="0 0 280 220" width={300} height={230}><path d="M14 40a18 18 0 0 1 18-18h76l26 24h114a18 18 0 0 1 18 18v124a18 18 0 0 1-18 18H32a18 18 0 0 1-18-18Z" fill="#1a2433" stroke={ACC} strokeWidth={4} /></svg>
                    <div style={{ position: "absolute", left: 0, right: 0, top: 120, textAlign: "center", fontFamily: MONO, fontSize: 24, color: BODY }}>case_0142</div>
                  </div>; })()}
                {[["EEG", "EDF · 18 channels · 7 h 42 m", 4], ["Video", "AVI · 2 clips", 5], ["Report", "PDF", 6]].map(([a, b, wi], i) => {
                  const at = W("l7_drop", wi as number); const p = lsm(f, at - 4, at + 8); const tick = lsm(f, at + 6, at + 14);
                  return <div key={i} style={{ position: "absolute", left: 70, right: 70, top: 540 + i * 140, height: 116, borderRadius: 22, background: "#101826", border: `2px solid ${HAIR}`, opacity: p, transform: `translateY(${(1 - p) * 30}px)`, display: "flex", alignItems: "center", padding: "0 30px", gap: 24 }}>
                    <div style={{ width: 60, height: 60, borderRadius: 16, background: "rgba(76,154,255,0.14)", display: "flex", alignItems: "center", justifyContent: "center", fontFamily: MONO, fontSize: 18, color: ACC }}>{(a as string).slice(0, 3).toUpperCase()}</div>
                    <div><div style={{ fontFamily: SANS, fontSize: 36, color: INK }}>{a}</div><div style={{ fontFamily: MONO, fontSize: 21, color: MUTED, marginTop: 4 }}>{b}</div></div>
                    <svg width={44} height={44} viewBox="0 0 44 44" style={{ marginLeft: "auto" }}><circle cx="22" cy="22" r="20" fill={`rgba(76,154,255,${0.2 * tick})`} /><path d="M12 23l7 7 13-15" stroke={ACC} strokeWidth={4} fill="none" strokeLinecap="round" strokeLinejoin="round" pathLength={1} strokeDasharray={1} strokeDashoffset={1 - tick} /></svg>
                  </div>; })}
              </AbsoluteFill>
            )}
            {/* --- see every channel, gaps and all --- */}
            {see.on && (
              <AbsoluteFill style={{ opacity: see.p }}>
                <Traces from={cH + 4} draw rowH={58} top={30} blueRow />
                {(() => { const g = lsm(f, W("l8_see", 3) - 2, W("l8_see", 3) + 10); return <div style={{ position: "absolute", left: TX0 + TW * GAP[0], width: TW * (GAP[1] - GAP[0]), top: 20, height: 18 * 58 + 10, opacity: g,
                  background: "repeating-linear-gradient(135deg, rgba(5,7,10,0.95) 0 18px, rgba(138,148,163,0.16) 18px 26px)", borderLeft: `2px solid ${MUTED}`, borderRight: `2px solid ${MUTED}` }}>
                  <div style={{ position: "absolute", top: -2, left: "50%", transform: "translateX(-50%)", background: PANEL, padding: "4px 10px", fontFamily: MONO, fontSize: 20, color: INK, whiteSpace: "nowrap", border: `1px solid ${MUTED}`, borderRadius: 8 }}>gap kept</div>
                </div>; })()}
              </AbsoluteFill>
            )}
            {/* --- score every window / the ones worth a look light up --- */}
            {score.on && (
              <AbsoluteFill style={{ opacity: score.p }}>
                <Traces rows={14} rowH={52} top={30} dim={(i) => f > flagF && i % 4 === 3} />
                {(() => { const sp = lin(f, sweep0, sweep1, 0, 1, inOut); const wx = TX0 + sp * (TW - TW / 7.5); const vis = f < sweep1 + 10 ? 1 - lsm(f, sweep1, sweep1 + 10) : 0;
                  return vis > 0 && <div style={{ position: "absolute", left: wx, width: TW / 7.5, top: 22, height: 870, border: `2px solid ${ACC}`, borderRadius: 12, background: "linear-gradient(90deg, rgba(76,154,255,0) 0%, rgba(76,154,255,0.22) 100%)", opacity: vis }}>
                    <div style={{ position: "absolute", top: -40, left: 0, right: 0, textAlign: "center", fontFamily: MONO, fontSize: 22, color: ACC }}>4 s</div>
                  </div>; })()}
                <Scores top={780} grow={(i) => lin(f, sweep0 + i * ((sweep1 - sweep0) / 15), sweep0 + i * ((sweep1 - sweep0) / 15) + 8, 0, 1, sm)} flag={lsm(f, flagF, flagF + 8)} />
                {(() => { const p = lsm(f, flagF, flagF + 10); return p > 0 && <>
                  <div style={{ position: "absolute", left: BURST_X - 10, width: BURST_W + 20, top: 18, height: 760, border: `4px dashed ${AMBER}`, borderRadius: 16, background: "rgba(227,179,65,0.07)", opacity: p, transform: `scale(${1.08 - 0.08 * p})` }} />
                  <div style={{ position: "absolute", left: BURST_X - 160, width: BURST_W + 320, top: 930, textAlign: "center", opacity: p }}><span style={{ fontFamily: MONO, fontSize: 26, color: BG, background: AMBER, padding: "8px 18px", borderRadius: 12 }}>review · 0.91</span></div>
                </>; })()}
                <div style={{ position: "absolute", left: 0, right: 0, top: 1040, textAlign: "center", fontFamily: MONO, fontSize: 22, color: MUTED }}>4 s windows · 2 s stride · research scores</div>
              </AbsoluteFill>
            )}
            {/* --- same clock / jump straight to the moment --- */}
            {clock.on && (
              <AbsoluteFill style={{ opacity: clock.p }}>
                <div style={{ position: "absolute", left: 10, top: 20, transform: `translateY(${(1 - lsm(f, cK, cK + 16)) * -60}px)`, opacity: lsm(f, cK, cK + 16) }}>
                  <Pose jerk={zip} hot={zip > 0.5} />
                  <div style={{ position: "absolute", left: 80, top: 30, fontFamily: MONO, fontSize: 22, color: INK, background: "rgba(5,7,10,0.75)", padding: "5px 12px", borderRadius: 8, boxShadow: sync > 0 ? `0 0 0 ${3 * sync}px ${ACC}` : undefined }}>CAM 1 · {tcOf(secs)}</div>
                </div>
                <svg width={980} height={480} style={{ position: "absolute", left: 0, top: 0, pointerEvents: "none" }}>
                  <path d={`M 260 330 C 260 390, ${px} 380, ${px} 420`} stroke={ACC} strokeWidth={3} fill="none" strokeDasharray="8 8" strokeDashoffset={-f * 1.5} opacity={0.6 + 0.4 * sync} />
                </svg>
                <Traces rows={9} rowH={54} top={450} />
                <Scores top={930} grow={() => 1} flag={1} />
                <div style={{ position: "absolute", left: BURST_X - 10, width: BURST_W + 20, top: 440, height: 600, border: `4px dashed ${AMBER}`, borderRadius: 16, background: "rgba(227,179,65,0.07)" }} />
                <div style={{ position: "absolute", left: px - 2, width: 4, top: 420, height: 630, background: INK, borderRadius: 2, boxShadow: "0 0 16px rgba(238,242,247,0.6)" }} />
                <div style={{ position: "absolute", left: px - 110, width: 220, top: 384, textAlign: "center", fontFamily: MONO, fontSize: 22, color: INK, textShadow: sync > 0 ? `0 0 ${12 * sync}px ${ACC}` : undefined }}>EEG · {tcOf(secs)}</div>
                <Cursor keys={[[cL - 4, 760, 1100], [clickF, BURST_X + BURST_W / 2, 780], [clickF + 20, BURST_X + BURST_W / 2 + 30, 820]]} click={[clickF]} />
              </AbsoluteFill>
            )}
            {/* --- encrypted on arrival, yours alone --- */}
            {priv.on && (
              <AbsoluteFill style={{ opacity: priv.p }}>
                <div style={{ filter: "blur(9px)", opacity: 0.45 }}><Traces rows={14} rowH={52} top={30} /></div>
                <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", flexDirection: "column", gap: 40, marginTop: -40 }}>
                  <div style={{ transform: `scale(${0.85 + 0.15 * lsm(f, cM + 2, cM + 16)})`, filter: "drop-shadow(0 20px 40px rgba(76,154,255,0.35))" }}><Lock close={lsm(f, W("l13_private", 0) + 6, W("l13_private", 0) + 16)} /></div>
                  <div style={{ display: "flex", gap: 18 }}>
                    {[["AES-GCM", W("l13_private", 2)], ["owner-only", W("l13_private", 3)], ["no-store", W("l13_private", 4)]].map(([t, at], i) => { const p = lsm(f, (at as number) - 4, (at as number) + 8);
                      return <span key={i} style={{ fontFamily: MONO, fontSize: 26, color: INK, padding: "12px 22px", borderRadius: 999, border: `2px solid rgba(76,154,255,0.45)`, background: "rgba(76,154,255,0.12)", opacity: p, transform: `translateY(${(1 - p) * 20}px)` }}>{t}</span>; })}
                  </div>
                </AbsoluteFill>
              </AbsoluteFill>
            )}
            {/* --- epoch points, you decide --- */}
            {you.on && (
              <AbsoluteFill style={{ opacity: you.p }}>
                <div style={{ opacity: 0.35 }}><Traces rows={9} rowH={52} top={40} /></div>
                <div style={{ position: "absolute", left: BURST_X - 10, width: BURST_W + 20, top: 30, height: 480, border: `4px dashed ${AMBER}`, borderRadius: 16, background: "rgba(227,179,65,0.07)", opacity: 0.9 }} />
                {(() => { const p = lsm(f, cN + 4, cN + 20); const done = f >= decideF;
                  return <div style={{ position: "absolute", left: 70, right: 70, top: 580, padding: "44px 46px", borderRadius: 28, background: "#101826", border: `2px solid ${HAIR}`, opacity: p, transform: `translateY(${(1 - p) * 60}px)` }}>
                    <div style={{ fontFamily: MONO, fontSize: 24, color: AMBER }}>window 03:41:08 · score 0.91</div>
                    <div style={{ fontFamily: SANS, fontSize: 50, color: INK, letterSpacing: "-0.03em", marginTop: 18, lineHeight: 1.15 }}>A prompt to look,<br />not a diagnosis.</div>
                    <div style={{ display: "flex", gap: 18, marginTop: 34 }}>
                      <div style={{ padding: "18px 30px", borderRadius: 16, fontFamily: SANS, fontSize: 30, color: BG, background: done ? "#8fbfff" : ACC }}>{done ? "✓ Reviewed" : "Mark reviewed"}</div>
                      <div style={{ padding: "18px 30px", borderRadius: 16, fontFamily: SANS, fontSize: 30, color: INK, border: `2px solid ${HAIR}` }}>Second look</div>
                    </div>
                  </div>; })()}
                <Cursor keys={[[cN + 20, 760, 1150], [decideF, 250, 905], [decideF + 20, 270, 940]]} click={[decideF]} />
              </AbsoluteFill>
            )}
          </div>
        </div>
      </AbsoluteFill>
      {/* the drag cursor lives above the panel so it reads clearly */}
      {drop.on && <Cursor keys={[[cG + 2, 860, 1640], [landF, 520, 830], [landF + 22, 600, 900]]} click={[landF]} />}
    </AbsoluteFill>
  );
};

// ================= ACT 3: close =================
const EndAct: React.FC = () => {
  const f = useCurrentFrame(); const cO = cut("l15_end"); const t = f - cO;
  const lineIn = lsm(t, 6, 12), shrink = lsm(t, 12, 26);
  const fade = 1 - lsm(f, LAUNCH_FRAMES - 24, LAUNCH_FRAMES - 2);
  return (
    <AbsoluteFill style={{ opacity: fade }}>
      <div style={{ position: "absolute", left: 540 - 490 * (1 - shrink), width: 980 * (1 - shrink), top: 1180, height: 3, background: INK, opacity: lineIn * (1 - lsm(t, 22, 28)) }} />
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center" }}>
        <div style={{ position: "absolute", width: 1400, height: 1400, borderRadius: "50%", background: `radial-gradient(circle, rgba(76,154,255,${0.2 * lsm(t, 16, 50)}) 0%, rgba(76,154,255,0) 60%)` }} />
        <div style={{ display: "flex", alignItems: "center", gap: 32, marginTop: -150 }}>
          <svg viewBox="16 16 224 224" width={210} height={210} style={{ overflow: "visible" }}>
            <path d={BACK} fill={INK} fillOpacity={lsm(t, 24, 32)} stroke={INK} strokeWidth={3} pathLength={1} strokeDasharray={1} strokeDashoffset={1 - lsm(t, 14, 26)} />
            <path d={FRONT} fill={ACC} fillOpacity={lsm(t, 26, 34)} stroke={t > 28 ? ACC : INK} strokeWidth={3} pathLength={1} strokeDasharray={1} strokeDashoffset={1 - lsm(t, 16, 28)} />
          </svg>
          <span style={{ fontFamily: SANS, fontSize: 184, color: INK, letterSpacing: "-0.04em", opacity: lsm(t, 26, 38), transform: `translateX(${(1 - lsm(t, 26, 40)) * -40}px)` }}>epoch</span>
        </div>
      </AbsoluteFill>
      <Title id="l15_end" from={1} y={1130} size={86} keys={[{ word: "look", color: AMBER }]} />
      <div style={{ position: "absolute", left: 0, right: 0, top: 1300, textAlign: "center", opacity: lsm(f, cO + 70, cO + 86), fontFamily: SANS, fontSize: 34, color: BODY, letterSpacing: "-0.01em" }}>Upload · Score · Review</div>
      <div style={{ position: "absolute", left: 0, right: 0, bottom: 150, textAlign: "center", opacity: lsm(f, cO + 90, cO + 106), fontFamily: SANS, fontSize: 30, color: MUTED, lineHeight: 1.5 }}>
        Research prototype. Not a diagnosis.<br /><span style={{ fontFamily: MONO, fontSize: 22 }}>all data shown is synthetic</span>
      </div>
    </AbsoluteFill>
  );
};

const PRODUCT_TITLES: [string, number, Key[]][] = [
  ["l7_drop", 80, [{ word: "case", color: ACC }]], ["l8_see", 92, [{ word: "channel", color: ACC }]], ["l9_score", 88, [{ word: "window", color: ACC }]],
  ["l10_flag", 92, [{ word: "light", pill: true }, { word: "up", pill: true }]], ["l11_clock", 88, [{ word: "clock", color: ACC }]], ["l12_jump", 92, [{ word: "moment", color: AMBER }]],
  ["l13_private", 88, [{ word: "yours", color: ACC }]], ["l14_you", 96, [{ word: "decide", color: ACC }]],
];

export const EpochLaunch: React.FC = () => {
  useFonts();
  const f = useCurrentFrame();
  const cG = cut("l7_drop"), cO = cut("l15_end");
  const ids = PRODUCT_TITLES.map((t) => t[0]);
  return (
    <AbsoluteFill style={{ background: BG, overflow: "hidden" }}>
      <Audio src={staticFile("epoch/mix25.wav")} />
      <Atmos />
      {f < cG + 14 && <ThreadAct />}
      {f >= cG && f < cO + 16 && <ProductAct />}
      {f >= cG && f < cO && PRODUCT_TITLES.map(([id, size, keys], i) => {
        const a = cut(id), b = i + 1 < ids.length ? cut(ids[i + 1]) : cO;
        return f >= a && f < b ? <Title key={id} id={id} y={210} size={size} keys={keys} out={b} /> : null;
      })}
      {f >= cO && <EndAct />}
    </AbsoluteFill>
  );
};
