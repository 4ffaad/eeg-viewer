# Epoch reel soundtrack v2 (stereo): synthesized 120 bpm launch bed - building tension with a
# pulse and riser, a hard stop on "Not anymore", snare roll + crash into the drop on "Meet Epoch",
# lead stabs on every chord, calm on "Then you decide", end chord - plus earshot SFX on every cut,
# camera move and slam, and the locked voice ducked over it.
# Usage: python3 epoch_mix.py   -> studio/public/epoch/mix.wav (+ stems in episodes/01-meet-epoch/audio)
import os, subprocess
import numpy as np, soundfile as sf
from scipy.signal import lfilter

SR = 44100; DUR = 25.0; N = int(SR * DUR); FPS = 30
HOME = os.path.expanduser("~/Dev/claude-shorts")
EP = f"{HOME}/epoch-fyp/episodes/01-meet-epoch"
AUD = f"{EP}/audio"; SFXD = f"{AUD}/sfx"; os.makedirs(SFXD, exist_ok=True)
VO_OFF = 0.4
fr = lambda f: f / FPS
S = dict(moment=63, scroll=128, scroll2=159, turn=214, meet=250, drop=291, see=332, score=378, clock=436, jump=504, you=566, end=619)
T_TURN, T_DROP, T_YOU, T_END = fr(S["turn"]), fr(S["meet"]), fr(S["you"]), fr(S["end"])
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
# ---- Part A: tension builds to the turn ----
nA = int(T_TURN * SR)
drone = 0.55 * np.sin(2 * np.pi * 55 * t[:nA]) + 0.3 * lp_sweep(saw(110, nA, 0.004), np.linspace(200, 1400, nA))
drone *= np.minimum(1, t[:nA] / 0.6) * (0.6 + 0.4 * t[:nA] / T_TURN)
place(M, 0.33 * drone, 0)
k = 0
while (tm := T_DROP - k * BEAT / 4) >= 0:   # 16th clock ticks, ping-pong
    if tm < T_TURN - 0.02 and (k % 2 == 0 or tm > fr(S["scroll"])): place(M, tick(), tm, 0.55 if k % 4 == 0 else 0.28, pan=0.5 if k % 2 else -0.5)
    k += 1
for k in range(1, 60):
    tm = T_DROP - k * BEAT
    if 0.0 <= tm < T_TURN - 0.05:
        place(M, kick(0.55 + 0.45 * tm / T_TURN, 0.8), tm)
        if tm > fr(S["scroll"]) and k % 2 == 0: place(M, clap(), tm, 0.5)
    # pulsing bass stab on each beat with the chord root of A
    if 0.0 <= tm < T_TURN - 0.05:
        n = int(0.28 * SR); place(M, lp(saw(midi(33), n, 0.01), 600) * env(n, 0.004, 0.12), tm + BEAT / 2, 0.35)
nR = int((T_TURN - 4.0) * SR)
riser = lp_sweep(rng.standard_normal(nR), np.geomspace(300, 12000, nR)) * np.linspace(0, 1, nR) ** 2
place(M, np.stack([riser, np.roll(riser, 300)], 1), 4.0, 0.4)
# ---- turn: silence, then snare roll into the drop ----
roll_t = T_DROP - 0.9
for k in range(14):   # accelerating roll: hits bunch up toward the drop
    tm = roll_t + 0.88 * (1 - (1 - k / 14) ** 1.7)
    place(M, snare(0.25 + 0.6 * k / 14), tm, pan=0.2 * (-1) ** k)
