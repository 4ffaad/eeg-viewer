"use client";

import Link from "next/link";
import { ErrorScreen } from "@/components/ErrorScreen";
import { Button } from "@/components/ui/button";

/**
 * Runtime error inside a page. The message is never shown: in production it is
 * a generic string anyway, and it could carry details we must not expose.
 */
export default function ErrorPage({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  return (
    <ErrorScreen
      code="500"
      kind="broken"
      title="This page stopped working"
      body={
        <p>
          Something failed while loading this screen. Your files and results are
          stored separately and are not affected. Try again; if it keeps
          happening, the service may be restarting.
        </p>
      }
      reference={error.digest}
      actions={
        <>
          <Button size="lg" onClick={() => retry()}>
            Try again
          </Button>
          <Button asChild size="lg" variant="outline">
            <Link href="/dashboard">Back to your cases</Link>
          </Button>
        </>
      }
    />
  );
}
