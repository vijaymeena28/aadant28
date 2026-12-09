import {
  BarChart3, Bell, BedDouble, Boxes, Building2, CalendarDays, Check, CircleDot, Clock, Contact, Dumbbell, Gift, Globe, IndianRupee,
  Languages, LayoutGrid, ListChecks, MessageCircle, QrCode, ReceiptText, ShieldCheck, Smartphone, Star, Tag, Trophy, Users,
  UtensilsCrossed, Wrench, type LucideIcon,
} from "lucide-react";
import type { BusinessTab } from "@/components/landing/BusinessTabs";

// Home page ka saara likha hua — har business ka 3D stage, 4 khaas features (chalte namune ke saath), 12 features, popups.
// Screens mein dikhe naam / numbers sirf namune hain.

type Tone = "busy" | "free" | "wait" | "grey";
export const TONE: Record<Tone, string> = {
  busy: "bg-[#DBEAFE] text-[#1E3A8A]",
  free: "bg-[#DCFCE7] text-[#14532D]",
  wait: "bg-[#FEF3C7] text-[#78350F]",
  grey: "bg-[#E5E7EB] text-[#374151]",
};

export type Mock =
  | { kind: "scan"; title: string; tag: string; note: string }
  | { kind: "print"; title: string; tag: string; lines: { a: string; b?: string }[]; total: string }
  | { kind: "board"; title: string; tiles: { a: string; b: string; tone: Tone; flip?: boolean }[] }
  | { kind: "timer"; title: string; big: string; lines: { a: string; b: string }[] }
  | { kind: "chart"; title: string; big: string; bars: number[] }
  | { kind: "chat"; title: string; lines: string[] }
  | { kind: "list"; title: string; lines: { a: string; b: string }[] };

export interface Highlight {
  kicker: string;
  title: string;
  text: string;
  points: string[];
  mock: Mock;
}

export interface Feature {
  icon: LucideIcon;
  title: string;
  text: string;
}

export interface Business {
  key: BusinessTab;
  label: string;
  icon: LucideIcon;
  tour: string; // "Watch the … tour"
  noun: string; // "Register your …"
  register: string;
  plans: string;
  sub: string; // hero ka line
  line: string; // palatne wale card ka line
  stage: {
    screen: string;
    stats: { k: string; v: string }[];
    rows: { a: string; b: string; c: string; tone: Tone }[];
    phoneKicker: string;
    phoneTitle: string;
    phoneItems: { a: string; b: string }[];
    phoneCta: string;
    cards: { id: string; t: string; s: string; icon: LucideIcon }[];
  };
  inside: string;
  highlights: Highlight[];
  features: Feature[];
}

