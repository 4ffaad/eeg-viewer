import type { Metadata } from "next";
import Link from "next/link";
import { ErrorScreen } from "@/components/ErrorScreen";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = { title: "Page not found" };

/** 404: the URL does not match a page, or a case was deleted or isn't yours. */
export default function NotFound() {
  return (
    <ErrorScreen
      code="404"
      kind="missing"
      title="There's nothing at this address"
      body={
        <>
          <p>
            The link may be mistyped, or it points to a case or recording that
            was deleted. Cases belonging to another account also show this page,
            so nobody can tell whether they exist.
          </p>
        </>
      }
      actions={
        <>
          <Button asChild size="lg">
            <Link href="/dashboard">Back to your cases</Link>
          </Button>
          <Button asChild size="lg" variant="outline">
            <Link href="/">Epoch home</Link>
          </Button>
        </>
      }
    />
  );
}
