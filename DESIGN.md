# MDS01 interface

A task-focused research workspace with a calm, light neumorphic visual language.
A single patient-folder intake groups the selected report, any number of EEG
recordings, and every video clip into one opaque case. EEG and video remain
independent processing paths; the case view brings their review status and
evidence together.

## Source of truth

Tokens live in [globals.css](frontend/src/app/globals.css). Shared controls live in [components/ui](frontend/src/components/ui), with Hugeicons through [Icon.tsx](frontend/src/components/Icon.tsx). This guide describes the implemented system. The signed-in workspace is light-only; the public landing page has its own dark system, described at the end.

| Role                     | Value                 |
| ------------------------ | --------------------- |
| Canvas / panels          | `#e8ebf1` / `#e8ebf1` |
| Muted / soft surface     | `#dfe3eb` / `#eef1f6` |
| Primary / secondary text | `#182334` / `#47566b` |
| Quiet text               | `#5b6a7e`             |
| Divider / control border | `#cbd2dd` / `#b8c1cf` |
| Interactive blue / hover | `#3978bd` / `#205d9d` |
| Review / destructive     | `#f3e8d2` / `#9f3036` |

The existing `teal` utility token names map to blue. Reuse them consistently.
Use soft paired light/dark shadows on raised surfaces, inset shadows for inputs
and progress wells, one-pixel neutral borders, and generous rounded corners.
Keep text contrast high; use saturated blue for primary actions and focus. Warm
amber marks review attention; reserve red for destructive or failed states.
Avoid gradients and decorative glass effects.

## Layout and hierarchy

- The desktop sidebar is 16rem wide; mobile keeps the same links behind a top-bar menu. Page content aligns to a 1320px maximum with 24px horizontal gutters, reduced to 16px on small screens.
- Desktop navigation groups **Patient cases** and **New patient review** under Workspace, EEG upload/reviews under EEG tools, and Video upload/reviews under Video tools. Each modality screen has two local tabs for upload and past results. On mobile, the same navigation opens from the top bar. Only mark the link for the current route active; keep one consistent navigation order across routes.
- The workspace greets the signed-in user by display name when available and offers three clear starts: combined EEG + video at `/upload`, EEG only at `/upload/eeg`, and video only at `/video-detection`. Combined intake uses one folder for report extraction, EEG recordings, and related camera clips; EEG-only intake does not require a report and ignores videos. Lead with cases needing review, then show patient-case, processing, flagged-window, EEG-recording, and video-clip totals from owner-scoped case summaries. Keep modality totals in one grouped panel; do not add sample patients, fabricated activity, or trend charts without real time-series data.
- Keep the case queue scannable: status filters with counts, patient/case identity, EEG and video volume, review status, latest upload or job time, and a direct case link. Search by patient name or case reference and modality filtering sit below the status filters. An empty queue explains how a report, EEG recordings, and video clips become one case.
- `/upload` is the canonical combined patient-folder intake. One folder creates one case; selected EEGs are packaged together and video jobs run independently in the video service's single-worker queue. The browser advances through a full queue without sending another clip until the service has capacity. Combined intake retains encrypted originals; owner-only unblurred reference playback is independent of model admission and controlled by `MDS01_CLINICAL_VIDEO_REVIEW_ENABLED`. Local setup enables it; an unconfigured backend keeps it off. Separate VSViG analysis uses unblurred patches and keeps its pose and input gates. EEG input uses the reviewed channels without signal obfuscation.
- Left-align headings, explanatory text and empty states. Use one clear primary action.
- Use a small set of raised surfaces, inset controls, and neutral dividers. Avoid nested cards and heavy outlines.
- Keep form options visible together; avoid panels nested inside panels, decorative icon tiles, redundant badges and repeated warnings.
- Use consistent soft surfaces, readable type, clear file inventories, and restrained interaction motion. Keep upload copy task-oriented; retain research/model caveats near results where they help interpret scores.
- Preserve the Epoch mark and wordmark. Do not substitute stock medical icons for the brand.

## Typography and controls

Use the local system sans stack already declared in CSS. No font download is needed.
Body text is 15px with a 1.6 line height; screen headings are generally 32–40px and semibold. Use monospace and tabular numerals for IDs, timestamps and measurements.

