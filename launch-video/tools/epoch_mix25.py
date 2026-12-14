# Epoch reel soundtrack v2 (stereo): synthesized 120 bpm launch bed - building tension with a
# pulse and riser, a hard stop on "Not anymore", snare roll + crash into the drop on "Meet Epoch",
# lead stabs on every chord, calm on "Then you decide", end chord - plus earshot SFX on every cut,
# camera move and slam, and the locked voice ducked over it.
# Usage: python3 epoch_mix25.py (launch film v4 on the 25 s take, music-only holds)   -> studio/public/epoch/mix.wav (+ stems in episodes/01-meet-epoch/audio)
import os, subprocess
import numpy as np, soundfile as sf
from scipy.signal import lfilter

SR = 44100; DUR = 1071 / 30; N = int(SR * DUR); FPS = 30
HOME = os.path.expanduser("~/Dev/claude-shorts")
EP = f"{HOME}/epoch-fyp/episodes/01-meet-epoch"
AUD = f"{EP}/audio"; SFXD = f"{AUD}/sfx"; os.makedirs(SFXD, exist_ok=True)
VO_OFF = 0.4
fr = lambda f: f / FPS
import json
_ws = json.load(open(f"{EP}/narration/voice/take_25s_remap/words.json"))
LS = {}; WS = {}
for w in _ws:
    LS.setdefault(w["id"], w["start"] + VO_OFF); WS.setdefault(w["id"], []).append(w["start"] + VO_OFF)
cut = lambda i: LS[i] - 0.2
W = lambda i, k: WS[i][k]
T_TURN, T_DROP, T_YOU, T_END = cut("l4_turn"), W("l5_name", 0) - 0.12, cut("l14_you"), cut("l15_end")
BEAT = 0.5
rng = np.random.default_rng(7)
t = np.arange(N) / SR

def lp(x, cut):
    a = np.exp(-2 * np.pi * cut / SR); return lfilter([1 - a], [1, -a], x)
def hp(x, cut): return x - lp(x, cut)
def lp_sweep(x, cuts):   # time-varying one-pole, done in blocks
    y = np.zeros_like(x); z = np.zeros(1); B = 512
    for i in range(0, len(x), B):
        a = np.exp(-2 * np.pi * cuts[min(i, len(cuts) - 1)] / SR)
        y[i:i + B], z = lfilter([1 - a], [1, -a], x[i:i + B], zi=z)
    return y
def place(buf, x, at, g=1.0, pan=0.0):
    """buf is (N,2); x mono or (n,2); pan -1..1"""
    i = int(at * SR)
    if x.ndim == 1: x = np.stack([x * np.sqrt((1 - pan) / 2) * 1.414, x * np.sqrt((1 + pan) / 2) * 1.414], 1)
    if i >= len(buf) or i + len(x) <= 0: return
    j0 = max(0, -i); x = x[j0:]; i = max(0, i)
    n = min(len(x), len(buf) - i); buf[i:i + n] += g * x[:n]
def env(n, a=0.005, d=0.2):
    tt = np.arange(n) / SR; return np.minimum(1, tt / a) * np.exp(-tt / d)
def saw(freq, n, det=0.0):
    tt = np.arange(n) / SR; out = 0; ds = [-det, 0, det] if det else [0]
    for dd in ds: out = out + 2 * ((tt * freq * (1 + dd) + rng.random()) % 1) - 1
    return out / len(ds)
midi = lambda m: 440 * 2 ** ((m - 69) / 12)

def kick(g=1.0, punch=1.0):
    n = int(0.45 * SR); tt = np.arange(n) / SR
    f = 46 + 140 * punch * np.exp(-tt / 0.03); ph = 2 * np.pi * np.cumsum(f) / SR
    click = hp(rng.standard_normal(n), 3000) * np.exp(-tt / 0.004) * 0.3
    return g * (np.tanh(1.6 * np.sin(ph) * np.exp(-tt / 0.18)) + click) * np.minimum(1, tt / 0.002)
def snare(g=1.0):
    n = int(0.3 * SR); tt = np.arange(n) / SR
    body = np.sin(2 * np.pi * 190 * tt) * np.exp(-tt / 0.04)
    nz = hp(rng.standard_normal(n), 1500) * np.exp(-tt / 0.09)
    return g * 0.6 * (0.5 * body + nz)
def clap():
    n = int(0.3 * SR); x = hp(rng.standard_normal(n), 900); e = np.zeros(n)
    for k, o in enumerate([0, 0.011, 0.022]): e[int(o * SR):] += np.exp(-np.arange(n - int(o * SR)) / SR / (0.012 if k < 2 else 0.1))
    return 0.55 * x * e
def hat(d=0.04):
    n = int(0.15 * SR); return 0.35 * hp(rng.standard_normal(n), 7000) * env(n, 0.001, d)
def crash(len_s=2.2):
    n = int(len_s * SR); x = hp(rng.standard_normal((n, 2)).T, 4000).T if False else np.stack([hp(rng.standard_normal(n), 4500), hp(rng.standard_normal(n), 4500)], 1)
    return 0.45 * x * env(n, 0.002, 0.7)[:, None]
