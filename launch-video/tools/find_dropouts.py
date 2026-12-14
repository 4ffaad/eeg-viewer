"""Find render dropout frames (black, mosaic, half-drawn) in a video: short runs (1-4 frames) that jump away
from the picture and come back, unlike a real cut. Prints frame numbers, one per line.
usage: python3 find_dropouts.py video.mp4"""
import subprocess, sys
import numpy as np

W, H = 160, 90
raw = subprocess.run(["ffmpeg", "-v", "error", "-i", sys.argv[1], "-vf", f"scale={W}:{H},format=gray", "-f", "rawvideo", "-"],
                     capture_output=True, check=True).stdout
fr = np.frombuffer(raw, np.uint8).reshape(-1, H, W).astype(np.float32)
d = lambda a, b: float(np.abs(fr[a] - fr[b]).mean())
bad = set()
for s in range(1, len(fr) - 1):
    if d(s, s - 1) < 12: continue  # no jump into frame s
    for e in range(s, min(s + 4, len(fr) - 1)):  # run s..e, back to normal at e+1
        if d(e + 1, e) >= 12 and d(e + 1, s - 1) < 6:
            bad.update(range(s, e + 1)); break
print("\n".join(map(str, sorted(bad))))

