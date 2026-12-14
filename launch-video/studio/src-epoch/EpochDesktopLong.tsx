// Epoch launch film, desktop 16:9, long cut (~65 s). Same opening as the 25 s cut, then a longer walk through the
// real local Epoch site (synthetic 30-minute recording, local test account, real H5 research-profile output).
// Timings come from epoch-fyp/tools/desktop_long.py (vo_long.ts).
import React from "react";
import { AbsoluteFill, Audio, Easing, OffthreadVideo, Sequence, interpolate, staticFile, useCurrentFrame } from "remotion";
import { AMBER_C, BG, Headline, INK, MeetEnd, MomentWall, MUTED, S, WavePlane, WindowsScene, clamp, lin, useFonts } from "./Epoch";
import { Browser, Cut, LAYER, P, SHOT, Stage, W, camAt, glide, press, type Shot } from "./EpochDesktop";
import { LONG_FRAMES, LONG_LINES, LS } from "./vo_long";

export { LONG_FRAMES };
const url = (p: string) => `127.0.0.1:3000${p}`;
const X: Record<string, Shot> = {
  ...SHOT,
  dash: { src: "epoch/desktop/e-dashboard.png", pageH: 1080, url: url("/dashboard") },
  session: { src: "epoch/desktop/k-session.png", pageH: 1080, url: url("/sessions/session-01") },
  page2: { src: "epoch/desktop/l-page2.png", pageH: 2774, url: url("/results/recording-01") },
  page3: { src: "epoch/desktop/m-page3.png", pageH: 2774, url: url("/results/recording-01") },
  cases: { src: "epoch/desktop/i-cases-one.png", pageH: 1080, url: url("/cases") },
  case: { src: "epoch/desktop/j-case.png", pageH: 1080, url: url("/cases/case-01") },
};
// landmarks measured from the live page DOM with step.mjs --boxes (page px at 1920 wide)
const Q = {
  newReview: { x: 1680, y: 102 },
  nextPage: { x: 1607, y: 760 },
  stats899: { x: 1298, y: 1908, w: 220, h: 62 },
  contrib: { x: 428, y: 1997, w: 1320, h: 126 },
  sessionRow: { x: 429, y: 714, w: 1319, h: 110 },
  caseRow: { x: 453, y: 425, w: 1214, h: 60 },
  caseOpen: { x: 1424, y: 465 },
  reportCard: { x: 512, y: 355, w: 1152, h: 400 },
  privacy: { x: 512, y: 498, w: 566, h: 207 },
  verdictTag: { x: 1456, y: 1852, w: 275, h: 36 },
};

// Blender cutaway (blender/laptop/build.py, 180 frames): screen wakes on "Not anymore", and the end of the push-in
// lands under "The call is always yours." [from, to, clip frame offset]
const CALL = 1597;
const LAPTOP: [number, number, number][] = [[S.turn, LS.home, 0], [CALL, LS.cases, 180 - (LS.cases - CALL)]];
const inLaptop = (f: number) => LAPTOP.some(([a, b]) => f >= a && f < b);

