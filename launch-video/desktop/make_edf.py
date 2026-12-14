"""Synthetic 30-minute, 18-channel EDF for the Epoch demo film. No person data: noise + rhythms + one burst."""
from datetime import datetime
import numpy as np, pyedflib, sys
from backend.app.eeg.model_input import MODEL_CHANNELS
FS, MIN = 256, 30
n = FS * 60 * MIN; t = np.arange(n) / FS
rng = np.random.default_rng(2026)
def pink(n):
    f = np.fft.rfftfreq(n, 1 / FS); s = rng.standard_normal(len(f)) + 1j * rng.standard_normal(len(f))
    s[1:] /= np.sqrt(f[1:]); s[0] = 0; x = np.fft.irfft(s, n); return x / x.std()
b0, b1 = 12 * 60 + 2, 12 * 60 + 44            # burst 12:02-12:44
env = np.clip(np.minimum(t - b0, b1 - t) / 4, 0, 1)
rows = []
for i, _ in enumerate(MODEL_CHANNELS):
    post = i % 4 in (2, 3)
    alpha = (14 if post else 6) * np.sin(2 * np.pi * (9.5 + 0.3 * rng.random()) * t + rng.random() * 6) * (0.6 + 0.4 * np.sin(2 * np.pi * t / (40 + 7 * i)))
    sw = np.sin(2 * np.pi * 3.1 * t + i * 0.15)
    burst = env * (70 + 25 * rng.random()) * (np.sign(sw) * np.abs(sw) ** 0.4 + 0.8 * np.exp(-((t * 3.1) % 1 - 0.1) ** 2 / 0.002))
    rows.append(18 * pink(n) + alpha + burst)
samples = np.asarray(rows)
hdr = [{"label": c, "dimension": "uV", "sample_frequency": FS, "physical_min": -1000, "physical_max": 1000,
        "digital_min": -32768, "digital_max": 32767, "prefilter": "", "transducer": ""} for c in MODEL_CHANNELS]
w = pyedflib.EdfWriter(sys.argv[1], len(MODEL_CHANNELS), file_type=pyedflib.FILETYPE_EDFPLUS)
try:
    w.setHeader({"technician": "SYNTHETIC_TEST_DATA", "recording_additional": "SYNTHETIC_TEST_DATA", "patientname": "SYNTHETIC_TEST_DATA",
                 "patient_additional": "", "patientcode": "SYNTHETIC_TEST_DATA", "equipment": "SYNTHETIC_TEST_DATA", "admincode": "",
                 "sex": "", "startdate": datetime(2000, 1, 1), "birthdate": ""})
    w.setSignalHeaders(hdr); w.writeSamples(samples)
finally:
    w.close()
print("ok", samples.shape)