Use existing shadcn/Radix controls for dialogs, sliders, buttons and tabs. Plain links and native form controls are appropriate where they cover the interaction. Format JSX as readable blocks; do not compress an entire section onto one line.

Icons support labels. Keep them generally 16–20px, using the shared Hugeicons wrapper. Icon-only controls need an accessible name and a usable target area.

## Score and privacy language

- Development: **Development score — not a probability**.
- Uncalibrated H5: **Uncalibrated model score**, without percentage confidence.
- Calibrated H5: **Estimated window probability**, explicitly one four-second window with a two-second stride.
- Keep model name/version and research-only status findable. No whole-recording confidence badge.
- Use flagged-window counts, exact intervals and waveform context to guide review. No flagged windows does not mean a patient is seizure-free.
- Keep clinical reference playback independent from the experimental video model. When the clinical-video gate is enabled, combined uploads offer the owner-only audio-free reference copy even when pose readiness or VSViG inference fails. A disabled gate blocks reference-only intake and unblurred playback/download. The standalone analysis result presents its score, pose status, model evidence, and playback only when the gate permits it; it does not claim a diagnosis or identify the patient automatically. Do not expose the separate legacy privacy utility in the main navigation.
- Video detection runs OpenPose on transient normalized frames, extracts 15 unblurred RGB patches for VSViG inference. When the clinical-video gate is enabled, the owner-scoped
  review player shows the encrypted, unblurred audio-free reference video,
  score timeline, and a
  patch-level Grad-CAM for the strongest-scoring window. The CAM attributes
  relative score contribution to time × 15 graph nodes, then maps each node to
  its 128×128 source patch; it is not pixel-level localization or a clinical
  explanation. Label scores as research flags for review, not diagnoses.
- In EEG/VEEG review, show the EEG source clock and verified video coverage
  together. A unique metadata mapping can synchronize playback; unmatched
  footage stays individually viewable with a clear status. Keep source
  annotations, owner-authored observations, and model flags distinct. Do not
  translate observed body side into a seizure-onset side.
- Never display original patient filenames or identifying container metadata.

## Interaction checks

Preserve skip navigation, visible focus, native keyboard behavior, loading/error/empty states and reduced-motion support. Test desktop and mobile, including long IDs and the waveform's horizontal canvas. Errors must remain visible and actionable. Deletion uses the existing alert dialog; it is not an opportunity for decorative warning cards.

Keep the app light-only for this pass. Add new themes, animation or component variants only when an actual workflow calls for them.

## Landing page

The public page at `/` ([page.tsx](frontend/src/app/page.tsx), parts in
[components/landing](frontend/src/components/landing)) presents the product as
**Epoch**. The signed-in workspace still uses the MDS01 name until it is
renamed. Structure follows rho.co (dark hero, framed product, light middle,
label/value facts), the light half borrows the blueprint
illustration style of makingsoftware.com and wiz.io, and the load sequence
follows capital.xyz. Copy patterns only; never another site's text, assets or
branding ([landing-references.md](docs/design/landing-references.md)).

### Brand

- **Mark ("Overlap"):** two equal rounded windows (radius a quarter of the
  height), the second stepped forward by half its width. The half they share
  is cut clear, so the mark is three equal thirds: previous window (text
  colour), the shared two seconds (background), current window (accent). It
  reads as four-second windows with a two-second stride. Wordmark is
  lowercase `epoch`, Instrument Sans, `-0.04em`; the lockup sets its x-height
  to 0.6 of the window height. Accents: `#4c9aff` on dark, `#1f6feb` on
  light, `#3978bd` in the app. Masters, one-colour versions, the app icon and
  web icons are in `docs/design/logo/kit/`; the concept round that chose it
  is in `docs/design/logo/v2/`. Source:
  [EpochLogo.tsx](frontend/src/components/brand/EpochLogo.tsx).
- **Logo motion:** `animate` plays the split once. One solid ink window pops
  in (the two halves overlapping), then they step apart by the stride: the
  front half turns accent and the shared half opens between them; then the
  wordmark slides in. About 1.1 s, CSS only, static under reduced motion.
  Don't loop it or play it on hover.