const Product: React.FC = () => {
  const f = useCurrentFrame();
  const L = LS;
  if (f < L.home || f >= L.end) return null;
  // 1. the workspace: dashboard overview, then the cursor heads for "New review"
  if (f < L.drop) {
    const h = L.home, click = L.drop - 6;
    return <Browser f={f} shot={X.dash} cam={camAt(f, [[h, 1.0, 960, 540], [h + 70, 1.18, 1090, 290], [h + 125, 1.15, 1090, 690], [L.drop, 1.25, 1450, 330]])}
      cursor={f > h + 110 ? { ...glide(f, h + 110, click - 1, { x: 1250, y: 760 }, Q.newReview), press: press(f, click) } : undefined} />;
  }
  // 2. drop in a case: cursor clicks "Choose patient folder"
  if (f < L.private) {
    const d = L.drop, click = d + 22;
    if (f < click + 4) return <Browser f={f} shot={X.intake} cam={camAt(f, [[d, 1, 1180, 540], [click, 1.08, 1300, 470]])}
      cursor={{ ...glide(f, d, click - 1, { x: 1180, y: 700 }, P.folderBtn), press: press(f, click) }} />;
    return <Browser f={f} shot={X.picked} cam={camAt(f, [[click + 4, 1.08, 1100, 520], [L.private, 1.2, 1000, 560]])} />;
  }
  // 3. privacy: the EEG privacy card on the selected folder
  if (f < L.process) {
    const p = L.private;
    return <Browser f={f} shot={X.picked} cam={camAt(f, [[p, 1.2, 1000, 560], [p + 45, 1.5, 820, 600], [L.process, 1.56, 800, 600]])}
      marks={[{ ...Q.privacy, at: p + 22, label: "encrypted · kept until you delete the case", below: true }]} />;
  }
  // 4. processing → the session completes
  if (f < L.see) {
    const p = L.process, sw = p + 50;
    if (f < sw) return <Browser f={f} shot={X.proc} cam={camAt(f, [[p, 1.15, 1400, 560], [sw, 1.25, 1460, 580]])} />;
    return <Browser f={f} shot={X.session} cam={camAt(f, [[sw, 1.1, 1150, 420], [L.see, 1.22, 1150, 520]])}
      marks={[{ ...Q.sessionRow, at: sw + 22 }]} />;
  }
  // 5. see every channel
  if (f < L.pages) return <Browser f={f} shot={X.quiet} cam={camAt(f, [[L.see, 1.0, 1180, 1050], [L.pages, 1.2, 1180, 1100]])} />;
  // 6. page through: cursor clicks "Next EEG page" twice (00:00 → 00:12 → 00:24)
  if (f < L.score) {
    const g = L.pages, c1 = g + 34, c2 = g + 82;
    const shot = f < c1 + 1 ? X.quiet : f < c2 + 1 ? X.page2 : X.page3;
    const rest = { x: 1500, y: 980 };
    const cur = f < c1 + 6 ? glide(f, g, c1 - 1, rest, Q.nextPage) : f < c2 - 14 ? glide(f, c1 + 6, c1 + 20, Q.nextPage, { x: 1560, y: 820 }) : f < c2 + 6 ? glide(f, c2 - 14, c2 - 1, { x: 1560, y: 820 }, Q.nextPage) : glide(f, c2 + 6, c2 + 26, Q.nextPage, rest);
    return <Browser f={f} shot={shot} cam={camAt(f, [[g, 1.2, 1180, 1100], [L.score, 1.28, 1220, 1080]])}
      cursor={{ ...cur, press: Math.max(press(f, c1), press(f, c2)) }} />;
  }
  // 7. score every window
  if (f < L.flag) {
    const sc = L.score;
    return <Browser f={f} shot={X.quiet} cam={camAt(f, [[sc, 1.25, 1180, 2330], [sc + 30, 1.55, 1150, 2340], [L.flag, 1.7, 1050, 2340]])}
      marks={[{ ...P.spike, at: sc + 18, label: "12:00 · above threshold" }]} />;
  }
  // 8. twenty windows: the result stats, then the session list says where they are
  if (f < L.clock) {
    const fl = L.flag, sw = fl + 72;
    if (f < sw) return <Browser f={f} shot={X.quiet} cam={camAt(f, [[fl, 1.3, 1100, 1960], [sw, 1.5, 1250, 1950]])}
      marks={[{ ...Q.stats899, at: fl + 14, label: "20 of 899 four-second windows", below: true }]} />;
    return <Browser f={f} shot={X.session} cam={camAt(f, [[sw, 1.3, 1000, 700], [L.clock, 1.42, 950, 740]])}
      marks={[{ ...Q.sessionRow, at: sw + 10, label: "first flagged interval 12:00–12:42", below: true }]} />;
  }
  // 9. same clock
  if (f < L.jump) return <Browser f={f} shot={X.quiet} cam={camAt(f, [[L.clock, 1.15, 1090, 430], [L.jump, 1.3, 1090, 380]])}
    marks={[{ ...P.lanes, at: L.clock + 20, label: "one clock: model flags · EEG markers · video clips", below: true }]} />;
  // 10. jump: click the flag → the viewer lands on the burst
  if (f < L.burst) {
    const jp = L.jump, click = jp + 13;
    if (f < click + 2) return <Browser f={f} shot={X.quiet} cam={camAt(f, [[jp, 1.3, 1090, 380], [click, 2.0, 1030, 345]])}
      cursor={{ ...glide(f, jp, click - 1, { x: 1300, y: 420 }, P.flagLane), press: press(f, click) }} />;
    return <Browser f={f} shot={X.burst} cam={camAt(f, [[click + 2, 2.0, 1030, 345], [click + 26, 1.08, 1180, 1250], [L.burst, 1.12, 1180, 1290]])} />;
  }
  // 11. every channel at that second
  if (f < L.you) return <Browser f={f} shot={X.burst} cam={camAt(f, [[L.burst, 1.12, 1180, 1290], [L.you, 1.45, 1000, 1220]])} />;
  // 12. then you decide → 13. research output, not a diagnosis
  if (f < L.cases) {
    const y = L.you, lb = L.label;
    return <Browser f={f} shot={X.burst} cam={camAt(f, [[y, 1.45, 1000, 1220], [y + 30, 1.3, 1090, 1905], [lb + 80, 1.36, 1090, 1930], [lb + 110, 1.36, 1090, 2030], [L.cases, 1.4, 1090, 2040]])}
      marks={[{ ...Q.verdictTag, at: y + 26 }, { ...Q.contrib, at: lb + 104, label: "attribution does not localize seizure origin", below: true }]} />;
  }
  // 14. every case stays yours: the case list → the owner-only case page
  const c = L.cases, click = c + 70;
  if (f < click + 3) return <Browser f={f} shot={X.cases} cam={camAt(f, [[c, 1.0, 960, 540], [c + 40, 1.3, 1090, 420]])}
    marks={[{ ...Q.caseRow, at: c + 22 }]}
    cursor={f > c + 30 ? { ...glide(f, c + 30, click - 1, { x: 1250, y: 650 }, Q.caseOpen), press: press(f, click) } : undefined} />;
  return <Browser f={f} shot={X.case} cam={camAt(f, [[click + 3, 1.15, 1090, 430], [L.end, 1.3, 1090, 500]])}
    marks={[{ ...Q.reportCard, at: click + 16, label: "owner-only", below: true }]} />;
};


