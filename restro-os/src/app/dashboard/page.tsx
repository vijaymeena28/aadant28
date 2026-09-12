import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";

export default async function DashboardPage() {
  const session = await getSession();

  if (!session.userId) {
    redirect("/login");
  }

  return (
    <div className="min-h-screen bg-gray-50 p-8">
      <div className="max-w-4xl mx-auto">
        <h1 className="text-3xl font-bold text-gray-900 mb-2">
          Welcome, {session.name}! 👋
        </h1>
        <p className="text-gray-500 mb-8">
          Your restaurant dashboard is coming soon.
        </p>

        <div className="bg-white rounded-xl border border-gray-200 p-6">
          <h2 className="font-semibold text-gray-900 mb-4">Account Info</h2>
          <div className="space-y-2 text-sm text-gray-600">
            <p><span className="font-medium">Email:</span> {session.email}</p>
            <p><span className="font-medium">Restaurant:</span> {session.restaurantName || "Not created yet"}</p>
            <p><span className="font-medium">Role:</span> {session.role || "Owner"}</p>
          </div>
        </div>
      </div>
    </div>
  );
}