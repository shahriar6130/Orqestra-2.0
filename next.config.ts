import type { NextConfig } from "next";

// Headers every response carries. No script policy yet (Next's own inline scripts need a nonce setup); these block the
// common attacks that do not need one: framing the app (clickjacking), MIME sniffing, leaking full URLs, and unused browser features.
const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'; base-uri 'self'; object-src 'none'" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), geolocation=(), payment=(), usb=(), microphone=(self)" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  ...(process.env.NODE_ENV === "production" ? [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" }] : []),
];

// Vercel's dashboard warns about (and some people cannot save) variables that start with NEXT_PUBLIC_, so the same setting
// can be given as SITE_MODE. A public demo (DEMO_SITE=1) needs the one-address mode anyway, so it turns it on by itself.
const siteMode = process.env.NEXT_PUBLIC_SITE_MODE || process.env.SITE_MODE || (process.env.DEMO_SITE === "1" ? "paths" : undefined);

const nextConfig: NextConfig = {
  ...(siteMode ? { env: { NEXT_PUBLIC_SITE_MODE: siteMode } } : {}),
  // A second dev server (for checks against a copy of the database) sets NEXT_DIST_DIR.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  ...(process.env.ORQESTRA_E2E_TSCONFIG ? { typescript: { tsconfigPath: process.env.ORQESTRA_E2E_TSCONFIG } } : {}),
  // Keep the dev-only badge away from the sidebar's collapse control.
  devIndicators: { position: "bottom-right" },
  poweredByHeader: false,
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
  async redirects() {
    return [
      { source: "/audience/:path*", destination: "/work/audience/:path*", permanent: true },
      // The interview used to live inside the jobs site; links already sent to candidates keep working.
      { source: "/jobs/me/interview/:applicationId", destination: "/interview/:applicationId", permanent: true },
    ];
  },
  // Branding logos may be up to 2 MB (setup-schema LOGO_MAX_BYTES); the default 1 MB would reject them.
  // The privacy notice and the model card results are read from disk at run time. Vercel only ships files it can trace, so name them or applying fails there.
  outputFileTracingIncludes: { "/**": ["./src/content/**/*", "./evals/results/**/*"] },
  // Pages already visited are kept in the browser for 30 s, so going back and forth between menu items is instant.
  // Anything that changes data (a saved form, a sent message) clears them, so a page never shows its own old change.
  experimental: { serverActions: { bodySizeLimit: "4mb" }, staleTimes: { dynamic: 30, static: 180 } },
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    // Piper's WebAssembly loader mentions Node's fs/path behind an environment check; the browser never takes that branch.
    resolveAlias: { fs: { browser: "./src/lib/voice/empty.ts" }, path: { browser: "./src/lib/voice/empty.ts" } },
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
