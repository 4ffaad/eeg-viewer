#!/bin/zsh
# Supersampled render + automatic repair of single dropped frames (Chrome occasionally drops a
# composited layer). Usage: render_clean.sh <Composition> <out.mp4>
set -e
COMP=$1; OUT=$2; cd ~/Dev/claude-shorts/studio
npx remotion render src/index.ts $COMP out/_2x.mp4 --scale=${SCALE:-2} --codec=h264 --crf=14 --image-format=png --audio-bitrate=256k --timeout=240000 --concurrency=4 --log=error
rm -rf out/_fx && mkdir -p out/_fx/f
ffmpeg -v error -i out/_2x.mp4 -vf scale=1080:1920:flags=lanczos out/_fx/f/%05d.png
for pass in 1 2 3; do
  BAD=$(python3 - <<'PY'
import glob, numpy as np, subprocess
fs=sorted(glob.glob("out/_fx/f/*.png"))
raw=subprocess.run(["ffmpeg","-v","error","-i","out/_fx/f/%05d.png","-vf","scale=270:480","-f","rawvideo","-pix_fmt","gray","-"],capture_output=True).stdout
fr=np.frombuffer(raw,np.uint8).reshape(-1,480,270).astype(np.int16)
d=np.abs(np.diff(fr,axis=0)).mean(axis=(1,2)); ab=np.abs(fr[2:]-fr[:-2]).mean(axis=(1,2))
bad=[i+1 for i in range(len(ab)) if min(d[i],d[i+1])>2.0 and ab[i]<0.45*min(d[i],d[i+1])]
print(" ".join(map(str,bad)))
PY
)
  echo "pass $pass bad frames: $BAD"
  [ -z "$BAD" ] && break
  for n in ${=BAD}; do
    npx remotion still src/index.ts $COMP out/_fx/s.png --frame=$n --scale=${SCALE:-2} --image-format=png --log=error --timeout=240000
    ffmpeg -v error -y -i out/_fx/s.png -vf scale=1080:1920:flags=lanczos out/_fx/f/$(printf %05d $((n+1))).png
  done
done
ffmpeg -v error -y -framerate 30 -i out/_fx/f/%05d.png -i out/_2x.mp4 -map 0:v -map 1:a -c:v libx264 -crf 17 -preset slow -pix_fmt yuv420p -c:a copy $OUT
rm -rf out/_fx out/_2x.mp4; echo done $OUT