export const BUSINESSES: Record<BusinessTab, Business> = {
  restaurant: {
    key: "restaurant",
    label: "Restaurant",
    icon: UtensilsCrossed,
    tour: "restaurant",
    noun: "restaurant",
    register: "/register?b=restaurant",
    plans: "/pricing",
    sub: "For restaurants and cafés: guests order from the table QR, the kitchen gets the ticket, and the GST bill is ready in one tap.",
    line: "QR orders, kitchen tickets and GST bills for restaurants and cafés.",
    stage: {
      screen: "Live orders",
      stats: [{ k: "Orders today", v: "42" }, { k: "Tables busy", v: "9 / 14" }, { k: "Kitchen", v: "6 cooking" }],
      rows: [
        { a: "Table 4", b: "Paneer Tikka ×2, Naan ×3", c: "Cooking", tone: "wait" },
        { a: "Table 7", b: "Masala Dosa ×1", c: "Ready", tone: "free" },
        { a: "Table 2", b: "Cold Coffee ×3", c: "New", tone: "busy" },
        { a: "Parcel", b: "Veg Biryani ×2", c: "Paid", tone: "grey" },
      ],
      phoneKicker: "Table 4 · scan & order",
      phoneTitle: "Spice Garden menu",
      phoneItems: [{ a: "Paneer Tikka", b: "₹280" }, { a: "Butter Naan", b: "₹50" }, { a: "Dal Makhani", b: "₹290" }],
      phoneCta: "Pay ₹1,050 by UPI",
      cards: [
        { id: "kot", t: "KOT #047 sent", s: "Kitchen · Table 4", icon: ReceiptText },
        { id: "upi", t: "₹1,050 paid", s: "UPI · GST bill ready", icon: IndianRupee },
        { id: "qr", t: "New QR order", s: "Table 7 · 2 items", icon: QrCode },
      ],
    },
    inside: "From the table QR to the GST bill — without running around.",
    highlights: [
      {
        kicker: "QR ordering",
        title: "Guests order from their own phone",
        text: "A QR on every table opens your menu with photos and prices. The order goes straight to the kitchen and the guest can pay by UPI — no app to download and no waiter running back and forth.",
        points: ["Menu with photos, prices and veg / non-veg marks", "Second and third rounds from the same table", "Pay before or after eating"],
        mock: { kind: "scan", title: "Table 4", tag: "Scan to see the menu", note: "Order sent to kitchen ✓" },
      },
      {
        kicker: "Kitchen tickets (KOT)",
        title: "The kitchen gets every order instantly",
        text: "Each order prints on the kitchen printer or shows on the kitchen screen the moment it is placed, with the table number and notes like “less spicy”.",
        points: ["Separate tickets for each kitchen or counter", "Ready alert goes back to the counter", "Every round joins the same table bill"],
        mock: { kind: "print", title: "KOT #047", tag: "TABLE 4", lines: [{ a: "2 × Paneer Tikka" }, { a: "3 × Butter Naan" }, { a: "! Less spicy" }], total: "Garden · 8:42 PM · Round 2" },
      },
      {
        kicker: "Billing, GST and UPI",
        title: "GST bill in one tap",
        text: "The whole table comes together on one bill with GST. Take UPI, card or cash, split the bill, and print it or send it on WhatsApp.",
        points: ["Your own UPI QR on every bill", "Split, merge and discount with owner control", "Day-end report of every rupee"],
        mock: { kind: "print", title: "BILL #1284", tag: "TABLE 4", lines: [{ a: "Paneer Tikka ×2", b: "₹560" }, { a: "Dal Makhani", b: "₹290" }, { a: "Butter Naan ×3", b: "₹150" }], total: "TOTAL ₹1,050 · PAID UPI ✓" },
      },
      {
        kicker: "Reports and insights",
        title: "Know your restaurant every day",
        text: "Daily sales, best dishes, busy hours and the GST report — plus a forecast of what to prepare for tomorrow. Open it on your phone, wherever you are.",
        points: ["Daily report and GST report", "Best dishes and busy hours", "Download any report in Excel"],
        mock: { kind: "chart", title: "Sales this week", big: "₹1,24,800", bars: [42, 55, 48, 70, 62, 92, 80] },
      },
    ],
    features: [
      { icon: QrCode, title: "QR menu and ordering", text: "Guests scan, see photos and prices, order and pay." },
      { icon: ReceiptText, title: "Kitchen tickets (KOT)", text: "Orders reach the kitchen printer or screen at once." },
      { icon: Bell, title: "Live orders with sound", text: "Every new order rings at the counter." },
      { icon: IndianRupee, title: "Billing, GST and UPI", text: "Fast GST bills; UPI, card or cash; split bills." },
      { icon: Smartphone, title: "Waiter orders from phone", text: "Staff take orders for any table from their phone." },
      { icon: CalendarDays, title: "Table booking and waitlist", text: "Reservations and a waiting list for busy hours." },
      { icon: Tag, title: "Offers and happy hour", text: "Discounts by day, time or dish, applied by themselves." },
      { icon: Gift, title: "Loyalty rewards", text: "Stamp cards and member tiers that bring guests back." },
      { icon: Boxes, title: "Stock and recipes", text: "Stock goes down as dishes sell; wastage is recorded." },
      { icon: Star, title: "Customers and feedback", text: "Guest list with visits and ratings after the meal." },
      { icon: BarChart3, title: "Reports and insights", text: "Daily report, GST report and tomorrow’s prep forecast." },
      { icon: Users, title: "Staff, attendance and salary", text: "Roles, shifts, attendance and salary in one place." },
    ],
  },
  hotel: {
    key: "hotel",
    label: "Hotel",
    icon: BedDouble,
    tour: "hotel",
    noun: "hotel",
    register: "/hotel/register",
    plans: "/pricing",
    sub: "For hotels and guest houses: one room board for bookings, check-in with the guest’s ID photo, housekeeping and the final bill.",
    line: "Room board, bookings, ID photo at check-in and the final bill.",
    stage: {
      screen: "Room board",
      stats: [{ k: "Occupied", v: "18 / 24" }, { k: "Arrivals", v: "5" }, { k: "Cleaning", v: "3" }],
      rows: [
        { a: "Room 101", b: "Sharma · 2 nights", c: "Occupied", tone: "busy" },
        { a: "Room 102", b: "Ready for guest", c: "Free", tone: "free" },
        { a: "Room 204", b: "Check-in at 2 PM", c: "Arriving", tone: "wait" },
        { a: "Room 205", b: "Housekeeping", c: "Cleaning", tone: "grey" },
      ],
      phoneKicker: "Front desk · walk-in",
      phoneTitle: "New booking",
      phoneItems: [{ a: "Guest", b: "R. Gupta" }, { a: "Room", b: "204 · Deluxe" }, { a: "ID photo", b: "Front + back ✓" }],
      phoneCta: "Check in now",
      cards: [
        { id: "checkin", t: "Room 204 checked in", s: "Gupta · 3 nights", icon: BedDouble },
        { id: "idphoto", t: "ID photo saved", s: "Aadhaar · front + back", icon: Contact },
        { id: "hbill", t: "Bill ₹7,840 settled", s: "Room 101 · check-out", icon: IndianRupee },
      ],
    },
    inside: "Bookings, check-in, housekeeping and the bill — on one board.",
    highlights: [
      {
        kicker: "Room board",
        title: "Every room, live, on one screen",
        text: "See which rooms are free, booked, occupied or being cleaned. Tap a room to book, check in or check out — the whole team sees the same board.",
        points: ["A colour for every room status", "Today’s arrivals and departures", "Housekeeping marks rooms ready"],
        mock: {
          kind: "board",
          title: "Room board · today",
          tiles: [
            { a: "101", b: "Occupied", tone: "busy" }, { a: "102", b: "Free", tone: "free", flip: true }, { a: "103", b: "Occupied", tone: "busy" },
            { a: "201", b: "Cleaning", tone: "grey", flip: true }, { a: "202", b: "Free", tone: "free" }, { a: "203", b: "Arriving", tone: "wait", flip: true },
            { a: "204", b: "Occupied", tone: "busy" }, { a: "205", b: "Free", tone: "free", flip: true }, { a: "206", b: "Cleaning", tone: "grey" },
          ],
        },
      },
      {
        kicker: "Check-in with ID photo",
        title: "Check in a guest in a minute",
        text: "Fill the guest details, take a photo of the ID — front and back — and hand over the key. Guests can also check in online before they arrive.",
        points: ["ID photo saved with the booking", "Online check-in link on WhatsApp", "Form C for foreign guests"],
        mock: { kind: "list", title: "Walk-in · Room 204", lines: [{ a: "Guest details", b: "R. Gupta" }, { a: "ID photo — front", b: "Aadhaar" }, { a: "ID photo — back", b: "Saved" }, { a: "Room 204 · key given", b: "3 nights" }] },
      },
      {
        kicker: "WhatsApp to guests",
        title: "Guests hear from you at the right time",
        text: "Booking confirmation, arrival reminder, a welcome message with the WiFi password and the final bill go to the guest on WhatsApp in a tap.",
        points: ["Confirmation with the online check-in link", "Welcome with WiFi and room services", "Bill and review link at check-out"],
        mock: { kind: "chat", title: "Hotel Royal Stay", lines: ["Booking confirmed · 12 Dec · Room 204", "Check in online now and skip the paperwork", "Welcome! WiFi: RoyalStay · Pass: guest123", "Thank you for staying · Bill ₹7,840"] },
      },
      {
        kicker: "Rates and reports",
        title: "The right rate every night, clear money every day",
        text: "Set weekend and festival rates once, and sync Airbnb and Booking.com. Day-by-day reports show room income, bills and money received.",
        points: ["Rate calendar and meal plans (EP, CP, MAP, AP)", "Airbnb and Booking.com calendar sync", "Bills list with print and Excel"],
        mock: { kind: "chart", title: "Rooms occupied this week", big: "82%", bars: [58, 64, 61, 70, 86, 95, 88] },
      },
    ],
    features: [
      { icon: LayoutGrid, title: "Room board", text: "Every room’s status at a glance." },
      { icon: CalendarDays, title: "Bookings and walk-ins", text: "Advance, walk-in and group bookings." },
      { icon: Contact, title: "ID photo at check-in", text: "Front and back photo of the guest’s ID." },
      { icon: Smartphone, title: "Online check-in", text: "Guests fill details and ID before they arrive." },
      { icon: MessageCircle, title: "WhatsApp messages", text: "Confirmation, reminder, welcome and bill." },
      { icon: Tag, title: "Rate calendar and meal plans", text: "Weekend and festival rates; EP, CP, MAP, AP." },
      { icon: Globe, title: "Airbnb and Booking.com sync", text: "Their bookings block your rooms by themselves." },
      { icon: QrCode, title: "Room service by QR", text: "Guests order food and ask for items from the room." },
      { icon: Wrench, title: "Housekeeping and maintenance", text: "Cleaning status, repair tickets, lost and found." },
      { icon: IndianRupee, title: "Bills, GST and cash drawer", text: "GST by slab, part payments, day-end cash." },
      { icon: ListChecks, title: "Guest register and Form C", text: "Police register and Form C for foreign guests." },
      { icon: ShieldCheck, title: "Reports and approvals", text: "Daily income; discounts need the owner’s OK." },
    ],
  },
  billiard: {
    key: "billiard",
    label: "Billiard",
    icon: CircleDot,
    tour: "snooker club",
    noun: "club",
    register: "/billiard/register",
    plans: "/pricing",
    sub: "For snooker and pool clubs: table timers, per-frame or per-minute billing, the loser pays, and credit (udhaar) on a name.",
    line: "Table timers, per-frame billing, loser pays and udhaar.",
    stage: {
      screen: "Game tables",
      stats: [{ k: "Tables running", v: "5 / 8" }, { k: "Frames today", v: "37" }, { k: "Credit due", v: "₹1,400" }],
      rows: [
        { a: "Table 1", b: "Per minute · 0:42:10", c: "₹420", tone: "wait" },
        { a: "Table 2", b: "Frame 3 · Rahul vs Aman", c: "Playing", tone: "busy" },
        { a: "Table 3", b: "Frame ended · Aman lost", c: "Paid", tone: "free" },
        { a: "Table 4", b: "Ready to start", c: "Free", tone: "grey" },
      ],
      phoneKicker: "Table 2 · frame 3",
      phoneTitle: "End frame — who lost?",
      phoneItems: [{ a: "Rahul", b: "Won" }, { a: "Aman", b: "Pays ₹200" }, { a: "Next frame", b: "Same players" }],
      phoneCta: "Save · ₹200",
      cards: [
        { id: "timer", t: "Table 1 · 42 min", s: "Timer running · ₹420", icon: Clock },
        { id: "loser", t: "Aman pays ₹200", s: "Frame 3 · loser pays", icon: IndianRupee },
        { id: "credit", t: "Credit saved", s: "Rahul · ₹600 udhaar", icon: Users },
      ],
    },
    inside: "Timers, frames, loser pays and udhaar — all on one screen.",
    highlights: [
      {
        kicker: "Table timers",
        title: "Every table running on one screen",
        text: "Start a table and the timer runs. Choose per minute for the table, per frame at a fixed price, or a timer for each player — table by table.",
        points: ["All tables live on one screen", "Bill is ready the moment the game ends", "Customers can start from the table QR"],
        mock: { kind: "timer", title: "Table 1 · per minute", big: "0:42:10", lines: [{ a: "Rate", b: "₹10 / min" }, { a: "Food and drinks", b: "₹160" }, { a: "Bill so far", b: "₹580" }] },
      },
      {
        kicker: "Loser pays",
        title: "End the frame, tap who lost",
        text: "On frame tables staff tap “End frame — who lost?” and the loser pays. In doubles both losers can split it, or one person pays all.",
        points: ["Next frame keeps the same players", "Any payment can name who paid", "Rs or ₹ — your choice"],
        mock: { kind: "list", title: "Table 2 · Frame 3", lines: [{ a: "Frame ended", b: "18 min" }, { a: "Aman lost", b: "pays ₹200" }, { a: "Paid by UPI", b: "₹200" }, { a: "Next frame started", b: "same players" }] },
      },
      {
        kicker: "Club board",
        title: "See every table at a glance",
        text: "Running, free or waiting for payment — every table has its colour. Tap one to start, add food or take the money.",
        points: ["Running time and money on each table", "Only the owner can cancel a long game", "Food orders go to the counter"],
        mock: {
          kind: "board",
          title: "Tables · now",
          tiles: [
            { a: "T1", b: "0:42 · ₹420", tone: "busy" }, { a: "T2", b: "Frame 3", tone: "busy", flip: true }, { a: "T3", b: "Free", tone: "free" },
            { a: "T4", b: "Pay ₹200", tone: "wait", flip: true }, { a: "T5", b: "Free", tone: "free" }, { a: "T6", b: "0:12 · ₹120", tone: "busy", flip: true },
            { a: "T7", b: "Free", tone: "free" }, { a: "T8", b: "Pay ₹360", tone: "wait" }, { a: "T9", b: "Free", tone: "free", flip: true },
          ],
        },
      },
      {
        kicker: "Udhaar and history",
        title: "Know who owes you and what each table made",
        text: "Save credit (udhaar) on a person’s name and collect it later. History shows every table’s games, frames, cancels and money for the day.",
        points: ["Unpaid list until you mark it collected", "Staff can be kept from seeing sales", "Daily report and Excel"],
        mock: { kind: "chart", title: "Collection this week", big: "₹38,600", bars: [40, 46, 52, 48, 74, 96, 90] },
      },
    ],
    features: [
      { icon: LayoutGrid, title: "Game tables board", text: "All tables on one screen with live timers." },
      { icon: Clock, title: "Per minute, per frame or per player", text: "Choose the billing for each table." },
      { icon: Users, title: "Loser pays", text: "Tap who lost; doubles can split the bill." },
      { icon: IndianRupee, title: "Credit (udhaar)", text: "Save unpaid amounts on a name; collect later." },
      { icon: QrCode, title: "Table QR", text: "Customers start a game and order from the table." },
      { icon: ReceiptText, title: "Food and drinks", text: "Menu, kitchen tickets and one bill with the game." },
      { icon: ListChecks, title: "Daily history", text: "Games, frames, cancels and money for each table." },
      { icon: ShieldCheck, title: "Owner controls", text: "Hide sales from staff; only the owner cancels long games." },
      { icon: Tag, title: "₹ or Rs", text: "Currency for India or Pakistan on bills and QR." },
      { icon: Star, title: "Customers and rewards", text: "Regular players and their visits." },
      { icon: BarChart3, title: "Reports and insights", text: "Busy hours, best tables and daily totals." },
      { icon: CalendarDays, title: "Staff, attendance and salary", text: "Roles, attendance and salary in one place." },
    ],
  },
  gym: {
    key: "gym",
    label: "Gym",
    icon: Dumbbell,
    tour: "gym",
    noun: "gym",
    register: "/gym/register",
    plans: "/pricing",
    sub: "For gyms and fitness centres: members and plans, QR check-in at the desk, dues, trainers and their clients.",
    line: "Members, QR check-in, dues and trainer clients.",
    stage: {
      screen: "Members",
      stats: [{ k: "Active members", v: "312" }, { k: "Check-ins today", v: "84" }, { k: "Dues", v: "9" }],
      rows: [
        { a: "Priya S.", b: "Quarterly · ends 12 Jan", c: "Active", tone: "free" },
        { a: "Ankit R.", b: "Monthly · 3 days late", c: "Due ₹1,500", tone: "wait" },
        { a: "Neha K.", b: "PT with trainer Sunil", c: "PT", tone: "busy" },
        { a: "Vikas M.", b: "Plan ended 2 Dec", c: "Expired", tone: "grey" },
      ],
      phoneKicker: "Member card",
      phoneTitle: "Priya Sharma",
      phoneItems: [{ a: "Plan", b: "Quarterly" }, { a: "Valid till", b: "12 Jan" }, { a: "Today", b: "Checked in ✓" }],
      phoneCta: "Show QR at desk",
      cards: [
        { id: "renew", t: "Membership renewed", s: "Priya · ₹4,500", icon: Check },
        { id: "gcheck", t: "Check-in 7:05 AM", s: "QR at the desk", icon: QrCode },
        { id: "dues", t: "Dues ₹1,500", s: "Ankit · 3 days late", icon: IndianRupee },
      ],
    },
    inside: "Members, check-in, dues and trainers — in one gym app.",
    highlights: [
      {
        kicker: "Check-in desk",
        title: "Members check in with their QR",
        text: "Members show the QR on their phone at the desk, or staff mark them in. Expired plans are flagged at once, so nobody trains on an old plan.",
        points: ["Member QR or quick search at the desk", "Expired members flagged", "Today’s check-ins counted"],
        mock: { kind: "scan", title: "Priya Sharma", tag: "Show at the desk", note: "Checked in 7:05 AM ✓" },
      },
      {
        kicker: "Dues and renewals",
        title: "Renew a member in two taps",
        text: "Pick the plan, take the money and the receipt is ready. The dues list shows who is late and by how much.",
        points: ["Any plan: monthly, quarterly, yearly", "Part payments and receipts", "Dues list for late members"],
        mock: { kind: "list", title: "Renewal · Ankit R.", lines: [{ a: "Plan", b: "Monthly ₹1,500" }, { a: "Paid by UPI", b: "₹1,500" }, { a: "Receipt on WhatsApp", b: "Sent" }, { a: "Valid till", b: "8 Jan" }] },
      },
      {
        kicker: "Classes and trainers",
        title: "Classes fill up, trainers see their clients",
        text: "Put Zumba, yoga or any class on the timetable and members book a spot. Each trainer sees only their own clients, with workout and diet charts.",
        points: ["Class timetable with bookings", "Trainer sees own PT clients", "Workout, diet and body progress"],
        mock: {
          kind: "board",
          title: "Class timetable · this week",
          tiles: [
            { a: "Mon", b: "Zumba 12/15", tone: "busy" }, { a: "Tue", b: "Yoga 8/12", tone: "free", flip: true }, { a: "Wed", b: "HIIT 15/15", tone: "wait" },
            { a: "Thu", b: "Zumba 9/15", tone: "free", flip: true }, { a: "Fri", b: "Yoga 12/12", tone: "wait" }, { a: "Sat", b: "HIIT 6/15", tone: "free", flip: true },
            { a: "PT", b: "Sunil · 6", tone: "busy" }, { a: "PT", b: "Ritu · 4", tone: "busy", flip: true }, { a: "Shop", b: "₹2,400", tone: "grey" },
          ],
        },
      },
      {
        kicker: "Collection and reports",
        title: "Money in, money out — clear every day",
        text: "Collection by day, expenses like rent and salary, and profit for the month. Download any report in Excel.",
        points: ["Collection, expenses and profit", "Inquiries and follow-up list", "Leaderboard, referrals and reviews"],
        mock: { kind: "chart", title: "Collection this week", big: "₹64,500", bars: [70, 48, 52, 44, 58, 90, 36] },
      },
    ],
    features: [
      { icon: Users, title: "Members and plans", text: "Any plan length; full member profiles." },
      { icon: QrCode, title: "Check-in desk", text: "Member QR or staff check-in; expired flagged." },
      { icon: IndianRupee, title: "Billing and dues", text: "Receipts, part payments and the dues list." },
      { icon: Smartphone, title: "Inquiries and follow-ups", text: "New leads and when to call them back." },
      { icon: Star, title: "Trainers and PT clients", text: "Each trainer sees their own clients." },
      { icon: ListChecks, title: "Workout and diet charts", text: "Templates you give to members." },
      { icon: BarChart3, title: "Body progress", text: "Weight and measurements over time." },
      { icon: CalendarDays, title: "Classes", text: "Zumba and yoga timetable with bookings." },
      { icon: Boxes, title: "Shop", text: "Sell supplements and products at the counter." },
      { icon: Tag, title: "Expenses and reports", text: "Rent, salary and profit; Excel download." },
      { icon: Trophy, title: "Leaderboard and referrals", text: "Challenges, referrals and reviews." },
      { icon: ShieldCheck, title: "Staff and access", text: "Choose what each staff member can open." },
    ],
  },
};

