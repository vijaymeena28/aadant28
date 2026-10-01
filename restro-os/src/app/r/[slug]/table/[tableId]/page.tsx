"use client";
import { toast } from "sonner";
import { useState, useEffect } from "react";
import { useParams } from "next/navigation";
import { usePolling } from "@/lib/use-polling";

interface Variant { id: string; name: string; price: number; }
interface Addon { id: string; name: string; price: number; }
interface MenuItem { id: string; name: string; description: string | null; basePrice: number; image: string | null; foodType: string; isBestseller: boolean; isAvailable: boolean; variants: Variant[]; addons: Addon[]; }
interface Category { id: string; name: string; items: MenuItem[]; }
interface TrackedOrder { id: string; orderNumber: number; status: string; paymentStatus?: string | null; total: number; createdAt: string; items: { itemName: string; variantName: string | null; quantity: number }[]; }
interface PlacedOrder { orderId: string; orderNumber: number; status: string; total: number; items: number; paymentMode: string; upi?: { link: string; qr: string; upiId: string; payeeName: string | null }; razorpay?: { keyId: string; orderId: string; amount: number; currency: string; name: string }; }
type RazorpayCtor = new (options: Record<string, unknown>) => { open: () => void };
const getRazorpay = () => (window as unknown as { Razorpay?: RazorpayCtor }).Razorpay;
const PAY_LABEL: Record<string, string> = {
  COUNTER: "💵 Pay at counter",
  UPI_DIRECT: "📱 UPI (GPay, PhonePe, Paytm)",
  RAZORPAY_OWN: "💳 Pay online (UPI, Card, Netbanking)",
  RAZORPAY_PLATFORM: "💳 Pay online (UPI, Card, Netbanking)",
};
function loadRazorpay(): Promise<boolean> {
  return new Promise((resolve) => {
    if (getRazorpay()) return resolve(true);
    const s = document.createElement("script");
    s.src = "https://checkout.razorpay.com/v1/checkout.js";
    s.onload = () => resolve(true);
    s.onerror = () => resolve(false);
    document.body.appendChild(s);
  });
}
// Payment baaki hai toh status alag dikhao
function statusInfo(o?: { status: string; paymentStatus?: string | null }) {
  if (o?.status === "AWAITING_PAYMENT") {
    return o.paymentStatus === "CLAIMED"
      ? { label: "⏳ Confirming your payment", color: "text-amber-600" }
      : { label: "💳 Awaiting payment", color: "text-amber-600" };
  }
  return ORDER_STATUS[o?.status || "NEW"] || ORDER_STATUS.NEW;
}
const ORDER_STATUS: Record<string, { label: string; color: string }> = {
  NEW: { label: "📨 Order sent", color: "text-blue-600" },
  ACCEPTED: { label: "✅ Accepted", color: "text-indigo-600" },
  PREPARING: { label: "🍳 Being prepared", color: "text-yellow-600" },
  READY: { label: "🎉 Ready!", color: "text-green-600" },
  COMPLETED: { label: "✔️ Served", color: "text-gray-500" },
  CANCELLED: { label: "✕ Cancelled", color: "text-red-600" },
};
const TRACK_TTL = 12 * 60 * 60 * 1000;
interface LoyaltyInfo { cardName: string; stampIcon: string; rewards: { title: string; stampsRequired: number }[] }
interface LoyaltyCardState { cardName: string; stampIcon: string; stamps: number; size: number; rewards: { title: string; stampsRequired: number; unlocked: boolean; redeemed: boolean }[] }

