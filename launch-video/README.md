# Epoch launch video

Source for the Epoch launch reel (desktop 16:9 long cut, vertical cut, Blender laptop cutaway). Every screen in it is
the real local app running on synthetic data; every cut keeps "uncalibrated research output, not a diagnosis" on screen.

| Folder | What it holds |
| --- | --- |
| `studio/src-epoch/` | Remotion compositions (`EpochDesktopLong.tsx` is the current long cut) |
| `studio/public-epoch/` | Assets the compositions load (screenshots, mixes, the Blender clip; media is git-ignored) |
| `tools/` | Voice (ElevenLabs, key from `ELEVENLABS_API_KEY`), timing, the mix, `find_dropouts.py` render glitch check |
| `desktop/step.mjs` | Captures the real app screens; `--boxes` measures card positions for the highlight boxes |
| `episodes/01-meet-epoch/blender/laptop/build.py` | Blender cutaway: `blender -b -P build.py -- --still 120` for a test frame |
| `episodes/01-meet-epoch/narration/` | Scripts and word timings |

Renders, audio, screenshots, `.blend` files, the Resolve layers, the demo recordings and the local test login are
git-ignored (about 2 GB). They live next to these files on the machine that made them.

## Building

The Remotion runtime is the separate studio at `~/Dev/claude-shorts/studio`. Its `src/videos/epoch`,
`public/epoch` and `~/Dev/claude-shorts/epoch-fyp` are symlinks to this folder, and its `remotion.config.ts`
(`resolve.symlinks: false`) and `tsconfig.json` (`preserveSymlinks`) make imports resolve through those links.

```bash
cd ~/Dev/claude-shorts/studio && npx remotion render src/index.ts EpochDesktopLong out.mp4 --scale=2
```

Then run `python3 launch-video/tools/find_dropouts.py out.mp4` and patch any frame it lists before posting.
