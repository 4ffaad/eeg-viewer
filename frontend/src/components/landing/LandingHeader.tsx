"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { motion } from "motion/react";
import { EpochLogo } from "@/components/brand/EpochLogo";
import { SlideTextButton } from "@/components/ui/slide-text-button";
import { ThemeToggle } from "./ThemeToggle";

/*
 * Marketing header: transparent over the dark hero, solid once the page
 * scrolls, links truly centred (three-column grid) with a pill that glides
 * to the hovered or current section. Pattern after uiarc "site-header"
 * (centered variant); written here, no code copied.
 */

const NAV = [
  ["Workspace", "workspace"],
  ["Privacy", "privacy"],
  ["FAQ", "faq"],
] as const;

export function LandingHeader({
  ctaLabel,
  ctaHover,
}: {
  ctaLabel: string;
  ctaHover: string;
}) {
  const [solid, setSolid] = useState(false);
  const [current, setCurrent] = useState<string | null>(null);
  const [hovered, setHovered] = useState<string | null>(null);

  useEffect(() => {
    const onScroll = () => setSolid(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries)
          if (entry.isIntersecting) setCurrent(entry.target.id);
      },
      { rootMargin: "-45% 0px -50% 0px" },
    );
    for (const [, id] of NAV) {
      const node = document.getElementById(id);
      if (node) observer.observe(node);
    }
    return () => {
      window.removeEventListener("scroll", onScroll);
      observer.disconnect();
    };
  }, []);

  const pill = hovered ?? current;

  return (
    <header
      data-solid={solid || undefined}
      className="group/header fixed inset-x-0 top-0 z-40 text-white transition-[background-color,color,border-color] duration-300 data-solid:border-b data-solid:border-(--l-hair) data-solid:bg-(--l-bg)/80 data-solid:text-(--l-ink) data-solid:backdrop-blur-xl data-solid:backdrop-saturate-150"
    >
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-5 md:grid md:grid-cols-[1fr_auto_1fr]">
        <Link
          href="/"
          aria-label="Epoch home"
          className="justify-self-start text-[18px]"
        >
          <EpochLogo animate />
        </Link>
        <nav
          aria-label="Sections"
          className="hidden md:block"
          onMouseLeave={() => setHovered(null)}
        >
          <ul className="hidden items-center gap-1 rounded-full p-1 text-[13px] ring-1 ring-current/10 md:flex">
            {NAV.map(([label, id]) => (
              <li key={id} className="relative">
                {pill === id && (
                  <motion.span
                    layoutId="landing-nav-pill"
                    className="absolute inset-0 rounded-full bg-current/10"
                    transition={{ type: "spring", bounce: 0.2, duration: 0.45 }}
                  />
                )}
                <a
                  href={`#${id}`}
                  aria-current={current === id ? "true" : undefined}
                  onMouseEnter={() => setHovered(id)}
                  onFocus={() => setHovered(id)}
                  onBlur={() => setHovered(null)}
                  className="relative block rounded-full px-4 py-1.5 opacity-80 transition-opacity hover:opacity-100 aria-[current]:opacity-100 focus-visible:outline-2 focus-visible:outline-[#0071e3]"
                >
                  {label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <div className="flex items-center gap-2 justify-self-end">
          <ThemeToggle />
          <SlideTextButton
            href="/login"
            text={ctaLabel}
            hoverText={ctaHover}
            variant="blue"
            className="h-8 px-3.5 text-[13px]"
          />
        </div>
      </div>
    </header>
  );
}
