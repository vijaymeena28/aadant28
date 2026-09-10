import Link from "next/link";

export default function HomePage() {
  return (
    <div className="min-h-screen bg-gradient-to-br from-orange-50 via-white to-orange-50">
      <header className="border-b bg-white/80 backdrop-blur-sm">
        <div className="mx-auto max-w-7xl px-4 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 bg-orange-500 rounded-lg flex items-center justify-center">
              <span className="text-white font-bold text-lg">R</span>
            </div>
            <span className="font-bold text-xl text-gray-900">RestroOS</span>
          </div>
          <div className="flex items-center gap-3">
            <Link href="/login" className="px-4 py-2 text-sm font-medium text-gray-700 hover:text-gray-900">
              Login
            </Link>
            <Link href="/register" className="px-4 py-2 text-sm font-medium text-white bg-orange-500 hover:bg-orange-600 rounded-lg">
              Get Started
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-20 text-center">
        <div className="inline-block mb-6 px-4 py-1.5 bg-orange-100 text-orange-700 rounded-full text-sm font-medium">
          Restaurant Management, Simplified
        </div>

        <h1 className="text-4xl sm:text-5xl md:text-6xl font-extrabold text-gray-900 leading-tight mb-6">
          Run your restaurant
          <br />
          <span className="text-orange-500">smarter, not harder</span>
        </h1>

        <p className="text-lg sm:text-xl text-gray-600 max-w-2xl mx-auto mb-10">
          QR ordering, digital menu, live kitchen management, billing, CRM and
          analytics — everything your restaurant needs in one platform.
        </p>

        <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
          <Link href="/register" className="w-full sm:w-auto px-8 py-3.5 text-base font-semibold text-white bg-orange-500 hover:bg-orange-600 rounded-xl shadow-lg">
            Start Free Trial
          </Link>
          <Link href="#features" className="w-full sm:w-auto px-8 py-3.5 text-base font-semibold text-gray-700 bg-white hover:bg-gray-50 border border-gray-300 rounded-xl">
            See Features
          </Link>
        </div>

        <div className="mt-20 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6" id="features">
          {[
            { icon: "📱", title: "QR Menu & Ordering", desc: "Customers scan, browse & order — no app needed" },
            { icon: "🍳", title: "Kitchen Management", desc: "Real-time KOT, order tracking & kitchen display" },
            { icon: "📊", title: "Analytics & Insights", desc: "Revenue, bestsellers, peak hours & more" },
            { icon: "👥", title: "Customer CRM", desc: "Build loyalty with customer data & rewards" },
          ].map((feature) => (
            <div key={feature.title} className="bg-white rounded-xl border border-gray-200 shadow-sm p-6 text-left hover:shadow-md transition">
              <div className="text-3xl mb-3">{feature.icon}</div>
              <h3 className="font-semibold text-gray-900 mb-1">{feature.title}</h3>
              <p className="text-sm text-gray-600">{feature.desc}</p>
            </div>
          ))}
        </div>
      </main>

      <footer className="border-t bg-white py-8 text-center text-sm text-gray-500">
        &copy; 2026 RestroOS. All rights reserved.
      </footer>
    </div>
  );
}