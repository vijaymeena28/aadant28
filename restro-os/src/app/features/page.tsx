import type { Metadata } from "next";
import Link from "next/link";
import { PublicPage } from "@/components/landing/PublicPage";
import { BUSINESS } from "@/lib/business";

export const metadata: Metadata = {
  title: "Features Guide — QR Menu, KOT, GST Billing, Loyalty & Reports",
  alternates: { canonical: "/features" },
  description:
    "Every AADANT28 feature explained simply: QR menu, KOT, GST billing, reservations, offline billing, offers, loyalty and daily reports.",
};

// Saare features ka saada brief — har feature: kya hai, kaise chalta hai, fayda kya
interface Item {
  name: string;
  what: string;
  how: string[];
  benefit: string;
}
interface Group {
  id: string;
  title: string;
  intro: string;
  items: Item[];
}

const GROUPS: Group[] = [
  {
    id: "guests",
    title: "1. For your guests (QR menu)",
    intro: "What your guests see and do on their own phone. They don't need to install anything.",
    items: [
      {
        name: "QR menu and ordering",
        what: "Every table has its own QR code. Guests scan it and see your full menu on their phone.",
        how: [
          "Guest scans the QR code on the table.",
          "They see dishes with photos, prices, veg/non-veg marks, sizes and add-ons.",
          "They add dishes to the cart and place the order. It reaches your counter and kitchen at once.",
        ],
        benefit: "Fewer waiters needed to take orders, and no mistakes in writing orders.",
      },
      {
        name: "Order more from the same table",
        what: "Guests can order again (for example, 3 more rotis) from the same table.",
        how: [
          "After ordering, the guest taps \"Add more items\".",
          "The new order is marked \"Extra order · Round 2\" for your staff.",
          "Everything goes on one bill for the table.",
        ],
        benefit: "Your staff always know it is the same table, not a new guest.",
      },
      {
        name: "Order tracking",
        what: "Guests can see the status of their order on their phone.",
        how: ["The order shows Order sent → Accepted → Preparing → Ready.", "It updates by itself every few seconds."],
        benefit: "Guests don't keep calling staff to ask \"where is my food?\".",
      },
      {
        name: "Call waiter, water or bill",
        what: "Three buttons on the menu: Call waiter, Water and Bring bill.",
        how: [
          "Guest taps a button.",
          "Your staff get an alert on their screen and phone, with the table number.",
          "Staff tap \"Done\" and the guest sees \"Staff is coming ✓\".",
        ],
        benefit: "Guests don't have to wave or shout for staff.",
      },
      {
        name: "Hindi menu",
        what: "Guests can switch the menu between English and हिंदी.",
        how: ["You add the Hindi name of each dish once (optional).", "Guests tap \"हिंदी\" on the menu."],
        benefit: "Easier for guests who prefer Hindi.",
      },
      {
        name: "Spice level, Chef's special and quick notes",
        what: "Dishes can show 🌶️ spice level and a \"Chef's special\" tag. Guests can add notes in one tap.",
        how: [
          "You set the spice level and Chef's special for a dish.",
          "While adding a dish, guests tap notes like \"Less spicy\", \"No onion\" or \"Jain\".",
          "The notes print on the kitchen ticket (KOT).",
        ],
        benefit: "Guests get the food the way they want it.",
      },
      {
        name: "Welcome back and \"Your usual\"",
        what: "Returning guests are greeted by name and see the dishes they usually order.",
        how: ["The guest's phone remembers their number.", "They see \"Welcome back, Rahul! Your usual: ...\" and can order again in one tap."],
        benefit: "Regulars feel special and order faster.",
      },
      {
        name: "Reviews and social buttons",
        what: "Buttons for Google review, Instagram, Facebook and WhatsApp on the menu page.",
        how: ["You add your links in Settings.", "Guests tap to review or follow you."],
        benefit: "More Google reviews and more followers.",
      },
    ],
  },
  {
    id: "counter",
    title: "2. Counter and billing",
    intro: "For the cashier and the person at the counter.",
    items: [
      {
        name: "Live orders with sound",
        what: "New orders appear on every page of your dashboard and ring until someone accepts them.",
        how: ["A popup shows the table, items and how the guest will pay.", "Tap Accept to send it to the kitchen."],
        benefit: "No order is missed, even in a rush.",
      },
      {
        name: "Phone alerts",
        what: "Get order alerts on your phone, even when the app is closed.",
        how: ["Tap \"Phone alert\" once on your phone and allow notifications."],
        benefit: "The owner knows about every order from anywhere.",
      },
      {
        name: "Take orders at the counter",
        what: "Staff can take orders for walk-in guests, phone orders or guests without a smartphone.",
        how: ["Open New Order, choose the table and tap the dishes.", "Send it to the kitchen."],
        benefit: "One system for all orders.",
      },
      {
        name: "Table reservations and waitlist",
        what: "Book tables for later (for example \"tonight 8 PM, 4 guests\") and keep a waitlist when the restaurant is full.",
        how: ["Open Reservations and add a booking or a waiting guest.", "When a table is free, tap to send the guest a WhatsApp or SMS, then mark them seated."],
        benefit: "No double booking, and waiting guests don't walk away.",
      },
      {
        name: "Works without internet",
        what: "If the internet goes, you can still take orders and print the KOT and bill.",
        how: ["Keep billing as usual. A bar on top shows how many orders are saved on the device.", "When the internet is back, they are sent to the server by themselves."],
        benefit: "Billing never stops, and no order is lost or added twice.",
      },
      {
        name: "Tables view",
        what: "See which tables are free and which are busy, and the running bill of each table.",
        how: ["Open Tables or Billing to see all tables."],
        benefit: "Seat guests faster and know what is pending.",
      },
      {
        name: "GST billing",
        what: "One bill for all the orders of a table, with GST, discount and service charge worked out for you.",
        how: [
          "Open Billing and choose the table.",
          "Add a discount if needed and choose Cash, UPI, Card or Other.",
          "Print the bill (80mm or 58mm printer) or close the table.",
        ],
        benefit: "Correct bills in seconds, with CGST and SGST shown separately.",
      },
      {
        name: "Bill on WhatsApp",
        what: "Send the guest their bill as a link on WhatsApp.",
        how: ["After settling, tap \"WhatsApp bill\".", "The guest opens the link and can save it as a PDF."],
        benefit: "Less paper, and the guest's number is saved.",
      },
      {
        name: "Online and UPI payments",
        what: "Guests can pay from their phone.",
        how: ["UPI payments go straight to your own UPI ID.", "Cards and netbanking work through Razorpay."],
        benefit: "Faster payment and fewer cash mistakes.",
      },
    ],
  },
  {
    id: "kitchen",
    title: "3. Kitchen",
    intro: "For the cooks and the kitchen staff.",
    items: [
      {
        name: "Kitchen screen (KOT) and printing",
        what: "Each order appears as a big, easy-to-read ticket on the kitchen screen. It can also print on a thermal printer.",
        how: ["Cooks tap Start Cooking and then Ready.", "Notes like \"No onion\" stand out clearly."],
        benefit: "No paper slips lost, no confusion in the kitchen.",
      },
      {
        name: "Kitchen timer and late alerts",
        what: "Every ticket shows how many minutes it has been waiting.",
        how: [
          "After the time you choose (for example 15 minutes), the ticket turns red.",
          "The owner gets one alert on the phone for the late order.",
        ],
        benefit: "Food goes out on time and guests don't get angry.",
      },
      {
        name: "Voice alerts",
        what: "The screen can speak new orders aloud, in Hindi or English.",
        how: ["Tap the 🔊 button once to turn it on.", "It says, for example: \"New order, table 4. 2 Paneer Tikka.\""],
        benefit: "The kitchen hears orders even when their hands are busy.",
      },
    ],
  },
  {
    id: "grow",
    title: "4. Grow your sales",
    intro: "Tools that bring guests back and raise the bill.",
    items: [
      {
        name: "Offers and Happy Hours",
        what: "Discounts that turn on and off by themselves, for example \"10% off from 3 to 5 PM\".",
        how: [
          "Create an offer: how much off, on which dishes, which days, what time or which dates.",
          "Guests see a banner and \"% OFF\" tags on the menu.",
          "The discount is added to the bill automatically.",
        ],
        benefit: "More guests in slow hours, with no manual work.",
      },
      {
        name: "Smart combos",
        what: "The app finds dishes that tables often order together and suggests a combo.",
        how: [
          "Open Insights to see combo ideas, like \"Paneer Tikka + Lassi + 2 Roti: ₹329 → ₹299\".",
          "Tap Create combo. It is added to your menu under \"Combos\".",
          "The kitchen ticket shows what is inside the combo.",
        ],
        benefit: "A bigger average bill.",
      },
      {
        name: "\"Goes well with\" suggestions",
        what: "When a guest adds a dish, the menu suggests another dish that goes well with it.",
        how: ["You can choose suggestions for a dish, or let the app pick from past orders."],
        benefit: "Guests add one more item to their order.",
      },
      {
        name: "Membership levels",
        what: "Silver, Gold and Platinum levels for regular guests, with an automatic discount.",
        how: [
          "You choose the levels, for example Gold after 15 visits with 10% off.",
          "When a member orders with their phone number, the discount applies by itself.",
          "Staff see a \"⭐ Gold\" tag on the order.",
        ],
        benefit: "Regulars come back more often.",
      },
      {
        name: "Stamp card",
        what: "A digital stamp card. Each visit adds a stamp; enough stamps give a reward.",
        how: ["You choose the reward, for example a free coffee after 5 stamps.", "Guests see their stamps on the menu."],
        benefit: "Guests have a reason to come back.",
      },
      {
        name: "Win back customers",
        what: "A list of regular guests who have not visited for 30, 60 or 90 days.",
        how: ["Tap Send next to a name. WhatsApp opens with a ready message from your own number."],
        benefit: "Bring back guests you were losing — at no extra cost.",
      },
      {
        name: "Send offers to customers",
        what: "Share any offer with your customers on WhatsApp.",
        how: ["On the Offers page, tap \"Send to customers\".", "Choose all customers, regulars or those who haven't visited lately."],
        benefit: "Fill tables when you need them.",
      },
    ],
  },
  {
    id: "owner",
    title: "5. For the owner",
    intro: "Know how your restaurant is doing, from anywhere.",
    items: [
      {
        name: "Dashboard",
        what: "Today's orders, money collected, orders in the kitchen and open tables on one screen.",
        how: ["Tap any number to see the details behind it."],
        benefit: "Know your day at a glance, on phone or computer.",
      },
      {
        name: "Daily report",
        what: "Today's sales, number of bills, cash / UPI / card split and top dishes.",
        how: [
          "Open Daily report, or get it on your phone every night at the time you choose.",
          "Compare with the same day last week.",
          "Share it on WhatsApp in one tap.",
        ],
        benefit: "Know your sales without counting by hand.",
      },
      {
        name: "Insights",
        what: "Simple tips from your own orders, for example \"Cold Coffee sells 34% more on Fridays\".",
        how: ["Open Insights to see your busiest days and hours, top dishes and slow dishes."],
        benefit: "Make better decisions about stock, staff and menu.",
      },
      {
        name: "Prep for tomorrow",
        what: "A forecast of tomorrow's orders and which dishes to keep ready.",
        how: [
          "Based on the same day in the last 4 weeks.",
          "If you use Inventory, it also warns which stock may run short.",
          "You can get it on your phone at the time you choose.",
        ],
        benefit: "Less waste, and you don't run out.",
      },
      {
        name: "Inventory",
        what: "Track raw materials like paneer, milk and rice.",
        how: ["Add stock items and recipes.", "Stock goes down by itself as dishes are sold.", "You get a warning when something is low."],
        benefit: "Know what you have and what to buy.",
      },
      {
        name: "Attendance and salary",
        what: "Mark staff attendance and let the app work out salaries.",
        how: ["Mark present, half day, leave or week off.", "Add advances and print salary slips."],
        benefit: "No salary mistakes or arguments.",
      },
      {
        name: "Staff logins and roles",
        what: "Each staff member gets their own login and sees only what their job needs.",
        how: ["Roles: Owner, Manager, Cashier, Kitchen and Waiter.", "You can block access any time."],
        benefit: "Your data stays safe.",
      },
      {
        name: "One menu for all branches",
        what: "Send the menu of one branch to your other branches.",
        how: ["Open Branches and use \"Send menu to other branches\".", "Choose what to send (new dishes, prices, other details), check the preview and tap Send menu."],
        benefit: "Change the menu once instead of in every branch.",
      },
      {
        name: "Download your data",
        what: "Your bills, items sold, customers, menu, staff and stock in one Excel file.",
        how: ["Open Settings, pick the dates under \"Download your data\" and download."],
        benefit: "Your data is always yours, and your accountant gets it in one file.",
      },
      {
        name: "Customer records",
        what: "A list of your guests with visits and total spend.",
        how: ["Guests leave their name and number when they order (with their permission)."],
        benefit: "Know your best customers.",
      },
    ],
  },
];

