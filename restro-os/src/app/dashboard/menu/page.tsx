"use client";

import { confirmDialog, promptDialog } from "@/components/dialogs";
import { useState, useEffect } from "react";
import { toast } from "sonner";
import { upload } from "@vercel/blob/client";
import { MAX_SOURCE_BYTES, isAllowedImage, resizeToBlob } from "@/lib/image-resize";
import { PageSkeleton } from "../page-skeleton";
import { peekCache, putCache } from "@/lib/page-cache";
import { Camera, ClipboardList, Pencil, Star, Trash2, X } from "lucide-react";
import { PriceChangeDialog, UndoPriceChange } from "./price-change";
import { FoodMark } from "@/components/food-mark";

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
  suggestIds?: string[];
  nameHi?: string | null;
  descriptionHi?: string | null;
  spiceLevel?: number;
  isChefSpecial?: boolean;
  variants: Variant[];
  addons: Addon[];
}

interface Category {
  id: string;
  name: string;
  nameHi?: string | null;
  // Kitchen station — Bar / Tandoor… (khaali = main kitchen)
  station?: string | null;
  items: MenuItem[];
}

export default function MenuPage() {
  // Pichhli baar ka menu turant dikhao — naya peeche se aata hai
  const [categories, setCategories] = useState<Category[]>(() => peekCache<Category[]>("menu") ?? []);
  // Sab daam ek saath badlo
  const [showPrices, setShowPrices] = useState(false);
  const [priceKey, setPriceKey] = useState(0);
  const [loading, setLoading] = useState(() => !peekCache("menu"));
  const [newCatName, setNewCatName] = useState("");
  const [showAddItem, setShowAddItem] = useState<string | null>(null);
  // Edit mode — kaunsa item edit ho raha hai (null = naya item)
  const [editingId, setEditingId] = useState<string | null>(null);
  const [savingItem, setSavingItem] = useState(false);
  const [uploading, setUploading] = useState(false);
  // Photo upload folder ke liye — menu/<restaurantId>/
  const [restaurantId, setRestaurantId] = useState("");


  // Dish photo — browser mein 600x600 (~50 KB) karke seedha Vercel Blob pe; DB mein sirf link
  const onPhotoFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!isAllowedImage(file)) {
      toast.error("Please choose a JPG, PNG or WebP photo");
      return;
    }
    if (file.size > MAX_SOURCE_BYTES) {
      toast.error("Photo is too large — please choose one under 5 MB");
      return;
    }
    if (!restaurantId) {
      toast.error("Please refresh the page and try again");
      return;
    }
    setUploading(true);
    try {
      const small = await resizeToBlob(file, 600);
      const blob = await upload(`menu/${restaurantId}/dish.jpg`, small, {
        access: "public",
        handleUploadUrl: "/api/menu/upload",
        contentType: "image/jpeg",
      });
      setItemForm((f) => ({ ...f, image: blob.url }));
    } catch (err) {
      toast.error(err instanceof Error && err.message ? `Photo upload failed: ${err.message}` : "Photo upload failed");
    } finally {
      setUploading(false);
    }
  };
  const [itemForm, setItemForm] = useState({
    name: "",
    description: "",
    nameHi: "",
    descriptionHi: "",
    basePrice: "",
    foodType: "VEG",
    isBestseller: false,
    spiceLevel: 0,
    isChefSpecial: false,
    suggestIds: [] as string[],
    image: "",
    variants: [] as { id?: string; name: string; price: string }[],
    addons: [] as { id?: string; name: string; price: string }[],
  });

  const emptyForm = () => ({
    name: "",
    description: "",
    nameHi: "",
    descriptionHi: "",
    basePrice: "",
    foodType: "VEG",
    isBestseller: false,
    spiceLevel: 0,
    isChefSpecial: false,
    suggestIds: [] as string[],
    image: "",
    variants: [] as { id?: string; name: string; price: string }[],
    addons: [] as { id?: string; name: string; price: string }[],
  });

  // Server ka jawab padho — fail hua toh toast, network gaya toh bhi toast
  const call = async (url: string, init?: RequestInit) => {
    try {
      const res = await fetch(url, init);
      const data = await res.json();
      if (!data.success) toast.error(data.error || "Something went wrong");
      return data.success ? data : null;
    } catch {
      toast.error("Network problem — please try again");
      return null;
    }
  };
  const jsonInit = (method: string, body: unknown): RequestInit => ({
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

  const startEdit = (categoryId: string, item: MenuItem) => {
    setShowAddItem(categoryId);
    setEditingId(item.id);
    setItemForm({
      name: item.name,
      description: item.description || "",
      nameHi: item.nameHi || "",
      descriptionHi: item.descriptionHi || "",
      basePrice: String(Number(item.basePrice)),
      foodType: item.foodType,
      spiceLevel: item.spiceLevel ?? 0,
      isChefSpecial: !!item.isChefSpecial,
      isBestseller: item.isBestseller,
      suggestIds: item.suggestIds ?? [],
      image: item.image || "",
      variants: item.variants.map((v) => ({ id: v.id, name: v.name, price: String(Number(v.price)) })),
      addons: item.addons.map((a) => ({ id: a.id, name: a.name, price: String(Number(a.price)) })),
    });
  };

  const fetchMenu = async () => {
    try {
      const res = await fetch("/api/menu/categories");
      const data = await res.json();
      if (data.success) {
        setCategories(data.data);
        putCache("menu", data.data);
        if (data.restaurantId) setRestaurantId(data.restaurantId);
      }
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
    if (await call("/api/menu/categories", jsonInit("POST", { name: newCatName }))) {
      setNewCatName("");
      toast.success("Category added");
      fetchMenu();
    }
  };

  // Category rename
  const handleRenameCategory = async (cat: Category) => {
    const name = await promptDialog("New category name", cat.name);
    if (!name || !name.trim() || name.trim() === cat.name) return;
    if (await call("/api/menu/categories", jsonInit("PATCH", { categoryId: cat.id, name }))) fetchMenu();
  };

  // Category ka Hindi naam (customer menu pe "हिंदी")
  const handleHindiCategory = async (cat: Category) => {
    const nameHi = await promptDialog(`Hindi name for "${cat.name}" (leave empty to remove)`, cat.nameHi ?? "");
    if (nameHi === null) return;
    if (await call("/api/menu/categories", jsonInit("PATCH", { categoryId: cat.id, nameHi }))) fetchMenu();
  };

  // Kitchen station — is category ki dishes ka alag KOT / kitchen screen
  const handleStationCategory = async (cat: Category) => {
    const used = Array.from(new Set(categories.map((c) => c.station).filter(Boolean))).join(", ");
    const station = await promptDialog(
      `Kitchen station for "${cat.name}" — e.g. Bar, Tandoor, Chinese. Its dishes get their own KOT and kitchen screen. Leave empty for the main kitchen.${used ? ` Stations so far: ${used}.` : ""}`,
      cat.station ?? ""
    );
    if (station === null) return;
    if (await call("/api/menu/categories", jsonInit("PATCH", { categoryId: cat.id, station }))) fetchMenu();
  };

  // Category delete — uske saare items bhi jaayenge
  const handleDeleteCategory = async (cat: Category) => {
    const msg = cat.items.length
      ? `Delete "${cat.name}" and its ${cat.items.length} items? This cannot be undone.`
      : `Delete "${cat.name}"?`;
    if (!(await confirmDialog(msg))) return;
    if (await call(`/api/menu/categories?categoryId=${cat.id}`, { method: "DELETE" })) {
      toast.success(`"${cat.name}" deleted`);
      fetchMenu();
    }
  };

  // Item banao / edit karo
  const handleSaveItem = async (categoryId: string) => {
    if (!itemForm.name.trim() || itemForm.basePrice === "") {
      toast.error("Please enter a name and price");
      return;
    }
    if (savingItem) return;
    const payload = {
      ...itemForm,
      image: itemForm.image || null,
      variants: itemForm.variants.filter((v) => v.name.trim() && v.price !== ""),
      addons: itemForm.addons.filter((a) => a.name.trim() && a.price !== ""),
    };
    setSavingItem(true);
    const ok = editingId
      ? await call("/api/menu/items", jsonInit("PATCH", { itemId: editingId, ...payload }))
      : await call("/api/menu/items", jsonInit("POST", { categoryId, ...payload }));
    setSavingItem(false);
    if (ok) {
      toast.success(editingId ? "Item updated" : "Item added");
      setShowAddItem(null);
      setEditingId(null);
      setItemForm(emptyForm());
      fetchMenu();
    }
  };

  // Availability toggle
  // Turant screen pe badlo, fail ho toh wapas
  const patchItemLocal = (itemId: string, patch: Partial<MenuItem>) =>
    setCategories((prev) =>
      prev.map((c) => ({ ...c, items: c.items.map((i) => (i.id === itemId ? { ...i, ...patch } : i)) }))
    );

  const toggleAvailability = async (itemId: string, current: boolean) => {
    patchItemLocal(itemId, { isAvailable: !current });
    if (!(await call("/api/menu/items", jsonInit("PATCH", { itemId, isAvailable: !current })))) {
      patchItemLocal(itemId, { isAvailable: current });
    }
  };

  // Bestseller toggle
  const toggleBestseller = async (itemId: string, current: boolean) => {
    patchItemLocal(itemId, { isBestseller: !current });
    if (!(await call("/api/menu/items", jsonInit("PATCH", { itemId, isBestseller: !current })))) {
      patchItemLocal(itemId, { isBestseller: current });
    }
  };

  // Delete item
  const handleDelete = async (itemId: string, name: string) => {
    if (!(await confirmDialog(`Delete "${name}"? This cannot be undone.`))) return;
    if (await call(`/api/menu/items?itemId=${itemId}`, { method: "DELETE" })) {
      toast.success(`"${name}" deleted`);
      fetchMenu();
    }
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

  // Form khulte hi screen us tak le jao — warna lambi category mein form screen ke upar khulta tha aur dikhta nahi tha
  useEffect(() => {
    if (!showAddItem) return;
    const id = requestAnimationFrame(() =>
      document.getElementById("item-form")?.scrollIntoView({ behavior: "smooth", block: "start" })
    );
    return () => cancelAnimationFrame(id);
  }, [showAddItem, editingId]);

  // Add / Edit item ka form — naye item ke liye category ke upar, edit ke liye usi dish ki jagah
  const renderItemForm = (catId: string) => (
              <div id="item-form" className="border border-[#CFE3F9] rounded-lg p-4 mb-4 bg-[#E8F3FE]/30 scroll-mt-20">
                <p className="text-sm font-semibold text-[#1558B0] mb-3">
                  {editingId ? `Editing: ${itemForm.name || "item"}` : "New item"}
                </p>

                {/* Photo */}
                <div className="flex items-center gap-3 mb-3">
                  {itemForm.image ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={itemForm.image} alt="" className="w-20 h-20 rounded-lg object-cover border" />
                  ) : (
                    <div className="w-20 h-20 rounded-lg border border-dashed border-gray-300 bg-white flex items-center justify-center text-2xl text-gray-300">
                      <Camera className="w-4 h-4" aria-hidden="true" />
                    </div>
                  )}
                  <div className="flex flex-wrap gap-2">
                    <label className={`px-3 py-2 rounded-lg text-sm font-medium bg-white border hover:bg-gray-50 cursor-pointer ${uploading ? "opacity-60 pointer-events-none" : ""}`}>
                      {uploading ? "Uploading…" : itemForm.image ? "Change photo" : <><Camera className="w-4 h-4" aria-hidden="true" /> Add photo</>}
                      <input type="file" accept="image/png,image/jpeg,image/webp" onChange={onPhotoFile} className="hidden" />
                    </label>
                    {itemForm.image && !uploading && (
                      <button onClick={() => setItemForm({ ...itemForm, image: "" })} className="px-3 py-2 rounded-lg text-sm font-medium bg-red-50 text-red-600">
                        Remove
                      </button>
                    )}
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-3">
                  <input
                    type="text"
                    placeholder="Item name (e.g. Paneer Tikka)"
                    value={itemForm.name}
                    onChange={(e) => setItemForm({ ...itemForm, name: e.target.value })}
                    className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#1E6FD9]"
                  />
                  <input
                    type="number"
                    placeholder="Price (e.g. 280)"
                    value={itemForm.basePrice}
                    onChange={(e) => setItemForm({ ...itemForm, basePrice: e.target.value })}
                    className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#1E6FD9]"
                  />
                </div>

                <textarea
                  placeholder="Description (optional)"
                  value={itemForm.description}
                  onChange={(e) => setItemForm({ ...itemForm, description: e.target.value })}
                  rows={2}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm mb-3 focus:outline-none focus:ring-2 focus:ring-[#1E6FD9] resize-none"
                />

                {/* Hindi menu — customer QR pe "हिंदी" chune toh ye dikhe */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-3">
                  <input
                    type="text"
                    lang="hi"
                    placeholder="Hindi name (optional) — पनीर टिक्का"
                    value={itemForm.nameHi}
                    maxLength={100}
                    onChange={(e) => setItemForm({ ...itemForm, nameHi: e.target.value })}
                    className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#1E6FD9]"
                  />
                  <input
                    type="text"
                    lang="hi"
                    placeholder="Hindi description (optional)"
                    value={itemForm.descriptionHi}
                    maxLength={300}
                    onChange={(e) => setItemForm({ ...itemForm, descriptionHi: e.target.value })}
                    className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#1E6FD9]"
                  />
                </div>

                <div className="flex gap-4 mb-3">
                  <select
                    value={itemForm.foodType}
                    onChange={(e) => setItemForm({ ...itemForm, foodType: e.target.value })}
                    className="px-3 py-2 border border-gray-300 rounded-lg text-sm"
                  >
                    <option value="VEG">Veg</option>
                    <option value="NON_VEG">Non-Veg</option>
                    <option value="EGG">Egg</option>
                  </select>

                  <select
                    value={itemForm.spiceLevel}
                    onChange={(e) => setItemForm({ ...itemForm, spiceLevel: Number(e.target.value) })}
                    aria-label="Spice level"
                    className="px-3 py-2 border border-gray-300 rounded-lg text-sm"
                  >
                    <option value={0}>Not spicy</option>
                    <option value={1}>🌶️ Mild</option>
                    <option value={2}>🌶️🌶️ Medium</option>
                    <option value={3}>🌶️🌶️🌶️ Hot</option>
                  </select>

                  <label className="flex items-center gap-2 text-sm">
                    <input type="checkbox" checked={itemForm.isChefSpecial} onChange={(e) => setItemForm({ ...itemForm, isChefSpecial: e.target.checked })} />
                    Chef&apos;s special
                  </label>

                  <label className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={itemForm.isBestseller}
                      onChange={(e) => setItemForm({ ...itemForm, isBestseller: e.target.checked })}
                      className="rounded"
                    />
                    <Star className="w-4 h-4" aria-hidden="true" /> Bestseller
                  </label>
                </div>

                {/* Suggest with — customer ko "Goes well with" upsell */}
                <div className="mb-3">
                  <span className="block text-sm font-medium text-gray-700 mb-1">Suggest with (upsell, optional)</span>
                  <p className="text-xs text-gray-500 mb-2">When a guest adds this dish, we suggest these — e.g. Butter Naan with Paneer Tikka. Max 3.</p>
                  <div className="flex flex-wrap gap-1.5 mb-2">
                    {itemForm.suggestIds.map((sid) => {
                      const it = categories.flatMap((c) => c.items).find((x) => x.id === sid);
                      return (
                        <span key={sid} className="inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-200 pl-3 pr-1 py-0.5 text-xs text-amber-900">
                          {it?.name ?? "Removed dish"}
                          <button
                            type="button"
                            aria-label="Remove suggestion"
                            onClick={() => setItemForm({ ...itemForm, suggestIds: itemForm.suggestIds.filter((x) => x !== sid) })}
                            className="w-6 h-6 rounded-full hover:bg-amber-100 flex items-center justify-center"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </span>
                      );
                    })}
                  </div>
                  {itemForm.suggestIds.length < 3 && (
                    <select
                      value=""
                      onChange={(e) => e.target.value && setItemForm({ ...itemForm, suggestIds: [...itemForm.suggestIds, e.target.value] })}
                      className="w-full sm:w-auto px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white"
                      aria-label="Add a dish to suggest"
                    >
                      <option value="">+ Add a dish to suggest…</option>
                      {categories.map((c) => (
                        <optgroup key={c.id} label={c.name}>
                          {c.items
                            .filter((x) => x.id !== editingId && !itemForm.suggestIds.includes(x.id))
                            .map((x) => (
                              <option key={x.id} value={x.id}>
                                {x.name} — ₹{Number(x.basePrice)}
                              </option>
                            ))}
                        </optgroup>
                      ))}
                    </select>
                  )}
                </div>

                {/* Variants */}
                <div className="mb-3">
                  <div className="flex flex-wrap items-center justify-between mb-2 gap-2">
                    <span className="text-sm font-medium text-gray-700">Variants (optional)</span>
                    <button onClick={addVariantRow} className="text-xs text-[#1E6FD9] hover:text-[#1558B0]">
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
                      <button
                        aria-label="Remove variant"
                        onClick={() => setItemForm({ ...itemForm, variants: itemForm.variants.filter((_, j) => j !== i) })}
                        className="w-10 text-gray-400 hover:text-red-600"
                      >
                        <X className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>
                  ))}
                </div>

                {/* Addons */}
                <div className="mb-3">
                  <div className="flex flex-wrap items-center justify-between mb-2 gap-2">
                    <span className="text-sm font-medium text-gray-700">Add-ons (optional)</span>
                    <button onClick={addAddonRow} className="text-xs text-[#1E6FD9] hover:text-[#1558B0]">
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
                      <button
                        aria-label="Remove add-on"
                        onClick={() => setItemForm({ ...itemForm, addons: itemForm.addons.filter((_, j) => j !== i) })}
                        className="w-10 text-gray-400 hover:text-red-600"
                      >
                        <X className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>
                  ))}
                </div>

                <div className="flex gap-2">
                  <button
                    onClick={() => handleSaveItem(catId)}
                    disabled={savingItem || uploading}
                    className="px-5 py-2 bg-[#1E6FD9] hover:bg-[#1558B0] disabled:opacity-60 text-white font-medium rounded-lg text-sm transition"
                  >
                    {savingItem ? "Saving…" : editingId ? "Save Changes" : "Save Item"}
                  </button>
                  <button
                    onClick={() => {
                      setShowAddItem(null);
                      setEditingId(null);
                    }}
                    className="px-5 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg text-sm transition"
                  >
                    Cancel
                  </button>
                </div>
              </div>
  );

  if (loading) {
    return <PageSkeleton />;
  }

  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-3 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 mb-1">Menu Management</h1>
          <p className="text-gray-500">Create categories and add food items</p>
        </div>
        {categories.length > 0 && (
          <button onClick={() => setShowPrices(true)} className="h-10 px-4 rounded-lg border border-gray-300 bg-white text-sm font-semibold text-gray-800 hover:bg-gray-50">
            ₹ Change prices
          </button>
        )}
      </div>
      <UndoPriceChange refreshKey={priceKey} onDone={fetchMenu} />
      {showPrices && (
        <PriceChangeDialog
          categories={categories.map((c) => ({ id: c.id, name: c.name }))}
          onClose={() => setShowPrices(false)}
          onDone={() => { setShowPrices(false); setPriceKey((k) => k + 1); fetchMenu(); }}
        />
      )}

      {/* Add Category */}
      <div className="bg-white rounded-xl border border-gray-200 p-5 mb-6">
        <h2 className="font-semibold text-gray-900 mb-3">Add Category</h2>
        <div className="flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            value={newCatName}
            onChange={(e) => setNewCatName(e.target.value)}
            placeholder="e.g. Starters, Main Course, Drinks"
            className="flex-1 px-4 py-2.5 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1E6FD9] text-sm"
            onKeyDown={(e) => e.key === "Enter" && handleAddCategory()}
          />
          <button
            onClick={handleAddCategory}
            className="px-5 py-2.5 bg-[#1E6FD9] hover:bg-[#1558B0] text-white font-medium rounded-lg text-sm transition"
          >
            + Add Category
          </button>
        </div>
      </div>

      {/* Categories + Items */}
      {categories.length === 0 ? (
        <div className="bg-white rounded-xl border border-gray-200 p-10 text-center">
          <p className="text-3xl mb-3"><ClipboardList className="w-10 h-10 mx-auto text-gray-300" strokeWidth={1.5} aria-hidden="true" /> </p>
          <p className="text-gray-500">No categories yet. Add one above to start building your menu!</p>
        </div>
      ) : (
        categories.map((cat) => (
          <div key={cat.id} className="bg-white rounded-xl border border-gray-200 p-5 mb-4">
            <div className="flex flex-wrap items-center justify-between mb-4 gap-2">
              <h3 className="font-semibold text-gray-900 text-lg">
                {cat.name}
                <span className="text-sm font-normal text-gray-500 ml-2">
                  ({cat.items.length} items)
                </span>
              </h3>
              <div className="flex items-center gap-3">
              <button onClick={() => handleRenameCategory(cat)} className="text-xs text-gray-500 hover:text-gray-800"><Pencil className="w-4 h-4" aria-hidden="true" /> Rename</button>
              <button onClick={() => handleHindiCategory(cat)} className="text-xs text-gray-500 hover:text-gray-800" title="Hindi name">{cat.nameHi ? `हिं: ${cat.nameHi}` : "+ हिंदी"}</button>
              <button onClick={() => handleStationCategory(cat)} className={`text-xs ${cat.station ? "font-medium text-orange-700" : "text-gray-500"} hover:text-gray-800`} title="Kitchen station">
                {cat.station ? `Station: ${cat.station}` : "+ Kitchen station"}
              </button>
              <button onClick={() => handleDeleteCategory(cat)} className="text-xs text-red-500 hover:text-red-700"><Trash2 className="w-4 h-4" aria-hidden="true" /> Delete</button>
              <button
                onClick={() => {
                  setShowAddItem(showAddItem === cat.id && !editingId ? null : cat.id);
                  setEditingId(null);
                  setItemForm(emptyForm());
                }}
                className="px-4 py-2 bg-[#E8F3FE] text-[#1558B0] hover:bg-[#DCEBFC] font-medium rounded-lg text-sm transition"
              >
                + Add Item
              </button>
              </div>
            </div>

            {/* Add Item Form */}
            {/* Naya item — category ke upar. Edit wala form usi dish ki jagah khulta hai */}
            {showAddItem === cat.id && !editingId && renderItemForm(cat.id)}

            {/* Items List */}
            {cat.items.length === 0 ? (
              <p className="text-sm text-gray-400">No items in this category yet</p>
            ) : (
              <div className="space-y-3">
                {cat.items.map((item) =>
                  editingId === item.id ? (
                    <div key={item.id}>{renderItemForm(cat.id)}</div>
                  ) : (
                  <div
                    key={item.id}
                    className={`border rounded-lg p-4 ${
                      item.isAvailable ? "border-gray-200" : "border-red-200 bg-red-50/30"
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      {item.image && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={item.image} alt="" loading="lazy" className="w-16 h-16 rounded-lg object-cover border shrink-0" />
                      )}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <span>
                            <FoodMark type={item.foodType} />
                          </span>
                          <span className="font-semibold text-gray-900">{item.name}</span>
                          {(item.spiceLevel ?? 0) > 0 && <span className="text-xs" title="Spice level">{"🌶️".repeat(item.spiceLevel ?? 0)}</span>}
                          {item.isChefSpecial && <span className="text-xs bg-purple-100 text-purple-700 px-2 py-0.5 rounded-full">Chef&apos;s special</span>}
                          {item.isBestseller && (
                            <span className="text-xs bg-yellow-100 text-yellow-700 px-2 py-0.5 rounded-full">
                              <Star className="w-4 h-4" aria-hidden="true" /> Bestseller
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
                          <div className="flex flex-wrap gap-2 mt-1">
                            {item.variants.map((v) => (
                              <span key={v.id} className="text-xs bg-gray-100 text-gray-600 px-2 py-1 rounded">
                                {v.name}: ₹{Number(v.price)}
                              </span>
                            ))}
                          </div>
                        )}
                        {item.addons.length > 0 && (
                          <div className="flex flex-wrap gap-2 mt-1">
                            {item.addons.map((a) => (
                              <span key={a.id} className="text-xs bg-blue-50 text-blue-600 px-2 py-1 rounded">
                                +{a.name}: ₹{Number(a.price)}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>

                      {/* Phone pe buttons naam ke neeche poori line mein */}
                      <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto sm:justify-end sm:ml-4">
                        <button
                          onClick={() => startEdit(cat.id, item)}
                          className="text-sm px-3 py-2 rounded bg-[#E8F3FE] text-[#1558B0] hover:bg-[#DCEBFC] font-medium"
                        >
                          <Pencil className="w-4 h-4" aria-hidden="true" /> Edit
                        </button>
                        <button
                          onClick={() => toggleBestseller(item.id, item.isBestseller)}
                          className={`text-sm px-3 py-2 rounded ${
                            item.isBestseller
                              ? "bg-yellow-100 text-yellow-700"
                              : "bg-gray-100 text-gray-500"
                          }`}
                          title="Toggle Bestseller"
                        >
                          <Star className="w-4 h-4" aria-hidden="true" />
                        </button>
                        <button
                          onClick={() => toggleAvailability(item.id, item.isAvailable)}
                          className={`text-sm px-3 py-2 rounded font-medium ${
                            item.isAvailable
                              ? "bg-green-100 text-green-700"
                              : "bg-red-100 text-red-700"
                          }`}
                        >
                          {item.isAvailable ? "Available" : "Sold Out"}
                        </button>
                        <button
                          onClick={() => handleDelete(item.id, item.name)}
                          aria-label={`Delete ${item.name}`}
                          className="text-sm px-3 py-2 bg-red-50 text-red-500 hover:bg-red-100 rounded"
                        >
                          <Trash2 className="w-4 h-4" aria-hidden="true" />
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