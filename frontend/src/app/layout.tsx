import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { AppShell } from "@/components/AppShell";
import "./globals.css";
export const metadata: Metadata = {
  applicationName: "Epoch",
  title: {
    default: "Epoch · VEEG Analysis & Video Privacy",
    template: "%s · Epoch",
  },
  description:
    "A premium research workspace for privacy-aware VEEG analysis and integrated patient-video model review.",
  authors: [{ name: "Epoch Project Group" }],
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  colorScheme: "light",
  themeColor: "#ffffff",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body>
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
