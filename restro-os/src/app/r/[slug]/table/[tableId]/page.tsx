"use client";

import { useState, useEffect } from "react";
import { useParams } from "next/navigation";

interface Variant {
  id: string;
  name: string;
  price: number;
}

interface Addon {
  id: string;
  name: string;
  price: number;
}

interface MenuItem {
  id: string;
  name: string;
  description: string | null;
  basePrice: number;
  image: string | null;
  foodType: string;
  isBestseller: boolean;
  isAvailable: boolean;
  variants: Variant[];
  addons: Addon[];
}

interface Category {
  id: string;
  name: string;
  items: MenuItem[];
}

interface MenuData {
  restaurant: {
    name: string;
    logo: string | null;
    description: string | null;
  };
  table: {
    label: string;
  };
  categories: Category[];
}

export default function CustomerMenuPage() {
  const params = useParams();
  const slug = params.slug as string;
  const tableId = params.tableId as string;

  const [data, setData] = useState<MenuData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [activeCategory, setActiveCategory] = useState<string>("");
  const [selectedItem, setSelectedItem] = useState<MenuItem | null>(null);

  useEffect(() => {
    const fetchMenu = async () => {
      try {
        const res = await fetch(
          `/api/public/menu?slug=${slug}&tableQrId=${tableId}`
        );
        const json = await res.json();

        if (json.success) {
          setData(json.data);
          if (json.data.categories.length > 0) {
            setActiveCategory(json.data.categories[0].id);
          }
        } else {
          setError(json.error || "Menu not found");
        }
      } catch (err) {
        setError("Could not load menu");
      } finally {
        setLoading(false);
      }
    };
    fetchMenu();
  }, [slug, tableId]);

  if (loading) {
    return (
      <div className="min-h-screen bg-white flex items-center justify-center">
        <div className="text-center">
          <div className="w-10 h-10 border-4 border-orange-500 border-t-transparent rounded-full animate-spin mx-auto mb-3"></div>
          <p className="text-gray-500 text-sm">Loading menu...</p>
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="min-h-screen bg-white flex items-center justify-center p-4">
        <div className="text-center">
          <p className="text-4xl mb-3">😕</p>
          <h1 className="text-xl font-bold text-gray-900 mb-2">Menu Not Available</h1>
          <p className="text-gray-500">{error || "Something went wrong"}</p>
        </div>
      </div>
    );
  }

  // Search filter
  const getFilteredItems = (items: MenuItem[]) => {
    if (!search.trim()) return items;
    return items.filter(
      (item) =>
        item.name.toLowerCase().includes(search.toLowerCase()) ||
        item.description?.toLowerCase().includes(search.toLowerCase())
    );
  };

  // Sab items count
  const totalItems = data.categories.reduce((acc, cat) => acc + cat.items.length, 0);

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Restaurant Header — Sticky */}
      <div className="sticky top-0 z-20 bg-white border-b shadow-sm">
        <div className="max-w-lg mx-auto px-4 py-3">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="font-bold text-lg text-gray-900">
                {data.restaurant.name}
              </h1>
              <p className="text-xs text-gray-500">
                📍 Table: {data.table.label}
              </p>
            </div>
            <div className="w-10 h-10 bg-orange-500 rounded-full flex items-center justify-center">
              <span className="text-white font-bold text-sm">
                {data.restaurant.name.charAt(0)}
              </span>
            </div>
          </div>

          {/* Search Bar */}
          <div className="mt-3 relative">
            <span className="absolute left-3 top-2.5 text-gray-400">🔍</span>
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={`Search ${totalItems} items...`}
              className="w-full pl-9 pr-4 py-2 bg-gray-100 rounded-full text-sm focus:outline-none focus:ring-2 focus:ring-orange-500"
            />
          </div>
        </div>

        {/* Category Tabs — Horizontal scroll */}
        {!search && (
          <div className="max-w-lg mx-auto px-4 pb-2">
            <div className="flex gap-2 overflow-x-auto scrollbar-hide">
              {data.categories.map((cat) => (
                <button
                  key={cat.id}
                  onClick={() => {
                    setActiveCategory(cat.id);
                    document
                      .getElementById(`cat-${cat.id}`)
                      ?.scrollIntoView({ behavior: "smooth", block: "start" });
                  }}
                  className={`whitespace-nowrap px-4 py-1.5 rounded-full text-sm font-medium transition ${
                    activeCategory === cat.id
                      ? "bg-orange-500 text-white"
                      : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                  }`}
                >
                  {cat.name}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Menu Content */}
      <div className="max-w-lg mx-auto px-4 py-4 pb-24">
        {search ? (
          // Search Results
          <div>
            <p className="text-sm text-gray-500 mb-3">
              Search results for &ldquo;{search}&rdquo;
            </p>
            {data.categories.map((cat) => {
              const filtered = getFilteredItems(cat.items);
              if (filtered.length === 0) return null;
              return (
                <div key={cat.id}>
                  <h3 className="text-xs font-semibold text-gray-400 uppercase mb-2">
                    {cat.name}
                  </h3>
                  {filtered.map((item) => (
                    <FoodCard
                      key={item.id}
                      item={item}
                      onSelect={() => setSelectedItem(item)}
                    />
                  ))}
                </div>
              );
            })}
          </div>
        ) : (
          // Category-wise display
          data.categories.map((cat) => (
            <div key={cat.id} id={`cat-${cat.id}`} className="mb-6">
              <h2 className="text-lg font-bold text-gray-900 mb-3 sticky top-36 bg-gray-50 py-1 z-10">
                {cat.name}
                <span className="text-sm font-normal text-gray-400 ml-2">
                  ({cat.items.length})
                </span>
              </h2>
              {cat.items.map((item) => (
                <FoodCard
                  key={item.id}
                  item={item}
                  onSelect={() => setSelectedItem(item)}
                />
              ))}
            </div>
          ))
        )}
      </div>

      {/* Item Detail Modal */}
      {selectedItem && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-end sm:items-center justify-center">
          <div className="bg-white w-full max-w-lg rounded-t-2xl sm:rounded-2xl p-5 max-h-[80vh] overflow-y-auto">
            <div className="flex items-start justify-between mb-3">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <span>
                    {selectedItem.foodType === "VEG"
                      ? "🟢"
                      : selectedItem.foodType === "NON_VEG"
                      ? "🔴"
                      : "🟡"}
                  </span>
                  <h2 className="text-xl font-bold text-gray-900">
                    {selectedItem.name}
                  </h2>
                </div>
                {selectedItem.isBestseller && (
                  <span className="text-xs bg-yellow-100 text-yellow-700 px-2 py-0.5 rounded-full">
                    ⭐ Bestseller
                  </span>
                )}
              </div>
              <button
                onClick={() => setSelectedItem(null)}
                className="text-gray-400 hover:text-gray-600 text-xl"
              >
                ✕
              </button>
            </div>

            {selectedItem.description && (
              <p className="text-sm text-gray-500 mb-3">
                {selectedItem.description}
              </p>
            )}

            <p className="text-lg font-bold text-gray-900 mb-4">
              ₹{Number(selectedItem.basePrice)}
            </p>

            {/* Variants */}
            {selectedItem.variants.length > 0 && (
              <div className="mb-4">
                <h3 className="text-sm font-semibold text-gray-700 mb-2">
                  Variants
                </h3>
                <div className="space-y-2">
                  {selectedItem.variants.map((v) => (
                    <div
                      key={v.id}
                      className="flex items-center justify-between p-3 border border-gray-200 rounded-lg"
                    >
                      <span className="text-sm text-gray-900">{v.name}</span>
                      <span className="text-sm font-medium text-gray-900">
                        ₹{Number(v.price)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Addons */}
            {selectedItem.addons.length > 0 && (
              <div className="mb-4">
                <h3 className="text-sm font-semibold text-gray-700 mb-2">
                  Add-ons
                </h3>
                <div className="space-y-2">
                  {selectedItem.addons.map((a) => (
                    <div
                      key={a.id}
                      className="flex items-center justify-between p-3 border border-gray-200 rounded-lg"
                    >
                      <span className="text-sm text-gray-900">{a.name}</span>
                      <span className="text-sm font-medium text-green-600">
                        +₹{Number(a.price)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <p className="text-xs text-gray-400 text-center mt-4">
              Cart & ordering coming soon!
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

// ============ Food Card Component ============

function FoodCard({
  item,
  onSelect,
}: {
  item: MenuItem;
  onSelect: () => void;
}) {
  return (
    <div
      onClick={onSelect}
      className="bg-white rounded-xl border border-gray-200 p-4 mb-3 active:scale-[0.99] transition cursor-pointer"
    >
      <div className="flex items-start justify-between">
        <div className="flex-1">
          <div className="flex items-center gap-2 mb-1">
            <span className="text-sm">
              {item.foodType === "VEG"
                ? "🟢"
                : item.foodType === "NON_VEG"
                ? "🔴"
                : "🟡"}
            </span>
            {item.isBestseller && (
              <span className="text-[10px] bg-yellow-100 text-yellow-700 px-1.5 py-0.5 rounded font-medium">
                ⭐ Bestseller
              </span>
            )}
          </div>
          <h3 className="font-semibold text-gray-900 text-sm">{item.name}</h3>
          {item.description && (
            <p className="text-xs text-gray-400 mt-0.5 line-clamp-2">
              {item.description}
            </p>
          )}
          <p className="text-sm font-bold text-gray-900 mt-1.5">
            ₹{Number(item.basePrice)}
            {item.variants.length > 0 && (
              <span className="text-xs font-normal text-gray-400 ml-1">
                onwards
              </span>
            )}
          </p>
          {item.variants.length > 0 && (
            <p className="text-[10px] text-gray-400 mt-0.5">
              {item.variants.map((v) => v.name).join(" · ")}
            </p>
          )}
        </div>

        <div className="ml-3 flex flex-col items-center">
          <div className="w-20 h-20 bg-gray-100 rounded-lg flex items-center justify-center text-2xl">
            {item.foodType === "VEG" ? "🥗" : item.foodType === "NON_VEG" ? "🍗" : "🍳"}
          </div>
          <button className="mt-1.5 px-4 py-1 bg-orange-500 text-white text-xs font-semibold rounded-lg">
            VIEW
          </button>
        </div>
      </div>
    </div>
  );
}