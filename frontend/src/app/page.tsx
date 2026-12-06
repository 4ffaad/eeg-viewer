import type { Metadata } from "next";
import Link from "next/link";
import { Caveat, IBM_Plex_Mono, Instrument_Sans } from "next/font/google";
import { HugeiconsIcon } from "@hugeicons/react";
import { ArrowRight02Icon, PlusSignIcon } from "@hugeicons/core-free-icons";
import { EpochLogo } from "@/components/brand/EpochLogo";
import { Button } from "@/components/ui/button";
import { SlideTextButton } from "@/components/ui/slide-text-button";
import { CaseFolder } from "@/components/landing/CaseFolder";
import { ExplodedCase } from "@/components/landing/ExplodedCase";
import { FlagCompare } from "@/components/landing/FlagCompare";
import { IntroCurtain } from "@/components/landing/IntroCurtain";
import { OldWay } from "@/components/landing/OldWay";
import { ProductMock } from "@/components/landing/ProductMock";
import { Reveal } from "@/components/landing/Reveal";
import { SignalField } from "@/components/landing/SignalField";
import { ToolColumns } from "@/components/landing/ToolColumns";
import StarBorder from "@/components/react-bits/StarBorder";

const sans = Instrument_Sans({
  subsets: ["latin"],
  variable: "--font-instrument",
});
const hand = Caveat({
  subsets: ["latin"],
  weight: ["500"],
  variable: "--font-hand",
});
const mono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500"],
  variable: "--font-plex-mono",
});

export const metadata: Metadata = {
  title: { absolute: "Epoch · EEG and video review, one window at a time" },
  description:
    "A research workspace for reviewing EEG recordings and patient video in one private, encrypted case. Every flagged window sits next to the signal it came from.",
  robots: { index: true, follow: true },
};

const SOURCE_URL = "https://github.com/4ffaad/eeg-viewer";
const IS_DEMO = process.env.NEXT_PUBLIC_DEMO_MODE === "true";
const CTA_LABEL = IS_DEMO ? "Try the demo" : "Open the workspace";
/** Every primary button goes to sign-in, so the hover label says so. */
const CTA_HOVER = IS_DEMO ? "Sign in to the demo" : "Sign in to Epoch";

const NAV = [
  ["Workspace", "#workspace"],
  ["Inside a case", "#inside"],
  ["Privacy", "#privacy"],
  ["FAQ", "#faq"],
] as const;

const FACTS = [
  ["Originals encrypted at rest", "AES-GCM"],
  ["Requests checked against their owner", "every one"],
  ["Filenames or paths in API responses", "0"],
  ["Temporary plaintext kept after a step", "0"],
  ["Model input per window", "18 ch · 256 Hz"],
] as const;

const FAQS = [
  [
    "Is Epoch a medical device?",
    "No. It is a research prototype. It does not diagnose, and a window without a flag never means a patient is seizure-free.",
  ],
  [
    "What do the scores mean?",
    "They are uncalibrated model outputs per four-second window, shown as scores rather than probabilities. In the hosted demo they are synthetic development scores.",
  ],
  [
    "Which recordings work?",
    "EDF archives and legacy Nicolet .e folders. Recordings are resampled to 256 Hz and the exact 18 bipolar channels the model expects.",
  ],
  [
    "Where are files stored?",
    "Outside the database, encrypted, in a folder scoped to the case. They are kept until the owning account deletes the case.",
  ],
  [
    "Can I upload real patient data to the demo?",
    "No. The hosted demo is for synthetic or public test files only and resets when it restarts.",
  ],
] as const;

const headingDark =
  "text-balance text-[clamp(2.1rem,4.8vw,3.4rem)] font-normal leading-[1.04] tracking-[-0.035em] text-[#eef2f7]";
const headingLight =
  "text-balance text-[clamp(2.1rem,4.8vw,3.4rem)] font-normal leading-[1.04] tracking-[-0.035em] text-[#0b1220]";

