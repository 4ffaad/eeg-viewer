import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Caveat, IBM_Plex_Mono, Inter } from "next/font/google";
import { HugeiconsIcon } from "@hugeicons/react";
import { ArrowRight02Icon } from "@hugeicons/core-free-icons";
import { EpochLogo } from "@/components/brand/EpochLogo";
import { SlideTextButton } from "@/components/ui/slide-text-button";
import { CaseFolder } from "@/components/landing/CaseFolder";
import { FaqSigned } from "@/components/landing/FaqSigned";
import { LandingHeader } from "@/components/landing/LandingHeader";
import { StatsStory } from "@/components/landing/StatsStory";
import { THEME_BOOT } from "@/components/landing/theme";
import { IntroCurtain } from "@/components/landing/IntroCurtain";
import { FolderAccordion } from "@/components/landing/FolderAccordion";
import { OldWay } from "@/components/landing/OldWay";
import { Reveal } from "@/components/landing/Reveal";
import { SignalField } from "@/components/landing/SignalField";
import { ToolColumns } from "@/components/landing/ToolColumns";
import StarBorder from "@/components/react-bits/StarBorder";

/*
 * Light "gallery" landing: white canvas, #f5f5f7 bands, ink type and one
 * blue for actions. Real screenshots of the app carry the visuals. Text uses
 * the system SF Pro stack on Apple devices and Inter everywhere else.
 */
const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });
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