// ---------- motion layer: glow backdrop, 3D window swings, colour wipes, pipeline pills, 899-window grid ----------
const ACC = "#4c9aff";
const SWING: (keyof typeof LS)[] = ["home", "drop", "process", "see", "score", "clock", "cases"];
const KICK: (keyof typeof LS)[] = ["private", "pages", "flag", "jump", "burst", "you", "label"];
const back = Easing.out(Easing.back(1.4));
// the browser flies in on a 3D tilt at each new chapter, and gets a small scale kick on the other beats
const Swing: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const f = useCurrentFrame();
  const all = [...SWING, ...KICK].map((k) => LS[k]).filter((b) => b <= f);
  const b = Math.max(...all), i = SWING.findIndex((k) => LS[k] === b), t = f - b;
  const e = i >= 0 ? interpolate(t, [0, 18], [0, 1], { ...clamp, easing: back }) : 1;
  const dir = i % 2 ? -1 : 1, kick = i < 0 ? 0.025 * Math.max(0, 1 - t / 8) : 0;
  const rx = 7 * (1 - e), ry = dir * 22 * (1 - e), settled = e >= 1 && kick === 0;
  return (
    <AbsoluteFill style={{ perspective: 2200, perspectiveOrigin: "50% 45%" }}>
      <AbsoluteFill style={{ transform: settled ? "none" : `translateX(${dir * 160 * (1 - e)}px) rotateX(${rx}deg) rotateY(${ry}deg) scale(${0.86 + 0.14 * e + kick})`, opacity: Math.min(1, 0.2 + e * 1.5) }}>{children}</AbsoluteFill>
    </AbsoluteFill>
  );
};
// breathing glow behind the window: blue by default, warm while the flags and the verdict are on screen
const Glow: React.FC = () => {
  const f = useCurrentFrame();
  const warm = Math.max(lin(f, LS.flag - 10, LS.flag + 10) - lin(f, LS.clock - 10, LS.clock + 10), lin(f, LS.you, LS.you + 30) - lin(f, LS.cases - 10, LS.cases + 10));
  const c = warm > 0.5 ? AMBER_C : ACC, o = 0.32 + 0.1 * Math.sin(f / 20);
  return (
    <AbsoluteFill style={{ opacity: lin(f, LS.home - 10, LS.home + 10) }}>
      <div style={{ position: "absolute", left: 960 - 900 + 240 * Math.sin(f / 90), top: 300 + 80 * Math.cos(f / 70), width: 1800, height: 1000, borderRadius: "50%", background: `radial-gradient(closest-side, ${c}, transparent)`, opacity: o, filter: "blur(40px)" }} />
      <div style={{ position: "absolute", left: 1300 - 160 * Math.sin(f / 80), top: -200, width: 900, height: 700, borderRadius: "50%", background: `radial-gradient(closest-side, ${warm > 0.5 ? "#ff7a3d" : "#8b5cf6"}, transparent)`, opacity: o * 0.6, filter: "blur(60px)" }} />
    </AbsoluteFill>
  );
};
// two skewed panels sweep across the frame at chapter turns
// "Epoch checks the recording, then runs the research model": the real pipeline stages light up in order
const PIPE = ["validate", "de-identify", "preprocess · 256 Hz · 18 ch", "research model (H5)"];
const Pipeline: React.FC = () => {
  const f = useCurrentFrame(), p = LS.process;
  if (f < p + 4 || f >= p + 50) return null;
  const out = 1 - lin(f, p + 42, p + 50);
  return (
    <div style={{ position: "absolute", left: 0, width: W, top: 880, display: "flex", justifyContent: "center", gap: 18, opacity: out }}>
      {PIPE.map((s, i) => {
        const on = lin(f, p + 6 + i * 8, p + 12 + i * 8), y = 30 * (1 - interpolate(f, [p + 4 + i * 4, p + 16 + i * 4], [0, 1], { ...clamp, easing: back }));
        return (
          <div key={s} style={{ transform: `translateY(${y}px)`, opacity: lin(f, p + 4 + i * 4, p + 10 + i * 4), fontFamily: "IBM Plex Mono", fontSize: 24, color: on > 0.5 ? BG : INK, padding: "14px 24px", borderRadius: 999,
            background: on > 0.5 ? AMBER_C : "rgba(11,16,24,0.92)", border: `2px solid ${on > 0.5 ? AMBER_C : "rgba(255,255,255,0.18)"}`, boxShadow: on > 0.5 ? `0 0 ${40 * on}px ${AMBER_C}` : "0 20px 40px rgba(0,0,0,0.5)" }}>
            {on > 0.5 ? "✓ " : ""}{s}
          </div>
        );
      })}
    </div>
  );
};
// "Twenty windows cross the threshold": all 899 four-second windows as dots (31 × 29), the 20 flagged ones (12:00–12:42) light up
const COLS = 31, FIRST = 360, NFLAG = 20, TOTAL = 899;
const WindowGrid: React.FC = () => {
  const f = useCurrentFrame(), a = LS.flag;
  if (f < a || f >= a + 52) return null;
  const inn = lin(f, a, a + 6), out = lin(f, a + 44, a + 52), lit = Math.floor(interpolate(f, [a + 16, a + 36], [0, NFLAG], clamp));
  const D = 22, gx = 200, gy = 190;
  return (
    <AbsoluteFill style={{ opacity: inn * (1 - out), transform: `scale(${1 + 0.06 * out})` }}>
      <AbsoluteFill style={{ background: "rgba(5,7,10,0.94)" }} />
      {Array.from({ length: TOTAL }, (_, i) => {
        const r = Math.floor(i / COLS), c = i % COLS, pop = lin(f, a + (r + c) * 0.25, a + 4 + (r + c) * 0.25);
        const hot = i >= FIRST && i < FIRST + lit;
        return <div key={i} style={{ position: "absolute", left: gx + c * D, top: gy + r * D * 0.98, width: 12, height: 12, borderRadius: 6, transform: `scale(${pop * (hot ? 1.5 : 1)})`,
          background: hot ? AMBER_C : "rgba(138,148,163,0.35)", boxShadow: hot ? `0 0 14px ${AMBER_C}` : undefined }} />;
      })}
      <div style={{ position: "absolute", left: 960, top: 300, fontFamily: "Instrument Sans", color: INK }}>
        <div style={{ fontSize: 260, fontWeight: 700, lineHeight: 1, color: AMBER_C, textShadow: `0 0 60px ${AMBER_C}80` }}>{lit}</div>
        <div style={{ fontSize: 44, marginTop: 10 }}>of 899 four-second windows</div>
        <div style={{ fontFamily: "IBM Plex Mono", fontSize: 26, color: MUTED, marginTop: 18, opacity: lin(f, a + 34, a + 40) }}>flagged 12:00–12:42 · the rest stay quiet</div>
      </div>
    </AbsoluteFill>
  );
};

