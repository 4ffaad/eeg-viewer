// Hosted demo: proxy /api/* to the backend so the browser sees one origin and
// the SameSite=Lax session cookie stays first-party. Unset locally.
const demoApiOrigin = process.env.DEMO_API_ORIGIN?.replace(/\/$/, "");
if (demoApiOrigin && !demoApiOrigin.startsWith("https://")) {
  throw new Error("DEMO_API_ORIGIN must be an https:// origin.");
}

/** @type {import('next').NextConfig} */
const nextConfig = {
  async rewrites() {
    if (!demoApiOrigin) return [];
    // Plain array = afterFiles, so local Next.js route handlers still win.
    return [
      {
        source: "/api/:path*",
        destination: `${demoApiOrigin}/api/:path*`,
      },
    ];
  },
  reactStrictMode: true,
  poweredByHeader: false,
  devIndicators: false,
  allowedDevOrigins: ["127.0.0.1", "localhost"],
  distDir: process.env.NEXT_DIST_DIR ?? ".next",
  typescript: {
    tsconfigPath: process.env.NEXT_TSCONFIG_PATH ?? "tsconfig.json",
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          {
            key: "Content-Security-Policy",
            value: "frame-ancestors 'none'; base-uri 'self'; object-src 'none'",
          },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=()",
          },
        ],
      },
    ];
  },
};

export default nextConfig;