// Tairte cards / har app mein common hisse — popup ka likha
export interface Detail {
  icon: LucideIcon;
  title: string;
  text: string;
  points: string[];
}

export const DETAILS: Record<string, Detail> = {
  kot: { icon: ReceiptText, title: "Kitchen tickets (KOT)", text: "Every order reaches the kitchen the moment it is placed — by a waiter or by the guest from the table QR.", points: ["Prints on the kitchen printer or shows on a kitchen screen", "Notes like “less spicy” stay on the ticket", "The waiter gets a ready alert"] },
  upi: { icon: IndianRupee, title: "Payments and GST bill", text: "Take UPI, card or cash on the same bill. The GST bill prints or goes to the guest’s phone.", points: ["Split and merge bills", "Every payment in the day’s report", "Works with your own UPI ID"] },
  qr: { icon: QrCode, title: "QR ordering", text: "Guests scan the QR on their table, see your menu and order — no app to download.", points: ["Menu with photos and prices", "Order straight to the kitchen", "Guests can pay before or after eating"] },
  checkin: { icon: BedDouble, title: "Check-in in a minute", text: "Pick the room on the board, fill the guest details and the room turns busy for every staff member.", points: ["Walk-in and advance bookings", "Online check-in link for guests", "Room board updates for housekeeping"] },
  idphoto: { icon: Contact, title: "Guest ID photo", text: "Take the ID photo with the phone camera at check-in. Front and back are saved with the booking.", points: ["View and download any time", "Removed by itself 30 days after check-out", "The ID number stays on the guest record"] },
  hbill: { icon: IndianRupee, title: "Hotel bill", text: "Room nights, food, laundry and other charges come together on one bill at check-out.", points: ["GST on room rent by slab", "Advance and part payments", "Bills page with print and Excel"] },
  timer: { icon: Clock, title: "Table timers", text: "Start a table and the timer runs. Per minute, per frame or per player — you choose for each table.", points: ["All tables on one screen", "Bill is ready when the game ends", "Customer can start from the table QR"] },
  loser: { icon: IndianRupee, title: "Loser pays", text: "At the end of a frame, tap who lost. In doubles both losers can split it, or one pays all.", points: ["Next frame keeps the same players", "Any payment can name who paid", "Rs and ₹ supported"] },
  credit: { icon: Users, title: "Credit (udhaar)", text: "Save an unpaid amount on a person’s name. It stays in the unpaid list until you mark it collected.", points: ["One list of everyone who owes", "Owner decides who can see sales", "History of every table and frame"] },
  renew: { icon: Check, title: "Memberships and renewals", text: "Make plans like monthly or quarterly. Renew a member in two taps and the receipt is ready.", points: ["Dues list for late members", "Plans with any duration", "Receipt on WhatsApp"] },
  gcheck: { icon: QrCode, title: "Check-in desk", text: "Members show their QR at the desk, or staff mark them in. You see who came today.", points: ["Expired members are flagged", "Daily check-in count", "Works on a phone at the desk"] },
  dues: { icon: IndianRupee, title: "Dues", text: "See who has not paid, how many days late and how much — and collect in a tap.", points: ["Part payments", "Receipts for every payment", "Collection report by day"] },
  fqr: { icon: QrCode, title: "QR for your customers", text: "A QR on the table, in the room or at the desk opens your page on the customer’s phone.", points: ["Menu and ordering in restaurants", "Room services in hotels", "Member card in gyms"] },
  fbill: { icon: IndianRupee, title: "Billing, GST and UPI", text: "Fast bills with GST, discounts and any payment mode, printed or on WhatsApp.", points: ["Your own UPI QR on the bill", "Day-end cash drawer", "Bill history you can search"] },
  fstaff: { icon: Users, title: "Staff, attendance and salary", text: "Add staff with their own login and role. Attendance and salary are in the same app.", points: ["Each role sees only its pages", "Shifts and leave", "Salary with advances"] },
  freport: { icon: BarChart3, title: "Reports on your phone", text: "Sales, collection and GST reports by day or month — open them anywhere.", points: ["Download in Excel", "Compare days and months", "Owner-only numbers stay private"] },
  fbranch: { icon: Building2, title: "Many branches, one login", text: "Add a second outlet and switch between them. Each branch keeps its own staff and bills.", points: ["One owner login", "Separate plan per branch", "All branches in one view"] },
  flang: { icon: Languages, title: "Hindi and English", text: "Staff can use the app in Hindi or English. Training videos are in Hindi.", points: ["Switch language any time", "Training video inside the app", "Help on WhatsApp"] },
};

export const COMMON = ["fqr", "fbill", "fstaff", "freport", "fbranch", "flang"];