# ---- Part B: drop ----
tm = T_DROP; b = 0
while tm < T_YOU - 0.01:
    root, notes = chord_at(tm)
    place(M, kick(1.0), tm)
    if b % 2 == 1: place(M, clap(), tm, 0.85); place(M, snare(0.5), tm)
    place(M, hat(0.035), tm + BEAT / 2, 0.85, pan=0.35)
    place(M, hat(0.015), tm + BEAT / 4, 0.4, pan=-0.45); place(M, hat(0.015), tm + 3 * BEAT / 4, 0.4, pan=-0.45)
    for h in (0, 1):
        n = int(BEAT / 2 * SR); place(M, lp(saw(midi(root - 12), n, 0.004), 700) * env(n, 0.004, 0.18), tm + h * BEAT / 2, 0.34 if h else 0.2)
    for s in range(4):
        n = int(0.22 * SR); m = notes[(b * 4 + s) % 4] + 12
        place(M, lp(saw(midi(m), n, 0.004), 3500) * env(n, 0.002, 0.07), tm + s * BEAT / 4, 0.09, pan=0.6 if s % 2 else -0.6)
    if b % 4 == 0:   # lead stab on every chord change + crash every 2 bars
        n = int(0.6 * SR); x = sum(saw(midi(m + 12), n, 0.008) for m in notes) / 4
        place(M, lp(x, 2600) * env(n, 0.004, 0.22), tm, 0.22, pan=0.0)
        if b % 8 == 0: place(M, crash(), tm, 0.8)
    tm += BEAT; b += 1
def pad(t0, t1, g):
    n = int((t1 - t0) * SR); L = np.zeros(n); R = np.zeros(n); step = int(4 * BEAT * SR)
    for i in range(0, n, step):
        _, notes = chord_at(t0 + i / SR); seg = min(step, n - i)
        L[i:i + seg] += lp(sum(saw(midi(m), seg, 0.007) for m in notes) / 4, 1500)
        R[i:i + seg] += lp(sum(saw(midi(m), seg, 0.009) for m in notes) / 4, 1500)
    tt = np.arange(n) / SR; e = np.minimum(1, tt / 0.3) * np.minimum(1, (tt[-1] - tt) / 0.4)
    place(M, g * np.stack([L, R], 1) * e[:, None], t0)
pad(T_DROP, T_YOU, 0.10); pad(T_YOU, T_END + 0.1, 0.17)
tm = T_YOU; s = 0
while tm < T_END:
    _, notes = chord_at(tm); n = int(0.5 * SR)
    place(M, lp(saw(midi(notes[s % 4] + 12), n, 0.003), 2200) * env(n, 0.003, 0.25), tm, 0.07, pan=0.5 * (-1) ** s)
    tm += BEAT / 2; s += 1
# ---- end: kick + crash + Am(add9) ring ----
n = int((DUR - T_END) * SR); tt = np.arange(n) / SR
L = lp(sum(saw(midi(m), n, 0.005) for m in [45, 57, 64, 71, 72]) / 5, 1800); R = lp(sum(saw(midi(m), n, 0.007) for m in [45, 57, 64, 71, 72]) / 5, 1800)
e = np.minimum(1, tt / 0.01) * np.exp(-tt / 4.5)
place(M, 0.32 * np.stack([L, R], 1) * e[:, None], T_END)
place(M, kick(1.1), T_END); place(M, crash(3.0), T_END, 0.7)

# ---- voice + ducking ----
vo, vsr = sf.read(f"{EP}/narration/voice/take.wav"); assert vsr == SR
voice = np.zeros(N); voice[int(VO_OFF * SR):int(VO_OFF * SR) + len(vo)] = vo[:N - int(VO_OFF * SR)]
venv = lp(np.abs(voice), 8.0); duck = 1 - 0.42 * np.clip(venv / (venv.max() * 0.25), 0, 1)
M_dry = M.copy()
M *= duck[:, None]

