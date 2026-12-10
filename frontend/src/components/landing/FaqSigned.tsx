"use client";

import { useId, useState } from "react";

/*
 * Question list beside one answer pane, signed by the project. Pattern after
 * React Bits Pro "FAQ 11"; written here, no code copied. Works as a tab list:
 * arrow keys move between questions.
 */

export function FaqSigned({
  items,
}: {
  items: readonly (readonly [string, string])[];
}) {
  const [active, setActive] = useState(0);
  const id = useId();

  const onKey = (event: React.KeyboardEvent, index: number) => {
    const step =
      event.key === "ArrowDown" ? 1 : event.key === "ArrowUp" ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    const next = (index + step + items.length) % items.length;
    setActive(next);
    document.getElementById(`${id}-q${next}`)?.focus();
  };

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_1.15fr]">
      <div
        role="tablist"
        aria-orientation="vertical"
        className="flex flex-col gap-1"
      >
        {items.map(([question], index) => (
          <button
            key={question}
            id={`${id}-q${index}`}
            type="button"
            role="tab"
            aria-selected={index === active}
            aria-controls={`${id}-answer`}
            tabIndex={index === active ? 0 : -1}
            onClick={() => setActive(index)}
            onKeyDown={(event) => onKey(event, index)}
            className="flex items-center gap-4 rounded-[14px] px-4 py-3.5 text-left text-[17px] tracking-[-0.02em] text-(--l-muted) transition-colors hover:text-(--l-ink) aria-selected:bg-(--l-band) aria-selected:font-semibold aria-selected:text-(--l-ink) focus-visible:outline-2 focus-visible:outline-[#0071e3]"
          >
            <span className="w-6 text-[13px] font-medium tabular-nums text-(--l-muted)">
              {String(index + 1).padStart(2, "0")}
            </span>
            {question}
          </button>
        ))}
      </div>
      <div
        id={`${id}-answer`}
        role="tabpanel"
        aria-labelledby={`${id}-q${active}`}
        className="flex min-h-[18rem] flex-col rounded-[28px] bg-(--l-band) p-8 sm:p-10"
      >
        <p
          key={active}
          className="epoch-fade text-pretty text-[21px] leading-[1.45] tracking-[-0.02em] text-(--l-ink)"
        >
          {items[active][1]}
        </p>
        <div className="mt-auto flex items-center gap-3 border-t border-(--l-line) pt-5">
          <span className="font-[family-name:var(--font-hand)] text-[26px] leading-none text-(--l-ink)">
            Epoch team
          </span>
          <span className="text-[13px] text-(--l-muted)">
            MDS01 research project
          </span>
        </div>
      </div>
    </div>
  );
}
