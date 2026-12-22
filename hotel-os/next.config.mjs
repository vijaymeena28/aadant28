// Content-Security-Policy (neeche headers mein) — nayi bahar ki service jodo toh yahan uska domain bhi jodna
const CSP = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' https://*.razorpay.com https://connect.facebook.net",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https://*.vercel-storage.com https://i.ytimg.com https://*.razorpay.com https://www.facebook.com",
  "font-src 'self' data:",
  "connect-src 'self' https://*.razorpay.com https://vercel.com https://*.vercel-storage.com https://connect.facebook.net https://www.facebook.com",
  // google.com = business ki apni website (/site/<name>) ke "Find us" ka naksha
  "frame-src https://*.razorpay.com https://www.youtube-nocookie.com https://www.youtube.com https://www.google.com",
  "media-src 'self' blob: data:",
  "worker-src 'self' blob:",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self' https://*.razorpay.com",
  "frame-ancestors 'self'",
].join("; ");

/** @type {import('next').NextConfig} */
const nextConfig = {
  // aadant28.in/hotel/... — restro-os ka rewrite yahan bhejta hai (src/lib/base-path.ts bhi dekho)
  basePath: "/hotel",
  // Alag folder mein build (dev server chalte hue bhi) — NEXT_DIST_DIR=.next-build
  distDir: process.env.NEXT_DIST_DIR || ".next",

  // Excel wala package (exceljs) apne andar unzipper laata hai; uska Amazon S3 wala hissa ek aisa package
  // maangta hai jo install nahi (hum use nahi karte) — build ke liye use khali maan lo
  webpack: (config) => {
    config.resolve.alias = { ...config.resolve.alias, "@aws-sdk/client-s3": false };
    return config;
  },

  // Basic security headers — clickjacking (doosri site iframe mein khole) aur MIME sniffing se bachav
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          // CSP — page sirf apni site + in jagahon se script / photo / video / connection le sakta hai; koi bahar ka script ghus bhi jaaye toh
          // anjaan site pe data nahi bhej sakta. Razorpay = payment, connect.facebook.net/facebook.com = Meta Pixel, YouTube = training video,
          // vercel.com + vercel-storage.com = photo upload / photos. Next.js ke apne inline script ke liye 'unsafe-inline' (nonce lagane se har page dynamic banta — dheema)
          { key: "Content-Security-Policy", value: CSP },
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
