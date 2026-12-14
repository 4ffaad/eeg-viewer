"""Try synthetic EEG backgrounds against the real H5 model via the app's own preprocessing. Synthetic only."""
import sys, numpy as np, pyedflib
from datetime import datetime
from scipy.signal import butter, sosfiltfilt
from backend.app.eeg.model_input import MODEL_CHANNELS, preprocess_eeg
from backend.app.ml.model_loader import get_inference_service
FS = 256
svc = get_inference_service()
def colored(n, rng, beta):
    f = np.fft.rfftfreq(n, 1 / FS); s = rng.standard_normal(len(f)) + 1j * rng.standard_normal(len(f))
    s[1:] /= f[1:] ** (beta / 2); s[0] = 0; x = np.fft.irfft(s, n); return x / x.std()
def make(path, minutes, bg, beta, lp, alpha, burst_amp, seed=2026, band_match=None):
    n = FS * 60 * minutes; t = np.arange(n) / FS; rng = np.random.default_rng(seed)
    b0, b1 = n / FS * 0.4, n / FS * 0.4 + 42
    env = np.clip(np.minimum(t - b0, b1 - t) / 4, 0, 1)
    sos = butter(4, lp, btype="low", fs=FS, output="sos"); band = butter(4, [0.5, lp], btype="band", fs=FS, output="sos")
    rows = []
    for i, _ in enumerate(MODEL_CHANNELS):
        post = i % 4 in (2, 3)
        a = alpha * (1.6 if post else 0.6) * np.sin(2 * np.pi * (9.5 + 0.3 * rng.random()) * t + rng.random() * 6) * (0.6 + 0.4 * np.sin(2 * np.pi * t / (40 + 7 * i)))
        sw = np.sin(2 * np.pi * 3.1 * t + i * 0.15)
        burst = env * burst_amp * (0.8 + 0.4 * rng.random()) * (np.sign(sw) * np.abs(sw) ** 0.4 + 0.8 * np.exp(-((t * 3.1) % 1 - 0.1) ** 2 / 0.002))
        if band_match:   # level fixed inside 0.5-30 Hz to what a 5-minute take has, whatever the length
            x = sosfiltfilt(band, colored(n, rng, beta)); x = x / x.std() * bg * band_match
        else:
            x = sosfiltfilt(sos, bg * colored(n, rng, beta))
        rows.append(x + a + burst)
    hdr = [{"label": c, "dimension": "uV", "sample_frequency": FS, "physical_min": -1000, "physical_max": 1000, "digital_min": -32768, "digital_max": 32767, "prefilter": "", "transducer": ""} for c in MODEL_CHANNELS]
    w = pyedflib.EdfWriter(path, len(MODEL_CHANNELS), file_type=pyedflib.FILETYPE_EDFPLUS)
    try:
        w.setHeader({"technician": "SYNTHETIC_TEST_DATA", "recording_additional": "SYNTHETIC_TEST_DATA", "patientname": "SYNTHETIC_TEST_DATA", "patient_additional": "", "patientcode": "SYNTHETIC_TEST_DATA", "equipment": "SYNTHETIC_TEST_DATA", "admincode": "", "sex": "", "startdate": datetime(2000, 1, 1), "birthdate": ""})
        w.setSignalHeaders(hdr); w.writeSamples(np.asarray(rows))
    finally:
        w.close()
    return b0, b1
def score(path, b0, b1):
    windows, starts, _ = preprocess_eeg(path)
    preds = svc.predict(windows, starts, "SYNTH")
    s = np.array([p.probability for p in preds]); st = np.array([p.start_seconds for p in preds])
    inb = (st + 4 > b0) & (st < b1)
    flags = np.array([p.seizure_detected for p in preds]); return flags.sum(), len(s), s[~inb].mean(), s[inb].mean() if inb.any() else -1, flags[inb].sum()
import os
mode = os.environ.get("FINAL")
if mode:
    p = "/tmp/epoch-film-case2/synthetic-30min.edf"; os.makedirs("/tmp/epoch-film-case2", exist_ok=True)
    r = np.random.default_rng(1); ref = colored(FS * 300, r, 2); ratio = sosfiltfilt(butter(4, [0.5, 30], btype="band", fs=FS, output="sos"), ref).std()
    print("band ratio", round(float(ratio), 4))
    for amp in [float(a) for a in os.environ.get("AMPS", "220").split(",")]:
        b0, b1 = make(p, 30, bg=12, beta=2, lp=30, alpha=8, burst_amp=amp, band_match=ratio)
        fl, n, mo, mi, fi = score(p, b0, b1)
        print(f"final amp {amp:.0f} flagged {fl}/{n} burst_flagged {fi} burst {b0:.0f}-{b1:.0f}s mean_out {mo:.2f}", flush=True)
    raise SystemExit
for name, kw in [
    ("orig_pink", dict(bg=18, beta=1, lp=100, alpha=10, burst_amp=70)),
    ("brown20_lp30", dict(bg=20, beta=2, lp=30, alpha=12, burst_amp=90)),
    ("brown30_lp25", dict(bg=30, beta=2, lp=25, alpha=15, burst_amp=110)),
    ("brown12_lp30", dict(bg=12, beta=2, lp=30, alpha=8, burst_amp=90)),
    ("f15_25_lp35", dict(bg=25, beta=1.5, lp=35, alpha=12, burst_amp=100)),
]:
    p = f"/tmp/var_{name}.edf"; b0, b1 = make(p, 5, **kw)
    fl, n, mo, mi, fi = score(p, b0, b1)
    print(f"{name:14s} flagged {fl:4d}/{n}  mean_out {mo:.2f}  mean_burst {mi:.2f}  burst_flagged {fi}", flush=True)
