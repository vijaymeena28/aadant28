"use client";
import { toast } from "sonner";
import { useState, useEffect, useRef } from "react";
import { useParams } from "next/navigation";
import { usePolling } from "@/lib/use-polling";
import { ArrowLeft, BadgePercent, CircleX, ClipboardList, CreditCard, Facebook, Frown, Hand, Hourglass, Instagram, MapPin, MessageCircle, PartyPopper, Search, Smartphone, Sparkles, Star, TriangleAlert, UtensilsCrossed, X } from "lucide-react";
import { bestOffer, isOfferLive, offerCovers, offerValueLabel, offerWhenLabel, type OfferRule } from "@/lib/offers";
import { CallStaffButton, CallStaffRow } from "@/components/call-staff";
import { FoodMark } from "@/components/food-mark";
import { GamePanel } from "@/components/game-panel";

interface Variant { id: string; name: string; price: number; }
interface Addon { id: string; name: string; price: number; }
interface MenuItem { id: string; name: string; description: string | null; basePrice: number; image: string | null; foodType: string; isBestseller: boolean; isAvailable: boolean; variants: Variant[]; addons: Addon[]; comboOf?: { name: string; qty: number; price: number }[] | null; spiceLevel?: number; isChefSpecial?: boolean; nameHi?: string | null; descriptionHi?: string | null; }
interface Category { id: string; name: string; nameHi?: string | null; items: MenuItem[]; }
interface TrackedOrder { id: string; orderNumber: number; status: string; paymentStatus?: string | null; total: number; createdAt: string; items: { itemName: string; variantName: string | null; quantity: number }[]; }
interface PlacedOrder { orderId: string; orderNumber: number; status: string; total: number; items: number; paymentMode: string; upi?: { link: string; qr: string; upiId: string; payeeName: string | null }; razorpay?: { keyId: string; orderId: string; amount: number; currency: string; name: string }; }
type RazorpayCtor = new (options: Record<string, unknown>) => { open: () => void };
const getRazorpay = () => (window as unknown as { Razorpay?: RazorpayCtor }).Razorpay;
const PAY_LABEL: Record<string, string> = {
  COUNTER: "Pay at counter",
  UPI_DIRECT: "UPI (GPay, PhonePe, Paytm)",
  RAZORPAY_OWN: "Pay online (UPI, Card, Netbanking)",
  RAZORPAY_PLATFORM: "Pay online (UPI, Card, Netbanking)",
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
      ? { label: "Confirming your payment", color: "text-amber-600" }
      : { label: "Awaiting payment", color: "text-amber-600" };
  }
  return ORDER_STATUS[o?.status || "NEW"] || ORDER_STATUS.NEW;
}
const ORDER_STATUS: Record<string, { label: string; color: string }> = {
  NEW: { label: "Order sent", color: "text-blue-600" },
  ACCEPTED: { label: "Accepted", color: "text-indigo-600" },
  PREPARING: { label: "Being prepared", color: "text-yellow-600" },
  READY: { label: "Ready!", color: "text-green-600" },
  COMPLETED: { label: "Served", color: "text-gray-500" },
  CANCELLED: { label: "Cancelled", color: "text-red-600" },
};
const TRACK_TTL = 12 * 60 * 60 * 1000;
interface LoyaltyInfo { cardName: string; stampIcon: string; expiryDays?: number | null; rewards: { title: string; stampsRequired: number }[] }
interface LoyaltyCardState { cardName: string; stampIcon: string; stamps: number; size: number; daysLeft?: number | null; expiresOn?: string | null; rewards: { title: string; stampsRequired: number; unlocked: boolean; redeemed: boolean }[] }
interface SocialInfo { name: string; googleReviewUrl?: string | null; instagramUrl?: string | null; facebookUrl?: string | null; whatsappNumber?: string | null }

// Google ka rangeen "G" logo
function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="w-7 h-7" aria-hidden="true">
      <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
      <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
      <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z" />
      <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
    </svg>
  );
}

// Google review + social + WhatsApp — gol icon buttons, welcome screen aur order ke baad dono jagah.
// Jo link owner ne nahi bhara uska icon nahi dikhta.
// Combo ki dishes alag-alag kitne ki — "₹329 → ₹299"
const comboFull = (item: { comboOf?: { qty: number; price: number }[] | null }) =>
  Array.isArray(item.comboOf) ? item.comboOf.reduce((a, p) => a + Number(p.price) * Number(p.qty), 0) : 0;

// "⭐ Gold member · 10% off" / "3 visits more for Silver"
function MemberBadge({ member }: { member: { visits: number; tier: { name: string; discountPercent: number } | null; next: { name: string; discountPercent: number; visitsLeft: number } | null } | null }) {
  if (!member || (!member.tier && !member.next)) return null;
  return (
    <div className="rounded-2xl bg-gradient-to-r from-amber-100 to-yellow-50 border border-amber-200 px-4 py-3">
      {member.tier ? (
        <p className="font-bold text-amber-900">⭐ You&apos;re a {member.tier.name} member · {member.tier.discountPercent}% off every order</p>
      ) : (
        <p className="font-semibold text-amber-900">⭐ {member.visits} visit{member.visits === 1 ? "" : "s"} so far</p>
      )}
      {member.next && (
        <p className="text-xs text-amber-800 mt-0.5">
          {member.next.visitsLeft} more visit{member.next.visitsLeft === 1 ? "" : "s"} to {member.next.name} ({member.next.discountPercent}% off)
        </p>
      )}
    </div>
  );
}

// "Happy Hour · 10% off · 3 PM – 5 PM" — abhi chalu offers
function OfferBanner({ offers }: { offers: OfferRule[] }) {
  if (!offers.length) return null;
  return (
    <div className="mb-4 space-y-2">
      {offers.slice(0, 3).map((o) => (
        <div key={o.id} className="rounded-2xl bg-gradient-to-r from-orange-500 to-amber-500 text-white px-4 py-3 shadow-sm flex items-center gap-3">
          <BadgePercent className="w-7 h-7 shrink-0" aria-hidden="true" />
          <div className="min-w-0">
            <p className="font-bold leading-tight">{o.name} · {offerValueLabel(o)}</p>
            <p className="text-xs text-white/90">
              {o.scope === "ALL" ? "On your whole order" : "On selected dishes"}
              {o.minBill ? ` above ₹${o.minBill}` : ""} · {offerWhenLabel(o)} · applied automatically
            </p>
          </div>
        </div>
      ))}
    </div>
  );
}

