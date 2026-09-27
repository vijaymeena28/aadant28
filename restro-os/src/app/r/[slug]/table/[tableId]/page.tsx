"use client";
import { useState, useEffect } from "react";
import { useParams } from "next/navigation";

interface Variant { id: string; name: string; price: number; }
interface Addon { id: string; name: string; price: number; }
interface MenuItem { id: string; name: string; description: string | null; basePrice: number; image: string | null; foodType: string; isBestseller: boolean; isAvailable: boolean; variants: Variant[]; addons: Addon[]; }
interface Category { id: string; name: string; items: MenuItem[]; }
interface TrackedOrder { id: string; orderNumber: number; status: string; total: number; createdAt: string; items: { itemName: string; variantName: string | null; quantity: number }[]; }
const ORDER_STATUS: Record<string, { label: string; color: string }> = {
  NEW: { label: "📨 Order bheja gaya", color: "text-blue-600" },
  ACCEPTED: { label: "✅ Accept ho gaya", color: "text-purple-600" },
  PREPARING: { label: "🍳 Ban raha hai", color: "text-yellow-600" },
  READY: { label: "🎉 Ready hai!", color: "text-green-600" },
  COMPLETED: { label: "✔️ Serve ho gaya", color: "text-gray-500" },
  CANCELLED: { label: "✕ Cancel hua", color: "text-red-600" },
};
const TRACK_TTL = 12 * 60 * 60 * 1000;
interface CartItem { cartId: string; menuItemId: string; name: string; foodType: string; variantId: string | null; variantName: string | null; unitPrice: number; quantity: number; addons: { addonId: string; name: string; price: number }[]; totalPrice: number; specialInstruction: string; }

