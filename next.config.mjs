/** @type {import('next').NextConfig} */
const nextConfig = {
  // Isolate the build output dir via env so a production build can run on its
  // own port without clobbering a concurrent `next dev` (which keeps `.next`).
  distDir: process.env.NEXT_DIST_DIR || '.next',
  // Keep the middleware Location on the incoming loopback host. Next's URL
  // normalizer otherwise changes 127.0.0.1 to localhost and drops the session.
  skipMiddlewareUrlNormalize: true,
  // Which product this deployment shows (lib/brand.ts). Inlined at build so
  // client components read the same value the server does.
  env: { GLADOS_BRAND: process.env.GLADOS_BRAND ?? '' },
  experimental: {
    serverComponentsExternalPackages: ['better-sqlite3', 'node-ical', 'nodemailer'],
    // instrumentation.ts: warms the live-read caches at boot (lib/warm.ts) and starts the cron tick when GLADOS_CRON=1 (SPEC O7).
    instrumentationHook: true,
  },
};

export default nextConfig;
