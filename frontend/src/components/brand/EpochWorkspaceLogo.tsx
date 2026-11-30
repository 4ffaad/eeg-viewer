import { EpochMark } from "./EpochLogo";

type EpochWorkspaceLogoProps = {
  context?: "workspace" | "review" | "eeg" | "video" | "detection";
};

/** Render the Epoch Half-step mark and wordmark with the current workspace area. */
export function EpochWorkspaceLogo({
  context = "eeg",
}: EpochWorkspaceLogoProps) {
  return (
    <span className="logo-link group/logo inline-flex min-w-0 items-center gap-3">
      <EpochMark
        className="logo-mark size-10 text-ink"
        accent="var(--color-teal, #3978bd)"
      />
      <span className="min-w-0 leading-none">
        <span className="block text-[1.05rem] font-semibold tracking-[-0.04em] text-ink">
          epoch
        </span>
        <span className="mt-1 block truncate text-[0.57rem] font-semibold uppercase tracking-[0.14em] text-ink-faint">
          {context === "detection"
            ? "Video Detection"
            : context === "video"
              ? "Video Privacy"
              : context === "review"
                ? "Patient Review"
                : context === "workspace"
                  ? "Analysis Workspace"
                  : "VEEG Research"}
        </span>
      </span>
    </span>
  );
}
