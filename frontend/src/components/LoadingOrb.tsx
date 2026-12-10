"use client";

import { BackendLoader } from "./BackendLoader";

/** Inline wait state for screens loading a record from the backend. */
export function LoadingOrb({
  label,
  className = "",
}: {
  label: string;
  /** Kept for existing callers; the loader has one look. */
  state?: string;
  size?: number;
  className?: string;
}) {
  return <BackendLoader label={label} layout="inline" className={className} />;
}
