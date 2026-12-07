# Landing page references

How two reference sites are built, measured from their live pages (computed
styles and section structure, 2026-11-27), and what MDS01 can borrow. We copy
patterns, not their text, assets or brand.

## lynt.space — dark product page

| Part     | What they do                                                                                                                                                                                                                                                                                                          |
| -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Palette  | GitHub-dark: canvas `#0d1117`, body text `#c9d1d9`, muted `#8b949e`, cards a step lighter. One saturated blue for CTAs and the hero texture.                                                                                                                                                                          |
| Type     | Geist Sans everywhere. Headings are **weight 400** (not bold), very large (h1 ≈ 56px, h2 ≈ 40–49px) with tight tracking (≈ −0.035em). Card titles 15px/500.                                                                                                                                                           |
| Nav      | Sticky 56px bar: logo, 4 small 13px links, theme toggle, "Sign in" text link, small "Build resume" button.                                                                                                                                                                                                            |
| Hero     | Centred, short h1 on 3 lines, one sentence, **pill** primary CTA + plain text link under it. Behind it a blue **dithered dot pattern** fading towards the centre.                                                                                                                                                     |
| Proof    | Immediately under the hero, a **real, interactive product mock** (toolbar, document, AI side panel) — the screenshot is the pitch.                                                                                                                                                                                    |
| Sections | ~12 sections, each ≈ 1000–1900px tall: big h2 + one line, then a visual. A selectable **row list** with a right-aligned meta count ("119 templates") swaps a preview. A **bento grid** of dark cards, each with a mini illustration. Comparison table, pricing, searchable FAQ, a dithered CTA band, 4-column footer. |
| Motion   | Subtle: dot texture, card hover, preview swap.                                                                                                                                                                                                                                                                        |

## kontu.io — editorial dark page

| Part     | What they do                                                                                                                                                                      |
| -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Palette  | Near-black `#121212`, text `#e6e6e6`, muted `#a3a3a3` / `#737373`, footer `#181818`. No accent colour at all; the CTA is a light pill.                                            |
| Type     | Inter 500. Small scale: h1 36px, h2 24px, tracking −0.02em. Every heading is **two-tone**: line 1 white, line 2 grey ("Plan the month ahead / so you know what's free to spend"). |
| Nav      | Wordmark left; links, "Log in", and a white **pill** "Sign up" right; translucent sticky bar.                                                                                     |
| Hero     | Left-aligned two-tone h1 + one pill button. Then one big product mock.                                                                                                            |
| Sections | One feature per section (~700–850px): two-tone h2, a short paragraph, a cropped product UI that **fades in on scroll**. Then FAQ, pricing, footer.                                |
| Feel     | Quiet and confident: no icons, no gradients, lots of empty space, the product UI does the talking.                                                                                |

## What both have in common

1. One idea per section; the heading carries the message, body text is one or two lines.
2. The product itself is the main visual — real UI crops, not stock art.
3. Dark canvas, one restrained accent (or none), pill CTAs.
4. Big but light headings with negative tracking.
5. Generous vertical rhythm (sections ≥ 700px on desktop).

## How to get there in this repo

- **Already installed:** Tailwind v4, shadcn (`components.json`), `motion`,
  Hugeicons (`@hugeicons/react` + `core-free-icons`), `cn()` in `src/lib/utils.ts`.
- **Pointer Highlight** lives in `src/components/ui/pointer-highlight.tsx`. It
  renders a `<span>` (not a `<div>`) so it can sit inside an `<h1>`.
- **React Bits** via the shadcn registry: add
  `"registries": { "@react-bits": "https://reactbits.dev/r/{name}.json" }` to
  `frontend/components.json`, then `npx shadcn@latest add @react-bits/<name>`.
  Candidates per slot: `Dither` / `Dot Grid` (hero texture, CTA band),
  `Fade Content` / `Animated Content` (scroll reveals), `Spotlight Card`
  (bento), `Logo Loop` (stack strip), `Scroll Stack` (steps), `Count Up`
  (stats). Check each one's dependencies (some pull in `three` or
  `ogl`) and respect `prefers-reduced-motion`.
- **Fonts:** `next/font/google` for Geist (Lynt feel) or Inter (Kontu feel).
- **Product mocks:** build them from real workspace components with synthetic
  data (signal viewer, prediction timeline), not screenshots of patient data.

## Drafts

Three wireframes were compared (since removed from the code):

- **A · Dark product** — Lynt-style: centred hero over a dither texture, big
  product mock, selectable module list, bento grid, CTA band.
- **B · Editorial** — Kontu-style: left-aligned two-tone headings, white pill,
  one product crop per feature, FAQ.
- **C · Light split** — keeps today's light MDS01 brand: split hero with the
  waveform, logo loop, sticky steps, privacy grid, dark CTA band.

**Chosen: A**, then reworked. The product is now called Epoch, and the page
follows rho.co's structure, the blueprint illustrations of makingsoftware.com
and wiz.io, and capital.xyz's load sequence. Rules are in the "Landing page"
section of `DESIGN.md`; the first logo concepts (Half-step, later replaced) and the
chosen Overlap kit are in `docs/design/logo/` (second round in `v2/`).