// headline above the window; long lines get a smaller size so they stay on one row
const TopLine: React.FC<{ id: string; from: number; to: number }> = ({ id, from, to }) => {
  const line = LONG_LINES.find((l) => l.id === id)!;
  const chars = line.words.map((w) => w.w).join(" ").length;
  const size = Math.min(66, Math.floor(1700 / (chars * 0.5)));
  return (
    <Cut from={from} to={to}>
      <div style={{ position: "absolute", left: 0, width: W, top: 0, height: 140 }}><Headline id={id} lines={LONG_LINES} y={44 + (66 - size) * 0.6} size={size} slam={1.2} /></div>
    </Cut>
  );
};
const ORDER: [string, keyof typeof LS, keyof typeof LS][] = [
  ["d1_home", "home", "drop"], ["l6_drop", "drop", "private"], ["d2_private", "private", "process"], ["d3_process", "process", "see"],
  ["l7_see", "see", "pages"], ["d4_pages", "pages", "score"], ["l8_score", "score", "flag"], ["d5_flag", "flag", "clock"],
  ["l9_clock", "clock", "jump"], ["l10_jump", "jump", "burst"], ["d6_burst", "burst", "you"], ["l11_you", "you", "label"],
  ["d7_label", "label", "cases"], ["d8_cases", "cases", "end"],
];

