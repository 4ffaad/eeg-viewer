// Epoch launch film, desktop 16:9. Opening = the v5 vertical scenes laid out wide; product = real screens of the
// local Epoch site (synthetic 30-minute recording, local test account, real H5 research-profile output).
import { CameraMotionBlur } from "@remotion/motion-blur";
import React from "react";
import { AbsoluteFill, Audio, Easing, Img, getInputProps, interpolate, staticFile, useCurrentFrame } from "remotion";
import {
  AMBER_C, BG, EPOCH_FRAMES, Headline, INK, MeetEnd, MeetScene, MomentWall, MUTED, S, WavePlane, WindowsScene, clamp, inOut, lin, useFonts,
} from "./Epoch";

export const DESKTOP_FRAMES = EPOCH_FRAMES;
// render one layer for editing elsewhere: --props '{"layer":"screens"}' (no text/boxes) or "overlays" (only text/boxes, transparent)
export const LAYER = ((getInputProps() as { layer?: string }).layer ?? "all") as "all" | "screens" | "overlays";
const OV = LAYER === "overlays";
export const W = 1920, H = 1080;

// ---------- opening: the vertical scenes on a wide stage ----------
export const Stage: React.FC<{ children: React.ReactNode; scale?: number; dy?: number }> = ({ children, scale = 0.74, dy = 56 }) => (
  <div style={{ position: "absolute", left: (W - 1080) / 2, top: (H - 1920) / 2 + dy, width: 1080, height: 1920, transform: `scale(${scale})`, transformOrigin: "50% 50%" }}>
    {children}
  </div>
);
export const Cut: React.FC<{ from: number; to: number; children: React.ReactNode }> = ({ from, to, children }) => {
  const f = useCurrentFrame();
  if (f < from || f >= to) return null;
  return <AbsoluteFill>{children}</AbsoluteFill>;
};