const PRIVACY = [
  [
    "Encrypted at rest",
    "Recordings, clips and reports are AES-GCM encrypted outside the database.",
  ],
  [
    "Owner-checked",
    "Every media, result and download request is checked against its owner.",
  ],
  [
    "No paths exposed",
    "API responses carry no filenames, paths or patient references.",
  ],
  [
    "Plaintext removed",
    "Temporary copies are deleted after each read or processing step.",
  ],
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

const heading =
  "text-balance text-[clamp(2.2rem,4.6vw,3.5rem)] font-semibold leading-[1.07] tracking-[-0.025em] text-(--l-ink)";
const lede =
  "text-pretty text-[19px] leading-[1.42] tracking-[-0.02em] text-(--l-muted)";

/** Render the public landing page for the hosted demo and project. */
export default function LandingPage() {
  return (
    <div
      id="landing-root"
      suppressHydrationWarning
      className={`landing ${inter.variable} ${mono.variable} ${hand.variable} min-h-dvh bg-(--l-bg) font-[-apple-system,BlinkMacSystemFont,"SF_Pro_Text",var(--font-inter),"Helvetica_Neue",sans-serif] text-(--l-ink) antialiased selection:bg-[#0071e3]/20 [--font-mono:var(--font-plex-mono)]`}
    >
      <script dangerouslySetInnerHTML={{ __html: THEME_BOOT }} />
      <IntroCurtain />
      <a className="skip-link" href="#landing-main">
        Skip to main content
      </a>

      <LandingHeader ctaLabel={CTA_LABEL} ctaHover={CTA_HOVER} />

      <main id="landing-main">
        {/* Hero: dark, with the EEG field behind; the app screens stay light. */}
        <section className="relative overflow-hidden bg-[#0b0f14] text-white">
          <SignalField className="pointer-events-none absolute inset-0 size-full" />
          <div className="epoch-rise relative mx-auto max-w-4xl px-5 pb-14 pt-32 text-center sm:pt-40">
            <p className="text-[21px] font-semibold tracking-[0.01em] text-white">
              Epoch
            </p>
            <h1 className="mt-3 text-balance text-[clamp(2.7rem,7vw,5rem)] font-semibold leading-[1.05] tracking-[-0.03em]">
              EEG review where every flag is{" "}
              <span className="relative inline-block whitespace-nowrap px-[0.12em]">
                <span className="epoch-window" aria-hidden />
                <span className="relative">checkable</span>
              </span>
            </h1>
            <p className="mx-auto mt-6 max-w-xl text-pretty text-[19px] leading-[1.42] tracking-[-0.02em] text-[#a1a1a6]">
              Epoch scores every four-second window of an EEG recording and puts
              each flag next to the signal and the video it came from, in one
              private case.
            </p>
            <div className="mt-9 flex flex-col items-stretch justify-center gap-3 sm:flex-row sm:items-center">
              <SlideTextButton
                href="/login"
                text={CTA_LABEL}
                hoverText={CTA_HOVER}
                variant="blue"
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
            <p className="mt-6 text-[13px] text-[#86868b]">
              Research prototype. Not a medical device.
              {IS_DEMO && (
                <>
                  {" "}
                  <span className="text-[#ffb340]">Hosted demo:</span> synthetic
                  development scores, reset on restart. Do not upload real
                  patient data.
                </>
              )}
            </p>
          </div>
          <div className="epoch-rise relative mx-auto max-w-6xl px-5 pb-24 [--rise-delay:0.18s]">
            <div className="relative overflow-hidden rounded-[28px] bg-white/[0.03] bg-[linear-gradient(rgba(255,255,255,0.05)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.05)_1px,transparent_1px)] ring-1 ring-white/10 backdrop-blur-[2px] [background-size:44px_44px] px-4 pt-10 sm:px-10 sm:pt-16">
              <Image
                src="/landing/viewer.webp"
                alt="The Epoch signal viewer showing twelve seconds of a bipolar EEG montage, with an overview of the whole recording above."
                width={2000}
                height={1250}
                priority
                sizes="(min-width: 1152px) 1000px, 94vw"
                className="relative mx-auto h-auto w-full rounded-t-[16px] border-[6px] border-b-0 border-white shadow-[0_0_0_1px_rgba(0,0,0,0.06),0_30px_60px_-30px_rgba(0,0,0,0.3)] "
              />
            </div>
            <p className="mt-4 text-center text-[13px] text-[#86868b]">
              Real screens from Epoch, showing a recording from the{" "}
              <a
                href="https://physionet.org/content/chbmit/1.0.0/"
                rel="noreferrer"
                target="_blank"
                className="underline decoration-white/30 underline-offset-2 hover:text-white"
              >
                CHB-MIT Scalp EEG Database
              </a>{" "}
              (PhysioNet, ODC-By 1.0).
            </p>
          </div>
        </section>

        {/* The old way: scroll-lit paragraph with paper artifacts. */}
        <OldWay />

        {/* Workspace: four tools as white cards on a mist band. */}
        <section
          id="workspace"
          aria-labelledby="workspace-heading"
          className="scroll-mt-14 bg-(--l-band) py-24 sm:py-32"
        >
          <div className="mx-auto max-w-6xl px-5">
            <Reveal>
              <h2 id="workspace-heading" className={`max-w-2xl ${heading}`}>
                Four tools around one recording
              </h2>
              <p className={`mt-4 max-w-lg ${lede}`}>
                Each picks up where the last left off, from the folder you
                choose to the clip you check against.
              </p>
            </Reveal>
            <div className="mt-14">
              <ToolColumns />
            </div>
          </div>
        </section>

        {/* One patient folder, one private case: two equal panels. */}
        <section
          aria-labelledby="folder-heading"
          className="mx-auto max-w-6xl px-5 py-24 sm:py-32"
        >
          <Reveal className="mx-auto max-w-2xl text-center">
            <h2 id="folder-heading" className={heading}>
              A patient folder goes in as one private case
            </h2>
            <p className={`mx-auto mt-5 max-w-md ${lede}`}>
              Recordings, an optional report and every camera clip land together
              and are encrypted on arrival.
            </p>
          </Reveal>
          <div className="mt-14 grid gap-5 lg:grid-cols-2">
            <Reveal className="flex min-h-[28rem] items-center rounded-[28px] bg-(--l-band) p-6 sm:p-10">
              <FolderAccordion />
            </Reveal>
            <Reveal
              delay={0.1}
              className="flex min-h-[28rem] items-center justify-center rounded-[28px] bg-(--l-band)"
            >
              <CaseFolder />
            </Reveal>
          </div>
        </section>

        {/* Privacy guarantees. */}
        <section
          id="privacy"
          aria-labelledby="privacy-heading"
          className="scroll-mt-14 py-24 sm:py-32"
        >
          <div className="mx-auto max-w-6xl px-5">
            <div className="grid items-center gap-10 lg:grid-cols-[1fr_1.15fr]">
              <Reveal>
                <h2 id="privacy-heading" className={heading}>
                  Every request is checked against its owner
                </h2>
                <p className={`mt-5 max-w-md ${lede}`}>
                  Files stay encrypted outside the database, and only the
                  account that uploaded a case can open any part of it.
                </p>
              </Reveal>
              <Reveal delay={0.1}>
                <dl className="border-t border-(--l-line)">
                  {PRIVACY.map(([term, detail]) => (
                    <div
                      key={term}
                      className="grid gap-1 border-b border-(--l-line) py-5 sm:grid-cols-[11rem_1fr] sm:gap-6"
                    >
                      <dt className="text-[17px] font-semibold tracking-[-0.02em] text-(--l-ink)">
                        {term}
                      </dt>
                      <dd className="text-[17px] leading-[1.47] tracking-[-0.02em] text-(--l-muted)">
                        {detail}
                      </dd>
                    </div>
                  ))}
                </dl>
              </Reveal>
            </div>
          </div>
        </section>

        {/* One metric story: a day of EEG down to the windows to read first. */}
        <section
          aria-label="A day of EEG, scored"
          className="bg-(--l-band) py-24 sm:py-32"
        >
          <Reveal className="mx-auto max-w-6xl px-5">
            <StatsStory />
          </Reveal>
        </section>

        <section
          id="faq"
          aria-labelledby="faq-heading"
          className="scroll-mt-14 py-24 sm:py-32"
        >
          <div className="mx-auto max-w-6xl px-5">
            <Reveal className="flex flex-wrap items-end justify-between gap-4">
              <h2 id="faq-heading" className={heading}>
                Questions
              </h2>
              <p className="text-[17px] text-(--l-muted)">
                Something else? Open an issue on{" "}
                <a
                  href={SOURCE_URL}
                  rel="noreferrer"
                  target="_blank"
                  className="text-(--l-link) hover:underline"
                >
                  GitHub
                </a>
                .
              </p>
            </Reveal>
            <Reveal className="mt-12">
              <FaqSigned items={FAQS} />
            </Reveal>
          </div>
        </section>

        <section className="bg-(--l-band) px-5 py-24 text-center sm:py-28">
          <Reveal>
            <h2 className={heading}>
              Open a case and check the flags yourself
            </h2>
            <StarBorder
              as="a"
              href="/login"
              theme="dark"
              color="#2997ff"
              radius={10}
              hover="lap"
              backgroundColor="#1d1d1f"
              textColor="#ffffff"
              borderColor="rgba(255,255,255,0.14)"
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

      <footer className="bg-(--l-band) text-[12px]">
        <div className="mx-auto grid max-w-6xl gap-10 border-t border-(--l-line) px-5 py-12 sm:grid-cols-[1.4fr_1fr_1fr]">
          <div>
            <EpochLogo className="text-[17px]" />
            <p className="mt-3 max-w-xs leading-5 text-(--l-muted)">
              Research use only. Epoch does not diagnose and is not a medical
              device.
            </p>
          </div>
          <FooterColumn
            title="Product"
            links={[
              [CTA_LABEL, "/login"],
              ["Workspace", "#workspace"],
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

function FooterColumn({
  title,
  links,
}: {
  title: string;
  links: readonly (readonly [string, string])[];
}) {
  return (
    <div>
      <p className="font-semibold text-(--l-ink)">{title}</p>
      <ul className="mt-3 space-y-2">
        {links.map(([label, href]) => (
          <li key={label}>
            {href.startsWith("http") ? (
              <a
                href={href}
                rel="noreferrer"
                target="_blank"
                className="text-(--l-muted) hover:text-(--l-ink)"
              >
                {label}
              </a>
            ) : (
              <Link
                href={href}
                className="text-(--l-muted) hover:text-(--l-ink)"
              >
                {label}
              </Link>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
