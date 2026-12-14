# Voice script.json with ElevenLabs line by line, then trim and tighten by loudness (never by
# the TTS alignment, which is loose on eleven_v3 and clipped word onsets), join with set pauses,
# and time every word with Whisper on the finished take.
# Usage: python eleven_voice.py <narration_dir> [voice_id]      (REUSE=1 re-cuts cached raw takes, no credits)
# Reads ELEVENLABS_API_KEY from the environment or the Shorts dashboard .env; never prints it.
import json, os, re, subprocess, sys, urllib.error, urllib.request
import numpy as np, soundfile as sf

NAR = sys.argv[1]
VOICE = sys.argv[2] if len(sys.argv) > 2 else "yj30vwTGJxSHezdAGsv9"
MODEL = os.environ.get("ELEVEN_MODEL", "eleven_v3")
SR = 44100
SETTINGS = {"stability": float(os.environ.get("STAB", 0.5)), "similarity_boost": 0.8,
            "style": float(os.environ.get("STYLE", 0.35)), "use_speaker_boost": True,
            "speed": float(os.environ.get("SPEED", 1.08))}
SIL_DB = -42.0        # below this (20 ms RMS) counts as silence
PAD_IN, PAD_OUT = 0.10, 0.14
MAXSIL = float(os.environ.get("MAXSIL", 0.22))   # silences inside a line longer than this shrink to it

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
        return urllib.request.urlopen(req, timeout=180).read()
    except urllib.error.HTTPError as e:
        sys.exit(f"ElevenLabs {e.code}: {e.read()[:300].decode(errors='replace')}")

def voiced_mask(x, win=0.02):
    n = int(win * SR); frames = len(x) // n
    rms = np.sqrt(np.mean(x[:frames * n].reshape(frames, n) ** 2, axis=1) + 1e-12)
    return 20 * np.log10(rms) > SIL_DB, n

def tighten(x):
    m, n = voiced_mask(x)
    idx = np.flatnonzero(m)
    if not len(idx): return x
    a = max(0, idx[0] * n - int(PAD_IN * SR)); b = min(len(x), (idx[-1] + 1) * n + int(PAD_OUT * SR))
    x = x[a:b]
    m, n = voiced_mask(x)
    # shrink long silent runs inside the line, cutting only in the middle of the silence
    runs, start = [], None
    for f, v in enumerate(m):
        if not v and start is None: start = f
        if v and start is not None: runs.append((start, f)); start = None
    out, i, keep = [], 0, int(MAXSIL * SR)
    for s, e in runs:
        s0, e0 = s * n, e * n
        if s0 > 0 and e0 - s0 > keep:
            out.append(x[i:s0 + keep // 2]); i = e0 - keep // 2
    out.append(x[i:])
    y = np.concatenate(out)
    f = int(0.008 * SR); y[:f] *= np.linspace(0, 1, f); y[-f:] *= np.linspace(1, 0, f)
    return y

script = json.load(open(f"{NAR}/script.json"))
vd = f"{NAR}/voice"; raw = f"{vd}/raw"
os.makedirs(f"{vd}/final_narrator", exist_ok=True); os.makedirs(raw, exist_ok=True)
parts, order, seg_files, t = [], [], {}, 0.0
for l in script:
    rp = f"{raw}/{l['id']}.mp3"
    if not (os.environ.get("REUSE") and os.path.exists(rp)):
        open(rp, "wb").write(tts(l.get("say", l["text"])))
    y = tighten(decode(open(rp, "rb").read()))
    gap = l.get("pause", 0.0)
    line = np.concatenate([y, np.zeros(int(gap * SR), np.float32)])
    sf.write(f"{vd}/final_narrator/{l['id']}.wav", line, SR, subtype="PCM_16")
    seg_files[l["id"]] = (t, len(line) / SR)
    order.append(l["id"]); parts.append(line)
    print(f"{l['id']:12s} {t:6.2f}  {len(y) / SR:5.2f}s +{gap:.2f}")
    t += len(line) / SR
sf.write(f"{vd}/take.wav", np.concatenate(parts), SR, subtype="PCM_16")
subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", f"{vd}/take.wav", "-b:a", "192k", f"{vd}/take.mp3"], check=True)

# word timings from Whisper on the finished take (no prompt, so it reports what is really said)
import mlx_whisper
r = mlx_whisper.transcribe(f"{vd}/take.wav", path_or_hf_repo="mlx-community/whisper-large-v3-turbo",
                           word_timestamps=True, language="en")
heard = [w for s in r["segments"] for w in s["words"]]
norm = lambda s: re.sub(r"[^a-z]", "", s.lower())
script_words = [(l["id"], w) for l in script for w in l["text"].split()]
print("heard:", " ".join(w["word"].strip() for w in heard))
hs = [norm(h["word"]) for h in heard]
print("script words not heard:", [w for _, w in script_words if norm(w) not in hs] or "none")
words = [{"id": lid, "word": w, "start": round(h["start"], 3), "end": round(h["end"], 3)}
         for (lid, w), h in zip(script_words, heard)]
json.dump(words, open(f"{vd}/words.json", "w"), indent=0)
seg = {}
for lid in order:
    t0, dur = seg_files[lid]
    seg[lid] = {"dur": round(dur, 3), "file": f"voice/final_narrator/{lid}.wav",
                "words": [{"w": w["word"], "s": round(w["start"] - t0, 3), "e": round(w["end"] - t0, 3)} for w in words if w["id"] == lid]}
open(f"{NAR}/timing_narrator.js", "w").write("// ElevenLabs takes, Whisper word timing (eleven_voice.py)\nconst VO = " + json.dumps({"order": order, "seg": seg}) + ";\n")
print(f"total {t:.2f} s, {len(heard)} words heard / {len(script_words)} in script, voice {VOICE}, model {MODEL}")