// Customer ka digital stamp card
function StampCard({ info, card }: { info: LoyaltyInfo; card: LoyaltyCardState | null }) {
  const size = card?.size || info.rewards.reduce((m, r) => Math.max(m, r.stampsRequired), 0);
  const stamps = card?.stamps ?? 0;
  const unlocked = card?.rewards.filter((r) => r.unlocked) ?? [];
  const next = (card?.rewards ?? info.rewards.map((r) => ({ ...r, unlocked: false, redeemed: false })))
    .filter((r) => !r.redeemed && r.stampsRequired > stamps)
    .sort((a, b) => a.stampsRequired - b.stampsRequired)[0];
  return (
    <div className="rounded-2xl bg-gradient-to-br from-[#1E6FD9] to-[#1558B0] text-white p-4 shadow-md text-left">
      <div className="flex items-center justify-between mb-2">
        <p className="font-bold">{info.stampIcon} {info.cardName}</p>
        {card && <p className="text-xs text-white/80">{stamps}/{size}</p>}
      </div>
      <div className="flex flex-wrap gap-1.5">
        {Array.from({ length: size }, (_, i) => (
          <span key={i} className={`w-8 h-8 rounded-full flex items-center justify-center text-base ${i < stamps ? "bg-white" : "bg-white/15 border border-dashed border-white/40"}`}>
            {i < stamps ? info.stampIcon : ""}
          </span>
        ))}
      </div>
      {unlocked.length > 0 ? (
        <p className="mt-3 text-sm font-semibold">🎉 Reward ready: {unlocked.map((r) => r.title).join(", ")} — ask the staff at billing!</p>
      ) : next ? (
        <p className="mt-3 text-sm text-white/90">{next.stampsRequired - stamps} more stamp{next.stampsRequired - stamps === 1 ? "" : "s"} for <b>{next.title}</b></p>
      ) : null}
      {!card && (
        <p className="mt-2 text-xs text-white/80">{info.rewards.map((r) => `${r.stampsRequired} stamps → ${r.title}`).join(" · ")}</p>
      )}
    </div>
  );
}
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
  const [orderPlaced, setOrderPlaced] = useState<PlacedOrder | null>(null);
  const [payMode, setPayMode] = useState("");
  const [upiPay, setUpiPay] = useState<PlacedOrder | null>(null);
  const [payFailed, setPayFailed] = useState<PlacedOrder | null>(null);
  const [payBusy, setPayBusy] = useState(false);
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
  const [loyaltyCard, setLoyaltyCard] = useState<LoyaltyCardState | null>(null);
  const phoneKey = `restroos-phone:${slug}`;

  // Customer ka stamp card (phone se)
  const loadLoyalty = async (phone: string) => {
    if (!/^[6-9]\d{9}$/.test(phone)) return;
    try {
      const res = await fetch(`/api/public/loyalty?tableQrId=${tableId}&phone=${phone}`);
      const json = await res.json();
      if (json.success && json.data) setLoyaltyCard(json.data);
    } catch {}
  };

  // Pichhli baar ka phone yaad hai toh card dikhao
  useEffect(() => {
    if (!data?.loyalty) return;
    try {
      const saved = localStorage.getItem(phoneKey);
      if (saved) { loadLoyalty(saved); if (!customerPhone) setCustomerPhone(saved); }
    } catch {}
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data?.loyalty, phoneKey]);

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

  const activeMyOrders = myOrders.filter((o) => !["COMPLETED", "CANCELLED"].includes(o.status));

  // Order status refresh — order chal raha ho toh 10 sec, sab ho gaye toh 30 sec (bill ka stamp dikhne ke liye).
  // Phone lock / tab chhupa ho toh band.
  const hasLoyalty = !!data?.loyalty;
  const allDone = myOrders.length > 0 && activeMyOrders.length === 0;
  usePolling(
    async () => {
      const res = await fetch(`/api/public/orders?tableQrId=${tableId}&orderIds=${trackedIds.join(",")}`);
      const json = await res.json();
      if (json.success) setMyOrders(json.data);
      // Bill settle hote hi naya stamp dikhe — card bhi saath mein refresh
      if (hasLoyalty) {
        const phone = localStorage.getItem(phoneKey);
        if (phone) loadLoyalty(phone);
      }
    },
    allDone ? 30000 : 10000,
    { enabled: trackedIds.length > 0, key: `${tableId}:${trackedIds.join(",")}` }
  );

  useEffect(() => {
    const fetchMenu = async () => {
      try {
        const res = await fetch(`/api/public/menu?slug=${slug}&tableQrId=${tableId}`);
        const json = await res.json();
        if (json.success) { setData(json.data); setPayMode(json.data.paymentModes?.[0] || ""); if (json.data.categories.length > 0) setActiveCategory(json.data.categories[0].id); }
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

  // Payment ho gaya — cart khaali, success screen
  const finishOrder = (d: PlacedOrder) => {
    setOrderPlaced(d); setCart([]); setShowCart(false); setShowCheckout(false);
    setUpiPay(null); setPayFailed(null);
    try { if (customerPhone) localStorage.setItem(phoneKey, customerPhone.trim()); } catch {}
    if (data?.loyalty && customerPhone) loadLoyalty(customerPhone.trim());
  };

  const paymentAction = async (body: Record<string, string>) => {
    const res = await fetch("/api/public/payments", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...body, tableQrId: tableId }),
    });
    return res.json();
  };

  const openRazorpay = async (d: PlacedOrder) => {
    if (!d.razorpay) return;
    const Razorpay = (await loadRazorpay()) ? getRazorpay() : undefined;
    if (!Razorpay) { toast.error("Could not load the payment page. Please check your internet and try again."); setPayFailed(d); return; }
    const rzp = new Razorpay({
      key: d.razorpay.keyId,
      amount: d.razorpay.amount,
      currency: d.razorpay.currency,
      order_id: d.razorpay.orderId,
      name: d.razorpay.name,
      description: `Order #${d.orderNumber}`,
      prefill: { name: customerName, contact: customerPhone },
      theme: { color: "#1E6FD9" },
      handler: async (resp: { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }) => {
        setPayBusy(true);
        try {
          const json = await paymentAction({ action: "verify", orderId: d.orderId, ...resp });
          if (json.success) finishOrder(d);
          else { toast.error(json.error || "Payment verification failed"); setPayFailed(d); }
        } catch { toast.error("Could not confirm payment. If money was deducted, please show this screen to the staff."); setPayFailed(d); }
        finally { setPayBusy(false); }
      },
      modal: { ondismiss: () => setPayFailed(d) },
    });
    setShowCheckout(false);
    rzp.open();
  };

  const cancelPendingOrder = async (d: PlacedOrder) => {
    setPayBusy(true);
    try {
      const json = await paymentAction({ action: "cancel", orderId: d.orderId });
      if (!json.success) { toast.error(json.error); return; }
      setUpiPay(null); setPayFailed(null);
    } catch { toast.error("Something went wrong"); }
    finally { setPayBusy(false); }
  };

  const claimUpiPaid = async (d: PlacedOrder) => {
    setPayBusy(true);
    try {
      const json = await paymentAction({ action: "claim", orderId: d.orderId });
      if (json.success) finishOrder(d);
      else toast.error(json.error);
    } catch { toast.error("Something went wrong"); }
    finally { setPayBusy(false); }
  };

  const handlePlaceOrder = async () => {
    if (!payMode) { toast.error("Online ordering is not available right now. Please ask the staff."); return; }
    setPlacing(true);
    try {
      const res = await fetch("/api/public/orders", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tableQrId: tableId, paymentMode: payMode, customerName: customerName || undefined, customerPhone: customerPhone || undefined, consentGiven: !!customerPhone,
          items: cart.map(c => ({ menuItemId: c.menuItemId, variantId: c.variantId, quantity: c.quantity, specialInstruction: c.specialInstruction || undefined, addons: c.addons.map(a => ({ addonId: a.addonId })) })),
        }),
      });
      const json = await res.json();
      if (json.success) {
        const d: PlacedOrder = json.data;
        trackOrder(d.orderId);
        if (d.upi) { setUpiPay(d); setShowCheckout(false); }
        else if (d.razorpay) { await openRazorpay(d); }
        else finishOrder(d);
      }
      else { toast.error(json.error || "Order failed"); }
    } catch { toast.error("Something went wrong"); }
    finally { setPlacing(false); }
  };

  if (loading) return (<div className="min-h-screen bg-white flex items-center justify-center"><div className="w-10 h-10 border-4 border-[#1E6FD9] border-t-transparent rounded-full animate-spin"></div></div>);

  if (error || !data) return (<div className="min-h-screen bg-white flex items-center justify-center p-4 text-center"><div><p className="text-4xl mb-3">😕</p><h1 className="text-xl font-bold">Menu Not Available</h1><p className="text-gray-500">{error}</p></div></div>);

  if (upiPay?.upi) return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl border p-6 max-w-sm w-full text-center">
        <p className="text-sm text-gray-500">Order #{upiPay.orderNumber} • {data.restaurant.name}</p>
        <h1 className="text-3xl font-bold text-gray-900 my-2">₹{upiPay.total.toFixed(2)}</h1>
        <div className="text-left text-sm text-amber-900 bg-amber-50 border border-amber-200 rounded-xl p-3 mb-4">
          <p>
            ⏳ <b>Your order is not confirmed yet.</b> After you pay, the restaurant will check the payment. Your order
            will be confirmed and sent to the kitchen as soon as they confirm it.
          </p>
          <p className="mt-1">Restaurant ke payment confirm karte hi order confirm hoga aur kitchen me jaayega.</p>
        </div>
        <a href={upiPay.upi.link} className="block w-full py-3 bg-green-500 hover:bg-green-600 text-white font-bold rounded-xl transition mb-4">
          📱 Pay with UPI App
        </a>
        <p className="text-xs text-gray-500 mb-2">Or scan this QR with any UPI app</p>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={upiPay.upi.qr} alt="UPI QR code" width={200} height={200} className="mx-auto rounded-lg border mb-2" />
        <p className="text-xs text-gray-500 mb-5 break-all">UPI ID: {upiPay.upi.upiId}{upiPay.upi.payeeName ? ` (${upiPay.upi.payeeName})` : ""}</p>
        <button onClick={() => claimUpiPaid(upiPay)} disabled={payBusy}
          className="w-full py-3 bg-gray-900 hover:bg-gray-800 disabled:bg-gray-400 text-white font-bold rounded-xl transition">
          {payBusy ? "Please wait..." : "✅ I have paid"}
        </button>
        <button onClick={() => cancelPendingOrder(upiPay)} disabled={payBusy} className="mt-4 text-sm text-red-500">Cancel order</button>
      </div>
    </div>
  );

  if (payFailed) return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl border p-6 max-w-sm w-full text-center">
        <div className="text-5xl mb-3">💳</div>
        <h1 className="text-xl font-bold text-gray-900 mb-1">Payment not completed</h1>
        <p className="text-sm text-gray-500 mb-5">Order #{payFailed.orderNumber} • ₹{payFailed.total.toFixed(2)} — your order will be sent to the kitchen after payment.</p>
        <button onClick={() => { const d = payFailed; setPayFailed(null); openRazorpay(d); }} disabled={payBusy}
          className="w-full py-3 bg-green-500 hover:bg-green-600 disabled:bg-green-300 text-white font-bold rounded-xl transition">
          {payBusy ? "Confirming payment..." : "Try Again"}
        </button>
        <button onClick={() => cancelPendingOrder(payFailed)} disabled={payBusy} className="mt-4 text-sm text-red-500">Cancel order & go back to menu</button>
      </div>
    </div>
  );

  // UPI direct: restaurant ke confirm karne tak "waiting" — confirm hote hi "Order Confirmed"
  const placedLive = orderPlaced ? myOrders.find((o) => o.id === orderPlaced.orderId) : undefined;
  const upiWaiting =
    orderPlaced?.paymentMode === "UPI_DIRECT" && (!placedLive || placedLive.status === "AWAITING_PAYMENT");
  const upiConfirmed =
    orderPlaced?.paymentMode === "UPI_DIRECT" && !!placedLive && !["AWAITING_PAYMENT", "CANCELLED"].includes(placedLive.status);
  // Restaurant ne payment nahi mila bola — order cancel
  const upiRejected = orderPlaced?.paymentMode === "UPI_DIRECT" && placedLive?.status === "CANCELLED";

  if (orderPlaced) return (
    <div className={`min-h-screen bg-gradient-to-b ${upiWaiting ? "from-amber-50" : upiRejected ? "from-red-50" : "from-green-50"} to-white flex items-center justify-center p-4`}>
      <div className="text-center max-w-sm">
        <div className="text-6xl mb-4">{upiWaiting ? "⏳" : upiRejected ? "❌" : "🎉"}</div>
        <h1 className="text-2xl font-bold text-gray-900 mb-2">
          {upiWaiting
            ? "Waiting for payment confirmation"
            : upiRejected
            ? "Payment not received — order cancelled"
            : upiConfirmed
            ? "Order Confirmed!"
            : "Order Placed!"}
        </h1>
        <p className="text-gray-500 mb-4">Order #{orderPlaced.orderNumber}</p>
        <div className="bg-white rounded-xl border p-4 mb-6 text-left">
          <div className="flex justify-between text-sm mb-2"><span className="text-gray-500">Items</span><span>{orderPlaced.items}</span></div>
          <div className="flex justify-between text-sm mb-2"><span className="text-gray-500">Status</span>{(() => { const live = myOrders.find((o) => o.id === orderPlaced.orderId); const st = live ? statusInfo(live) : orderPlaced.paymentMode === "UPI_DIRECT" ? statusInfo({ status: "AWAITING_PAYMENT", paymentStatus: "CLAIMED" }) : statusInfo({ status: "NEW" }); return <span className={`font-medium ${st.color}`}>{st.label}</span>; })()}</div>
          <div className="flex justify-between font-bold"><span>Total</span><span>₹{orderPlaced.total.toFixed(2)}</span></div>
        </div>
        {upiRejected && (
          <div className="text-sm text-red-800 bg-red-50 border border-red-200 rounded-lg p-3 mb-4 text-left">
            <p>The restaurant could not find your UPI payment, so this order was cancelled. If money was deducted, please show the payment in your UPI app to the staff.</p>
            <p className="mt-1">Restaurant ko payment nahi mila, isliye order cancel hua. Agar paisa kat gaya hai to staff ko UPI app me payment dikhaayein.</p>
          </div>
        )}
        {upiWaiting && (
          <div className="text-sm text-amber-900 bg-amber-50 border border-amber-200 rounded-lg p-3 mb-4 text-left">
            <p>The restaurant is checking your UPI payment. Your order will be confirmed automatically — keep this page open.</p>
            <p className="mt-1">Restaurant aapka payment check kar raha hai. Confirm hote hi order confirm ho jaayega.</p>
          </div>
        )}
        <p className="text-sm text-gray-400 mb-4">Your order status updates automatically. Want something else? Just order again from the menu!</p>
        {data.loyalty && (
          <div className="mb-5">
            <StampCard info={data.loyalty} card={loyaltyCard} />
            <p className="text-xs text-gray-500 mt-2">You get 1 stamp when your bill is settled.</p>
          </div>
        )}
        <div className="flex flex-col gap-2">
          {data.restaurant.googleReviewUrl && (
            <a href={data.restaurant.googleReviewUrl} target="_blank" rel="noopener noreferrer" className="block px-6 py-2.5 bg-white border border-[#CFE3F9] hover:border-[#1E6FD9] text-[#0B2545] rounded-xl text-sm font-medium">⭐ Review us on Google</a>
          )}
          {data.restaurant.instagramUrl && (
            <a href={data.restaurant.instagramUrl} target="_blank" rel="noopener noreferrer" className="block px-6 py-2.5 bg-gradient-to-r from-[#833AB4] via-[#E1306C] to-[#F77737] text-white rounded-xl text-sm font-semibold">📸 Follow us on Instagram</a>
          )}
        </div>
        <button onClick={() => { setOrderPlaced(null); }} className="block w-full mt-3 text-sm text-[#1E6FD9]">← Back to Menu</button>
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
            <div className="w-10 h-10 bg-[#1E6FD9] rounded-full flex items-center justify-center">
              <span className="text-white font-bold">{data.restaurant.name.charAt(0)}</span>
            </div>
          </div>
          <div className="mt-3 relative">
            <span className="absolute left-3 top-2.5 text-gray-400">🔍</span>
            <input type="text" value={search} onChange={e => setSearch(e.target.value)} placeholder="Search menu..." className="w-full pl-9 pr-4 py-2 bg-gray-100 rounded-full text-sm focus:outline-none focus:ring-2 focus:ring-[#1E6FD9]" />
          </div>
        </div>
        {!search && (
          <div className="max-w-lg mx-auto px-4 pb-2">
            <div className="flex gap-2 overflow-x-auto" style={{ scrollbarWidth: "none" }}>
              {data.categories.map((cat: Category) => (
                <button key={cat.id} onClick={() => { setActiveCategory(cat.id); document.getElementById(`cat-${cat.id}`)?.scrollIntoView({ behavior: "smooth" }); }}
                  className={`whitespace-nowrap px-4 py-1.5 rounded-full text-sm font-medium transition ${activeCategory === cat.id ? "bg-[#1E6FD9] text-white" : "bg-gray-100 text-gray-600"}`}>
                  {cat.name}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {data.loyalty && (
        <div className="max-w-lg mx-auto px-4 pt-3">
          <StampCard info={data.loyalty} card={loyaltyCard} />
        </div>
      )}

      {myOrders.length > 0 && (
        <div className="max-w-lg mx-auto px-4 pt-3">
          <button onClick={() => setShowMyOrders(true)} className="w-full flex items-center justify-between bg-white border rounded-xl px-4 py-3 text-sm shadow-sm">
            <span className="font-medium">📋 My Orders ({myOrders.length})</span>
            {activeMyOrders[0] ? (
              <span className={statusInfo(activeMyOrders[0]).color}>#{activeMyOrders[0].orderNumber} {statusInfo(activeMyOrders[0]).label}</span>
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
                  <span className={`text-sm font-medium ${statusInfo(o).color}`}>{statusInfo(o).label}</span>
                </div>
                {o.items.map((it, i) => (
                  <p key={i} className="text-sm text-gray-600">{it.quantity}× {it.itemName}{it.variantName ? ` (${it.variantName})` : ""}</p>
                ))}
                <p className="text-sm font-medium mt-1">₹{o.total.toFixed(2)}</p>
              </div>
            ))}
            <p className="text-xs text-gray-400 text-center">Status refreshes every 10 seconds</p>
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
                      <span className="mt-1.5 px-4 py-1 bg-[#1E6FD9] text-white text-xs font-semibold rounded-lg">ADD</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          );
        })}
      </div>

      {cart.length > 0 && !showCart && (
        <div className="fixed bottom-0 left-0 right-0 z-30 bg-[#1E6FD9] text-white p-4 max-w-lg mx-auto rounded-t-2xl cursor-pointer" onClick={() => setShowCart(true)}>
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
                  <label key={v.id} className={`flex items-center justify-between p-3 border rounded-lg mb-2 cursor-pointer ${selectedVariant === v.id ? "border-[#1E6FD9] bg-[#E8F3FE]" : "border-gray-200"}`}>
                    <div className="flex items-center gap-2"><input type="radio" name="variant" checked={selectedVariant === v.id} onChange={() => setSelectedVariant(v.id)} className="accent-[#1E6FD9]" /><span className="text-sm">{v.name}</span></div>
                    <span className="text-sm font-medium">₹{Number(v.price)}</span>
                  </label>
                ))}
              </div>
            )}
            {selectedItem.addons.length > 0 && (
              <div className="mb-4">
                <h3 className="text-sm font-semibold mb-2">Add-ons</h3>
                {selectedItem.addons.map(a => (
                  <label key={a.id} className={`flex items-center justify-between p-3 border rounded-lg mb-2 cursor-pointer ${selectedAddons.includes(a.id) ? "border-[#1E6FD9] bg-[#E8F3FE]" : "border-gray-200"}`}>
                    <div className="flex items-center gap-2"><input type="checkbox" checked={selectedAddons.includes(a.id)} onChange={() => setSelectedAddons(selectedAddons.includes(a.id) ? selectedAddons.filter(x => x !== a.id) : [...selectedAddons, a.id])} className="accent-[#1E6FD9]" /><span className="text-sm">{a.name}</span></div>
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
              <button onClick={addToCart} className="px-6 py-2.5 bg-[#1E6FD9] hover:bg-[#1558B0] text-white font-semibold rounded-xl transition">Add to Cart</button>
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
                <button onClick={() => { setShowCart(false); setShowCheckout(true); }} className="w-full mt-4 py-3 bg-[#1E6FD9] hover:bg-[#1558B0] text-white font-semibold rounded-xl transition">Proceed to Order →</button>
              </>
            )}
          </div>
        </div>
      )}

      {showCheckout && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-end sm:items-center justify-center">
          <div className="bg-white w-full max-w-lg rounded-t-2xl sm:rounded-2xl p-5">
            <div className="flex justify-between mb-4"><h2 className="text-xl font-bold">Place Order</h2><button onClick={() => setShowCheckout(false)} className="text-gray-400 text-xl">✕</button></div>
            <div className="bg-[#E8F3FE] border border-[#CFE3F9] rounded-lg p-3 mb-4">
              <p className="text-sm text-[#1558B0] font-medium">📱 Enter your name and phone number to track your order</p>
            </div>
            <div className="mb-3">
              <label className="block text-sm font-medium text-gray-700 mb-1">Your Name <span className="text-red-500">*</span></label>
              <input type="text" value={customerName} onChange={e => setCustomerName(e.target.value)} placeholder="Enter your name" className="w-full px-4 py-2.5 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#1E6FD9]" />
            </div>
            <div className="mb-4">
              <label className="block text-sm font-medium text-gray-700 mb-1">Mobile Number <span className="text-red-500">*</span></label>
              <input type="tel" value={customerPhone} onChange={e => setCustomerPhone(e.target.value)} placeholder="9876543210" maxLength={10} className="w-full px-4 py-2.5 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#1E6FD9]" />
            </div>
            <div className="bg-gray-50 rounded-lg p-3 mb-4 text-sm">
              <div className="flex justify-between"><span className="text-gray-500">{cart.length} items</span><span>₹{cartTotal.toFixed(0)}</span></div>
              {taxPercent > 0 && <div className="flex justify-between"><span className="text-gray-500">GST</span><span>₹{taxAmount.toFixed(2)}</span></div>}
              <div className="flex justify-between font-bold mt-1 pt-1 border-t"><span>Total</span><span>₹{grandTotal.toFixed(2)}</span></div>
            </div>
            <p className="text-sm font-medium text-gray-700 mb-2">Payment</p>
            {(data.paymentModes || []).length === 0 ? (
              <p className="text-sm text-red-600 bg-red-50 rounded-lg p-3 mb-4">Ordering is not available right now. Please ask the staff.</p>
            ) : (
              <div className="space-y-2 mb-4">
                {(data.paymentModes as string[]).map((m) => (
                  <label key={m} className={`flex items-center gap-3 border rounded-lg px-3 py-2.5 cursor-pointer text-sm ${payMode === m ? "border-[#1E6FD9] bg-[#E8F3FE]" : "border-gray-200"}`}>
                    <input type="radio" name="payMode" checked={payMode === m} onChange={() => setPayMode(m)} className="accent-[#1E6FD9]" />
                    <span>{PAY_LABEL[m] || m}</span>
                  </label>
                ))}
                {payMode === "UPI_DIRECT" ? (
                  <div className="text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-lg p-3">
                    <p>
                      ⚠️ <b>Important:</b> Your order will be confirmed only after the restaurant verifies your UPI payment.
                      Please pay the exact amount and tap &quot;I have paid&quot;.
                    </p>
                    <p className="mt-1">
                      <b>Zaroori:</b> Restaurant ke payment confirm karte hi aapka order confirm hoga.
                    </p>
                  </div>
                ) : payMode !== "COUNTER" && payMode ? (
                  <p className="text-xs text-gray-500">Your order is sent to the kitchen after payment.</p>
                ) : null}
              </div>
            )}
            <button onClick={() => { if (!customerName.trim()) { toast.error("Please enter your name"); return; } if (!customerPhone.trim() || customerPhone.trim().length < 10) { toast.error("Please enter valid 10-digit mobile number"); return; } handlePlaceOrder(); }} disabled={placing}
              className="w-full py-3 bg-green-500 hover:bg-green-600 disabled:bg-green-300 text-white font-bold rounded-xl transition text-lg">
              {placing ? "Placing Order..." : payMode && payMode !== "COUNTER" ? `Pay ₹${grandTotal.toFixed(0)} & Place Order` : `Place Order — ₹${grandTotal.toFixed(0)}`}
            </button>
            <p className="text-[10px] text-gray-400 text-center mt-2">By placing order, you agree to share your details with the restaurant</p>
          </div>
        </div>
      )}
    </div>
  );
}
