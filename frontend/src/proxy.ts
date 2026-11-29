import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

// Headers the backend trusts only alongside the shared edge secret.
const EDGE_SECRET_HEADER = "x-mds01-edge-secret";
const CLIENT_IP_HEADER = "x-mds01-client-ip";

/**
 * Prove to the hosted backend that an /api request came through this site.
 *
 * The /api/* rewrite in next.config.mjs forwards to the backend origin, which
 * is also reachable directly. When EDGE_SHARED_SECRET is set (the same value
 * on both services), this adds it to the forwarded request together with the
 * client address the hosting edge reported. Browser-supplied copies of both
 * headers are always removed, so a caller can neither forge the secret nor
 * choose the address used for rate limiting.
 */
export function proxy(request: NextRequest) {
  const headers = new Headers(request.headers);
  headers.delete(EDGE_SECRET_HEADER);
  headers.delete(CLIENT_IP_HEADER);

  const secret = process.env.EDGE_SHARED_SECRET?.trim();
  if (secret) {
    headers.set(EDGE_SECRET_HEADER, secret);
    // Vercel sets x-real-ip and x-forwarded-for itself and overwrites any
    // client-supplied values, so on Vercel these are the edge's view.
    const clientIp =
      request.headers.get("x-real-ip")?.trim() ||
      request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
    if (clientIp) headers.set(CLIENT_IP_HEADER, clientIp);
  }

  return NextResponse.next({ request: { headers } });
}

export const config = {
  matcher: "/api/:path*",
};
