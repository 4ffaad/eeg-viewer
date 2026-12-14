# Voice script.json with ElevenLabs as ONE continuous take (so the read flows line to line),
# trim the ends and shrink over-long pauses by loudness only, then time every word with Whisper
# and cut per-line segments at the gaps between lines.
# Usage: python3 eleven_voice.py <narration_dir> [voice_id]      (REUSE=1 re-cuts the cached raw take, no credits)
# Reads ELEVENLABS_API_KEY from the environment or the Shorts dashboard .env; never prints it.
# The older line-by-line version is eleven_voice_lines.py.
import difflib, json, os, re, subprocess, sys, urllib.error, urllib.request
import numpy as np, soundfile as sf

NAR = sys.argv[1]
VOICE = sys.argv[2] if len(sys.argv) > 2 else "yj30vwTGJxSHezdAGsv9"
MODEL = os.environ.get("ELEVEN_MODEL", "eleven_v4")  # v4: PVC voices are not optimized for v3
SR = 44100
SETTINGS = {"stability": float(os.environ.get("STAB", 0.22)), "similarity_boost": float(os.environ.get("SIM", 0.75)),
            "style": float(os.environ.get("STYLE", 0.0)), "use_speaker_boost": True,
            "speed": float(os.environ.get("SPEED", 1.0))}
SIL_DB = -42.0        # below this (20 ms RMS) counts as silence
PAD_IN, PAD_OUT = 0.08, 0.25
MAXSIL = float(os.environ.get("MAXSIL", 9.0))   # natural pauses longer than this shrink to it

def key():
    if os.environ.get("ELEVENLABS_API_KEY"):
        return os.environ["ELEVENLABS_API_KEY"]
    for line in open(os.path.expanduser("~/Dev/claude-shorts/dashboard/.env")):
        if line.startswith("ELEVENLABS_API_KEY="):
            return line.split("=", 1)[1].strip().strip('"')
    sys.exit("no ELEVENLABS_API_KEY")

def decode(mp3_bytes):
    out = subprocess.run(["ffmpeg", "-v", "error", "-i", "pipe:0", "-f", "s16le", "-ac", "1", "-ar", str(SR), "pipe:1"],
                         input=mp3_bytes, capture_output=True, check=True).stdout
    return np.frombuffer(out, dtype="<i2").astype(np.float32) / 32768

def tts(text):
    body = {"text": text, "model_id": MODEL, "voice_settings": SETTINGS}
    req = urllib.request.Request(
        f"https://api.elevenlabs.io/v1/text-to-speech/{VOICE}?output_format=mp3_44100_128",
        data=json.dumps(body).encode(), headers={"Content-Type": "application/json", "xi-api-key": key()})
    try:
        return urllib.request.urlopen(req, timeout=300).read()
    except urllib.error.HTTPError as e:
        sys.exit(f"ElevenLabs {e.code}: {e.read()[:300].decode(errors='replace')}")

def voiced_mask(x, win=0.02):
    n = int(win * SR); frames = len(x) // n
    rms = np.sqrt(np.mean(x[:frames * n].reshape(frames, n) ** 2, axis=1) + 1e-12)
    return 20 * np.log10(rms) > SIL_DB, n