// ---------- product: real screens in a flat browser window ----------
const WIN = { x: 170, y: 176, w: 1580, h: 860 };
const PAGE_W = 1920;
export type Shot = { src: string; pageH: number; url: string };
export const SHOT: Record<string, Shot> = {
  intake: { src: "epoch/desktop/a-intake-empty.png", pageH: 1080, url: "127.0.0.1:3000/upload" },
  picked: { src: "epoch/desktop/b-intake-selected.png", pageH: 1080, url: "127.0.0.1:3000/upload" },
  proc: { src: "epoch/desktop/c-processing.png", pageH: 1080, url: "127.0.0.1:3000/upload" },
  quiet: { src: "epoch/desktop/g-result-full.png", pageH: 2774, url: "127.0.0.1:3000/results/recording-01" },
  burst: { src: "epoch/desktop/h-burst-full.png", pageH: 2774, url: "127.0.0.1:3000/results/recording-01" },
};
type Cam = { s: number; x: number; y: number };
// camera keys per beat: [frame, zoom (1 = whole page width fits), focus x, focus y] in page px
export const camAt = (f: number, keys: [number, number, number, number][]): Cam => {
  const fr = keys.map((k) => k[0]);
  const v = (i: number) => interpolate(f, fr, keys.map((k) => k[i]), { ...clamp, easing: inOut });
  return { s: v(1), x: v(2), y: v(3) };
};
const fitK = WIN.w / PAGE_W;
const place = (cam: Cam, pageH: number) => {
  const k = fitK * cam.s;
  const hw = WIN.w / 2 / k, hh = WIN.h / 2 / k;
  const x = Math.min(Math.max(cam.x, hw), PAGE_W - hw), y = Math.min(Math.max(cam.y, hh), Math.max(hh, pageH - hh));
  return { k, ox: WIN.w / 2 - x * k, oy: WIN.h / 2 - y * k };
};
const Cursor: React.FC<{ x: number; y: number; press?: number }> = ({ x, y, press = 0 }) => (
  <svg width={34} height={40} viewBox="0 0 34 40" style={{ position: "absolute", left: x - 4, top: y - 2, transform: `scale(${1 - 0.15 * press})`, transformOrigin: "4px 2px" }}>
    <path d="M4 2 L4 32 L12 25 L17 37 L23 34 L18 22 L29 22 Z" fill="#111827" stroke="#ffffff" strokeWidth={2.5} strokeLinejoin="round" />
  </svg>
);
export type Mark = { x: number; y: number; w: number; h: number; at: number; label?: string; below?: boolean };
type Point = { x: number; y: number };
export const Browser: React.FC<{ shot: Shot; cam: Cam; marks?: Mark[]; cursor?: Point & { press?: number }; f: number }> = ({ shot, cam, marks = [], cursor, f }) => {
  const { k, ox, oy } = place(cam, shot.pageH);
  const toScreen = (p: Point) => ({ x: ox + p.x * k, y: oy + p.y * k });
  return (
    <div style={{ position: "absolute", left: WIN.x, top: WIN.y - 44, width: WIN.w, height: WIN.h + 44, borderRadius: 16, overflow: "hidden", background: OV ? "transparent" : "#e9edf3",
      boxShadow: OV ? "none" : "0 40px 120px rgba(0,0,0,0.55)", border: OV ? "none" : "1px solid rgba(255,255,255,0.08)" }}>
      <div style={{ height: 44, background: "#1a1f29", visibility: OV ? "hidden" : "visible", display: "flex", alignItems: "center", gap: 9, padding: "0 18px" }}>
        {["#ff5f57", "#febc2e", "#28c840"].map((c) => <div key={c} style={{ width: 12, height: 12, borderRadius: 6, background: c, opacity: 0.9 }} />)}
        <div style={{ marginLeft: 22, flex: "0 0 560px", height: 26, borderRadius: 8, background: "#0f131a", color: "#9aa4b2", fontFamily: "IBM Plex Mono", fontSize: 14, display: "flex", alignItems: "center", padding: "0 12px" }}>{shot.url}</div>
      </div>
      <div style={{ position: "absolute", left: 0, top: 44, width: WIN.w, height: WIN.h, overflow: "hidden" }}>
        <div style={{ position: "absolute", left: 0, top: 0, width: PAGE_W, height: shot.pageH, transformOrigin: "0 0", transform: `translate(${ox}px, ${oy}px) scale(${k})` }}>
          {!OV && <Img src={staticFile(shot.src)} style={{ width: PAGE_W, height: shot.pageH, display: "block" }} />}
        </div>
        {LAYER !== "screens" && marks.map((m, i) => {
          const p = lin(f, m.at, m.at + 10);
          if (p <= 0) return null;
          const a = toScreen(m), pad = 10;
          return (
            <React.Fragment key={i}>
              <div style={{ position: "absolute", left: a.x - pad, top: a.y - pad, width: m.w * k + pad * 2, height: m.h * k + pad * 2, borderRadius: 12, border: `4px solid ${AMBER_C}`,
                background: "rgba(227,179,65,0.10)", opacity: p, transform: `scale(${1.08 - 0.08 * p})`, transformOrigin: "50% 50%" }} />
              {m.label && <div style={{ position: "absolute", left: a.x - pad, top: m.below ? a.y + m.h * k + pad + 12 : a.y - pad - 50, opacity: lin(f, m.at + 4, m.at + 12) }}>
                <span style={{ background: AMBER_C, color: BG, fontFamily: "IBM Plex Mono", fontSize: 22, padding: "6px 14px", borderRadius: 10, whiteSpace: "nowrap" }}>{m.label}</span>
              </div>}
            </React.Fragment>
          );
        })}
        {cursor && !OV && (() => { const c = toScreen(cursor); return <Cursor x={c.x} y={c.y} press={cursor.press} />; })()}
      </div>
    </div>
  );
};
// cursor path helper: glide between page points
export const glide = (f: number, a: number, b: number, from: Point, to: Point): Point => {
  const p = lin(f, a, b, 0, 1, inOut);
  return { x: from.x + (to.x - from.x) * p, y: from.y + (to.y - from.y) * p };
};
export const press = (f: number, at: number) => Math.max(0, 1 - Math.abs(f - at) / 3);

// page landmarks (page px at 1920 wide)
export const P = {
  folderBtn: { x: 1530, y: 363 },
  flagLane: { x: 1030, y: 337 },
  lanes: { x: 440, y: 318, w: 1310, h: 62 },
  waveTop: 1000, waveMid: 1300,
  spike: { x: 986, y: 2205, w: 40, h: 270 },
  scoreMid: { x: 1175, y: 2380 },
  verdict: { x: 1180, y: 1906 },
  verdictTag: { x: 1462, y: 1846, w: 300, h: 34 },
};