function SocialLinks({ restaurant, tableLabel }: { restaurant: SocialInfo; tableLabel: string }) {
  const wa = restaurant.whatsappNumber
    ? `https://wa.me/91${restaurant.whatsappNumber}?text=${encodeURIComponent(`Hi ${restaurant.name}, I'm at Table ${tableLabel}`)}`
    : null;
  const links = [
    restaurant.instagramUrl && {
      href: restaurant.instagramUrl,
      label: "Instagram",
      cls: "bg-gradient-to-tr from-[#F58529] via-[#DD2A7B] to-[#8134AF] text-white",
      icon: <Instagram className="w-7 h-7" aria-hidden="true" />,
    },
    restaurant.facebookUrl && {
      href: restaurant.facebookUrl,
      label: "Facebook",
      cls: "bg-[#1877F2] text-white",
      icon: <Facebook className="w-7 h-7" fill="currentColor" strokeWidth={0} aria-hidden="true" />,
    },
    wa && {
      href: wa,
      label: "WhatsApp",
      cls: "bg-[#25D366] text-white",
      icon: <MessageCircle className="w-7 h-7" aria-hidden="true" />,
    },
    restaurant.googleReviewUrl && {
      href: restaurant.googleReviewUrl,
      label: "Review us",
      cls: "bg-white border border-gray-200",
      icon: <GoogleIcon />,
    },
  ].filter(Boolean) as { href: string; label: string; cls: string; icon: React.ReactNode }[];
  if (links.length === 0) return null;
  return (
    <div className="flex justify-center flex-wrap gap-5">
      {links.map((l) => (
        <a key={l.label} href={l.href} target="_blank" rel="noopener noreferrer" className="flex flex-col items-center gap-1.5 w-16">
          <span className={`w-14 h-14 rounded-full flex items-center justify-center shadow-md ${l.cls}`}>{l.icon}</span>
          <span className="text-xs font-medium text-gray-700">{l.label}</span>
        </a>
      ))}
    </div>
  );
}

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
        <p className="mt-3 text-sm font-semibold"><PartyPopper className="w-4 h-4" aria-hidden="true" /> Reward ready: {unlocked.map((r) => r.title).join(", ")} — ask the staff at billing!</p>
      ) : next ? (
        <p className="mt-3 text-sm text-white/90">{next.stampsRequired - stamps} more stamp{next.stampsRequired - stamps === 1 ? "" : "s"} for <b>{next.title}</b></p>
      ) : null}
      {card?.daysLeft != null && card.expiresOn && (
        <p className="mt-2 text-xs bg-white/15 rounded-lg px-2 py-1.5">
          <Hourglass className="w-4 h-4" aria-hidden="true" /> {card.daysLeft} day{card.daysLeft === 1 ? "" : "s"} left — visit before{" "}
          {new Date(card.expiresOn).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" })} or your stamps reset
        </p>
      )}
      {!card && (
        <p className="mt-2 text-xs text-white/80">{info.rewards.map((r) => `${r.stampsRequired} stamps → ${r.title}`).join(" · ")}</p>
      )}
      {!card && info.expiryDays ? (
        <p className="mt-1 text-xs text-white/70">Stamps reset if you don&apos;t visit for {info.expiryDays} days.</p>
      ) : null}
    </div>
  );
}
interface CartItem { cartId: string; menuItemId: string; name: string; foodType: string; variantId: string | null; variantName: string | null; unitPrice: number; quantity: number; addons: { addonId: string; name: string; price: number }[]; totalPrice: number; specialInstruction: string; upsell?: boolean; }