def tick():
    n = int(0.05 * SR); tt = np.arange(n) / SR
    return 0.3 * np.sin(2 * np.pi * 2400 * tt) * np.exp(-tt / 0.008)

PROG = [(57, [57, 60, 64, 71]), (53, [57, 60, 65, 69]), (48, [55, 60, 64, 67]), (55, [55, 59, 62, 67])]
def chord_at(time): return PROG[int(np.floor((time - T_DROP) / (4 * BEAT) + 1e-6)) % 4]


M = np.zeros((N, 2))
# ---- tension: soft drone, clock ticks, heartbeat kick (problem) ----
nA = int(T_TURN * SR)
drone = 0.5 * np.sin(2 * np.pi * 55 * t[:nA]) + 0.3 * lp_sweep(saw(110, nA, 0.004), np.linspace(200, 1200, nA))
drone *= np.minimum(1, t[:nA] / 1.0) * (0.55 + 0.45 * t[:nA] / T_TURN)
place(M, 0.3 * drone, 0)
k = 0
while (tm := T_DROP - k * BEAT / 2) >= 0:
    if tm < T_TURN - 0.02: place(M, tick(), tm, 0.5 if k % 2 == 0 else 0.25, pan=0.45 if k % 2 else -0.45)
    k += 1
for k in range(1, 40):
    tm = T_DROP - k * BEAT
    if 1.0 <= tm < T_TURN - 0.05: place(M, kick(0.4 + 0.35 * tm / T_TURN, 0.7), tm)
nR = int((T_TURN - cut("l3_old")) * SR)
riser = lp_sweep(rng.standard_normal(nR), np.geomspace(300, 9000, nR)) * np.linspace(0, 1, nR) ** 2
place(M, np.stack([riser, np.roll(riser, 300)], 1), cut("l3_old"), 0.3)
# ---- drop on "Meet Epoch": steady, airy launch beat through the feature tour ----
place(M, crash(3.0), T_DROP, 0.6)
tm = T_DROP; b = 0
while tm < T_YOU - 0.01:
    root, notes = chord_at(tm)
    intro = tm < cut("l7_drop")        # tagline: no kick yet, just pulse
    if not intro: place(M, kick(0.8), tm)
    if b % 2 == 1 and not intro: place(M, clap(), tm, 0.55)
    place(M, hat(0.03), tm + BEAT / 2, 0.6, pan=0.35); place(M, hat(0.012), tm + BEAT / 4, 0.25, pan=-0.45)
    for h in (0, 1):
        n = int(BEAT / 2 * SR); place(M, lp(saw(midi(root - 12), n, 0.004), 650) * env(n, 0.004, 0.18), tm + h * BEAT / 2, 0.3 if h else 0.18)
    for s_ in range(4):
        n = int(0.24 * SR); m = notes[(b * 4 + s_) % 4] + 12
        place(M, lp(saw(midi(m), n, 0.004), 3200) * env(n, 0.002, 0.08), tm + s_ * BEAT / 4, 0.075, pan=0.6 if s_ % 2 else -0.6)
    if b % 4 == 0 and not intro:
        n = int(0.7 * SR); x = sum(saw(midi(m + 12), n, 0.008) for m in notes) / 4
        place(M, lp(x, 2400) * env(n, 0.006, 0.3), tm, 0.12)
    tm += BEAT; b += 1
def pad(t0, t1, g):
    n = int((t1 - t0) * SR); L = np.zeros(n); R = np.zeros(n); step = int(4 * BEAT * SR)
    for i in range(0, n, step):
        _, notes = chord_at(t0 + i / SR); seg = min(step, n - i)
        L[i:i + seg] += lp(sum(saw(midi(m), seg, 0.007) for m in notes) / 4, 1500)
        R[i:i + seg] += lp(sum(saw(midi(m), seg, 0.009) for m in notes) / 4, 1500)
    tt = np.arange(n) / SR; e = np.minimum(1, tt / 0.3) * np.minimum(1, (tt[-1] - tt) / 0.4)
    place(M, g * np.stack([L, R], 1) * e[:, None], t0)
pad(T_DROP, T_YOU, 0.11); pad(T_YOU, T_END + 0.1, 0.17)
tm = T_YOU; s_ = 0
while tm < T_END:
    _, notes = chord_at(tm); n = int(0.5 * SR)
    place(M, lp(saw(midi(notes[s_ % 4] + 12), n, 0.003), 2200) * env(n, 0.003, 0.25), tm, 0.07, pan=0.5 * (-1) ** s_)
    tm += BEAT / 2; s_ += 1
n = int((DUR - T_END) * SR); tt = np.arange(n) / SR
Lc = lp(sum(saw(midi(m), n, 0.005) for m in [45, 57, 64, 71, 72]) / 5, 1800); Rc = lp(sum(saw(midi(m), n, 0.007) for m in [45, 57, 64, 71, 72]) / 5, 1800)
e = np.minimum(1, tt / 0.05) * np.exp(-tt / 4.0)
place(M, 0.3 * np.stack([Lc, Rc], 1) * e[:, None], T_END)