def tighten(x):
    m, n = voiced_mask(x)
    idx = np.flatnonzero(m)
    a = max(0, idx[0] * n - int(PAD_IN * SR)); b = min(len(x), (idx[-1] + 1) * n + int(PAD_OUT * SR))
    x = x[a:b]
    m, n = voiced_mask(x)
    runs, start = [], None
    for f, v in enumerate(m):
        if not v and start is None: start = f
        if v and start is not None: runs.append((start, f)); start = None
    out, i, keep = [], 0, int(MAXSIL * SR)
    for s, e in runs:   # cut only from the middle of a long silence, never into speech
        s0, e0 = s * n, e * n
        if s0 > 0 and e0 - s0 > keep:
            out.append(x[i:s0 + keep // 2]); i = e0 - keep // 2
    out.append(x[i:])
    y = np.concatenate(out)
    f = int(0.008 * SR); y[:f] *= np.linspace(0, 1, f); y[-f:] *= np.linspace(1, 0, f)
    return y

script = json.load(open(f"{NAR}/script.json"))
vd = f"{NAR}/voice"; os.makedirs(f"{vd}/final_narrator", exist_ok=True); os.makedirs(f"{vd}/raw", exist_ok=True)
rp = f"{vd}/raw/full_take.mp3"
if not (os.environ.get("REUSE") and os.path.exists(rp)):
    open(rp, "wb").write(tts(" ".join(l.get("say", l["text"]) for l in script)))
y = tighten(decode(open(rp, "rb").read()))
sf.write(f"{vd}/take.wav", y, SR, subtype="PCM_16")
subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", f"{vd}/take.wav", "-b:a", "192k", f"{vd}/take.mp3"], check=True)
total = len(y) / SR

# Whisper word timings; align script words to heard words (handles "Know where" heard as "Nowhere")
import mlx_whisper
r = mlx_whisper.transcribe(f"{vd}/take.wav", path_or_hf_repo="mlx-community/whisper-large-v3-turbo",
                           word_timestamps=True, language="en")
heard = [w for s in r["segments"] for w in s["words"]]
norm = lambda s: re.sub(r"[^a-z]", "", s.lower().replace("eepock", "epoch").replace("epoc", "epoch").replace("epochh", "epoch"))
sw = [(l["id"], w) for l in script for w in l["text"].split()]
a, b = [norm(w) for _, w in sw], [norm(h["word"]) for h in heard]
times = [None] * len(sw)
for op, i1, i2, j1, j2 in difflib.SequenceMatcher(None, a, b, autojunk=False).get_opcodes():
    if op == "equal":
        for k in range(i2 - i1): times[i1 + k] = (heard[j1 + k]["start"], heard[j1 + k]["end"])
    elif op == "replace":   # spread the heard span over the script words
        s0, e0 = heard[j1]["start"], heard[j2 - 1]["end"]; n = i2 - i1
        for k in range(n): times[i1 + k] = (s0 + (e0 - s0) * k / n, s0 + (e0 - s0) * (k + 1) / n)
missing = [sw[k][1] for k, t in enumerate(times) if t is None]
print("heard:", " ".join(h["word"].strip() for h in heard))
print("script words not matched:", missing or "none")
for k, t in enumerate(times):   # fill any gap from neighbours so captions never break
    if t is None:
        p = times[k - 1][1] if k else 0.0
        times[k] = (p, p + 0.2)
words = [{"id": lid, "word": w, "start": round(t[0], 3), "end": round(t[1], 3)} for (lid, w), t in zip(sw, times)]
json.dump(words, open(f"{vd}/words.json", "w"), indent=0)

# per-line segments, cut halfway through the gap between one line's last word and the next line's first
order = [l["id"] for l in script]
first = {lid: next(w["start"] for w in words if w["id"] == lid) for lid in order}
last = {lid: [w["end"] for w in words if w["id"] == lid][-1] for lid in order}
cuts = [0.0] + [(last[order[k]] + first[order[k + 1]]) / 2 for k in range(len(order) - 1)] + [total]
seg = {}
for k, lid in enumerate(order):
    t0, t1 = cuts[k], cuts[k + 1]
    sf.write(f"{vd}/final_narrator/{lid}.wav", y[int(t0 * SR):int(t1 * SR)], SR, subtype="PCM_16")
    seg[lid] = {"start": round(t0, 3), "dur": round(t1 - t0, 3), "file": f"voice/final_narrator/{lid}.wav",
                "words": [{"w": w["word"], "s": round(w["start"] - t0, 3), "e": round(w["end"] - t0, 3)} for w in words if w["id"] == lid]}
    print(f"{lid:12s} {t0:6.2f}  {t1 - t0:5.2f}s")
open(f"{NAR}/timing_narrator.js", "w").write("// ElevenLabs single take, Whisper word timing (eleven_voice.py)\nconst VO = " + json.dumps({"order": order, "seg": seg}) + ";\n")
print(f"total {total:.2f} s, {len(heard)} words heard / {len(sw)} in script, voice {VOICE}, model {MODEL}")