const Product: React.FC = () => {
  const f = useCurrentFrame();
  const d = S.drop, see = S.see, sc = S.score, ck = S.clock, jp = S.jump, you = S.you;
  if (f < d || f >= S.end) return null;
  // 1. drop in a case: empty intake → cursor clicks "Choose patient folder" → folder picked → processing
  if (f < see) {
    const click = d + 11;
    if (f < d + 15) return <Browser f={f} shot={SHOT.intake} cam={camAt(f, [[d, 1, 1180, 540], [d + 15, 1.08, 1300, 470]])}
      cursor={{ ...glide(f, d, click - 1, { x: 1180, y: 700 }, P.folderBtn), press: press(f, click) }} />;
    if (f < d + 30) return <Browser f={f} shot={SHOT.picked} cam={camAt(f, [[d + 15, 1.08, 1100, 520], [d + 30, 1.22, 1000, 600]])}
      marks={[{ x: 512, y: 497, w: 565, h: 207, at: d + 18 }]} />;
    return <Browser f={f} shot={SHOT.proc} cam={camAt(f, [[d + 30, 1.15, 1400, 560], [see, 1.22, 1460, 580]])} />;
  }
  // 2. see every channel: the real viewer, 18 channels, slow pan down the montage
  if (f < sc) return <Browser f={f} shot={SHOT.quiet} cam={camAt(f, [[see, 1.0, 1180, 1050], [sc, 1.25, 1180, 1330]])} />;
  // 3. score every window: the prediction score timeline; one window crosses the threshold
  if (f < ck) return <Browser f={f} shot={SHOT.quiet} cam={camAt(f, [[sc, 1.25, 1180, 2330], [sc + 30, 1.55, 1150, 2340], [ck, 1.7, 1050, 2340]])}
    marks={[{ ...P.spike, at: sc + 18, label: "12:00 · above threshold" }]} />;
  // 4. same clock: the shared timeline lanes (model flags, EEG markers, video clips) on one clock
  if (f < jp) return <Browser f={f} shot={SHOT.quiet} cam={camAt(f, [[ck, 1.15, 1090, 430], [jp, 1.3, 1090, 380]])}
    marks={[{ ...P.lanes, at: ck + 20, label: "one clock: model flags · EEG markers · video clips", below: true }]} />;
  // 5. jump: click the single flag on the shared timeline → the viewer lands on the burst
  if (f < you) {
    const click = jp + 13;
    if (f < click + 2) return <Browser f={f} shot={SHOT.quiet} cam={camAt(f, [[jp, 1.3, 1090, 380], [click, 2.0, 1030, 345]])}
      cursor={{ ...glide(f, jp, click - 1, { x: 1300, y: 420 }, P.flagLane), press: press(f, click) }} />;
    return <Browser f={f} shot={SHOT.burst} cam={camAt(f, [[click + 2, 2.0, 1030, 345], [click + 26, 1.08, 1180, 1250], [you, 1.12, 1180, 1290]])} />;
  }
  // 6. then you decide: the research-only flag card
  return <Browser f={f} shot={SHOT.burst} cam={camAt(f, [[you, 1.12, 1180, 1290], [you + 18, 1.3, 1090, 1905], [S.end, 1.36, 1090, 1908]])}
    marks={[{ ...P.verdictTag, at: you + 26 }]} />;
};

const TopLine: React.FC<{ id: string; from: number; to: number }> = ({ id, from, to }) => (
  <Cut from={from} to={to}>
    <div style={{ position: "absolute", left: 0, width: W, top: 0, height: 140 }}><Headline id={id} y={44} size={66} slam={1.25} /></div>
  </Cut>
);

const DesktopPicture: React.FC = () => {
  useFonts();
  const f = useCurrentFrame();
  return (
    <AbsoluteFill style={{ background: BG, overflow: "hidden" }}>
      <Cut from={S.hours} to={S.moment}><Stage><WavePlane wide /><Headline id="l1_hours" y={260} size={120} /></Stage></Cut>
      <Cut from={S.moment} to={S.scroll}><Stage><MomentWall wide /><Headline id="l2_moment" y={260} size={110} /></Stage></Cut>
      <Cut from={S.scroll} to={S.turn}><Stage><WindowsScene wide /><Headline id="l3_old" y={300} size={120} /></Stage></Cut>
      <Cut from={S.turn} to={S.meet}><Stage><WindowsScene wide /><Headline id="l4_turn" y={360} size={170} slam={1.6} /></Stage></Cut>
      <Cut from={S.meet} to={S.drop}><Stage scale={0.8} dy={0}><MeetScene /></Stage></Cut>
      <Product />
      <TopLine id="l6_drop" from={S.drop} to={S.see} />
      <TopLine id="l7_see" from={S.see} to={S.score} />
      <TopLine id="l8_score" from={S.score} to={S.clock} />
      <TopLine id="l9_clock" from={S.clock} to={S.jump} />
      <TopLine id="l10_jump" from={S.jump} to={S.you} />
      <TopLine id="l11_you" from={S.you} to={S.end} />
      <Cut from={S.end} to={DESKTOP_FRAMES}><Stage scale={0.6} dy={-20}><MeetEnd /></Stage></Cut>
      {f >= S.drop && f < S.end && (
        <div style={{ position: "absolute", left: 0, width: W, bottom: 10, textAlign: "center", fontFamily: "IBM Plex Mono", fontSize: 17, color: MUTED, opacity: 0.8 }}>
          real Epoch screens · synthetic 30-minute recording · uncalibrated research output, not a diagnosis
        </div>
      )}
    </AbsoluteFill>
  );
};

export const EpochDesktop: React.FC = () => (
  <AbsoluteFill style={{ background: BG }}>
    <Audio src={staticFile("epoch/mix.wav")} />
    <CameraMotionBlur shutterAngle={180} samples={6}><DesktopPicture /></CameraMotionBlur>
  </AbsoluteFill>
);
// keep INK referenced for future end-card tweaks
void INK;
