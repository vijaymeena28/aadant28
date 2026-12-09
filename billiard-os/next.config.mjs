/** @type {import('next').NextConfig} */
const nextConfig = {
  // aadant28.in/billiard/... — restro-os ka rewrite yahan bhejta hai (src/lib/base-path.ts bhi dekho)
  basePath: "/billiard",
  // Alag folder mein build (dev server chalte hue bhi) — NEXT_DIST_DIR=.next-build
  distDir: process.env.NEXT_DIST_DIR || ".next",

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