# ---- SFX ----
CUES = [  # (sound, seconds, weight, pan)
    ("pro_impact/deep", 0.0, 0.7, 0), ("whoosh_big/thump", 0.05, 0.35, 0),
    ("pro_whoosh_big/swell", fr(S["moment"]) - 0.2, 0.35, -0.3), ("cut_hit/sub", fr(S["moment"]), 0.45, 0),
    ("pro_notify/ding_2045", fr(S["moment"] + 20), 0.6, 0.2), ("cut_hit/kick", fr(S["moment"] + 20), 0.5, 0),
    ("whoosh_big/reverse", fr(S["scroll"]) - 1.0, 0.45, 0), ("cut_hit/punch", fr(S["scroll"]), 0.6, 0),
    ("pro_typing_run/tick", fr(S["scroll"]) + 0.3, 0.3, -0.4), ("pro_typing_run/blip", fr(S["scroll2"]), 0.3, 0.4),
    ("whoosh_fast/whip", fr(S["scroll2"]) - 0.1, 0.5, 0.5),
    ("cut_hit/sub", T_TURN, 1.0, 0), ("impact/punch", T_TURN, 0.7, 0), ("glitch/hit", T_TURN, 0.4, 0),
    ("reverse_swell/cymbal", T_DROP - 0.895, 0.6, 0),
    ("pro_impact/deep", T_DROP, 1.0, 0), ("sub_drop/808", T_DROP, 0.6, 0), ("pro_logo_sting/zap_bloom", T_DROP + 0.25, 0.5, 0),
    ("whoosh_big/thump_airy", fr(S["drop"]) - 0.2, 0.55, 0.4), ("cut_hit/punch", fr(S["drop"] + 11), 0.8, 0),
    ("pro_pop_in/round", fr(S["drop"] + 19), 0.55, -0.6), ("pro_pop_in/round", fr(S["drop"] + 24), 0.5, 0.6), ("pro_pop_in/round", fr(S["drop"] + 29), 0.5, 0.4),
    ("toggle/latch", fr(S["drop"] + 24), 0.6, 0), ("pro_impact/short", fr(S["drop"] + 24), 0.35, 0),
    ("whoosh_fast/crisp", fr(S["see"]) - 0.15, 0.5, -0.4),
    *[("pro_hover_tick/glass", fr(S["see"] + 2 + i * 3), 0.25, (-1) ** i * 0.5) for i in range(9)],
    ("whoosh_fast/crisp", fr(S["score"]) - 0.15, 0.5, 0.4), ("pro_riser/nblips_hi", fr(S["score"] + 2), 0.4, 0),
    ("pro_notify/ding_2167", fr(S["score"] + 32), 0.65, 0), ("cut_hit/kick", fr(S["score"] + 32), 0.6, 0),
    ("pro_whoosh_big/tonal", fr(S["clock"]) - 0.2, 0.5, -0.3), ("shutter/quick", fr(S["clock"] + 4), 0.5, 0.3),
    ("whoosh_fast/heavy", fr(S["jump"]) - 0.1, 0.45, 0), ("pro_click/mouse", fr(S["jump"] + 12), 0.9, 0),
    ("pro_zip/up", fr(S["jump"] + 12), 0.55, 0), ("cut_hit/punch", fr(S["jump"] + 12), 0.55, 0),
    ("pro_shimmer/m2", fr(S["you"]), 0.35, 0), ("pro_tap/soft", fr(S["you"] + 40), 0.6, 0), ("pro_notify/ding_1930", fr(S["you"] + 41), 0.35, 0),
    ("pro_logo_sting/swell_sting", T_END - 0.05, 0.75, 0), ("pro_impact/air", T_END, 0.5, 0),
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

M = M / (np.abs(M).max() + 1e-9) * 0.5; X *= 0.45
mix = np.stack([voice, voice], 1) * 0.95 + M + X
mix = np.tanh(mix * 1.15) / np.tanh(1.15)
mix = mix / np.abs(mix).max() * 0.89
fade = int(1.5 * SR); mix[-fade:] *= np.linspace(1, 0, fade)[:, None]
for nm, x in [("music", M), ("sfx", X), ("mix", mix)]:
    sf.write(f"{AUD}/{nm}.wav", x, SR, subtype="PCM_16")
sf.write(f"{HOME}/studio/public/epoch/mix.wav", mix, SR, subtype="PCM_16")
# no-voice version: music + SFX only (music not ducked)
nv = M_dry / (np.abs(M_dry).max() + 1e-9) * 0.62 + X
nv = np.tanh(nv * 1.15) / np.tanh(1.15); nv = nv / np.abs(nv).max() * 0.89
nv[-fade:] *= np.linspace(1, 0, fade)[:, None]
sf.write(f"{AUD}/mix_novo.wav", nv, SR, subtype="PCM_16")
sf.write(f"{HOME}/studio/public/epoch/mix_novo.wav", nv, SR, subtype="PCM_16")
print("ok", DUR, "s")
