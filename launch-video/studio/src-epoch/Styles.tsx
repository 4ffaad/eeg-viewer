import React from "react";
import { AbsoluteFill, Audio, Easing, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { LINES } from "./vo";
import { BACK, FRONT, MONO, SANS, clamp, ease, inOut, lin, seeded, useFonts, tcOf } from "./Epoch";

// Style drafts of the opening (0-10 s: "Hours of brainwaves ... Meet Epoch").
// Same voice, timing and synthetic data; four looks to compare with the cinematic cut.
export const DRAFT_FRAMES = 300;
const T = { hours: 0, moment: 66, scroll: 130, scroll2: 170, turn: 209, meet: 252 };
const ACC = "#4c9aff", AMBER = "#e3b341";
type P = { voice?: boolean };
const Track: React.FC<P> = ({ voice = true }) => <Audio src={staticFile(voice ? "epoch/mix.wav" : "epoch/mix_novo.wav")} />;
const line = (id: string) => LINES.find((l) => l.id === id)!;
const seg = (f: number) => (f < T.moment ? 0 : f < T.scroll ? 1 : f < T.turn ? 2 : f < T.meet ? 3 : 4);
const IDS = ["l1_hours", "l2_moment", "l3_old", "l4_turn", "l5_name"];
// a smooth synthetic signal as a function (so a dot can ride it)
const sig = (x: number, seed = 1, burstAt = 99999) => {
  const r = seeded(seed); let y = 0;
  for (let i = 0; i < 5; i++) { const fr = 0.006 + r() * 0.02 * (i + 1), ph = r() * 6.28, w = 0.4 + r() * 0.6; y += Math.sin(x * fr + ph) * w; }
  const d = (x - burstAt) / 160; const env = Math.abs(d) < 1 ? Math.cos(d * Math.PI / 2) ** 2 : 0;
  return y / 3 + env * (Math.sin(x * 0.12) * 1.6 + Math.sign(Math.sin(x * 0.06)) * 0.6);
};
const pathOf = (fn: (x: number) => number, x0: number, x1: number, step = 6) => {
  let d = ""; for (let x = x0; x <= x1; x += step) d += `${x === x0 ? "M" : "L"}${x - x0} ${fn(x).toFixed(1)}`; return d;
};

// =============== 1. BOLD: Swiss kinetic type, hard colour cuts ===============
const BOLD_BG = ["#05070a", AMBER, "#eef2f7", "#05070a", ACC];
const BOLD_FG = ["#eef2f7", "#05070a", "#05070a", "#eef2f7", "#05070a"];
export const DraftBold: React.FC<P> = ({ voice }) => {
  useFonts();
  const f = useCurrentFrame(); const s = seg(f); const start = [T.hours, T.moment, T.scroll, T.turn, T.meet][s];
  const wipe = lin(f, start, start + 6, 0, 1, Easing.out(Easing.cubic));
  const fg = BOLD_FG[s]; const words = line(IDS[s]).words;
  const big = s === 3 ? 330 : s === 2 ? 170 : 205;
  return (
    <AbsoluteFill style={{ background: s > 0 ? BOLD_BG[s - 1] : BOLD_BG[0], overflow: "hidden" }}>
      <Track voice={voice} />
      <AbsoluteFill style={{ background: BOLD_BG[s], clipPath: `inset(${(1 - wipe) * 100}% 0 0 0)` }}>
        {s === 0 && [0, 1, 2, 3, 4, 5].map((i) => (
          <svg key={i} width={1080} height={120} style={{ position: "absolute", top: 1180 + i * 105 }}>
            <path d={pathOf((x) => 60 + sig(x, i + 3) * 40, f * 34 + i * 300, f * 34 + i * 300 + 1080, 8)} stroke={fg} strokeWidth={7} fill="none" strokeLinecap="round" />
          </svg>
        ))}
        {s === 1 && (() => { const off = interpolate(f, [T.moment, T.moment + 22], [1800, 2400], { ...clamp, easing: Easing.out(Easing.cubic) }); const box = f >= T.moment + 20;
          return <>
            <svg width={1080} height={400} style={{ position: "absolute", top: 1220 }}><path d={pathOf((x) => 200 + sig(x, 9, 2940) * 90, off, off + 1080, 5)} stroke={fg} strokeWidth={9} fill="none" strokeLinecap="round" strokeLinejoin="round" /></svg>
            {box && <div style={{ position: "absolute", left: 2940 - off - 190, width: 380, top: 1180, height: 480, border: `12px solid ${fg}`, transform: `scale(${1.25 - 0.25 * lin(f, T.moment + 20, T.moment + 25)})` }} />}
          </>; })()}
        {s === 2 && (() => { const local = f - T.scroll; const n = Math.min(27736, Math.round(Math.pow(local / 76, 2.2) * 27736));
          return <>
            <div style={{ position: "absolute", left: 50, top: 1330, fontFamily: MONO, fontSize: 165, color: fg, letterSpacing: "-0.04em" }}>{tcOf(n)}</div>
            <div style={{ position: "absolute", left: 60, right: 60, top: 1560, height: 26, border: `5px solid ${fg}` }}><div style={{ width: `${(n / 27736) * 100}%`, height: "100%", background: fg }} /></div>
          </>; })()}
        {s === 4 && (() => { const l = f - T.meet; const p = spring({ frame: l, fps: 30, config: { damping: 11, stiffness: 180 } });
          return <AbsoluteFill style={{ alignItems: "center", justifyContent: "center" }}>
            <div style={{ transform: `scale(${0.4 + 0.6 * p}) rotate(${(1 - p) * -25}deg)`, marginTop: 120 }}>
              <svg viewBox="16 16 224 224" width={620} height={620}><path d={BACK} fill="#05070a" opacity={lin(l, 8, 14)} /><g transform={`translate(${-76 * (1 - lin(l, 6, 16))} 0)`}><path d={FRONT} fill="#eef2f7" /></g></svg>
            </div>
            <div style={{ fontFamily: SANS, fontWeight: 700, fontSize: 250, color: "#05070a", letterSpacing: "-0.06em", marginTop: -40, clipPath: `inset(0 ${(1 - lin(l, 14, 24)) * 100}% 0 0)` }}>epoch</div>
          </AbsoluteFill>; })()}
        {/* stacked words, each slides up out of a mask on its voice frame */}
        <div style={{ position: "absolute", left: 60, right: 40, top: s === 3 ? 520 : 150 }}>
          {words.map((w, i) => {
            const p = lin(f, w.f - 3, w.f + 3, 0, 1, Easing.out(Easing.cubic));
            const txt = w.w.toUpperCase().replace(/[.!?]/g, s === 4 ? "" : "$&");
            if (s === 4 && i === 1) return null; // logo carries the name
            return (
              <div key={i} style={{ overflow: "hidden", height: Math.min(big, 1500 / txt.length) * 0.9, marginBottom: 4 }}>
                <div style={{ fontFamily: SANS, fontWeight: 700, fontSize: Math.min(big, 1500 / txt.length), lineHeight: 0.86, letterSpacing: "-0.055em", color: s === 1 && w.w.startsWith("moment") ? "#eef2f7" : fg, transform: `translateY(${(1 - p) * 100}%)`,
                  WebkitTextStroke: s === 1 && w.w.startsWith("moment") ? "4px #05070a" : undefined }}>{txt}</div>
              </div>
            );
          })}
        </div>
      </AbsoluteFill>
      {/* invert flash on "anymore" */}
      {s === 3 && (() => { const a = line("l4_turn").words[1].f; return f >= a && f < a + 3 ? <AbsoluteFill style={{ background: "#eef2f7", mixBlendMode: "difference" }} /> : null; })()}
    </AbsoluteFill>
  );
};

// =============== 2. PAPER: construction-paper cut-outs, stop-motion ===============
const CREAM = "#efe5cf", NAVY = "#1d2b4a", CORAL = "#e8604c", TEAL = "#2f7f7a";
const shadow = "drop-shadow(0 6px 0 rgba(60,40,20,0.20)) drop-shadow(0 16px 18px rgba(60,40,20,0.20))";
const Tag: React.FC<{ text: string; at: number; i: number; size?: number; color?: string }> = ({ text, at, i, size = 84, color = "#1b1b1b" }) => {
  const f = useCurrentFrame(); const r = seeded(at * 7 + i);
  const p = spring({ frame: Math.floor(f / 2) * 2 - (at - 2), fps: 30, config: { damping: 10, stiffness: 220 } });
  return <span style={{ display: "inline-block", margin: "8px 10px", padding: "6px 22px 10px", background: "#fbf8f1", fontFamily: SANS, fontWeight: 700, fontSize: size, letterSpacing: "-0.03em", color,
    transform: `rotate(${(r() - 0.5) * 6}deg) scale(${p})`, filter: shadow, clipPath: "polygon(1% 4%, 99% 0, 100% 95%, 3% 100%)" }}>{text}</span>;
};
export const DraftPaper: React.FC<P> = ({ voice }) => {
  useFonts();
  const f = useCurrentFrame(); const fq = Math.floor(f / 2) * 2; const s = seg(f);
  const boil = (k: number) => { const r = seeded(Math.floor(f / 4) * 31 + k); return (r() - 0.5) * 1.4; };
  const words = line(IDS[s]).words;
  const strips = [[NAVY, 1], [CORAL, 2], [AMBER, 3], [TEAL, 4], [ACC, 5]] as const;
  const stop = interpolate(fq, [T.moment, T.moment + 20], [T.moment * 22, T.moment * 22 + 260], { ...clamp, easing: Easing.out(Easing.quad) });
  const off = fq < T.moment ? fq * 22 : fq < T.scroll ? stop : stop + Math.pow(fq - T.scroll, 1.7) * 6;
  const rip = lin(f, T.turn, T.turn + 10, 0, 1, Easing.in(Easing.cubic));
  return (
    <AbsoluteFill style={{ background: s >= 3 ? NAVY : CREAM, overflow: "hidden" }}>
      <Track voice={voice} />
      {s < 4 && (
        <AbsoluteFill style={{ clipPath: s === 3 ? undefined : undefined }}>
          {/* cream sheet that rips in two on the turn */}
          {[0, 1].map((h) => (
            <AbsoluteFill key={h} style={{ background: CREAM, transform: s === 3 ? `translateX(${(h ? 1 : -1) * rip * 700}px) rotate(${(h ? 1 : -1) * rip * 6}deg)` : undefined, filter: s === 3 ? shadow : undefined,
              clipPath: h ? "polygon(52% 0, 100% 0, 100% 100%, 47% 100%, 53% 88%, 46% 74%, 54% 60%, 47% 47%, 55% 33%, 47% 19%)" : "polygon(0 0, 52.5% 0, 47.5% 19%, 55.5% 33%, 47.5% 47%, 54.5% 60%, 46.5% 74%, 53.5% 88%, 47.5% 100%, 0 100%)" }}>
              {s < 3 && strips.map(([c, k], i) => (
                <svg key={k} width={1080} height={260} style={{ position: "absolute", top: 760 + i * 170, filter: shadow, transform: `rotate(${boil(k)}deg)` }}>
                  <path d={pathOf((x) => 130 + sig(x, k * 5, i === 1 ? T.moment * 22 + 260 + 560 : 99999) * 70, off * (1 + i * 0.08), off * (1 + i * 0.08) + 1080, 10)} stroke={c} strokeWidth={26} fill="none" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              ))}
            </AbsoluteFill>
          ))}
        </AbsoluteFill>
      )}
      {/* magnifier drops on the moment */}
      {s === 1 && (() => { const p = spring({ frame: fq - (T.moment + 18), fps: 30, config: { damping: 8, stiffness: 160 } });
        return <svg width={520} height={620} style={{ position: "absolute", left: 300, top: 760, transform: `translateY(${(1 - p) * -1200}px) rotate(${-12 + boil(9)}deg)`, filter: shadow }}>
          <circle cx={240} cy={240} r={170} fill="rgba(255,255,255,0.25)" stroke={AMBER} strokeWidth={34} /><rect x={330} y={390} width={60} height={210} rx={24} fill={NAVY} transform="rotate(-38 360 400)" />
        </svg>; })()}
      {/* paper clock on the scroll */}
      {s === 2 && (() => { const a = Math.pow(Math.max(0, fq - T.scroll), 1.8) * 4;
        return <svg width={420} height={420} style={{ position: "absolute", left: 330, top: 1480, filter: shadow, transform: `rotate(${boil(4)}deg)` }}>
          <circle cx={210} cy={210} r={180} fill="#fbf8f1" /><circle cx={210} cy={210} r={180} fill="none" stroke={NAVY} strokeWidth={16} />
          <line x1={210} y1={210} x2={210} y2={90} stroke={CORAL} strokeWidth={16} strokeLinecap="round" transform={`rotate(${a} 210 210)`} />
          <line x1={210} y1={210} x2={210} y2={130} stroke={NAVY} strokeWidth={16} strokeLinecap="round" transform={`rotate(${a / 12} 210 210)`} /><circle cx={210} cy={210} r={16} fill={NAVY} />
        </svg>; })()}
      {/* logo as paper cut-outs */}
      {s === 4 && (() => { const l = fq - T.meet; const pb = spring({ frame: l, fps: 30, config: { damping: 8, stiffness: 150 } }), pf = spring({ frame: l - 6, fps: 30, config: { damping: 8, stiffness: 150 } });
        return <AbsoluteFill style={{ alignItems: "center", justifyContent: "center" }}>
          <svg viewBox="16 16 224 224" width={520} height={520} style={{ overflow: "visible", filter: shadow, marginTop: -60 }}>
            <path d={BACK} fill="#fbf8f1" transform={`translate(0 ${(1 - pb) * -900}) rotate(${boil(1) * 3} 60 128)`} />
            <path d={FRONT} fill={ACC} transform={`translate(0 ${(1 - pf) * -900}) rotate(${boil(2) * 3} 166 128)`} />
          </svg>
          <div style={{ marginTop: 20 }}><Tag text="epoch" at={T.meet + 14} i={0} size={150} /></div>
          {Array.from({ length: 16 }, (_, i) => { const r = seeded(i + 40); const p = lin(fq, T.meet + 4, T.meet + 40); const a = r() * 6.28, d = 200 + r() * 500 * p;
            return <div key={i} style={{ position: "absolute", left: 540 + Math.cos(a) * d, top: 900 + Math.sin(a) * d + p * 300, width: 26, height: 16, background: [CORAL, AMBER, TEAL, "#fbf8f1"][i % 4], transform: `rotate(${r() * 360 + fq * 6}deg)`, opacity: 1 - lin(fq, T.meet + 30, T.meet + 46) }} />; })}
        </AbsoluteFill>; })()}
      {/* torn-paper word tags */}
      <div style={{ position: "absolute", left: 60, right: 60, top: s === 3 ? 760 : 200, display: "flex", flexWrap: "wrap", justifyContent: "center" }}>
        {s === 2 && f >= T.scroll && <div style={{ width: "100%", textAlign: "center", marginBottom: 10 }}><Tag text={tcOf(Math.min(27736, Math.round(Math.pow((f - T.scroll) / 76, 2.2) * 27736)))} at={T.scroll + 4} i={9} size={70} color={CORAL} /></div>}
        {words.map((w, i) => (s === 4 && i === 1 ? null : f >= w.f - 3 && <Tag key={i} text={w.w} at={w.f} i={i} size={s === 3 ? 140 : 90} color={/moment|scrolling|anymore/.test(w.w) ? CORAL : "#1b1b1b"} />))}
      </div>
      <AbsoluteFill style={{ backgroundImage: `url(${staticFile("epoch/grain.png")})`, opacity: 0.10, mixBlendMode: "multiply", pointerEvents: "none" }} />
    </AbsoluteFill>
  );
};

// =============== 3. LINE: one white line on black, minimal ===============
export const DraftLine: React.FC<P> = ({ voice }) => {
  useFonts();
  const f = useCurrentFrame(); const s = seg(f);
  const BURST = 2600;
  const speed = (fr: number) => (fr < T.moment ? 22 : 0);
  // offset: steady, eases to put the burst under the dot, then races on the scroll
  const stopOff = BURST - 540;
  const off = f < T.moment ? stopOff - (T.moment - f) * 24 - 300
    : f < T.scroll ? interpolate(f, [T.moment, T.moment + 24], [stopOff - 300, stopOff], { ...clamp, easing: Easing.out(Easing.cubic) })
    : stopOff + Math.pow(f - T.scroll, 2) * 1.2;
  void speed;
  const flat = s >= 3 ? 1 - lin(f, T.turn, T.turn + 8) : 1;
  const amp = 120 * flat;
  const rows = s === 2 ? Math.min(13, 1 + Math.floor((f - T.scroll) / 5)) : 1;
  const words = line(IDS[s]).words; const lp = lin(f, words[0].f - 4, words[0].f + 6);
  const ringP = lin(f, T.moment + 22, T.moment + 40);
  const l = f - T.meet;
  return (
    <AbsoluteFill style={{ background: "#000", overflow: "hidden" }}>
      <Track voice={voice} />
      {s < 4 && Array.from({ length: rows }, (_, i) => {
        const y0 = 900 + (i - (rows - 1) / 2) * 64;
        return <svg key={i} width={1080} height={400} style={{ position: "absolute", top: y0 - 200, opacity: i === Math.floor((rows - 1) / 2) ? 1 : 0.35 }}>
          <path d={pathOf((x) => 200 + sig(x, 2 + i, BURST) * amp, off + i * 137, off + i * 137 + 1080, 4)} stroke="#f2f2f2" strokeWidth={3} fill="none" />
        </svg>;
      })}
      {s < 2 && <>
        <div style={{ position: "absolute", left: 540 - 11, top: 900 + sig(off + 540, 2, BURST) * amp - 11, width: 22, height: 22, borderRadius: 11, background: s === 1 && f > T.moment + 20 ? AMBER : "#fff" }} />
        {s === 1 && ringP > 0 && <div style={{ position: "absolute", left: 540 - 40 - ringP * 160, top: 900 - 40 - ringP * 160, width: 80 + ringP * 320, height: 80 + ringP * 320, borderRadius: "50%", border: `2px solid ${AMBER}`, opacity: 1 - ringP * 0.6 }} />}
      </>}
      {s === 2 && <div style={{ position: "absolute", left: 0, right: 0, top: 1320, textAlign: "center", fontFamily: MONO, fontSize: 40, color: "#8a8a8a" }}>{tcOf(Math.min(27736, Math.round(Math.pow((f - T.scroll) / 76, 2.2) * 27736)))}</div>}
      {s === 4 && (
        <AbsoluteFill style={{ alignItems: "center", justifyContent: "center" }}>
          <svg viewBox="16 16 224 224" width={300} height={300} style={{ overflow: "visible", marginTop: -100 }}>
            <path d={BACK} fill={l > 22 ? "#f2f2f2" : "none"} stroke="#f2f2f2" strokeWidth={3} pathLength={1} strokeDasharray={1} strokeDashoffset={1 - lin(l, 0, 14)} />
            <path d={FRONT} fill={ACC} fillOpacity={lin(l, 18, 26)} stroke={l > 24 ? ACC : "#f2f2f2"} strokeWidth={3} pathLength={1} strokeDasharray={1} strokeDashoffset={1 - lin(l, 4, 18)} />
          </svg>
          <div style={{ fontFamily: SANS, fontSize: 140, color: "#f2f2f2", letterSpacing: "-0.04em", marginTop: 40, opacity: lin(l, 18, 30) }}>epoch</div>
        </AbsoluteFill>
      )}
      <div style={{ position: "absolute", left: 80, right: 80, top: s === 4 ? 1560 : 1500, textAlign: "center", fontFamily: SANS, fontSize: s === 3 ? 72 : 56, color: "#f2f2f2", letterSpacing: "-0.02em", opacity: lp, transform: `translateY(${(1 - lp) * 16}px)` }}>
        {words.map((w, i) => <span key={i} style={{ opacity: lin(f, w.f - 3, w.f + 4), color: /moment|anymore/.test(w.w) ? AMBER : undefined }}>{w.w.toLowerCase()} </span>)}
      </div>
    </AbsoluteFill>
  );
};

// =============== 4. BLUEPRINT: the landing page's light half, line art on a grid ===============
const PAPERL = "#f3f5f8", INKL = "#0b1220", BLUE = "#1f6feb";
const Note: React.FC<{ x: number; y: number; at: number; text: string; dx?: number; dy?: number }> = ({ x, y, at, text, dx = 120, dy = -90 }) => {
  const f = useCurrentFrame(); const p = lin(f, at, at + 10);
  return <>
    <svg width={1080} height={1920} style={{ position: "absolute", left: 0, top: 0, pointerEvents: "none" }}>
      <circle cx={x} cy={y} r={7 * p} fill={BLUE} />
      <path d={`M${x} ${y} L${x + dx * p} ${y + dy * p}`} stroke={BLUE} strokeWidth={2} />
    </svg>
    <div style={{ position: "absolute", left: x + dx + (dx > 0 ? 10 : -10), top: y + dy - 20, transform: dx < 0 ? "translateX(-100%)" : undefined, fontFamily: MONO, fontSize: 28, color: BLUE, opacity: p, whiteSpace: "nowrap" }}>{text}</div>
  </>;
};
export const DraftBlueprint: React.FC<P> = ({ voice }) => {
  useFonts();
  const f = useCurrentFrame(); const s = seg(f); const words = line(IDS[s]).words;
  const BURST = 1800;
  const off = f < T.moment ? f * 6 : f < T.scroll ? interpolate(f, [T.moment, T.moment + 20], [T.moment * 6, BURST - 640], { ...clamp, easing: inOut }) : BURST - 640 + Math.pow(f - T.scroll, 1.8) * 4;
  const draw = lin(f, 0, 40);
  const dark = lin(f, T.turn, T.turn + 7, 0, 1, Easing.out(Easing.cubic)) * (s === 3 ? 1 : 0);
  const l = f - T.meet;
  const grid = `repeating-linear-gradient(0deg, #dfe6ef 0 2px, transparent 2px 48px), repeating-linear-gradient(90deg, #dfe6ef 0 2px, transparent 2px 48px)`;
  return (
    <AbsoluteFill style={{ background: PAPERL, backgroundImage: grid, overflow: "hidden" }}>
      <Track voice={voice} />
      {s < 3 && <>
        {Array.from({ length: 9 }, (_, i) => (
          <svg key={i} width={1080} height={140} style={{ position: "absolute", top: 760 + i * 96 }}>
            <path d={pathOf((x) => 70 + sig(x, 20 + i, i % 3 !== 2 ? BURST : 99999) * 40, off, off + 1000, 5)} stroke={s === 1 && i % 3 === 2 && f > T.moment + 20 ? "#a9b7c9" : BLUE} strokeWidth={2.5} fill="none"
              pathLength={1} strokeDasharray={1} strokeDashoffset={1 - draw} transform="translate(40 0)" />
          </svg>
        ))}
        {s === 0 && <><Note x={120} y={830} at={14} text="18 channels" dx={40} dy={-80} /><Note x={900} y={1500} at={26} text="256 Hz" dx={-40} dy={110} /><Note x={500} y={1040} at={40} text="07:42:16 recorded" dx={60} dy={-150} /></>}
        {s === 1 && f > T.moment + 18 && (() => { const x = BURST - off + 40 - 120, p = lin(f, T.moment + 18, T.moment + 30);
          return <><div style={{ position: "absolute", left: x, top: 740, width: 240, height: 870, border: `4px dashed ${BLUE}`, borderRadius: 10, background: "rgba(31,111,235,0.06)", transform: `scaleY(${p})` }} />
            <Note x={x + 240} y={760} at={T.moment + 28} text="the moment · 4 s" dx={60} dy={-100} /></>; })()}
        {s === 2 && (() => { const local = f - T.scroll; const n = Math.min(27736, Math.round(Math.pow(local / 76, 2.2) * 27736));
          return <>
            <svg width={1080} height={120} style={{ position: "absolute", top: 1680 }}>{Array.from({ length: 60 }, (_, i) => { const x = ((i * 40 - local * local * 0.8) % 2400 + 2400) % 2400 - 600; return <line key={i} x1={x} x2={x} y1={i % 5 ? 70 : 40} y2={110} stroke={INKL} strokeWidth={2} />; })}</svg>
            <div style={{ position: "absolute", left: 0, right: 0, top: 1560, textAlign: "center", fontFamily: MONO, fontSize: 96, color: INKL }}>{tcOf(n)}</div>
          </>; })()}
      </>}
      {/* ink panel wipes up on the turn */}
      {s === 3 && <AbsoluteFill style={{ background: INKL, clipPath: `inset(${(1 - dark) * 100}% 0 0 0)` }} />}
      {s === 4 && (
        <AbsoluteFill style={{ alignItems: "center", justifyContent: "center" }}>
          <svg viewBox="-40 -40 336 336" width={700} height={700} style={{ marginTop: -160 }}>
            <circle cx={128} cy={128} r={150} fill="none" stroke={BLUE} strokeWidth={1.5} strokeDasharray="6 6" opacity={lin(l, 0, 10) * (1 - lin(l, 26, 36))} />
            <line x1={-40} x2={296} y1={68} y2={68} stroke={BLUE} strokeWidth={1.5} opacity={lin(l, 2, 10) * (1 - lin(l, 26, 36))} />
            <line x1={-40} x2={296} y1={188} y2={188} stroke={BLUE} strokeWidth={1.5} opacity={lin(l, 2, 10) * (1 - lin(l, 26, 36))} />
            <line x1={106} x2={106} y1={-40} y2={296} stroke={BLUE} strokeWidth={1.5} opacity={lin(l, 4, 12) * (1 - lin(l, 26, 36))} />
            <path d={BACK} fill={INKL} fillOpacity={lin(l, 16, 24)} stroke={BLUE} strokeWidth={2} pathLength={1} strokeDasharray={1} strokeDashoffset={1 - lin(l, 4, 16)} />
            <path d={FRONT} fill={BLUE} fillOpacity={lin(l, 18, 26)} stroke={BLUE} strokeWidth={2} pathLength={1} strokeDasharray={1} strokeDashoffset={1 - lin(l, 6, 18)} />
          </svg>
          <div style={{ fontFamily: SANS, fontSize: 180, color: INKL, letterSpacing: "-0.04em", marginTop: -100, opacity: lin(l, 18, 28) }}>epoch</div>
          {l > 20 && <Note x={720} y={760} at={T.meet + 24} text="4 s window · 2 s stride" dx={-40} dy={-120} />}
        </AbsoluteFill>
      )}
      <div style={{ position: "absolute", left: 70, right: 70, top: s === 3 ? 800 : 220, fontFamily: SANS, fontSize: s === 3 ? 150 : 96, lineHeight: 1.05, letterSpacing: "-0.035em", color: s === 3 ? "#f3f5f8" : INKL, textAlign: s === 3 ? "center" : "left" }}>
        {words.map((w, i) => (s === 4 && i === 1 ? null : <span key={i} style={{ display: "inline-block", marginRight: "0.25em", opacity: lin(f, w.f - 3, w.f + 3), transform: `translateY(${(1 - lin(f, w.f - 3, w.f + 5)) * 24}px)`, color: /moment|scrolling/.test(w.w) ? BLUE : undefined }}>{w.w}</span>))}
      </div>
    </AbsoluteFill>
  );
};
