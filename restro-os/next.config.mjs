/** @type {import('next').NextConfig} */
const nextConfig = {
  // Alag folder mein build (dev server chalte hue bhi) — NEXT_DIST_DIR=.next-build
  distDir: process.env.NEXT_DIST_DIR || ".next",

  // Hotel alag app (../hotel-os, basePath "/hotel") — aadant28.in/hotel/... wahan chala jaata hai.
  // Live pe HOTEL_OS_URL = hotel-os ke Vercel project ka URL; laptop pe hotel-os port 3001 pe.
  async rewrites() {
    const hotel = process.env.HOTEL_OS_URL || "http://localhost:3001";
    return [
      { source: "/hotel", destination: `${hotel}/hotel` },
      { source: "/hotel/:path*", destination: `${hotel}/hotel/:path*` },
    ];
  },

  // Basic security headers — clickjacking (doosri site iframe mein khole) aur MIME sniffing se bachav
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Content-Security-Policy", value: "frame-ancestors 'self'" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        ],
      },
    ];
  },
};

export default nextConfig;