vo, vsr = sf.read(f"{EP}/narration/voice/take_25s_remap/take.wav"); assert vsr == SR
voice = np.zeros(N); voice[int(VO_OFF * SR):int(VO_OFF * SR) + len(vo)] = vo[:N - int(VO_OFF * SR)]
venv = lp(np.abs(voice), 8.0); duck = 1 - 0.45 * np.clip(venv / (venv.max() * 0.25), 0, 1)
M *= duck[:, None]

F = lambda fr_: fr_ / FPS
CUES = [
    ("whoosh_big/swell", 0.0, 0.25, 0),
    ("pro_whoosh_big/swell", cut("l2_moment") - 0.2, 0.3, -0.3), ("pro_notify/ding_2045", W("l2_moment", 1), 0.5, 0.2),
    ("whoosh_fast/whip", cut("l3_old"), 0.4, 0.4), ("pro_typing_run/tick", cut("l3_old") + 0.4, 0.25, -0.3),
    ("cut_hit/sub", T_TURN + 0.15, 0.7, 0),
    ("reverse_swell/cymbal", T_DROP - 0.895, 0.5, 0), ("pro_impact/deep", T_DROP, 0.8, 0), ("pro_logo_sting/zap_bloom", T_DROP + 0.3, 0.4, 0),
    *[("pro_pop_in/round", W("l6_tag", k), 0.4, (k - 1) * 0.5) for k in range(3)],
    ("pro_whoosh_big/tonal", cut("l7_drop") - 0.35, 0.45, 0),
    ("pro_click/mouse", W("l7_drop", 3), 0.7, 0), ("cut_hit/punch", W("l7_drop", 3) + 0.05, 0.35, 0),
    *[("pro_notify/ding_1930", W("l7_drop", k) + 0.3, 0.3, 0.3) for k in (4, 5, 6)],
    ("whoosh_fast/crisp", cut("l8_see") - 0.1, 0.35, -0.3),
    *[("pro_hover_tick/glass", cut("l8_see") + 0.15 + i * 0.05, 0.18, (-1) ** i * 0.5) for i in range(12)],
    ("pro_tap/soft", W("l8_see", 3), 0.45, 0),
    ("whoosh_fast/crisp", cut("l9_score") - 0.1, 0.35, 0.3), ("pro_riser/nblips_hi", W("l9_score", 1), 0.3, 0),
    ("pro_notify/ding_2167", W("l10_flag", 5), 0.55, 0), ("cut_hit/kick", W("l10_flag", 5), 0.35, 0),
    ("pro_whoosh_big/tonal", cut("l11_clock") - 0.2, 0.35, -0.3), ("shutter/quick", cut("l11_clock") + 0.25, 0.4, 0.3), ("pro_tap/glass", W("l11_clock", 5), 0.4, 0),
    ("pro_click/mouse", W("l12_jump", 0) + 8 / 30, 0.8, 0), ("pro_zip/up", W("l12_jump", 0) + 8 / 30, 0.45, 0),
    ("whoosh_fast/tight", cut("l13_private") - 0.1, 0.35, 0), ("toggle/latch", W("l13_private", 0) + 0.3, 0.6, 0),
    *[("pro_pop_in/round", W("l13_private", k), 0.35, (k - 3) * 0.4) for k in (2, 3, 4)],
    ("pro_shimmer/m2", cut("l14_you"), 0.3, 0), ("pro_click/mouse", W("l14_you", 2) + 2 / 30, 0.7, 0), ("pro_notify/ding_1930", W("l14_you", 2) + 0.1, 0.35, 0),
    ("pro_whoosh_big/swell", T_END, 0.3, 0), ("pro_logo_sting/swell_sting", T_END + 0.5, 0.65, 0),
]
X = np.zeros((N, 2))
for name, at, w, pan in CUES:
    p = f"{SFXD}/{name.replace('/', '__')}.wav"
    if not os.path.exists(p):
        subprocess.run(["earshot", "sfx", "render", name, "-o", p], check=True, capture_output=True)
    x, xsr = sf.read(p)
    if x.ndim > 1: x = x.mean(1)
    if xsr != SR: x = np.interp(np.arange(0, len(x), xsr / SR), np.arange(len(x)), x)
    place(X, x, at, w, pan)

M = M / (np.abs(M).max() + 1e-9) * 0.48; X *= 0.42
mix = np.stack([voice, voice], 1) * 0.95 + M + X
mix = np.tanh(mix * 1.1) / np.tanh(1.1)
mix = mix / np.abs(mix).max() * 0.89
fade = int(1.5 * SR); mix[-fade:] *= np.linspace(1, 0, fade)[:, None]
for nm, x in [("music25", M), ("sfx25", X), ("mix25", mix)]:
    sf.write(f"{AUD}/{nm}.wav", x, SR, subtype="PCM_16")
sf.write(f"{HOME}/studio/public/epoch/mix25.wav", mix, SR, subtype="PCM_16")
print("ok", DUR, "s; drop at", round(T_DROP, 2))