export default function CustomerMenuPage() {
  const params = useParams();
  const slug = params.slug as string;
  const tableId = params.tableId as string;
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [activeCategory, setActiveCategory] = useState("");
  const [selectedItem, setSelectedItem] = useState<MenuItem | null>(null);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [showCart, setShowCart] = useState(false);
  const [showCheckout, setShowCheckout] = useState(false);
  const [orderPlaced, setOrderPlaced] = useState<any>(null);
  const [placing, setPlacing] = useState(false);
  const [selectedVariant, setSelectedVariant] = useState<string | null>(null);
  const [selectedAddons, setSelectedAddons] = useState<string[]>([]);
  const [itemQty, setItemQty] = useState(1);
  const [itemInstruction, setItemInstruction] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [trackedIds, setTrackedIds] = useState<string[]>([]);
  const [myOrders, setMyOrders] = useState<TrackedOrder[]>([]);
  const [showMyOrders, setShowMyOrders] = useState(false);
  const trackKey = `restroos-orders:${tableId}`;

  // Is table se pehle kiye orders yaad rakho (12 ghante tak)
  useEffect(() => {
    try {
      const saved: { id: string; at: number }[] = JSON.parse(localStorage.getItem(trackKey) || "[]");
      setTrackedIds(saved.filter((o) => Date.now() - o.at < TRACK_TTL).map((o) => o.id));
    } catch {}
  }, [trackKey]);

  const trackOrder = (id: string) => {
    setTrackedIds((prev) => [id, ...prev.filter((x) => x !== id)].slice(0, 20));
    try {
      const saved: { id: string; at: number }[] = JSON.parse(localStorage.getItem(trackKey) || "[]");
      const fresh = [{ id, at: Date.now() }, ...saved.filter((o) => Date.now() - o.at < TRACK_TTL)].slice(0, 20);
      localStorage.setItem(trackKey, JSON.stringify(fresh));
    } catch {}
  };

  // Order status har 10 second refresh
  useEffect(() => {
    if (trackedIds.length === 0) return;
    let stopped = false;
    const poll = async () => {
      try {
        const res = await fetch(`/api/public/orders?tableQrId=${tableId}&orderIds=${trackedIds.join(",")}`);
        const json = await res.json();
        if (json.success && !stopped) setMyOrders(json.data);
      } catch {}
    };
    poll();
    const interval = setInterval(poll, 10000);
    return () => { stopped = true; clearInterval(interval); };
  }, [trackedIds, tableId]);

  const activeMyOrders = myOrders.filter((o) => !["COMPLETED", "CANCELLED"].includes(o.status));

  useEffect(() => {
    const fetchMenu = async () => {
      try {
        const res = await fetch(`/api/public/menu?slug=${slug}&tableQrId=${tableId}`);
        const json = await res.json();
        if (json.success) { setData(json.data); if (json.data.categories.length > 0) setActiveCategory(json.data.categories[0].id); }
        else setError(json.error);
      } catch { setError("Could not load menu"); }
      finally { setLoading(false); }
    };
    fetchMenu();
  }, [slug, tableId]);

  const addToCart = () => {
    if (!selectedItem) return;
    const variant = selectedItem.variants.find(v => v.id === selectedVariant);
    const unitPrice = variant ? Number(variant.price) : Number(selectedItem.basePrice);
    const addonItems = selectedAddons.map(id => { const a = selectedItem.addons.find(x => x.id === id)!; return { addonId: a.id, name: a.name, price: Number(a.price) }; });
    const addonTotal = addonItems.reduce((sum, a) => sum + a.price, 0);
    const totalPrice = (unitPrice + addonTotal) * itemQty;
    const cartItem: CartItem = { cartId: Date.now().toString(), menuItemId: selectedItem.id, name: selectedItem.name, foodType: selectedItem.foodType, variantId: variant?.id || null, variantName: variant?.name || null, unitPrice, quantity: itemQty, addons: addonItems, totalPrice, specialInstruction: itemInstruction };
    setCart([...cart, cartItem]);
    setSelectedItem(null);
    setSelectedVariant(null); setSelectedAddons([]); setItemQty(1); setItemInstruction("");
  };

  const removeFromCart = (cartId: string) => { setCart(cart.filter(c => c.cartId !== cartId)); };
  const cartTotal = cart.reduce((sum, c) => sum + c.totalPrice, 0);
  const taxPercent = data?.restaurant?.taxPercent ? Number(data.restaurant.taxPercent) : 0;
  const taxAmount = (cartTotal * taxPercent) / 100;
  const grandTotal = cartTotal + taxAmount;

  const handlePlaceOrder = async () => {
    setPlacing(true);
    try {
      const res = await fetch("/api/public/orders", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tableQrId: tableId, customerName: customerName || undefined, customerPhone: customerPhone || undefined, consentGiven: !!customerPhone,
          items: cart.map(c => ({ menuItemId: c.menuItemId, variantId: c.variantId, quantity: c.quantity, specialInstruction: c.specialInstruction || undefined, addons: c.addons.map(a => ({ addonId: a.addonId })) })),
        }),
      });
      const json = await res.json();
      if (json.success) { trackOrder(json.data.orderId); setOrderPlaced(json.data); setCart([]); setShowCart(false); setShowCheckout(false); }
      else { alert(json.error || "Order failed"); }
    } catch { alert("Something went wrong"); }
    finally { setPlacing(false); }
  };

  if (loading) return (<div className="min-h-screen bg-white flex items-center justify-center"><div className="w-10 h-10 border-4 border-orange-500 border-t-transparent rounded-full animate-spin"></div></div>);

  if (error || !data) return (<div className="min-h-screen bg-white flex items-center justify-center p-4 text-center"><div><p className="text-4xl mb-3">😕</p><h1 className="text-xl font-bold">Menu Not Available</h1><p className="text-gray-500">{error}</p></div></div>);

  if (orderPlaced) return (
    <div className="min-h-screen bg-gradient-to-b from-green-50 to-white flex items-center justify-center p-4">
      <div className="text-center max-w-sm">
        <div className="text-6xl mb-4">🎉</div>
        <h1 className="text-2xl font-bold text-gray-900 mb-2">Order Placed!</h1>
        <p className="text-gray-500 mb-4">Order #{orderPlaced.orderNumber}</p>
        <div className="bg-white rounded-xl border p-4 mb-6 text-left">
          <div className="flex justify-between text-sm mb-2"><span className="text-gray-500">Items</span><span>{orderPlaced.items}</span></div>
          <div className="flex justify-between text-sm mb-2"><span className="text-gray-500">Status</span>{(() => { const live = myOrders.find((o) => o.id === orderPlaced.orderId); const st = ORDER_STATUS[live?.status || "NEW"]; return <span className={`font-medium ${st.color}`}>{st.label}</span>; })()}</div>
          <div className="flex justify-between font-bold"><span>Total</span><span>₹{orderPlaced.total.toFixed(2)}</span></div>
        </div>
        <p className="text-sm text-gray-400 mb-4">Status apne aap update hota rahega. Aur kuch chahiye toh menu se phir order karo!</p>
        {data.restaurant.googleReviewUrl && (
          <a href={data.restaurant.googleReviewUrl} target="_blank" rel="noopener noreferrer" className="inline-block px-6 py-2.5 bg-blue-500 hover:bg-blue-600 text-white rounded-xl text-sm font-medium">⭐ Share your experience on Google</a>
        )}
        <button onClick={() => { setOrderPlaced(null); }} className="block w-full mt-3 text-sm text-orange-500">← Back to Menu</button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="sticky top-0 z-20 bg-white border-b shadow-sm">
        <div className="max-w-lg mx-auto px-4 py-3">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="font-bold text-lg text-gray-900">{data.restaurant.name}</h1>
              <p className="text-xs text-gray-500">📍 Table: {data.table.label}</p>
            </div>
            <div className="w-10 h-10 bg-orange-500 rounded-full flex items-center justify-center">
              <span className="text-white font-bold">{data.restaurant.name.charAt(0)}</span>
            </div>
          </div>
          <div className="mt-3 relative">
            <span className="absolute left-3 top-2.5 text-gray-400">🔍</span>
            <input type="text" value={search} onChange={e => setSearch(e.target.value)} placeholder="Search menu..." className="w-full pl-9 pr-4 py-2 bg-gray-100 rounded-full text-sm focus:outline-none focus:ring-2 focus:ring-orange-500" />
          </div>
        </div>
        {!search && (
          <div className="max-w-lg mx-auto px-4 pb-2">
            <div className="flex gap-2 overflow-x-auto" style={{ scrollbarWidth: "none" }}>
              {data.categories.map((cat: Category) => (
                <button key={cat.id} onClick={() => { setActiveCategory(cat.id); document.getElementById(`cat-${cat.id}`)?.scrollIntoView({ behavior: "smooth" }); }}
                  className={`whitespace-nowrap px-4 py-1.5 rounded-full text-sm font-medium transition ${activeCategory === cat.id ? "bg-orange-500 text-white" : "bg-gray-100 text-gray-600"}`}>
                  {cat.name}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {myOrders.length > 0 && (
        <div className="max-w-lg mx-auto px-4 pt-3">
          <button onClick={() => setShowMyOrders(true)} className="w-full flex items-center justify-between bg-white border rounded-xl px-4 py-3 text-sm shadow-sm">
            <span className="font-medium">📋 My Orders ({myOrders.length})</span>
            {activeMyOrders[0] ? (
              <span className={ORDER_STATUS[activeMyOrders[0].status]?.color}>#{activeMyOrders[0].orderNumber} {ORDER_STATUS[activeMyOrders[0].status]?.label}</span>
            ) : (
              <span className="text-gray-400">View →</span>
            )}
          </button>
        </div>
      )}

      {showMyOrders && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-end sm:items-center justify-center">
          <div className="bg-white w-full max-w-lg rounded-t-2xl sm:rounded-2xl p-5 max-h-[85vh] overflow-y-auto">
            <div className="flex justify-between mb-4"><h2 className="text-xl font-bold">My Orders</h2><button onClick={() => setShowMyOrders(false)} className="text-gray-400 text-xl">✕</button></div>
            {myOrders.map((o) => (
              <div key={o.id} className="border rounded-xl p-3 mb-3">
                <div className="flex justify-between mb-1">
                  <span className="font-bold">Order #{o.orderNumber}</span>
                  <span className={`text-sm font-medium ${ORDER_STATUS[o.status]?.color}`}>{ORDER_STATUS[o.status]?.label}</span>
                </div>
                {o.items.map((it, i) => (
                  <p key={i} className="text-sm text-gray-600">{it.quantity}× {it.itemName}{it.variantName ? ` (${it.variantName})` : ""}</p>
                ))}
                <p className="text-sm font-medium mt-1">₹{o.total.toFixed(2)}</p>
              </div>
            ))}
            <p className="text-xs text-gray-400 text-center">Status har 10 second mein update hota hai</p>
          </div>
        </div>
      )}

      <div className="max-w-lg mx-auto px-4 py-4 pb-28">
        {data.categories.map((cat: Category) => {
          const items = search ? cat.items.filter(i => i.name.toLowerCase().includes(search.toLowerCase())) : cat.items;
          if (items.length === 0) return null;
          return (
            <div key={cat.id} id={`cat-${cat.id}`} className="mb-6">
              <h2 className="text-lg font-bold text-gray-900 mb-3">{cat.name} <span className="text-sm font-normal text-gray-400">({items.length})</span></h2>
              {items.map(item => (
                <div key={item.id} onClick={() => { setSelectedItem(item); setSelectedVariant(null); setSelectedAddons([]); setItemQty(1); setItemInstruction(""); if (item.variants.length > 0) setSelectedVariant(item.variants[0].id); }}
                  className="bg-white rounded-xl border border-gray-200 p-4 mb-3 cursor-pointer active:scale-[0.99] transition">
                  <div className="flex justify-between">
                    <div className="flex-1">
                      <div className="flex items-center gap-2 mb-1">
                        <span className="text-sm">{item.foodType === "VEG" ? "🟢" : item.foodType === "NON_VEG" ? "🔴" : "🟡"}</span>
                        {item.isBestseller && <span className="text-[10px] bg-yellow-100 text-yellow-700 px-1.5 py-0.5 rounded font-medium">⭐ Bestseller</span>}
                      </div>
                      <h3 className="font-semibold text-gray-900 text-sm">{item.name}</h3>
                      {item.description && <p className="text-xs text-gray-400 mt-0.5">{item.description}</p>}
                      <p className="text-sm font-bold text-gray-900 mt-1">₹{Number(item.basePrice)}{item.variants.length > 0 && <span className="text-xs font-normal text-gray-400 ml-1">onwards</span>}</p>
                    </div>
                    <div className="ml-3 flex flex-col items-center">
                      <div className="w-20 h-20 bg-gray-100 rounded-lg flex items-center justify-center text-2xl">{item.foodType === "VEG" ? "🥗" : "🍗"}</div>
                      <span className="mt-1.5 px-4 py-1 bg-orange-500 text-white text-xs font-semibold rounded-lg">ADD</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          );
        })}
      </div>

      {cart.length > 0 && !showCart && (
        <div className="fixed bottom-0 left-0 right-0 z-30 bg-orange-500 text-white p-4 max-w-lg mx-auto rounded-t-2xl cursor-pointer" onClick={() => setShowCart(true)}>
          <div className="flex items-center justify-between">
            <span className="font-semibold">{cart.length} item{cart.length > 1 ? "s" : ""} | ₹{cartTotal.toFixed(0)}</span>
            <span className="font-semibold">View Cart →</span>
          </div>
        </div>
      )}

      {selectedItem && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-end sm:items-center justify-center">
          <div className="bg-white w-full max-w-lg rounded-t-2xl sm:rounded-2xl p-5 max-h-[85vh] overflow-y-auto">
            <div className="flex justify-between mb-3">
              <div>
                <div className="flex items-center gap-2"><span>{selectedItem.foodType === "VEG" ? "🟢" : "🔴"}</span><h2 className="text-xl font-bold">{selectedItem.name}</h2></div>
                {selectedItem.description && <p className="text-sm text-gray-500 mt-1">{selectedItem.description}</p>}
              </div>
              <button onClick={() => setSelectedItem(null)} className="text-gray-400 text-xl">✕</button>
            </div>
            {selectedItem.variants.length > 0 && (
              <div className="mb-4">
                <h3 className="text-sm font-semibold mb-2">Choose Variant</h3>
                {selectedItem.variants.map(v => (
                  <label key={v.id} className={`flex items-center justify-between p-3 border rounded-lg mb-2 cursor-pointer ${selectedVariant === v.id ? "border-orange-500 bg-orange-50" : "border-gray-200"}`}>
                    <div className="flex items-center gap-2"><input type="radio" name="variant" checked={selectedVariant === v.id} onChange={() => setSelectedVariant(v.id)} className="accent-orange-500" /><span className="text-sm">{v.name}</span></div>
                    <span className="text-sm font-medium">₹{Number(v.price)}</span>
                  </label>
                ))}
              </div>
            )}
            {selectedItem.addons.length > 0 && (
              <div className="mb-4">
                <h3 className="text-sm font-semibold mb-2">Add-ons</h3>
                {selectedItem.addons.map(a => (
                  <label key={a.id} className={`flex items-center justify-between p-3 border rounded-lg mb-2 cursor-pointer ${selectedAddons.includes(a.id) ? "border-orange-500 bg-orange-50" : "border-gray-200"}`}>
                    <div className="flex items-center gap-2"><input type="checkbox" checked={selectedAddons.includes(a.id)} onChange={() => setSelectedAddons(selectedAddons.includes(a.id) ? selectedAddons.filter(x => x !== a.id) : [...selectedAddons, a.id])} className="accent-orange-500" /><span className="text-sm">{a.name}</span></div>
                    <span className="text-sm font-medium text-green-600">+₹{Number(a.price)}</span>
                  </label>
                ))}
              </div>
            )}
            <input type="text" value={itemInstruction} onChange={e => setItemInstruction(e.target.value)} placeholder="Special instructions (optional)" className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm mb-4" />
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3 bg-gray-100 rounded-lg">
                <button onClick={() => setItemQty(Math.max(1, itemQty - 1))} className="px-3 py-2 font-bold text-lg">−</button>
                <span className="font-semibold">{itemQty}</span>
                <button onClick={() => setItemQty(itemQty + 1)} className="px-3 py-2 font-bold text-lg">+</button>
              </div>
              <button onClick={addToCart} className="px-6 py-2.5 bg-orange-500 hover:bg-orange-600 text-white font-semibold rounded-xl transition">Add to Cart</button>
            </div>
          </div>
        </div>
      )}

      {showCart && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-end sm:items-center justify-center">
          <div className="bg-white w-full max-w-lg rounded-t-2xl sm:rounded-2xl p-5 max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between mb-4"><h2 className="text-xl font-bold">Your Cart</h2><button onClick={() => setShowCart(false)} className="text-gray-400 text-xl">✕</button></div>
            {cart.length === 0 ? <p className="text-gray-500 text-center py-8">Cart is empty</p> : (
              <>
                {cart.map(item => (
                  <div key={item.cartId} className="flex items-start justify-between py-3 border-b">
                    <div className="flex-1">
                      <div className="flex items-center gap-2"><span>{item.foodType === "VEG" ? "🟢" : "🔴"}</span><span className="font-medium text-sm">{item.name}</span></div>
                      {item.variantName && <p className="text-xs text-gray-400 ml-5">{item.variantName}</p>}
                      {item.addons.map(a => <p key={a.addonId} className="text-xs text-gray-400 ml-5">+ {a.name}</p>)}
                      {item.specialInstruction && <p className="text-xs text-gray-400 ml-5 italic">&ldquo;{item.specialInstruction}&rdquo;</p>}
                      <p className="text-xs text-gray-500 ml-5 mt-1">Qty: {item.quantity}</p>
                    </div>
                    <div className="text-right"><p className="font-medium text-sm">₹{item.totalPrice.toFixed(0)}</p><button onClick={() => removeFromCart(item.cartId)} className="text-xs text-red-500 mt-1">Remove</button></div>
                  </div>
                ))}
                <div className="mt-4 space-y-2 text-sm">
                  <div className="flex justify-between"><span className="text-gray-500">Subtotal</span><span>₹{cartTotal.toFixed(2)}</span></div>
                  {taxPercent > 0 && <div className="flex justify-between"><span className="text-gray-500">GST ({taxPercent}%)</span><span>₹{taxAmount.toFixed(2)}</span></div>}
                  <div className="flex justify-between font-bold text-base pt-2 border-t"><span>Total</span><span>₹{grandTotal.toFixed(2)}</span></div>
                </div>
                <button onClick={() => { setShowCart(false); setShowCheckout(true); }} className="w-full mt-4 py-3 bg-orange-500 hover:bg-orange-600 text-white font-semibold rounded-xl transition">Proceed to Order →</button>
              </>
            )}
          </div>
        </div>
      )}

      {showCheckout && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-end sm:items-center justify-center">
          <div className="bg-white w-full max-w-lg rounded-t-2xl sm:rounded-2xl p-5">
            <div className="flex justify-between mb-4"><h2 className="text-xl font-bold">Place Order</h2><button onClick={() => setShowCheckout(false)} className="text-gray-400 text-xl">✕</button></div>
            <div className="bg-orange-50 border border-orange-200 rounded-lg p-3 mb-4">
              <p className="text-sm text-orange-700 font-medium">📱 Apna naam aur phone number daalo taaki order track kar sako</p>
            </div>
            <div className="mb-3">
              <label className="block text-sm font-medium text-gray-700 mb-1">Aapka Naam <span className="text-red-500">*</span></label>
              <input type="text" value={customerName} onChange={e => setCustomerName(e.target.value)} placeholder="Apna naam likho" className="w-full px-4 py-2.5 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-orange-500" />
            </div>
            <div className="mb-4">
              <label className="block text-sm font-medium text-gray-700 mb-1">Mobile Number <span className="text-red-500">*</span></label>
              <input type="tel" value={customerPhone} onChange={e => setCustomerPhone(e.target.value)} placeholder="9876543210" maxLength={10} className="w-full px-4 py-2.5 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-orange-500" />
            </div>
            <div className="bg-gray-50 rounded-lg p-3 mb-4 text-sm">
              <div className="flex justify-between"><span className="text-gray-500">{cart.length} items</span><span>₹{cartTotal.toFixed(0)}</span></div>
              {taxPercent > 0 && <div className="flex justify-between"><span className="text-gray-500">GST</span><span>₹{taxAmount.toFixed(2)}</span></div>}
              <div className="flex justify-between font-bold mt-1 pt-1 border-t"><span>Total</span><span>₹{grandTotal.toFixed(2)}</span></div>
            </div>
            <button onClick={() => { if (!customerName.trim()) { alert("Please enter your name"); return; } if (!customerPhone.trim() || customerPhone.trim().length < 10) { alert("Please enter valid 10-digit mobile number"); return; } handlePlaceOrder(); }} disabled={placing}
              className="w-full py-3 bg-green-500 hover:bg-green-600 disabled:bg-green-300 text-white font-bold rounded-xl transition text-lg">
              {placing ? "Placing Order..." : `Place Order — ₹${grandTotal.toFixed(0)}`}
            </button>
            <p className="text-[10px] text-gray-400 text-center mt-2">By placing order, you agree to share your details with the restaurant</p>
          </div>
        </div>
      )}
    </div>
  );
}