- **Intro:** [IntroCurtain.tsx](frontend/src/components/landing/IntroCurtain.tsx)
  shows a black screen, plays the split, shows one plain line, then lifts at
  about 1.3 s while the hero text and the product mock rise (two groups, not a
  per-item stagger). Pure CSS, once per tab session, skipped under reduced
  motion.

### Tokens

| Role                       | Dark (hero, privacy, footer)      | Light (blueprint half)            |
| -------------------------- | --------------------------------- | --------------------------------- |
| Canvas                     | `#05070a`                         | `#f3f5f8` + 24px blue grid        |
| Strong / body / muted text | `#eef2f7` / `#c9d2de` / `#8a94a3` | `#0b1220` / `#3a4556` / `#556070` |
| Accent                     | `#4c9aff` (CTA fill, ticks)       | `#1f6feb` (line art, labels)      |
| Hairline                   | `white/10`                        | `#d5dbe3`                         |
| Review attention           | `#e3b341`                         | `#1f6feb` fill                    |

- **Type:** Instrument Sans for everything; IBM Plex Mono only for real
  measurements and codes (channel counts, sample rates, timestamps, error
  codes, file names), never as decoration or for plain words. Headings are
  weight 400, `-0.035em`, one tone, written as plain claims rather than
  two-beat slogans. No labels or kickers above headings, and no 01/02/03
  numbering unless the order means something. Small text never goes below
  `#8a94a3` on dark (4.5:1).
- **Buttons:** `SlideTextButton` (adapted from kokonutui) for primary and
  ghost links, whose label slides to a second phrase on hover or focus. Every
  primary button goes to sign-in, so its hover phrase is the same everywhere
  and says so ("Sign in to the demo"). shadcn `Button` for small header
  actions. Sign in stays visible in the header at every width.
- **Motion:** the intro curtain and hero rise are the one authored entrance.
  Sections do not each fade in; only the exploded case and the folder move.
- **Frames:** only the hero product mock sits in a `CornerFrame`. The one
  emphasis device is the product's own flag: a dashed amber 4 s window
  (`.epoch-window`), used on "checkable" in the h1 and in the mock.
- **No stock effects:** no starfields, glows, dither, pointer highlights,
  animated borders or giant decorative wordmarks. Visuals come from the
  product's data model (signal, windows, scores, the case layers).

### Sections, in order

Hero ([SignalField.tsx](frontend/src/components/landing/SignalField.tsx):
faint synthetic traces with a 4 s window stepping at the 2 s stride; h1 with
the flagged word; slide-text CTAs, research note, demo notice, framed product
mock whose times, window width and 18 channels agree) → four workspace tools →
light half:
the exploded case ([ExplodedCase.tsx](frontend/src/components/landing/ExplodedCase.tsx),
isometric plates that separate on scroll and lift on hover or button focus) and
the React Bits Folder of one synthetic case → privacy facts →
score claim with [FlagCompare.tsx](frontend/src/components/landing/FlagCompare.tsx)
(a flagged and an unflagged window side by side) → FAQ → CTA → footer.
On phones the product mock shows 6 of 18 channels and the exploded case
crops to its plates and describes the selected layer under the buttons.

### Error pages

`not-found.tsx`, `error.tsx` and `global-error.tsx` share
[ErrorScreen.tsx](frontend/src/components/ErrorScreen.tsx) in the light
workspace style: the Overlap mark with its current window missing (404) or
knocked out of line (500), the code in mono, a plain title, one paragraph and
two actions. Never show error messages or stack traces, only the digest.
Unknown URLs skip the sign-in redirect so signed-out visitors see the 404.
What each code means is in [docs/errors.md](docs/errors.md).

### Rules

- Every visual is drawn in code from synthetic, seeded data and labelled as an
  illustration; scores are labelled as synthetic development scores.
- React Bits components live in
  [components/react-bits](frontend/src/components/react-bits); the landing uses
  only `Folder`, added with `npx shadcn@latest add @react-bits/<Name>-TS-TW`.
  `Folder` renders client-only because it derives colours in the browser.
- Motion: one curtain, one rise, the stepping window in the hero, plate
  separation, and the folder. All of it stops under `prefers-reduced-motion`.
- Interactive figures need a keyboard path (the exploded view has buttons; the
  folder is a button).
- Research-only framing stays visible under the hero buttons, in the FAQ and in the footer. Never
  imply a diagnosis; "no flag" never means seizure-free.
