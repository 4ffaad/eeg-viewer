"use client";

import {
  AppleAccordionClose,
  AppleAccordionContent,
  AppleAccordionItem,
  AppleAccordionList,
  AppleAccordionNext,
  AppleAccordionPrevious,
  AppleAccordionRoot,
  AppleAccordionTrigger,
  AppleAccordionTriggerIcon,
} from "@/components/ncdai/apple-accordion";

/* What goes into one case, as pills that open into cards (ncdai, MIT). */

const PARTS = [
  {
    value: "recordings",
    label: "Recordings",
    title: "EDF archives or Nicolet .e folders",
    text: "Kept whole and encrypted: every channel, the timing, gaps and annotations.",
  },
  {
    value: "scores",
    label: "Scores",
    title: "One per four-second window",
    text: "Windows step two seconds at a time. A high score asks you to look; it is not a diagnosis.",
  },
  {
    value: "video",
    label: "Video",
    title: "Matched by clock metadata",
    text: "Clips line up with the recording on its own clock. Unmatched clips still play, with their status shown.",
  },
  {
    value: "report",
    label: "Report",
    title: "Optional, visible only to you",
    text: "Attach the source report if you have one. Deleting the case removes it with everything else.",
  },
];

const pill =
  "bg-(--l-card) shadow-none ring-black/[0.06] not-data-open:hover:bg-white/80 text-(--l-ink)";
const paddle =
  "bg-(--l-card) text-(--l-ink) shadow-sm ring-black/[0.08] hover:bg-white/80";

export function FolderAccordion() {
  return (
    <AppleAccordionRoot defaultValue="recordings" className="flex gap-4">
      <div className="flex flex-col gap-2 pt-1">
        <AppleAccordionPrevious className={paddle} />
        <AppleAccordionNext className={paddle} />
        <AppleAccordionClose className={paddle} />
      </div>
      <AppleAccordionList className="min-h-[19rem] flex-1">
        {PARTS.map((part) => (
          <AppleAccordionItem
            key={part.value}
            value={part.value}
            className={pill}
          >
            <AppleAccordionTrigger className="text-(--l-ink)">
              <AppleAccordionTriggerIcon className="text-[#0071e3]" />
              {part.label}
            </AppleAccordionTrigger>
            <AppleAccordionContent className="text-(--l-muted)">
              <p className="text-[17px] leading-[1.47] tracking-[-0.02em]">
                <strong className="font-semibold text-(--l-ink)">
                  {part.title}.
                </strong>{" "}
                {part.text}
              </p>
            </AppleAccordionContent>
          </AppleAccordionItem>
        ))}
      </AppleAccordionList>
    </AppleAccordionRoot>
  );
}