/** Render the public landing page for the hosted demo and project. */
export default function LandingPage() {
  return (
    <div
      className={`${sans.variable} ${mono.variable} ${hand.variable} min-h-dvh bg-[#05070a] font-[family-name:var(--font-instrument)] selection:bg-[#4c9aff]/35 selection:text-white text-[#c9d2de] antialiased [--font-mono:var(--font-plex-mono)]`}
    >
      <IntroCurtain />
      <a className="skip-link" href="#landing-main">
        Skip to main content
      </a>

      <header className="sticky top-0 z-40 border-b border-white/[0.06] bg-[#05070a]">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-5">
          <Link
            href="/"
            aria-label="Epoch home"
            className="text-[19px] text-[#eef2f7]"
          >
            <EpochLogo animate />
          </Link>
          <nav
            aria-label="Sections"
            className="hidden gap-1 text-[14px] text-[#8a94a3] md:flex"
          >
            {NAV.map(([label, href]) => (
              <a
                key={href}
                href={href}
                className="rounded-lg px-3 py-2 transition-colors hover:text-[#eef2f7]"
              >
                {label}
              </a>
            ))}
          </nav>
          <div className="flex items-center gap-2 text-[14px]">
            <Button
              asChild
              variant="ghost"
              className="h-9 rounded-lg px-3 text-[14px] font-normal text-[#8a94a3] hover:bg-white/5 hover:text-[#eef2f7]"
            >
              <Link href="/login">Sign in</Link>
            </Button>
            <SlideTextButton
              href="/login"
              text={CTA_LABEL}
              hoverText={CTA_HOVER}
              variant="light"
              className="h-9 px-4 text-[14px]"
            />
          </div>
        </div>
      </header>

      <main id="landing-main">
        {/* Hero: the stepping window over faint traces, headline, framed product. */}
        <section className="relative isolate overflow-hidden">
          <SignalField className="absolute inset-x-0 top-0 -z-10 h-[34rem] w-full [mask-image:linear-gradient(to_bottom,black_55%,transparent)] sm:h-[38rem]" />
          <div className="epoch-rise mx-auto max-w-4xl px-5 pb-16 pt-20 text-center sm:pt-28">
            <h1 className="text-balance text-[clamp(2.7rem,7vw,5rem)] font-normal leading-[1] tracking-[-0.035em] text-[#eef2f7]">
              EEG review where every flag is{" "}
              <span className="relative inline-block whitespace-nowrap px-[0.12em]">
                <span className="epoch-window" aria-hidden />
                <span className="relative">checkable</span>
              </span>
            </h1>
            <p className="mx-auto mt-7 max-w-xl text-pretty text-[18px] leading-7 text-[#8a94a3]">
              Epoch scores every four-second window of an EEG recording and puts
              each flag next to the signal and the video it came from, in one
              private case.
            </p>
            <div className="mt-10 flex flex-col items-stretch justify-center gap-3 sm:flex-row sm:items-center">
              <SlideTextButton
                href="/login"
                text={CTA_LABEL}
                hoverText={CTA_HOVER}
                variant="accent"
                icon={
                  <HugeiconsIcon
                    icon={ArrowRight02Icon}
                    className="size-4"
                    strokeWidth={1.8}
                    aria-hidden
                  />
                }
              />
              <SlideTextButton
                href={SOURCE_URL}
                text="Read the source"
                hoverText="Open on GitHub"
                variant="ghost"
              />
            </div>
            <p className="mt-6 text-[13px] text-[#8a94a3]">
              Research prototype. Not a medical device.
            </p>
            {IS_DEMO && (
              <p className="mx-auto mt-2 max-w-md text-pretty text-[13px] leading-5 text-[#8a94a3]">
                <span className="text-[#e3b341]">Hosted demo:</span> synthetic
                development scores, reset on restart. Do not upload real patient
                data.
              </p>
            )}
          </div>
          <div className="epoch-rise mx-auto max-w-5xl px-5 pb-24 [--rise-delay:0.18s]">
            <CornerFrame>
              <ProductMock />
            </CornerFrame>
            <p className="mt-4 text-center text-[13px] text-[#8a94a3]">
              Illustration with synthetic signals, not patient data
            </p>
          </div>
        </section>

        {/* The old way: scroll-lit paragraph with paper artifacts (Scotch). */}
        <OldWay />

        {/* Workspace: four tools side by side, in workflow order (Zoah). */}
        <section
          id="workspace"
          aria-labelledby="workspace-heading"
          className="mx-auto max-w-6xl scroll-mt-20 px-5 pb-24 sm:pb-32"
        >
          <Reveal>
            <h2 id="workspace-heading" className={`max-w-2xl ${headingDark}`}>
              Four tools around one recording
            </h2>
            <p className="mt-4 max-w-lg text-pretty text-[17px] leading-7 text-[#8a94a3]">
              Each one picks up where the last left off, from the folder you
              drop in to the clip you check against.
            </p>
          </Reveal>
          <div className="mt-16">
            <ToolColumns />
          </div>
        </section>

        {/* Light, blueprint half (Making Software / Wiz). */}
        <div className="bg-[#f3f5f8] text-[#3a4556] [background-image:linear-gradient(#1f6feb0d_1px,transparent_1px),linear-gradient(90deg,#1f6feb0d_1px,transparent_1px)] [background-size:24px_24px]">
          <section
            id="inside"
            aria-labelledby="inside-heading"
            className="mx-auto max-w-6xl scroll-mt-20 px-5 py-24 sm:py-32"
          >
            <Reveal>
              <ExplodedCase
                intro={
                  <>
                    <h2 id="inside-heading" className={headingLight}>
                      One case, taken apart
                    </h2>
                    <p className="mt-5 max-w-md text-pretty text-[16px] leading-7">
                      Every case is a stack of layers, from the untouched
                      recording at the bottom to the encryption around all of
                      it. Pick a layer to lift it out.
                    </p>
                  </>
                }
              />
            </Reveal>
          </section>

          <section
            aria-labelledby="folder-heading"
            className="mx-auto grid max-w-6xl items-center gap-12 px-5 pb-24 sm:pb-32 lg:grid-cols-[1fr_1.1fr]"
          >
            <Reveal>
              <h2 id="folder-heading" className={headingLight}>
                A patient folder goes in as one private case
              </h2>
              <p className="mt-6 max-w-md text-pretty text-[16px] leading-7">
                Recordings, an optional report and every camera clip land
                together and are encrypted on arrival. Open the folder to see
                what a case holds.
              </p>
              <dl className="mt-8 grid grid-cols-[7rem_1fr] gap-x-4 text-[15px]">
                {[
                  ["Recordings", "EDF archives or Nicolet .e folders"],
                  ["Scores", "One per four-second window"],
                  ["Video", "Matched to the recording by clock metadata"],
                  ["Report", "Optional, visible only to you"],
                ].map(([term, detail]) => (
                  <div
                    key={term}
                    className="col-span-2 grid grid-cols-subgrid border-t border-[#d5dbe3] py-3"
                  >
                    <dt className="font-medium text-[#0b1220]">{term}</dt>
                    <dd>{detail}</dd>
                  </div>
                ))}
              </dl>
            </Reveal>
            <Reveal
              delay={0.1}
              className="flex min-h-[26rem] items-center justify-center rounded-3xl border border-[#d5dbe3] bg-white/70"
            >
              <CaseFolder />
            </Reveal>
          </section>
        </div>

        {/* Privacy guarantees as label/value rows, then the score claim. */}
        <section
          id="privacy"
          aria-labelledby="privacy-heading"
          className="mx-auto max-w-6xl scroll-mt-20 px-5 py-24 sm:py-32"
        >
          <Reveal>
            <h2 id="privacy-heading" className={`max-w-2xl ${headingDark}`}>
              Every request is checked against its owner
            </h2>
          </Reveal>
          <Reveal>
            <dl className="mt-14 border-t border-white/10">
              {FACTS.map(([label, value]) => (
                <div
                  key={label}
                  className="flex items-baseline justify-between gap-6 border-b border-white/10 py-5"
                >
                  <dt className="text-[17px] text-[#eef2f7] sm:text-[19px]">
                    {label}
                  </dt>
                  <dd className="font-mono text-[15px] text-[#8cc0ff]">
                    {value}
                  </dd>
                </div>
              ))}
            </dl>
          </Reveal>
          <Reveal className="mt-20 grid items-center gap-10 lg:grid-cols-[1fr_1.2fr]">
            <div>
              <h3 className="text-balance text-[clamp(1.6rem,3vw,2.2rem)] font-normal leading-tight tracking-[-0.03em] text-[#eef2f7]">
                A score is a reason to look, not an answer
              </h3>
              <p className="mt-5 max-w-md text-pretty text-[16px] leading-7 text-[#8a94a3]">
                Uncalibrated outputs are labelled as scores, never
                probabilities. A recording with no flags is not a clean bill of
                health, and the waveform is always one click away.
              </p>
            </div>
            <FlagCompare />
          </Reveal>
        </section>

        <section
          id="faq"
          aria-labelledby="faq-heading"
          className="mx-auto grid max-w-6xl scroll-mt-20 gap-10 px-5 pb-24 sm:pb-32 lg:grid-cols-[1fr_1.6fr]"
        >
          <Reveal>
            <h2 id="faq-heading" className={headingDark}>
              Questions
            </h2>
            <p className="mt-5 max-w-sm text-[16px] leading-7 text-[#8a94a3]">
              Something else? Open an issue on{" "}
              <a
                href={SOURCE_URL}
                rel="noreferrer"
                target="_blank"
                className="text-[#c9d2de] underline decoration-white/20 underline-offset-4 hover:text-[#eef2f7]"
              >
                GitHub
              </a>
              .
            </p>
          </Reveal>
          <Reveal>
            <div className="border-t border-white/10">
              {FAQS.map(([question, answer]) => (
                <details
                  key={question}
                  className="group border-b border-white/10"
                >
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-6 py-5 text-[16px] text-[#eef2f7] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4c9aff] [&::-webkit-details-marker]:hidden">
                    {question}
                    <HugeiconsIcon
                      icon={PlusSignIcon}
                      className="size-4 shrink-0 text-[#8a94a3] transition-transform group-open:rotate-45"
                      strokeWidth={1.6}
                      aria-hidden
                    />
                  </summary>
                  <p className="max-w-xl pb-5 text-[15px] leading-7 text-[#8a94a3]">
                    {answer}
                  </p>
                </details>
              ))}
            </div>
          </Reveal>
        </section>

        <section className="mx-auto max-w-6xl px-5 pb-20 text-center">
          <Reveal>
            <h2 className={headingDark}>
              Open a case and check the flags yourself
            </h2>
            <StarBorder
              as="a"
              href="/login"
              theme="dark"
              color="#4c9aff"
              radius={10}
              hover="lap"
              backgroundColor="#0b1017"
              borderColor="rgba(140,192,255,0.22)"
              className="mt-9 text-[16px]"
            >
              {CTA_LABEL}
              <HugeiconsIcon
                icon={ArrowRight02Icon}
                className="size-4"
                strokeWidth={1.8}
                aria-hidden
              />
            </StarBorder>
          </Reveal>
        </section>
      </main>

      <footer className="border-t border-white/[0.06]">
        <div className="mx-auto grid max-w-6xl gap-10 px-5 py-16 text-sm sm:grid-cols-[1.4fr_1fr_1fr]">
          <div>
            <EpochLogo className="text-[18px] text-[#eef2f7]" />
            <p className="mt-4 max-w-xs leading-6 text-[#8a94a3]">
              Research use only. Epoch does not diagnose and is not a medical
              device.
            </p>
          </div>
          <FooterColumn
            title="Product"
            links={[
              [CTA_LABEL, "/login"],
              ["Inside a case", "#inside"],
              ["FAQ", "#faq"],
            ]}
          />
          <FooterColumn
            title="Project"
            links={[
              ["Source code", SOURCE_URL],
              ["Documentation", `${SOURCE_URL}/tree/main/docs`],
              ["Report an issue", `${SOURCE_URL}/issues`],
            ]}
          />
        </div>
      </footer>
    </div>
  );
}

/** Thin frame with corner ticks around a product visual (Rho-style). */
function CornerFrame({ children }: { children: React.ReactNode }) {
  const tick = "absolute size-3 border-[#4c9aff]";
  return (
    <div className="relative p-3 sm:p-4">
      <span className={`${tick} left-0 top-0 border-l border-t`} aria-hidden />
      <span className={`${tick} right-0 top-0 border-r border-t`} aria-hidden />
      <span
        className={`${tick} bottom-0 left-0 border-b border-l`}
        aria-hidden
      />
      <span
        className={`${tick} bottom-0 right-0 border-b border-r`}
        aria-hidden
      />
      {children}
    </div>
  );
}

function FooterColumn({
  title,
  links,
}: {
  title: string;
  links: readonly (readonly [string, string])[];
}) {
  return (
    <div>
      <p className="text-[#eef2f7]">{title}</p>
      <ul className="mt-4 space-y-2.5">
        {links.map(([label, href]) => (
          <li key={label}>
            {href.startsWith("http") ? (
              <a
                href={href}
                rel="noreferrer"
                target="_blank"
                className="text-[#8a94a3] hover:text-[#eef2f7]"
              >
                {label}
              </a>
            ) : (
              <Link href={href} className="text-[#8a94a3] hover:text-[#eef2f7]">
                {label}
              </Link>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
