import type { Metadata } from "next";
import Link from "next/link";
import { EpochLogo } from "@/components/brand/EpochLogo";
import { SignalField } from "@/components/landing/SignalField";
import { SlideTextButton } from "@/components/ui/slide-text-button";

export const metadata: Metadata = { title: "Page not found" };

/**
 * 404, full screen: the URL does not match a page, or a case was deleted or
 * isn't yours. Layout after React Bits Pro "404 - 2"; written here.
 */
export default function NotFound() {
  return (
    <main className="relative grid min-h-dvh place-items-center overflow-hidden bg-[#0b0f14] px-5 text-center text-white">
      <SignalField className="pointer-events-none absolute inset-0 size-full opacity-70" />
      <Link
        href="/"
        aria-label="Epoch home"
        className="absolute left-5 top-5 text-[18px] sm:left-8 sm:top-6"
      >
        <EpochLogo />
      </Link>
      <div className="relative max-w-xl">
        <p className="text-[clamp(7rem,24vw,14rem)] font-semibold leading-none tracking-[-0.05em] tabular-nums">
          4
          <span className="relative inline-block px-[0.04em]">
            <span
              aria-hidden
              className="absolute inset-[0.06em_-0.02em] rounded-[0.08em] border-[3px] border-dashed border-[#e3b341]/80 bg-[#e3b341]/[0.08]"
            />
            <span className="relative">0</span>
          </span>
          4
        </p>
        <h1 className="mt-6 text-balance text-[clamp(1.6rem,3.4vw,2.25rem)] font-semibold tracking-[-0.02em]">
          There&apos;s nothing at this address
        </h1>
        <p className="mx-auto mt-4 max-w-md text-pretty text-[17px] leading-[1.47] text-[#a1a1a6]">
          The link may be mistyped, or it points to a case or recording that was
          deleted. Cases belonging to another account also show this page, so
          nobody can tell whether they exist.
        </p>
        <div className="mt-9 flex flex-col items-center justify-center gap-3 sm:flex-row">
          <SlideTextButton
            href="/"
            text="Back to Epoch"
            hoverText="Go home"
            variant="blue"
          />
          <SlideTextButton
            href="/dashboard"
            text="Your cases"
            hoverText="Open the dashboard"
            variant="ghost"
          />
        </div>
      </div>
    </main>
  );
}
