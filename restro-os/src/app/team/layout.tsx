import type { Metadata } from "next";

// AADANT28 ki team ka hissa — search engine mein nahi
export const metadata: Metadata = {
  title: "Team Login",
  robots: { index: false, follow: false },
};

export default function TeamRootLayout({ children }: { children: React.ReactNode }) {
  return children;
}
