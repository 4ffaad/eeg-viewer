import type { Metadata } from "next";
import Link from "next/link";
import { Icon } from "@/components/Icon";
import { Mds01Logo } from "@/components/Mds01Logo";

export const metadata: Metadata = {
  title: { absolute: "MDS01 · EEG and video review workspace" },
  description:
    "A research prototype for reviewing EEG recordings and patient video in one private, encrypted case.",
  robots: { index: true, follow: true },
};

const SOURCE_URL = "https://github.com/4ffaad/eeg-viewer";
const IS_DEMO = process.env.NEXT_PUBLIC_DEMO_MODE === "true";

const steps = [
  {
    title: "Upload a recording",
    body: "Drop an EDF or legacy Nicolet archive. The original is encrypted the moment it lands and stays scoped to your account.",
  },
  {
    title: "Model-ready windows",
    body: "The exact 18 bipolar channels are resampled to 256 Hz and cut into four-second windows with a two-second stride.",
  },
  {
    title: "Review flagged windows",
    body: "Scores sit on a timeline beside the full waveform, so every flag can be checked against the signal it came from.",
  },
] as const;

const features = [
  {
    icon: "lock",
    title: "Encrypted at rest",
    body: "Archives, recordings and reports are stored with AES-GCM outside the database. Temporary plaintext is removed after each step.",
  },
  {
    icon: "shield",
    title: "Owner-scoped by design",
    body: "Every case, waveform, download and result is checked against its owner. Responses never carry filenames or source paths.",
  },
  {
    icon: "video",
    title: "EEG and video in one case",
    body: "Camera clips are matched to the EEG source clock by metadata, so playback follows the recording and gaps stay visible.",
  },
  {
    icon: "activity",
    title: "Honest scores",
    body: "Uncalibrated outputs are labelled as scores, not probabilities. No flagged window never means a patient is seizure-free.",
  },
] as const;

const stack = [
  "FastAPI",
  "PostgreSQL",
  "Alembic",
  "Next.js",
  "TensorFlow H5",
  "VSViG + OpenPose",
] as const;