// Sheet ke bade buttons — phone pe ungli se aasaani se dabein (44px)
function SheetBack({ onClick }: { onClick: () => void }) {
  return (
    <button onClick={onClick} aria-label="Back" className="h-11 pl-2.5 pr-4 rounded-full bg-white/95 shadow-md border border-gray-200 flex items-center gap-1 text-sm font-semibold text-gray-800 active:scale-95">
      <ArrowLeft className="w-5 h-5" aria-hidden="true" /> Back
    </button>
  );
}
function SheetClose({ onClick }: { onClick: () => void }) {
  return (
    <button onClick={onClick} aria-label="Close" className="w-11 h-11 rounded-full bg-white/95 shadow-md border border-gray-200 flex items-center justify-center text-gray-700 active:scale-95">
      <X className="w-5 h-5" aria-hidden="true" />
    </button>
  );
}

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
  // Jhatpat instruction ("No onion", "Less spicy") — tap se note mein jude / hate
  const noteParts = itemInstruction.split(",").map((x) => x.trim()).filter(Boolean);
  const toggleNote = (n: string) => {
    const next = noteParts.includes(n) ? noteParts.filter((x) => x !== n) : [...noteParts, n];
    setItemInstruction(next.join(", ").slice(0, 200));
  };
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [trackedIds, setTrackedIds] = useState<string[]>([]);
  const [myOrders, setMyOrders] = useState<TrackedOrder[]>([]);
  const [showMyOrders, setShowMyOrders] = useState(false);
  const trackKey = `restroos-orders:${tableId}`;
  // Phone ka Back / back gesture — menu se bahar jaane ki jagah khuli sheet band ho
  const anySheetOpen = !!selectedItem || showCart || showCheckout || showMyOrders;
  const closeAllSheets = () => {
    setSelectedItem(null);
    setShowCart(false);
    setShowCheckout(false);
    setShowMyOrders(false);
  };
  const closeSheetsRef = useRef(closeAllSheets);
  closeSheetsRef.current = closeAllSheets;
  useEffect(() => {
    if (!anySheetOpen) return;
    window.history.pushState({ restroSheet: true }, "");
    let popped = false;
    const onPop = () => {
      popped = true;
      closeSheetsRef.current();
    };
    window.addEventListener("popstate", onPop);
    return () => {
      window.removeEventListener("popstate", onPop);
      // Button / bahar tap se band kiya — jo history entry daali thi woh hata do
      if (!popped && window.history.state?.restroSheet) window.history.back();
    };
  }, [anySheetOpen]);

  const [loyaltyCard, setLoyaltyCard] = useState<LoyaltyCardState | null>(null);
  const phoneKey = `restroos-phone:${slug}`;
  // QR scan pe pehle welcome screen — menu button dabane pe menu. Refresh pe menu hi khula rahe (session tak)
  const viewKey = `restroos-view:${tableId}`;
  const [view, setViewState] = useState<"home" | "menu">("home");
  const [stampPhone, setStampPhone] = useState("");
  const [stampChecking, setStampChecking] = useState(false);

  useEffect(() => {
    try {
      if (sessionStorage.getItem(viewKey) === "menu") setViewState("menu");
    } catch {}
  }, [viewKey]);

  const setView = (v: "home" | "menu") => {
    setViewState(v);
    try {
      sessionStorage.setItem(viewKey, v);
    } catch {}
    window.scrollTo(0, 0);
  };

  // Welcome screen — "Check your stamps": phone yaad rakho aur card lao
  const checkStamps = async (e: React.FormEvent) => {
    e.preventDefault();
    const phone = stampPhone.replace(/\D/g, "").slice(-10);
    if (!/^[6-9]\d{9}$/.test(phone)) {
      toast.error("Please enter a valid 10-digit mobile number");
      return;
    }
    setStampChecking(true);
    try {
      localStorage.setItem(phoneKey, phone);
    } catch {}
    if (!customerPhone) setCustomerPhone(phone);
    await loadLoyalty(phone);
    setStampChecking(false);
  };

  // "Welcome back Rahul · Your usual" — phone is phone mein pehle se yaad ho tab
  const [welcome, setWelcome] = useState<{ name: string | null; usual: { menuItemId: string; variantId: string | null }[] } | null>(null);
  const loadWelcome = async (phone: string) => {
    if (!/^[6-9]\d{9}$/.test(phone)) return;
    try {
      const res = await fetch(`/billiard/api/public/customer?tableQrId=${tableId}&phone=${phone}`);
      const json = await res.json();
      if (json.success && json.data && json.data.usual.length > 0) setWelcome(json.data);
    } catch {}
  };
  // Loyalty level — "Aap Gold member hain"
  const [member, setMember] = useState<{ visits: number; tier: { name: string; discountPercent: number; maxDiscount: number | null } | null; next: { name: string; discountPercent: number; visitsLeft: number } | null } | null>(null);
  const loadMember = async (phone: string) => {
    if (!/^[6-9]\d{9}$/.test(phone)) return;
    try {
      const j = await (await fetch(`/billiard/api/public/member?tableQrId=${tableId}&phone=${phone}`)).json();
      if (j.success) setMember(j.data);
    } catch {}
  };
  useEffect(() => {
    if (!data) return;
    try {
      const saved = localStorage.getItem(phoneKey);
      if (saved) { loadWelcome(saved); loadMember(saved); }
    } catch {}
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, phoneKey]);

  // Upsell — dish cart mein daalte hi "Goes well with" sujhav
  const [upsellOffer, setUpsellOffer] = useState<MenuItem | null>(null);
  const [pendingUpsell, setPendingUpsell] = useState(false);
  // Upsell wali sheet bina add kiye band hui — nishan hatao, agli dish galti se upsell na gine
  useEffect(() => {
    if (!selectedItem) setPendingUpsell(false);
  }, [selectedItem]);
  const findItem = (id: string): MenuItem | undefined =>
    (data?.categories as Category[] | undefined)?.flatMap((c) => c.items).find((i) => i.id === id);
  const makeCartItem = (item: MenuItem, variantId: string | null, upsell = false): CartItem => {
    const variant = item.variants.find((v) => v.id === variantId) ?? null;
    const unitPrice = variant ? Number(variant.price) : Number(item.basePrice);
    return { cartId: `${Date.now()}-${item.id}`, menuItemId: item.id, name: item.name, foodType: item.foodType, variantId: variant?.id ?? null, variantName: variant?.name ?? null, unitPrice, quantity: 1, addons: [], totalPrice: unitPrice, specialInstruction: "", upsell };
  };
  const offerUpsellFor = (itemId: string, currentCart: CartItem[]) => {
    const ids: string[] = (data?.suggestions && data.suggestions[itemId]) || [];
    const next = ids.map(findItem).find((it) => it && !currentCart.some((c) => c.menuItemId === it.id));
    setUpsellOffer(next ?? null);
  };
  useEffect(() => {
    if (!upsellOffer) return;
    const t = setTimeout(() => setUpsellOffer(null), 12000);
    return () => clearTimeout(t);
  }, [upsellOffer]);
  const acceptUpsell = (item: MenuItem) => {
    setUpsellOffer(null);
    // Size/add-on wali dish — sheet kholo (upsell nishan saath); warna seedha cart mein
    if (item.variants.length > 0 || item.addons.length > 0) {
      setPendingUpsell(true);
      setSelectedItem(item); setSelectedVariant(item.variants[0]?.id ?? null); setSelectedAddons([]); setItemQty(1); setItemInstruction("");
      return;
    }
    setCart((prev) => [...prev, makeCartItem(item, null, true)]);
    toast.success(`${item.name} added`);
  };
  const orderUsual = () => {
    if (!welcome) return;
    const add = welcome.usual
      .map((u) => { const it = findItem(u.menuItemId); return it ? makeCartItem(it, u.variantId) : null; })
      .filter((x): x is CartItem => !!x)
      .filter((x) => !cart.some((c) => c.menuItemId === x.menuItemId));
    if (add.length) setCart((prev) => [...prev, ...add]);
    setView("menu");
    setShowCart(true);
  };

  // Customer ka stamp card (phone se)
  const loadLoyalty = async (phone: string) => {
    if (!/^[6-9]\d{9}$/.test(phone)) return;
    try {
      const res = await fetch(`/billiard/api/public/loyalty?tableQrId=${tableId}&phone=${phone}`);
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
      const res = await fetch(`/billiard/api/public/orders?tableQrId=${tableId}&orderIds=${trackedIds.join(",")}`);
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
        const res = await fetch(`/billiard/api/public/menu?slug=${slug}&tableQrId=${tableId}`);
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
    const cartItem: CartItem = { cartId: Date.now().toString(), menuItemId: selectedItem.id, name: selectedItem.name, foodType: selectedItem.foodType, variantId: variant?.id || null, variantName: variant?.name || null, unitPrice, quantity: itemQty, addons: addonItems, totalPrice, specialInstruction: itemInstruction, upsell: pendingUpsell };
    const nextCart = [...cart, cartItem];
    setCart(nextCart);
    // Upsell se aayi dish pe dobara sujhav nahi
    if (!pendingUpsell) offerUpsellFor(selectedItem.id, nextCart);
    setPendingUpsell(false);
    setSelectedItem(null);
    setSelectedVariant(null); setSelectedAddons([]); setItemQty(1); setItemInstruction("");
  };

  const removeFromCart = (cartId: string) => { setCart(cart.filter(c => c.cartId !== cartId)); };
  const cartTotal = cart.reduce((sum, c) => sum + c.totalPrice, 0);
  const taxPercent = data?.restaurant?.taxPercent ? Number(data.restaurant.taxPercent) : 0;
  // Hindi menu — customer ki pasand phone mein yaad
  const [lang, setLang] = useState<"en" | "hi">("en");
  useEffect(() => {
    try { if (localStorage.getItem("restroos-lang") === "hi") setLang("hi"); } catch {}
  }, []);
  const switchLang = (l: "en" | "hi") => {
    setLang(l);
    try { localStorage.setItem("restroos-lang", l); } catch {}
  };
  const findItemById = (id: string) => (data?.categories as Category[] | undefined)?.flatMap((c) => c.items).find((i) => i.id === id);
  const hasHindi = !!(data?.categories as Category[] | undefined)?.some((c) => c.nameHi || c.items.some((i) => i.nameHi));
  // "Popular" — sabse zyada bikne wali dishes (server data se)
  const popularIds: string[] = data?.popular ?? [];
  const popularItems = popularIds.map((id) => findItemById(id)).filter((x): x is MenuItem => !!x);
  const openItem = (item: MenuItem) => {
    setSelectedItem(item); setSelectedVariant(item.variants[0]?.id ?? null); setSelectedAddons([]); setItemQty(1); setItemInstruction("");
  };
  const tName = (x: { name: string; nameHi?: string | null }) => (lang === "hi" && x.nameHi ? x.nameHi : x.name);
  const tDesc = (x: { description: string | null; descriptionHi?: string | null }) => (lang === "hi" && x.descriptionHi ? x.descriptionHi : x.description);

  // Owner ke offers — abhi chalu wale; asli discount server lagata hai, yahan wahi hisaab dikhane ke liye
  const offers: OfferRule[] = data?.offers ?? [];
  const liveOffers = offers.filter((o) => isOfferLive(o));
  const categoryOf = (menuItemId: string) =>
    (data?.categories as Category[] | undefined)?.find((c) => c.items.some((i) => i.id === menuItemId))?.id ?? "";
  // Level ki chhoot bhi ek "offer" ki tarah — server bhi offer ya level, jo zyada wahi lagata hai
  const tierOffer: OfferRule[] = member?.tier
    ? [{ id: "tier", name: `${member.tier.name} member`, discountType: "PERCENT", value: member.tier.discountPercent, maxDiscount: member.tier.maxDiscount, scope: "ALL", categoryIds: [], itemIds: [], days: [0, 1, 2, 3, 4, 5, 6], startTime: null, endTime: null, startDate: null, endDate: null, minBill: null, isActive: true }]
    : [];
  const appliedOffer = bestOffer(
    [...liveOffers, ...tierOffer],
    cart.map((c) => ({ menuItemId: c.menuItemId, categoryId: categoryOf(c.menuItemId), total: c.totalPrice })),
    cartTotal
  );
  const offerOff = appliedOffer?.discount ?? 0;
  const itemOffer = (item: MenuItem, categoryId: string) => liveOffers.find((o) => o.scope !== "ALL" && offerCovers(o, item.id, categoryId));
  const taxAmount = ((cartTotal - offerOff) * taxPercent) / 100;
  const grandTotal = cartTotal - offerOff + taxAmount;

  // Payment ho gaya — cart khaali, success screen
  const finishOrder = (d: PlacedOrder) => {
    setOrderPlaced(d); setCart([]); setShowCart(false); setShowCheckout(false);
    setUpiPay(null); setPayFailed(null);
    try { if (customerPhone) localStorage.setItem(phoneKey, customerPhone.trim()); } catch {}
    if (customerPhone) loadMember(customerPhone.trim());
    if (data?.loyalty && customerPhone) loadLoyalty(customerPhone.trim());
  };

  const paymentAction = async (body: Record<string, string>) => {
    const res = await fetch("/billiard/api/public/payments", {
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
      const res = await fetch("/billiard/api/public/orders", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tableQrId: tableId, paymentMode: payMode, customerName: customerName || undefined, customerPhone: customerPhone || undefined, consentGiven: !!customerPhone,
          items: cart.map(c => ({ menuItemId: c.menuItemId, variantId: c.variantId, quantity: c.quantity, specialInstruction: c.specialInstruction || undefined, upsell: c.upsell || undefined, addons: c.addons.map(a => ({ addonId: a.addonId })) })),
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

  if (error || !data) return (<div className="min-h-screen bg-white flex items-center justify-center p-4 text-center"><div><p className="text-4xl mb-3"><Frown className="w-10 h-10 mx-auto text-gray-300" strokeWidth={1.5} aria-hidden="true" /> </p><h1 className="text-xl font-bold">Menu Not Available</h1><p className="text-gray-500">{error}</p></div></div>);

  if (upiPay?.upi) return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl border p-6 max-w-sm w-full text-center">
        <p className="text-sm text-gray-500">Order #{upiPay.orderNumber} • {data.restaurant.name}</p>
        <h1 className="text-3xl font-bold text-gray-900 my-2">₹{upiPay.total.toFixed(2)}</h1>
        <div className="text-left text-sm text-amber-900 bg-amber-50 border border-amber-200 rounded-xl p-3 mb-4">
          <p>
            <Hourglass className="w-4 h-4" aria-hidden="true" /> <b>Your order is not confirmed yet.</b> After you pay, the restaurant will check the payment. Your order
            will be confirmed and sent to the kitchen as soon as they confirm it.
          </p>
          <p className="mt-1">Restaurant ke payment confirm karte hi order confirm hoga aur kitchen me jaayega.</p>
        </div>
        <a href={upiPay.upi.link} className="block w-full py-3 bg-green-500 hover:bg-green-600 text-white font-bold rounded-xl transition mb-4">
          <Smartphone className="w-4 h-4" aria-hidden="true" /> Pay with UPI App
        </a>
        <p className="text-xs text-gray-500 mb-2">Or scan this QR with any UPI app</p>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={upiPay.upi.qr} alt="UPI QR code" width={200} height={200} className="mx-auto rounded-lg border mb-2" />
        <p className="text-xs text-gray-500 mb-5 break-all">UPI ID: {upiPay.upi.upiId}{upiPay.upi.payeeName ? ` (${upiPay.upi.payeeName})` : ""}</p>
        <button onClick={() => claimUpiPaid(upiPay)} disabled={payBusy}
          className="w-full py-3 bg-gray-900 hover:bg-gray-800 disabled:bg-gray-400 text-white font-bold rounded-xl transition">
          {payBusy ? "Please wait..." : "I have paid"}
        </button>
        <button onClick={() => cancelPendingOrder(upiPay)} disabled={payBusy} className="mt-4 text-sm text-red-500">Cancel order</button>
      </div>
    </div>
  );

  if (payFailed) return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl border p-6 max-w-sm w-full text-center">
        <div className="text-5xl mb-3"><CreditCard className="w-10 h-10 mx-auto text-gray-300" strokeWidth={1.5} aria-hidden="true" /> </div>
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
        <div className="mb-4 flex justify-center">{upiWaiting ? <Hourglass className="w-16 h-16 text-amber-500" strokeWidth={1.5} aria-hidden="true" /> : upiRejected ? <CircleX className="w-16 h-16 text-red-500" strokeWidth={1.5} aria-hidden="true" /> : <PartyPopper className="w-16 h-16 text-emerald-500" strokeWidth={1.5} aria-hidden="true" />}</div>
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
        <p className="text-sm text-gray-400 mb-4">Your order status updates automatically.</p>
        {data.loyalty && (
          <div className="mb-5">
            <StampCard info={data.loyalty} card={loyaltyCard} />
            <p className="text-xs text-gray-500 mt-2">You get 1 stamp when your bill is settled.</p>
          </div>
        )}
        <SocialLinks restaurant={data.restaurant} tableLabel={data.table.label} />
        <button onClick={() => { setOrderPlaced(null); setView("menu"); }} className="w-full mt-4 h-12 rounded-xl bg-[#1E6FD9] hover:bg-[#1558B0] text-white font-semibold">+ Add more items</button>
        <p className="text-xs text-gray-500 mt-2">Anything you order later is added to your Table {data.table.label} bill — one bill for the table.</p>
      </div>
    </div>
  );

  if (view === "home") {
    const cartCount = cart.reduce((sum, c) => sum + c.quantity, 0);
    return (
      <div className="min-h-screen bg-gradient-to-b from-[#E8F3FE] to-white">
        <div className="max-w-lg mx-auto px-4 py-8 space-y-5">
          <div className="text-center">
            {data.restaurant.logo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={data.restaurant.logo} alt="" className="w-20 h-20 rounded-full object-cover mx-auto mb-3 border-4 border-white shadow" />
            ) : (
              <div className="w-20 h-20 bg-[#1E6FD9] rounded-full flex items-center justify-center mx-auto mb-3 shadow">
                <span className="text-white font-bold text-3xl">{data.restaurant.name.charAt(0)}</span>
              </div>
            )}
            <h1 className="text-2xl font-bold text-gray-900">{data.restaurant.name}</h1>
            <p className="text-sm text-gray-500"><MapPin className="w-4 h-4" aria-hidden="true" /> Table {data.table.label}</p>
            {data.restaurant.description && <p className="text-sm text-gray-600 mt-2">{data.restaurant.description}</p>}
          </div>

          {/* Billiard — game table ho toh timer / player / payment yahin */}
          <GamePanel tableQrId={tableId} />

          {welcome && (
            <div className="rounded-2xl bg-white border border-[#CFE3F9] p-4 shadow-sm">
              <p className="font-bold text-gray-900 flex items-center gap-2">
                <Hand className="w-5 h-5 text-amber-500" aria-hidden="true" /> Welcome back{welcome.name ? `, ${welcome.name}` : ""}!
              </p>
              <p className="text-sm text-gray-600 mt-1">
                Your usual: <b>{welcome.usual.map((u) => findItem(u.menuItemId)?.name).filter(Boolean).join(" + ")}</b>
              </p>
              <button onClick={orderUsual} className="mt-3 w-full h-11 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-semibold">
                Order again
              </button>
            </div>
          )}

          <OfferBanner offers={liveOffers} />
          <MemberBadge member={member} />

          <button onClick={() => setView("menu")} className="w-full py-7 bg-[#1E6FD9] hover:bg-[#1558B0] active:scale-[0.99] text-white rounded-3xl shadow-lg shadow-[#1E6FD9]/30 transition">
            <span className="block text-2xl font-bold">
              <UtensilsCrossed className="w-4 h-4" aria-hidden="true" /> {cartCount > 0 ? `Continue order (${cartCount} item${cartCount === 1 ? "" : "s"})` : "View Menu & Order"}
            </span>
            <span className="block text-sm text-white/85 mt-1">Browse dishes and order from your table</span>
          </button>

          <CallStaffRow tableQrId={tableId} />

          {activeMyOrders.length > 0 && (
            <button onClick={() => { setView("menu"); setShowMyOrders(true); }} className="w-full flex items-center justify-between bg-white border rounded-xl px-4 py-3 text-sm shadow-sm">
              <span><ClipboardList className="w-4 h-4" aria-hidden="true" /> My orders</span>
              <span className="text-[#1E6FD9] font-semibold">{activeMyOrders.length} in progress →</span>
            </button>
          )}

          {data.loyalty && (
            <div>
              <StampCard info={data.loyalty} card={loyaltyCard} />
              {!loyaltyCard && (
                <form onSubmit={checkStamps} className="mt-2 flex gap-2">
                  <input
                    value={stampPhone}
                    onChange={(e) => setStampPhone(e.target.value)}
                    inputMode="tel"
                    maxLength={14}
                    placeholder="Mobile number to check your stamps"
                    aria-label="Mobile number"
                    className="flex-1 min-w-0 px-4 h-11 border border-gray-300 rounded-xl text-sm bg-white"
                  />
                  <button type="submit" disabled={stampChecking} className="px-4 h-11 bg-gray-900 text-white rounded-xl text-sm font-semibold disabled:opacity-60">
                    {stampChecking ? "…" : "Check"}
                  </button>
                </form>
              )}
            </div>
          )}

          <SocialLinks restaurant={data.restaurant} tableLabel={data.table.label} />
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="sticky top-0 z-20 bg-white border-b shadow-sm">
        <div className="max-w-lg mx-auto px-4 py-3">
          <div className="flex items-center justify-between">
            <div>
              <button onClick={() => setView("home")} className="text-xs text-[#1E6FD9] font-medium mb-0.5">← Home</button>
              <h1 className="font-bold text-lg text-gray-900">{data.restaurant.name}</h1>
              <p className="text-xs text-gray-500"><MapPin className="w-4 h-4" aria-hidden="true" /> Table: {data.table.label}</p>
            </div>
            <div className="flex items-center gap-2">
            <CallStaffButton tableQrId={tableId} />
            {data.restaurant.logo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={data.restaurant.logo} alt="" className="w-10 h-10 rounded-full object-cover border" />
            ) : (
              <div className="w-10 h-10 bg-[#1E6FD9] rounded-full flex items-center justify-center">
                <span className="text-white font-bold">{data.restaurant.name.charAt(0)}</span>
              </div>
            )}
            </div>
          </div>
          <div className="mt-3 relative">
            <span className="absolute left-3 top-2.5 text-gray-400"><Search className="w-4 h-4" aria-hidden="true" /> </span>
            <input type="text" value={search} onChange={e => setSearch(e.target.value)} placeholder={lang === "hi" ? "मेन्यू में खोजें..." : "Search menu..."} className={`w-full pl-9 ${hasHindi ? "pr-28" : "pr-4"} py-2 bg-gray-100 rounded-full text-sm focus:outline-none focus:ring-2 focus:ring-[#1E6FD9]`} />
            {hasHindi && (
              <div className="absolute right-1 top-1 flex rounded-full bg-white border text-xs font-semibold overflow-hidden" role="group" aria-label="Menu language">
                {([["en", "English"], ["hi", "हिंदी"]] as const).map(([k, l]) => (
                  <button key={k} type="button" onClick={() => switchLang(k)} aria-pressed={lang === k} className={`px-2.5 h-7 ${lang === k ? "bg-[#1E6FD9] text-white" : "text-gray-600"}`}>
                    {l}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
        {!search && (
          <div className="max-w-lg mx-auto px-4 pb-2">
            <div className="flex gap-2 overflow-x-auto" style={{ scrollbarWidth: "none" }}>
              {data.categories.map((cat: Category) => (
                <button key={cat.id} onClick={() => { setActiveCategory(cat.id); document.getElementById(`cat-${cat.id}`)?.scrollIntoView({ behavior: "smooth" }); }}
                  className={`whitespace-nowrap px-4 py-1.5 rounded-full text-sm font-medium transition ${activeCategory === cat.id ? "bg-[#1E6FD9] text-white" : "bg-gray-100 text-gray-600"}`}>
                  {tName(cat)}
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
            <span className="font-medium"><ClipboardList className="w-4 h-4" aria-hidden="true" /> My Orders ({myOrders.length})</span>
            {activeMyOrders[0] ? (
              <span className={statusInfo(activeMyOrders[0]).color}>#{activeMyOrders[0].orderNumber} {statusInfo(activeMyOrders[0]).label}</span>
            ) : (
              <span className="text-gray-400">View →</span>
            )}
          </button>
        </div>
      )}

      {showMyOrders && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-end sm:items-center justify-center" onClick={() => setShowMyOrders(false)}>
          <div className="bg-white w-full max-w-lg rounded-t-2xl sm:rounded-2xl p-5 max-h-[85vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between gap-3 mb-4"><SheetBack onClick={() => setShowMyOrders(false)} /><h2 className="text-lg font-bold flex-1">My Orders</h2><SheetClose onClick={() => setShowMyOrders(false)} /></div>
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
        <OfferBanner offers={liveOffers} />
        {!search && popularItems.length > 0 && (
          <div className="mb-6">
            <h2 className="text-lg font-bold text-gray-900 mb-3">🔥 {lang === "hi" ? "सबसे ज़्यादा पसंद" : "Popular"}</h2>
            <div className="flex gap-3 overflow-x-auto pb-1 -mx-4 px-4" style={{ scrollbarWidth: "none" }}>
              {popularItems.map((item) => (
                <button key={item.id} type="button" onClick={() => openItem(item)} className="w-36 shrink-0 text-left bg-white rounded-xl border border-gray-200 overflow-hidden active:scale-[0.98] transition">
                  {item.image ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={item.image} alt="" loading="lazy" className="w-full h-24 object-cover bg-gray-100" />
                  ) : (
                    <div className="w-full h-24 bg-gradient-to-br from-orange-100 to-amber-50 flex items-center justify-center text-3xl">🍽️</div>
                  )}
                  <div className="p-2.5">
                    <p className="text-sm font-semibold text-gray-900 line-clamp-2 leading-tight">{tName(item)}</p>
                    <p className="text-sm font-bold text-gray-900 mt-1">₹{Number(item.basePrice)}</p>
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}
        {data.categories.map((cat: Category) => {
          const q = search.toLowerCase();
          const items = search ? cat.items.filter(i => i.name.toLowerCase().includes(q) || (i.nameHi ?? "").includes(search)) : cat.items;
          if (items.length === 0) return null;
          return (
            <div key={cat.id} id={`cat-${cat.id}`} className="mb-6">
              <h2 className="text-lg font-bold text-gray-900 mb-3">{tName(cat)} <span className="text-sm font-normal text-gray-400">({items.length})</span></h2>
              {items.map(item => (
                <div key={item.id} onClick={() => { setSelectedItem(item); setSelectedVariant(null); setSelectedAddons([]); setItemQty(1); setItemInstruction(""); if (item.variants.length > 0) setSelectedVariant(item.variants[0].id); }}
                  className="bg-white rounded-xl border border-gray-200 p-4 mb-3 cursor-pointer active:scale-[0.99] transition">
                  <div className="flex justify-between">
                    <div className="flex-1">
                      <div className="flex items-center gap-2 mb-1">
                        <FoodMark type={item.foodType} />
                        {item.isBestseller && <span className="text-[10px] bg-yellow-100 text-yellow-700 px-1.5 py-0.5 rounded font-medium"><Star className="w-4 h-4" aria-hidden="true" /> Bestseller</span>}
                        {(item.spiceLevel ?? 0) > 0 && <span className="text-xs leading-none" title={["", "Mild", "Medium", "Hot"][item.spiceLevel ?? 0] + " spicy"} aria-label={`${["", "Mild", "Medium", "Hot"][item.spiceLevel ?? 0]} spicy`}>{"🌶️".repeat(item.spiceLevel ?? 0)}</span>}
                        {popularIds.includes(item.id) && <span className="text-[10px] bg-red-50 text-red-700 px-1.5 py-0.5 rounded font-bold uppercase">🔥 Popular</span>}
                        {item.isChefSpecial && <span className="text-[10px] bg-purple-100 text-purple-700 px-1.5 py-0.5 rounded font-bold uppercase">Chef&apos;s special</span>}
                        {item.comboOf && <span className="text-[10px] bg-[#E8F3FE] text-[#1558B0] px-1.5 py-0.5 rounded font-bold uppercase">Combo</span>}
                        {(() => { const o = itemOffer(item, cat.id); return o ? <span className="text-[10px] bg-orange-100 text-orange-800 px-1.5 py-0.5 rounded font-bold uppercase">{offerValueLabel(o)}</span> : null; })()}
                      </div>
                      <h3 className="font-semibold text-gray-900 text-sm">{tName(item)}</h3>
                      {tDesc(item) && <p className="text-xs text-gray-400 mt-0.5">{tDesc(item)}</p>}
                      <p className="text-sm font-bold text-gray-900 mt-1">
                        {/* Combo — alag-alag ka daam kata hua */}
                        {(() => { const full = comboFull(item); return full > Number(item.basePrice) ? <span className="font-normal text-gray-400 line-through mr-1.5">₹{full}</span> : null; })()}
                        ₹{Number(item.basePrice)}{item.variants.length > 0 && <span className="text-xs font-normal text-gray-400 ml-1">onwards</span>}
                      </p>
                    </div>
                    <div className="ml-3 flex flex-col items-center">
                      {item.image ? (
                        // Lazy — sirf scroll karke dikhne wali photos load hongi
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={item.image} alt="" width={80} height={80} loading="lazy" decoding="async" className="w-20 h-20 rounded-lg object-cover bg-gray-100" />
                      ) : (
                        <div className="w-20 h-20 bg-gray-100 rounded-lg flex items-center justify-center text-2xl"><UtensilsCrossed className="w-7 h-7 text-gray-300" strokeWidth={1.5} aria-hidden="true" /></div>
                      )}
                      <span className="mt-1.5 px-4 py-1 bg-[#1E6FD9] text-white text-xs font-semibold rounded-lg">ADD</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          );
        })}
      </div>

      {upsellOffer && !showCart && !selectedItem && (
        <div className="fixed bottom-[72px] inset-x-0 z-30 px-3 max-w-lg mx-auto">
          <div className="rounded-2xl bg-white border border-amber-200 shadow-xl p-3 flex items-center gap-3 animate-[pop_.2s_ease-out]">
            {upsellOffer.image ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={upsellOffer.image} alt="" className="w-12 h-12 rounded-lg object-cover bg-gray-100 shrink-0" />
            ) : (
              <span className="w-12 h-12 rounded-lg bg-amber-50 flex items-center justify-center shrink-0"><Sparkles className="w-5 h-5 text-amber-500" aria-hidden="true" /></span>
            )}
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-amber-700">Goes well with</p>
              <p className="text-sm font-semibold text-gray-900 truncate">{upsellOffer.name} · ₹{Number(upsellOffer.variants[0]?.price ?? upsellOffer.basePrice)}</p>
            </div>
            <button onClick={() => acceptUpsell(upsellOffer)} className="h-10 px-4 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-sm font-bold shrink-0">+ Add</button>
            <button onClick={() => setUpsellOffer(null)} aria-label="No thanks" className="w-8 h-8 rounded-lg text-gray-400 hover:bg-gray-100 flex items-center justify-center shrink-0"><X className="w-4 h-4" /></button>
          </div>
        </div>
      )}

      {cart.length > 0 && !showCart && (
        <div className="fixed bottom-0 left-0 right-0 z-30 bg-[#1E6FD9] text-white p-4 max-w-lg mx-auto rounded-t-2xl cursor-pointer" onClick={() => setShowCart(true)}>
          <div className="flex items-center justify-between">
            <span className="font-semibold">{cart.length} item{cart.length > 1 ? "s" : ""} | ₹{cartTotal.toFixed(0)}</span>
            <span className="font-semibold">View Cart →</span>
          </div>
        </div>
      )}

      {selectedItem && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-end sm:items-center justify-center" onClick={() => setSelectedItem(null)}>
          <div className="bg-white w-full max-w-lg rounded-t-2xl sm:rounded-2xl p-5 max-h-[85vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            {selectedItem.image ? (
              <div className="relative mb-4">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={selectedItem.image} alt={selectedItem.name} width={600} height={600} decoding="async" className="w-full max-h-72 object-cover rounded-xl bg-gray-100" />
                <div className="absolute top-2 inset-x-2 flex justify-between">
                  <SheetBack onClick={() => setSelectedItem(null)} />
                  <SheetClose onClick={() => setSelectedItem(null)} />
                </div>
              </div>
            ) : (
              <div className="flex justify-between mb-3">
                <SheetBack onClick={() => setSelectedItem(null)} />
                <SheetClose onClick={() => setSelectedItem(null)} />
              </div>
            )}
            <div className="flex justify-between mb-3">
              <div>
                <div className="flex items-center gap-2"><FoodMark type={selectedItem.foodType} /><h2 className="text-xl font-bold">{tName(selectedItem)}</h2></div>
                {tDesc(selectedItem) && <p className="text-sm text-gray-500 mt-1">{tDesc(selectedItem)}</p>}
              </div>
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
            {(data.restaurant.quickNotes?.length ?? 0) > 0 && (
              <div className="flex flex-wrap gap-2 mb-2">
                {(data.restaurant.quickNotes as string[]).map((n) => {
                  const on = noteParts.includes(n);
                  return (
                    <button key={n} type="button" onClick={() => toggleNote(n)} aria-pressed={on}
                      className={`h-9 px-3 rounded-full border text-sm font-medium transition ${on ? "bg-[#1E6FD9] border-[#1E6FD9] text-white" : "bg-white border-gray-300 text-gray-700"}`}>
                      {on ? "✓ " : ""}{n}
                    </button>
                  );
                })}
              </div>
            )}
            <input type="text" value={itemInstruction} onChange={e => setItemInstruction(e.target.value)} maxLength={200} placeholder="Special instructions (optional)" className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm mb-4" />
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
        <div className="fixed inset-0 bg-black/50 z-50 flex items-end sm:items-center justify-center" onClick={() => setShowCart(false)}>
          <div className="bg-white w-full max-w-lg rounded-t-2xl sm:rounded-2xl p-5 max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between gap-3 mb-4"><SheetBack onClick={() => setShowCart(false)} /><h2 className="text-lg font-bold flex-1">Your Cart</h2><SheetClose onClick={() => setShowCart(false)} /></div>
            {cart.length === 0 ? <p className="text-gray-500 text-center py-8">Cart is empty</p> : (
              <>
                {cart.map(item => (
                  <div key={item.cartId} className="flex items-start justify-between py-3 border-b">
                    <div className="flex-1">
                      <div className="flex items-center gap-2"><FoodMark type={item.foodType} /><span className="font-medium text-sm">{item.name}</span></div>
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
                  {offerOff > 0 && <div className="flex justify-between text-green-700 font-medium"><span>{appliedOffer?.offer.name} {appliedOffer?.offer.id === "tier" ? "discount" : "offer"}</span><span>−₹{offerOff.toFixed(2)}</span></div>}
                  {taxPercent > 0 && <div className="flex justify-between"><span className="text-gray-500">GST ({taxPercent}%)</span><span>₹{taxAmount.toFixed(2)}</span></div>}
                  <div className="flex justify-between font-bold text-base pt-2 border-t"><span>Total</span><span>₹{grandTotal.toFixed(2)}</span></div>
                </div>
                {activeMyOrders.length > 0 && (
                  <p className="mt-3 text-xs text-[#1558B0] bg-[#E8F3FE] rounded-lg px-3 py-2">These items will be added to your Table {data.table.label} bill, along with your earlier order.</p>
                )}
                <button onClick={() => { setShowCart(false); setShowCheckout(true); }} className="w-full mt-4 py-3 bg-[#1E6FD9] hover:bg-[#1558B0] text-white font-semibold rounded-xl transition">Proceed to Order →</button>
              </>
            )}
          </div>
        </div>
      )}

      {showCheckout && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-end sm:items-center justify-center" onClick={() => setShowCheckout(false)}>
          <div className="bg-white w-full max-w-lg rounded-t-2xl sm:rounded-2xl p-5 max-h-[92vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between gap-3 mb-4"><SheetBack onClick={() => { setShowCheckout(false); setShowCart(true); }} /><h2 className="text-lg font-bold flex-1">Place Order</h2><SheetClose onClick={() => setShowCheckout(false)} /></div>
            <div className="bg-[#E8F3FE] border border-[#CFE3F9] rounded-lg p-3 mb-4">
              <p className="text-sm text-[#1558B0] font-medium"><Smartphone className="w-4 h-4" aria-hidden="true" /> Enter your name and phone number to track your order</p>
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
              {offerOff > 0 && <div className="flex justify-between text-green-700 font-medium"><span>{appliedOffer?.offer.name} {appliedOffer?.offer.id === "tier" ? "discount" : "offer"}</span><span>−₹{offerOff.toFixed(2)}</span></div>}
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
                      <TriangleAlert className="w-4 h-4" aria-hidden="true" /> <b>Important:</b> Your order will be confirmed only after the restaurant verifies your UPI payment.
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
            {/* DPDP — data lete waqt jaankari: kise, kyun. Privacy Policy root domain pe (saada <a>) */}
            <p className="text-[10px] text-gray-400 text-center mt-2">
              Your name and phone go to {data?.restaurant.name || "the restaurant"} for this order, your bill and its loyalty card.{" "}
              <a href="/privacy" target="_blank" rel="noopener" className="underline">
                Privacy Policy
              </a>
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
