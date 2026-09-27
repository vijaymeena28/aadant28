import { Logo } from "@/components/Logo";

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-gradient-to-br from-orange-50 via-white to-orange-50 flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <div className="inline-flex mb-2">
            <Logo size={44} />
          </div>
          <p className="text-gray-500 text-sm">Restaurant Management Platform</p>
        </div>
        {children}
      </div>
    </div>
  );
}