/** Render the public landing page for the hosted demo and project. */
export default function LandingPage() {
  return (
    <div className="min-h-dvh bg-canvas text-ink">
      <a className="skip-link" href="#landing-main">
        Skip to main content
      </a>

      <header className="border-b border-rule">
        <div className="site-container flex min-h-[4.5rem] items-center justify-between gap-4">
          <Link href="/" aria-label="MDS01 home">
            <Mds01Logo context="workspace" />
          </Link>
          <nav className="flex items-center gap-2 sm:gap-4" aria-label="Site">
            <a
              className="hidden rounded-lg px-3 py-2 text-sm font-semibold text-ink-muted hover:text-ink sm:inline-flex"
              href={SOURCE_URL}
              rel="noreferrer"
              target="_blank"
            >
              Source
            </a>
            <Link
              className="inline-flex h-10 items-center gap-2 rounded-lg bg-teal px-4 text-sm font-semibold text-white hover:bg-teal-dark"
              href="/login"
            >
              {IS_DEMO ? "Try the demo" : "Sign in"}
            </Link>
          </nav>
        </div>
      </header>

      <main id="landing-main" tabIndex={-1}>
        <section className="site-container grid gap-12 py-16 lg:grid-cols-[1fr_1.05fr] lg:items-center lg:py-24">
          <div className="max-w-xl">
            <p className="eyebrow">Research prototype · EEG and VEEG review</p>
            <h1 className="mt-4 text-[clamp(2.2rem,5vw,3.4rem)] font-semibold leading-[1.04] tracking-[-0.05em]">
              Review EEG recordings and patient video in one private case.
            </h1>
            <p className="mt-6 max-w-lg text-[1.02rem] leading-7 text-ink-muted">
              MDS01 takes an EEG archive, flags windows for review with a
              seizure-detection model, and lines them up against the waveform
              and any synchronised video. Every file stays encrypted and visible
              only to the account that uploaded it.
            </p>
            <div className="mt-9 flex flex-wrap items-center gap-3">
              <Link
                className="inline-flex h-11 items-center gap-2 rounded-lg bg-teal px-5 text-sm font-semibold text-white hover:bg-teal-dark"
                href="/login"
              >
                {IS_DEMO ? "Try the demo" : "Open the workspace"}
                <Icon name="arrow" className="size-4" />
              </Link>
              <a
                className="inline-flex h-11 items-center rounded-lg border border-rule-strong px-5 text-sm font-semibold text-ink hover:bg-surface-soft"
                href={SOURCE_URL}
                rel="noreferrer"
                target="_blank"
              >
                Read the source
              </a>
            </div>
            {IS_DEMO && (
              <p className="mt-6 flex max-w-lg gap-2 rounded-xl bg-amber-soft px-4 py-3 text-sm leading-6 text-amber">
                <Icon name="info" className="mt-0.5 size-4 shrink-0" />
                <span>
                  The hosted demo returns synthetic development scores and
                  resets on restart. Do not upload real patient data.
                </span>
              </p>
            )}
          </div>

          <figure className="panel p-5 sm:p-6">
            <SignalIllustration />
            <figcaption className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs text-ink-faint">
              <span>Illustration · synthetic signal, not patient data</span>
              <span className="font-mono tabular-nums">
                4 s windows · 2 s stride
              </span>
            </figcaption>
          </figure>
        </section>

        <section
          className="border-y border-rule bg-surface-soft"
          aria-labelledby="how-heading"
        >
          <div className="site-container py-16 lg:py-20">
            <p className="eyebrow">How it works</p>
            <h2
              id="how-heading"
              className="mt-3 max-w-2xl text-[clamp(1.6rem,3vw,2.2rem)] font-semibold leading-tight tracking-[-0.04em]"
            >
              From archive to reviewable evidence in three steps.
            </h2>
            <ol className="mt-10 grid gap-8 md:grid-cols-3">
              {steps.map((step, index) => (
                <li
                  key={step.title}
                  className="border-t border-rule-strong pt-5"
                >
                  <span className="font-mono text-sm tabular-nums text-teal">
                    0{index + 1}
                  </span>
                  <h3 className="mt-2 text-lg font-semibold tracking-[-0.02em]">
                    {step.title}
                  </h3>
                  <p className="mt-2 text-ink-muted">{step.body}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section
          className="site-container py-16 lg:py-20"
          aria-labelledby="features-heading"
        >
          <p className="eyebrow">Built around privacy</p>
          <h2
            id="features-heading"
            className="mt-3 max-w-2xl text-[clamp(1.6rem,3vw,2.2rem)] font-semibold leading-tight tracking-[-0.04em]"
          >
            Clinical data is handled as if it were real, even in a prototype.
          </h2>
          <div className="mt-10 grid gap-x-10 gap-y-9 sm:grid-cols-2">
            {features.map((feature) => (
              <div key={feature.title} className="flex gap-4">
                <Icon
                  name={feature.icon}
                  className="mt-1 size-5 shrink-0 text-teal"
                />
                <div>
                  <h3 className="font-semibold tracking-[-0.02em]">
                    {feature.title}
                  </h3>
                  <p className="mt-1.5 text-ink-muted">{feature.body}</p>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section
          className="border-t border-rule"
          aria-labelledby="stack-heading"
        >
          <div className="site-container grid gap-8 py-14 lg:grid-cols-[1fr_2fr] lg:items-center">
            <h2
              id="stack-heading"
              className="text-lg font-semibold tracking-[-0.02em]"
            >
              Under the hood
            </h2>
            <ul className="flex flex-wrap gap-2">
              {stack.map((item) => (
                <li
                  key={item}
                  className="rounded-lg border border-rule bg-surface-soft px-3 py-1.5 font-mono text-xs text-ink-muted"
                >
                  {item}
                </li>
              ))}
            </ul>
          </div>
        </section>
      </main>

      <footer className="border-t border-rule">
        <div className="site-container flex flex-col gap-2 py-8 text-sm text-ink-faint sm:flex-row sm:justify-between">
          <p>
            Research use only. MDS01 does not diagnose and is not a medical
            device.
          </p>
          <a
            className="font-semibold text-ink-muted hover:text-ink"
            href={SOURCE_URL}
            rel="noreferrer"
            target="_blank"
          >
            GitHub
          </a>
        </div>
      </footer>
    </div>
  );
}

/** Draw a deterministic, clearly synthetic multichannel trace with one flag. */
function SignalIllustration() {
  const channels = ["Fp1-F7", "F7-T7", "T7-P7", "P7-O1", "Fp2-F8", "F8-T8"];
  const width = 560;
  const rowHeight = 44;
  const height = channels.length * rowHeight + 28;
  const labelWidth = 64;

  function trace(row: number) {
    const mid = row * rowHeight + rowHeight / 2;
    const points: string[] = [];
    for (let x = 0; x <= width - labelWidth; x += 4) {
      const inFlag = x > 260 && x < 380;
      const amp = inFlag ? 13 : 5;
      const y =
        mid +
        amp * Math.sin(x / (inFlag ? 6 : 11) + row * 1.7) +
        2.4 * Math.sin(x / 3.1 + row);
      points.push(`${labelWidth + x},${y.toFixed(1)}`);
    }
    return points.join(" ");
  }

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="h-auto w-full"
      role="img"
      aria-label="Synthetic six-channel EEG trace with one highlighted review window"
    >
      <rect
        x={labelWidth + 260}
        y={0}
        width={120}
        height={height - 28}
        rx={8}
        fill="#f3e8d2"
      />
      {channels.map((channel, row) => (
        <g key={channel}>
          <text
            x={0}
            y={row * rowHeight + rowHeight / 2 + 4}
            className="fill-ink-faint font-mono"
            fontSize={11}
          >
            {channel}
          </text>
          <polyline
            points={trace(row)}
            fill="none"
            stroke="#47566b"
            strokeWidth={1.3}
            strokeLinejoin="round"
          />
        </g>
      ))}
      <line
        x1={labelWidth}
        x2={width}
        y1={height - 20}
        y2={height - 20}
        stroke="#cbd2dd"
      />
      <rect
        x={labelWidth + 260}
        y={height - 24}
        width={120}
        height={8}
        rx={4}
        fill="#3978bd"
      />
      <text
        x={labelWidth + 320}
        y={height - 2}
        textAnchor="middle"
        className="fill-amber"
        fontSize={11}
        fontWeight={600}
      >
        Flagged for review
      </text>
    </svg>
  );
}
