"use client";

import "./globals.css";
import { ErrorScreen } from "@/components/ErrorScreen";
import { Button } from "@/components/ui/button";

/** Last-resort page when the root layout itself fails. Renders its own document. */
export default function GlobalError({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  return (
    <html lang="en">
      <body className="bg-canvas text-ink">
        <title>Epoch is unavailable</title>
        <main className="grid min-h-dvh place-items-center">
          <ErrorScreen
            code="500"
            kind="broken"
            title="Epoch couldn't start"
            body={
              <p>
                The app failed before it could load. Your data is not affected.
                Reload in a moment; if this persists, the service is likely down
                or restarting.
              </p>
            }
            reference={error.digest}
            actions={
              <>
                <Button size="lg" onClick={() => retry()}>
                  Try again
                </Button>
                <Button
                  size="lg"
                  variant="outline"
                  // A full reload: the root layout itself failed, so a client navigation would not help.
                  onClick={() => window.location.reload()}
                >
                  Reload the page
                </Button>
              </>
            }
          />
        </main>
      </body>
    </html>
  );
}