const Picture: React.FC = () => {
  useFonts();
  const f = useCurrentFrame();
  const scr = LAYER !== "overlays", ov = LAYER !== "screens";
  return (
    <AbsoluteFill style={{ background: scr ? BG : "transparent", overflow: "hidden" }}>
      {scr && <>
      <Cut from={S.hours} to={S.moment}><Stage><WavePlane wide /><Headline id="l1_hours" y={260} size={120} /></Stage></Cut>
      <Cut from={S.moment} to={S.scroll}><Stage><MomentWall wide /><Headline id="l2_moment" y={260} size={110} /></Stage></Cut>
      <Cut from={S.scroll} to={S.turn}><Stage><WindowsScene wide /><Headline id="l3_old" y={300} size={120} /></Stage></Cut>
      <Glow />
      </>}
      <Swing><Product /></Swing>
      {ov && !inLaptop(f) && <>
      <Pipeline />
      <WindowGrid />
      {ORDER.map(([id, a, b]) => <TopLine key={id} id={id} from={LS[a]} to={LS[b]} />)}
      </>}
      {scr && LAPTOP.map(([a, b, off]) => (
        <Cut key={a} from={a} to={b}><Sequence from={a}><OffthreadVideo src={staticFile("epoch/desktop/laptop.mp4")} startFrom={off} muted style={{ width: W, height: "100%" }} /></Sequence></Cut>
      ))}
      {scr && <Cut from={LS.end} to={LONG_FRAMES}>
        <Sequence from={LS.end - S.end}><Stage scale={0.6} dy={-20}><MeetEnd /></Stage></Sequence>
      </Cut>}
      {ov && f >= LS.home && f < LS.end && (
        <div style={{ position: "absolute", left: 0, width: W, bottom: 10, textAlign: "center", fontFamily: "IBM Plex Mono", fontSize: 17, color: MUTED, opacity: 0.8 }}>
          real Epoch screens · synthetic 30-minute recording · uncalibrated research output, not a diagnosis
        </div>
      )}
    </AbsoluteFill>
  );
};

export const EpochDesktopLong: React.FC = () => (
  <AbsoluteFill style={{ background: LAYER === "overlays" ? "transparent" : BG }}>
    {LAYER === "all" && <Audio src={staticFile("epoch/mix_long.wav")} />}
    <Picture />
  </AbsoluteFill>
);
