/**
 * Slide Text Button, adapted from kokonutui (MIT, @kokonut-labs,
 * https://kokonutui.com). The label slides up to reveal `hoverText` on hover
 * or keyboard focus. Adapted for Epoch: accent/light/ghost variants on dark,
 * optional trailing icon, external links open in a new tab.
 */

import type { ReactNode } from "react";
import Link from "next/link";
import { cn } from "@/lib/utils";

interface SlideTextButtonProps
  extends React.AnchorHTMLAttributes<HTMLAnchorElement> {
  text: string;
  hoverText?: string;
  href: string;
  variant?: "accent" | "light" | "ghost";
  icon?: ReactNode;
}

const VARIANTS = {
  accent:
    "bg-[#4c9aff] text-[#05070a] hover:bg-[#6aacff] focus-visible:outline-[#4c9aff]",
  light:
    "bg-[#eef2f7] text-[#05070a] hover:bg-white focus-visible:outline-[#4c9aff]",
  ghost:
    "border border-white/15 text-[#eef2f7] hover:bg-white/5 focus-visible:outline-[#4c9aff]",
} as const;

export function SlideTextButton({
  text,
  hoverText,
  href,
  variant = "accent",
  icon,
  className,
  ...props
}: SlideTextButtonProps) {
  const external = href.startsWith("http");
  const label = (value: string, hidden = false) => (
    <span
      aria-hidden={hidden || undefined}
      className={cn(
        "col-start-1 row-start-1 flex items-center gap-2 transition-opacity duration-200",
        hidden
          ? "translate-y-full opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100"
          : "group-hover:opacity-0 group-focus-visible:opacity-0",
      )}
    >
      {value}
      {icon}
    </span>
  );
  return (
    <Link
      href={href}
      {...(external ? { target: "_blank", rel: "noreferrer" } : {})}
      className={cn(
        "group relative inline-flex h-11 items-center justify-center overflow-hidden rounded-[10px] px-6 text-[15px] font-medium tracking-[-0.01em] transition-[background-color,scale] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] focus-visible:outline-2 focus-visible:outline-offset-4 active:scale-[0.97] motion-reduce:active:scale-100",
        VARIANTS[variant],
        className,
      )}
      {...props}
    >
      <span className="grid justify-items-center transition-transform duration-200 ease-[cubic-bezier(0.77,0,0.175,1)] group-hover:-translate-y-full group-focus-visible:-translate-y-full motion-reduce:transition-none">
        {label(text)}
        {label(hoverText ?? text, true)}
      </span>
    </Link>
  );
}
