"use client";

import dynamic from "next/dynamic";

// The Folder derives its colours in the browser, so render it client-only to
// avoid a hydration mismatch.
const Folder = dynamic(() => import("@/components/react-bits/Folder"), {
  ssr: false,
  loading: () => <div className="h-[226px] w-[258px]" aria-hidden />,
});

/*
 * React Bits Folder holding one synthetic case. Click (or press Enter on) the
 * folder to fan out its contents; each paper is a tiny drawing, not real data.
 */

function Paper({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex h-full flex-col gap-2 p-3 text-left text-[#0b1220]">
      <span className="text-[13px] font-medium leading-tight">{title}</span>
      <div className="mt-auto">{children}</div>
    </div>
  );
}

const ITEMS = [
  <Paper key="eeg" title="EDF recording">
    <svg viewBox="0 0 100 40" className="w-full" aria-hidden>
      {[8, 20, 32].map((y, i) => (
        <path
          key={y}
          d={`M0 ${y} Q8 ${y - 5} 16 ${y} T32 ${y} T48 ${y + i} T64 ${y} T80 ${y - 2} T100 ${y}`}
          fill="none"
          stroke="#1f6feb"
          strokeWidth="1.2"
        />
      ))}
    </svg>
  </Paper>,
  <Paper key="flags" title="3 flagged windows">
    <div className="flex h-8 items-end gap-0.5">
      {[20, 30, 25, 80, 95, 70, 30, 20].map((h, i) => (
        <span
          key={i}
          className={`flex-1 rounded-[2px] ${h > 50 ? "bg-[#1f6feb]" : "bg-[#1f6feb]/25"}`}
          style={{ height: `${h}%` }}
        />
      ))}
    </div>
  </Paper>,
  <Paper key="video" title="Camera 1 · 12 clips">
    <div className="grid grid-cols-3 gap-1">
      {[0, 1, 2].map((i) => (
        <span key={i} className="aspect-video rounded-[3px] bg-[#0b1220]/80" />
      ))}
    </div>
  </Paper>,
  <Paper key="report" title="Optional report">
    <div className="space-y-1">
      {[100, 85, 92, 60].map((w, i) => (
        <span
          key={i}
          className="block h-1 rounded-full bg-[#0b1220]/15"
          style={{ width: `${w}%` }}
        />
      ))}
    </div>
  </Paper>,
];

export function CaseFolder() {
  return (
    <Folder
      items={ITEMS}
      label="Demo case 01"
      theme="light"
      color="#1f6feb"
      paperColor="#ffffff"
      layout="spread"
      size={1.15}
      tabPosition="left"
      draggable={false}
      zoomOnClick={false}
    />
  );
}
