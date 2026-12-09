/** @type {import('next').NextConfig} */
const nextConfig = {
  // Alag folder mein build (dev server chalte hue bhi) — NEXT_DIST_DIR=.next-build
  distDir: process.env.NEXT_DIST_DIR || ".next",

  // CSS seedha HTML ke andar (alag CSS file ka wait nahi) — page jaldi dikhta hai (PageSpeed: render-blocking)
  experimental: { inlineCss: true },

  // Hotel alag app (../hotel-os, basePath "/hotel") — aadant28.in/hotel/... wahan chala jaata hai.
  // Live pe HOTEL_OS_URL = hotel-os ke Vercel project ka URL; laptop pe hotel-os port 3001 pe.
  async rewrites() {
    const hotel = process.env.HOTEL_OS_URL || "http://localhost:3001";
    // Billiard alag app (../billiard-os, basePath "/billiard") — live pe BILLIARD_OS_URL, laptop pe port 3002
    const billiard = process.env.BILLIARD_OS_URL || "http://localhost:3002";
    // Gym alag app (../gym-os, basePath "/gym") — live pe GYM_OS_URL, laptop pe port 3003
    const gym = process.env.GYM_OS_URL || "http://localhost:3003";
    return [
      { source: "/hotel", destination: `${hotel}/hotel` },
      { source: "/hotel/:path*", destination: `${hotel}/hotel/:path*` },
      { source: "/billiard", destination: `${billiard}/billiard` },
      { source: "/billiard/:path*", destination: `${billiard}/billiard/:path*` },
      { source: "/gym", destination: `${gym}/gym` },
      { source: "/gym/:path*", destination: `${gym}/gym/:path*` },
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
          // Browser ko batao: mic / location / USB ye site kabhi nahi maangti; camera sirf apni site ko (hotel ID photo) — doosri site ka iframe maang hi nahi sakta
          { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=(), usb=()" },
        ],
      },
    ];
  },
};

export default nextConfig;
