import type { Metadata } from "next";

// Member page — apna manifest (Home Screen pe add karo toh yahi page khule; iPhone pe reminder notification ke liye zaroori)
export async function generateMetadata({ params }: { params: Promise<{ token: string }> }): Promise<Metadata> {
  const { token } = await params;
  return {
    manifest: `/gym/api/public/gym/manifest?t=${encodeURIComponent(token)}`,
    appleWebApp: { capable: true, title: "My Gym", statusBarStyle: "default" },
  };
}

export default function MemberLayout({ children }: { children: React.ReactNode }) {
  return children;
}
