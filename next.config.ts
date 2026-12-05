import type { NextConfig } from "next";

// Next.js App Router streams RSC payloads via inline <script> tags, and a few
// components use inline style attributes — so script-src/style-src need
// 'unsafe-inline' rather than a strict nonce setup. Everything else is locked
// down to same-origin — all icons are bundled via lucide-react rather than
// loaded from a third-party CDN, so no external script/connect origins are needed.
// 'unsafe-eval' is dev-only — React's dev mode uses eval() for its debugging
// overlay; it never does in production, so prod keeps the stricter policy.
// Recap photos and clips are served from this site's public Vercel Blob store.
const BLOB_FILES = "https://*.public.blob.vercel-storage.com";

// Meta's pixel (Kadavu's ads) is loaded by the home page and the flagship registration page only. Public pages all
// allow its two addresses because moving between pages inside the site keeps the first page's rules. Admin does not.
const META_SCRIPT = " https://connect.facebook.net";
const META_EVENTS = " https://www.facebook.com";

// The live quiz's second route to the server is the site's other web address (see src/components/live/liveClient.ts).
// LIVE_TWINS_LOCAL is only set when trying that out on a laptop.
const LIVE_TWINS = ` https://itsolamco.in https://itsolamco.vercel.app${process.env.LIVE_TWINS_LOCAL === "1" ? " http://localhost:* http://127.0.0.1:*" : ""}`;

const buildCsp = (metaPixel: boolean) =>
  [
    "default-src 'self'",
    `script-src 'self' 'unsafe-inline'${process.env.NODE_ENV !== "production" ? " 'unsafe-eval'" : ""}${metaPixel ? META_SCRIPT : ""}`,
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' data: ${BLOB_FILES}${metaPixel ? META_EVENTS : ""}`,
    `media-src 'self' ${BLOB_FILES}`,
    "font-src 'self' data:",
    // Recap photos and clips are uploaded from the admin's browser straight to Vercel Blob.
    `connect-src 'self' https://vercel.com https://*.blob.vercel-storage.com${LIVE_TWINS}${metaPixel ? META_EVENTS : ""}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; ");

// The pitch pages (/orb, /kadavu) are self-contained pages that load their fonts from Google Fonts.
// Their rules sit after the general one below, so for these paths only they replace the policy.
const pitchCsp = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' data: https://fonts.gstatic.com",
  "img-src 'self' data:",
  "media-src 'self'",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'none'",
  "frame-ancestors 'none'",
].join("; ");

const nextConfig: NextConfig = {
  // Next.js's dev server only auto-allows localhost and the hostname it was
  // started with; any other origin (e.g. testing over the LAN IP on a phone)
  // gets its dev-only endpoints — including the HMR websocket — silently
  // blocked. That makes the HMR client fail to connect and fall back to
  // reload loops, which look exactly like "buttons don't work": the page
  // keeps resetting itself before a click can register. Only matters in dev.
  allowedDevOrigins: ["192.168.29.190", "192.168.29.191"],
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Content-Security-Policy", value: buildCsp(false) },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
      {
        source: "/((?!admin|api).*)",
        headers: [{ key: "Content-Security-Policy", value: buildCsp(true) }],
      },
      {
        source: "/orb/:path*",
        headers: [
          { key: "Content-Security-Policy", value: pitchCsp },
          { key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" },
        ],
      },
      {
        source: "/kadavu/:path*",
        headers: [
          { key: "Content-Security-Policy", value: pitchCsp },
          { key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" },
        ],
      },
    ];
  },
};

export default nextConfig;
