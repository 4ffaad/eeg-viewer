"use client";

import { useSyncExternalStore } from "react";
import { motion } from "motion/react";
import { LANDING_THEME_KEY } from "./theme";

/*
 * Light/dark switch for the public landing page only (the signed-in
 * workspace stays light). The icon and the circular reveal through the View
 * Transition API are adapted from Skiper UI "Theme toggle btn" (skiper26) by
 * @gurvinder-singh02, https://skiper-ui.com, itself inspired by
 * rudrodip/theme-toggle-effect. Attribution to Skiper UI is required for the
 * free version. Reduced motion switches instantly.
 */

type Theme = "light" | "dark";

function root() {
  return document.getElementById("landing-root");
}

function readTheme(): Theme {
  return root()?.dataset.theme === "dark" ? "dark" : "light";
}

function subscribe(onChange: () => void) {
  const node = root();
  if (!node) return () => {};
  const observer = new MutationObserver(onChange);
  observer.observe(node, { attributes: true, attributeFilter: ["data-theme"] });
  return () => observer.disconnect();
}

export function ThemeToggle({ className = "" }: { className?: string }) {
  const theme = useSyncExternalStore(subscribe, readTheme, () => "light");

  const toggle = (event: React.MouseEvent<HTMLButtonElement>) => {
    const next: Theme = theme === "dark" ? "light" : "dark";
    const apply = () => {
      const node = root();
      if (node) node.dataset.theme = next;
      try {
        localStorage.setItem(LANDING_THEME_KEY, next);
      } catch {}
    };
    const reduce = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    if (!document.startViewTransition || reduce) return apply();

    const x = event.clientX;
    const y = event.clientY;
    const radius = Math.hypot(
      Math.max(x, innerWidth - x),
      Math.max(y, innerHeight - y),
    );
    document.startViewTransition(apply).ready.then(() => {
      document.documentElement.animate(
        {
          clipPath: [
            `circle(0px at ${x}px ${y}px)`,
            `circle(${radius}px at ${x}px ${y}px)`,
          ],
        },
        {
          duration: 650,
          easing: "cubic-bezier(0.22, 1, 0.36, 1)",
          pseudoElement: "::view-transition-new(root)",
        },
      );
    });
  };

  const dark = theme === "dark";
  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={dark ? "Switch to light theme" : "Switch to dark theme"}
      aria-pressed={dark}
      className={`grid size-9 place-items-center rounded-full transition-[scale] active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0071e3] ${className}`}
    >
      <svg viewBox="0 0 240 240" className="size-6" aria-hidden>
        <motion.g
          animate={{ rotate: dark ? -180 : 0 }}
          transition={{ ease: "easeInOut", duration: 0.5 }}
          style={{ originX: "120px", originY: "120px" }}
        >
          <path
            d="M120 67.5C149.25 67.5 172.5 90.75 172.5 120C172.5 149.25 149.25 172.5 120 172.5"
            fill="currentColor"
          />
          <path
            d="M120 67.5C90.75 67.5 67.5 90.75 67.5 120C67.5 149.25 90.75 172.5 120 172.5"
            fill="currentColor"
            opacity="0.25"
          />
        </motion.g>
        <motion.path
          animate={{ rotate: dark ? 180 : 0 }}
          transition={{ ease: "easeInOut", duration: 0.5 }}
          style={{ originX: "120px", originY: "120px" }}
          d="M120 3.75C55.5 3.75 3.75 55.5 3.75 120C3.75 184.5 55.5 236.25 120 236.25C184.5 236.25 236.25 184.5 236.25 120C236.25 55.5 184.5 3.75 120 3.75ZM120 214.5V172.5C90.75 172.5 67.5 149.25 67.5 120C67.5 90.75 90.75 67.5 120 67.5V25.5C172.5 25.5 214.5 67.5 214.5 120C214.5 172.5 172.5 214.5 120 214.5Z"
          fill="currentColor"
        />
      </svg>
    </button>
  );
}
