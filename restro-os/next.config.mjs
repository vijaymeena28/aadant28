/** @type {import('next').NextConfig} */
const nextConfig = {
  // Alag folder mein build (dev server chalte hue bhi) — NEXT_DIST_DIR=.next-build
  distDir: process.env.NEXT_DIST_DIR || ".next",
};

export default nextConfig;
