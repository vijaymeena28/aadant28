"use client";

import { useState, useEffect } from "react";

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

export default function MenuPage() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [newCatName, setNewCatName] = useState("");
  const [showAddItem, setShowAddItem] = useState<string | null>(null);
  const [itemForm, setItemForm] = useState({
    name: "",
    description: "",
    basePrice: "",
    foodType: "VEG",
    isBestseller: false,
    variants: [] as { name: string; price: string }[],
    addons: [] as { name: string; price: string }[],
  });

  const fetchMenu = async () => {
    try {
      const res = await fetch("/api/menu/categories");
      const data = await res.json();
      if (data.success) setCategories(data.data);
    } catch (err) {
      console.error("Fetch error:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchMenu();
  }, []);

  // Category banao
  const handleAddCategory = async () => {
    if (!newCatName.trim()) return;
    const res = await fetch("/api/menu/categories", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: newCatName }),
    });
    const data = await res.json();
    if (data.success) {
      setNewCatName("");
      fetchMenu();
    } else {
      alert(data.error);
    }
  };

  // Category rename
  const handleRenameCategory = async (cat: Category) => {
    const name = prompt("Category ka naya naam", cat.name);
    if (!name || !name.trim() || name.trim() === cat.name) return;
    const res = await fetch("/api/menu/categories", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ categoryId: cat.id, name }),
    });
    const data = await res.json();
    if (data.success) fetchMenu();
    else alert(data.error);
  };

  // Category delete — uske saare items bhi jaayenge
  const handleDeleteCategory = async (cat: Category) => {
    const msg = cat.items.length
      ? `"${cat.name}" aur uske ${cat.items.length} items delete karne hain? Ye wapas nahi aayenge!`
      : `"${cat.name}" delete karna hai?`;
    if (!confirm(msg)) return;
    const res = await fetch(`/api/menu/categories?categoryId=${cat.id}`, { method: "DELETE" });
    const data = await res.json();
    if (data.success) fetchMenu();
    else alert(data.error);
  };

  // Item banao
  const handleAddItem = async (categoryId: string) => {
    if (!itemForm.name || !itemForm.basePrice) {
      alert("Name aur Price daalo");
      return;
    }
    const res = await fetch("/api/menu/items", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        categoryId,
        ...itemForm,
        variants: itemForm.variants.filter((v) => v.name && v.price),
        addons: itemForm.addons.filter((a) => a.name && a.price),
      }),
    });
    const data = await res.json();
    if (data.success) {
      setShowAddItem(null);
      setItemForm({
        name: "",
        description: "",
        basePrice: "",
        foodType: "VEG",
        isBestseller: false,
        variants: [],
        addons: [],
      });
      fetchMenu();
    } else {
      alert(data.error);
    }
  };

  // Availability toggle
  const toggleAvailability = async (itemId: string, current: boolean) => {
    const res = await fetch("/api/menu/items", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ itemId, isAvailable: !current }),
    });
    const data = await res.json();
    if (data.success) fetchMenu();
  };

  // Bestseller toggle
  const toggleBestseller = async (itemId: string, current: boolean) => {
    const res = await fetch("/api/menu/items", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ itemId, isBestseller: !current }),
    });
    const data = await res.json();
    if (data.success) fetchMenu();
  };

  // Delete item
  const handleDelete = async (itemId: string, name: string) => {
    if (!confirm(`"${name}" delete karna hai? Ye wapas nahi aayega!`)) return;
    const res = await fetch(`/api/menu/items?itemId=${itemId}`, {
      method: "DELETE",
    });
    const data = await res.json();
    if (data.success) fetchMenu();
  };

  // Add variant row
  const addVariantRow = () => {
    setItemForm({
      ...itemForm,
      variants: [...itemForm.variants, { name: "", price: "" }],
    });
  };

  // Add addon row
  const addAddonRow = () => {
    setItemForm({
      ...itemForm,
      addons: [...itemForm.addons, { name: "", price: "" }],
    });
  };

  if (loading) {
    return <p className="text-gray-500 py-20 text-center">Loading menu...</p>;
  }

  return (
    <div>
      <h1 className="text-2xl font-bold text-gray-900 mb-1">Menu Management</h1>
      <p className="text-gray-500 mb-8">Create categories and add food items</p>

      {/* Add Category */}
      <div className="bg-white rounded-xl border border-gray-200 p-5 mb-6">
        <h2 className="font-semibold text-gray-900 mb-3">Add Category</h2>
        <div className="flex gap-3">
          <input
            type="text"
            value={newCatName}
            onChange={(e) => setNewCatName(e.target.value)}
            placeholder="e.g. Starters, Main Course, Drinks"
            className="flex-1 px-4 py-2.5 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500 text-sm"
            onKeyDown={(e) => e.key === "Enter" && handleAddCategory()}
          />
          <button
            onClick={handleAddCategory}
            className="px-5 py-2.5 bg-orange-500 hover:bg-orange-600 text-white font-medium rounded-lg text-sm transition"
          >
            + Add Category
          </button>
        </div>
      </div>

      {/* Categories + Items */}
      {categories.length === 0 ? (
        <div className="bg-white rounded-xl border border-gray-200 p-10 text-center">
          <p className="text-3xl mb-3">📋</p>
          <p className="text-gray-500">No categories yet. Add one above to start building your menu!</p>
        </div>
      ) : (
        categories.map((cat) => (
          <div key={cat.id} className="bg-white rounded-xl border border-gray-200 p-5 mb-4">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-semibold text-gray-900 text-lg">
                {cat.name}
                <span className="text-sm font-normal text-gray-500 ml-2">
                  ({cat.items.length} items)
                </span>
              </h3>
              <div className="flex items-center gap-3">
              <button onClick={() => handleRenameCategory(cat)} className="text-xs text-gray-500 hover:text-gray-800">✏️ Rename</button>
              <button onClick={() => handleDeleteCategory(cat)} className="text-xs text-red-500 hover:text-red-700">🗑️ Delete</button>
              <button
                onClick={() => {
                  setShowAddItem(showAddItem === cat.id ? null : cat.id);
                  setItemForm({
                    name: "",
                    description: "",
                    basePrice: "",
                    foodType: "VEG",
                    isBestseller: false,
                    variants: [],
                    addons: [],
                  });
                }}
                className="px-4 py-2 bg-orange-50 text-orange-600 hover:bg-orange-100 font-medium rounded-lg text-sm transition"
              >
                + Add Item
              </button>
              </div>
            </div>

            {/* Add Item Form */}
            {showAddItem === cat.id && (
              <div className="border border-orange-200 rounded-lg p-4 mb-4 bg-orange-50/30">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-3">
                  <input
                    type="text"
                    placeholder="Item name (e.g. Paneer Tikka)"
                    value={itemForm.name}
                    onChange={(e) => setItemForm({ ...itemForm, name: e.target.value })}
                    className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-orange-500"
                  />
                  <input
                    type="number"
                    placeholder="Price (e.g. 280)"
                    value={itemForm.basePrice}
                    onChange={(e) => setItemForm({ ...itemForm, basePrice: e.target.value })}
                    className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-orange-500"
                  />
                </div>

                <textarea
                  placeholder="Description (optional)"
                  value={itemForm.description}
                  onChange={(e) => setItemForm({ ...itemForm, description: e.target.value })}
                  rows={2}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm mb-3 focus:outline-none focus:ring-2 focus:ring-orange-500 resize-none"
                />

                <div className="flex gap-4 mb-3">
                  <select
                    value={itemForm.foodType}
                    onChange={(e) => setItemForm({ ...itemForm, foodType: e.target.value })}
                    className="px-3 py-2 border border-gray-300 rounded-lg text-sm"
                  >
                    <option value="VEG">🟢 Veg</option>
                    <option value="NON_VEG">🔴 Non-Veg</option>
                    <option value="EGG">🟡 Egg</option>
                  </select>

                  <label className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={itemForm.isBestseller}
                      onChange={(e) => setItemForm({ ...itemForm, isBestseller: e.target.checked })}
                      className="rounded"
                    />
                    ⭐ Bestseller
                  </label>
                </div>

                {/* Variants */}
                <div className="mb-3">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-sm font-medium text-gray-700">Variants (optional)</span>
                    <button onClick={addVariantRow} className="text-xs text-orange-500 hover:text-orange-600">
                      + Add Variant
                    </button>
                  </div>
                  {itemForm.variants.map((v, i) => (
                    <div key={i} className="flex gap-2 mb-2">
                      <input
                        placeholder="Name (e.g. Half)"
                        value={v.name}
                        onChange={(e) => {
                          const updated = [...itemForm.variants];
                          updated[i].name = e.target.value;
                          setItemForm({ ...itemForm, variants: updated });
                        }}
                        className="flex-1 px-3 py-2 border border-gray-300 rounded-lg text-sm"
                      />
                      <input
                        type="number"
                        placeholder="Price"
                        value={v.price}
                        onChange={(e) => {
                          const updated = [...itemForm.variants];
                          updated[i].price = e.target.value;
                          setItemForm({ ...itemForm, variants: updated });
                        }}
                        className="w-24 px-3 py-2 border border-gray-300 rounded-lg text-sm"
                      />
                    </div>
                  ))}
                </div>

                {/* Addons */}
                <div className="mb-3">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-sm font-medium text-gray-700">Add-ons (optional)</span>
                    <button onClick={addAddonRow} className="text-xs text-orange-500 hover:text-orange-600">
                      + Add Add-on
                    </button>
                  </div>
                  {itemForm.addons.map((a, i) => (
                    <div key={i} className="flex gap-2 mb-2">
                      <input
                        placeholder="Name (e.g. Extra Cheese)"
                        value={a.name}
                        onChange={(e) => {
                          const updated = [...itemForm.addons];
                          updated[i].name = e.target.value;
                          setItemForm({ ...itemForm, addons: updated });
                        }}
                        className="flex-1 px-3 py-2 border border-gray-300 rounded-lg text-sm"
                      />
                      <input
                        type="number"
                        placeholder="Price"
                        value={a.price}
                        onChange={(e) => {
                          const updated = [...itemForm.addons];
                          updated[i].price = e.target.value;
                          setItemForm({ ...itemForm, addons: updated });
                        }}
                        className="w-24 px-3 py-2 border border-gray-300 rounded-lg text-sm"
                      />
                    </div>
                  ))}
                </div>

                <div className="flex gap-2">
                  <button
                    onClick={() => handleAddItem(cat.id)}
                    className="px-5 py-2 bg-orange-500 hover:bg-orange-600 text-white font-medium rounded-lg text-sm transition"
                  >
                    Save Item
                  </button>
                  <button
                    onClick={() => setShowAddItem(null)}
                    className="px-5 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg text-sm transition"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}

            {/* Items List */}
            {cat.items.length === 0 ? (
              <p className="text-sm text-gray-400">No items in this category yet</p>
            ) : (
              <div className="space-y-3">
                {cat.items.map((item) => (
                  <div
                    key={item.id}
                    className={`border rounded-lg p-4 ${
                      item.isAvailable ? "border-gray-200" : "border-red-200 bg-red-50/30"
                    }`}
                  >
                    <div className="flex items-start justify-between">
                      <div className="flex-1">
                        <div className="flex items-center gap-2 mb-1">
                          <span>
                            {item.foodType === "VEG" ? "🟢" : item.foodType === "NON_VEG" ? "🔴" : "🟡"}
                          </span>
                          <span className="font-semibold text-gray-900">{item.name}</span>
                          {item.isBestseller && (
                            <span className="text-xs bg-yellow-100 text-yellow-700 px-2 py-0.5 rounded-full">
                              ⭐ Bestseller
                            </span>
                          )}
                          {!item.isAvailable && (
                            <span className="text-xs bg-red-100 text-red-700 px-2 py-0.5 rounded-full">
                              Sold Out
                            </span>
                          )}
                        </div>
                        {item.description && (
                          <p className="text-sm text-gray-500 mb-1">{item.description}</p>
                        )}
                        <p className="text-sm font-medium text-gray-900">₹{Number(item.basePrice)}</p>

                        {item.variants.length > 0 && (
                          <div className="flex gap-2 mt-1">
                            {item.variants.map((v) => (
                              <span key={v.id} className="text-xs bg-gray-100 text-gray-600 px-2 py-1 rounded">
                                {v.name}: ₹{Number(v.price)}
                              </span>
                            ))}
                          </div>
                        )}
                        {item.addons.length > 0 && (
                          <div className="flex gap-2 mt-1">
                            {item.addons.map((a) => (
                              <span key={a.id} className="text-xs bg-blue-50 text-blue-600 px-2 py-1 rounded">
                                +{a.name}: ₹{Number(a.price)}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="flex items-center gap-2 ml-4">
                        <button
                          onClick={() => toggleBestseller(item.id, item.isBestseller)}
                          className={`text-xs px-2 py-1 rounded ${
                            item.isBestseller
                              ? "bg-yellow-100 text-yellow-700"
                              : "bg-gray-100 text-gray-500"
                          }`}
                          title="Toggle Bestseller"
                        >
                          ⭐
                        </button>
                        <button
                          onClick={() => toggleAvailability(item.id, item.isAvailable)}
                          className={`text-xs px-3 py-1 rounded font-medium ${
                            item.isAvailable
                              ? "bg-green-100 text-green-700"
                              : "bg-red-100 text-red-700"
                          }`}
                        >
                          {item.isAvailable ? "Available" : "Sold Out"}
                        </button>
                        <button
                          onClick={() => handleDelete(item.id, item.name)}
                          className="text-xs px-2 py-1 bg-red-50 text-red-500 hover:bg-red-100 rounded"
                        >
                          🗑️
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        ))
      )}
    </div>
  );
}