export default function FeaturesGuidePage() {
  return (
    <PublicPage
      title="Features guide"
      intro={`Everything ${BUSINESS.brand} does for your restaurant, explained simply. Each feature has three parts: what it is, how it works, and how it helps you.`}
    >
      <h2>What is {BUSINESS.brand}?</h2>
      <p>
        {BUSINESS.brand} is one app for your whole restaurant. Guests order from a QR code on the table, the order goes
        straight to your kitchen, and you bill the table and see your sales — on your phone, tablet or computer. All
        features are included in every plan.
      </p>

      <h2>Contents</h2>
      <ul>
        {GROUPS.map((g) => (
          <li key={g.id}>
            <a href={`#${g.id}`}>{g.title}</a>
          </li>
        ))}
        <li>
          <a href="#start">6. How to get started</a>
        </li>
      </ul>

      {GROUPS.map((g) => (
        <section key={g.id} id={g.id} className="scroll-mt-28">
          <h2>{g.title}</h2>
          <p>{g.intro}</p>
          {g.items.map((it) => (
            <div key={it.name} className="mb-8">
              <h3 className="font-bold text-lg text-[#0B2545] mb-1">{it.name}</h3>
              <p className="!mb-2">{it.what}</p>
              <p className="!mb-1 font-semibold text-[#0B2545]">How it works:</p>
              <ul>
                {it.how.map((h) => (
                  <li key={h}>{h}</li>
                ))}
              </ul>
              <p>
                <b>How it helps:</b> {it.benefit}
              </p>
            </div>
          ))}
        </section>
      ))}

      <section id="start" className="scroll-mt-28">
        <h2>6. How to get started</h2>
        <ul>
          <li>
            <Link href="/register?b=restaurant">Register your restaurant</Link> and choose a plan.
          </li>
          <li>Add your menu — dishes, prices and photos.</li>
          <li>Add your tables and print the QR codes.</li>
          <li>Place a test order from your phone. You are ready!</li>
        </ul>
        <p>
          See <Link href="/pricing">pricing</Link>, or <Link href="/contact">contact us</Link> — we are happy to help you set
          up.
        </p>
      </section>
    </PublicPage>
  );
}
