# Finds frames where part of the picture vanishes for one frame (Chrome tile / layer dropouts).
# A block that differs from both neighbours while the neighbours agree is a dropout, not motion.
# Usage: python3 blockscan.py video.mp4 [threshold] [first_frame]
import subprocess, sys
import numpy as np

src = sys.argv[1]; thr = float(sys.argv[2]) if len(sys.argv) > 2 else 6.0
first = int(sys.argv[3]) if len(sys.argv) > 3 else 0
raw = subprocess.run(["ffmpeg", "-v", "error", "-i", src, "-vf", "scale=216:384", "-f", "rawvideo", "-pix_fmt", "gray", "-"], capture_output=True).stdout
fr = np.frombuffer(raw, np.uint8).reshape(-1, 384, 216).astype(np.float32)
B = 24
blk = fr.reshape(len(fr), 384 // B, B, 216 // B, B).mean(axis=(2, 4))
hits = []
for i in range(max(1, first), len(blk) - 1):
    a = np.abs(blk[i] - blk[i - 1]); b = np.abs(blk[i] - blk[i + 1]); c = np.abs(blk[i + 1] - blk[i - 1])
    m = float((np.minimum(a, b) - c).max())
    if m > thr: hits.append((i, round(m, 1)))
print(hits)
