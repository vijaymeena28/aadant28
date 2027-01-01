import type { Metadata } from "next";
import Link from "next/link";
import { PublicPage } from "@/components/landing/PublicPage";
import { FaqSection } from "@/components/landing/FaqSection";

// Search ke liye alag page — "snooker table timer software" dhoondhne walon ke liye.
// Sirf wahi likho jo billiard-os mein abhi chal raha hai (BilliardSection.tsx dekho).
export const metadata: Metadata = {
  title: "Snooker Table Timer Software for Clubs",
  description:
    "AADANT28 snooker table timer software: start a game in two taps, see every table live, charge per minute, per frame or per player, and print the bill.",
  alternates: { canonical: "/snooker-table-timer-software" },
  openGraph: {
    title: "Snooker Table Timer Software — AADANT28",
    description: "A live timer and running bill for every snooker and pool table in your club.",
    url: "/snooker-table-timer-software",
  },
};

const FAQS = [
  {
    q: "Does the timer stop if the phone is locked or the internet goes?",
    a: "No. The start time of every game is saved on our server, not on your phone. Lock the phone, change the phone or come back online later, and the table shows the right time.",
  },
  {
    q: "Can I charge per minute, per hour or per frame?",
    a: "Yes. You choose for each table: a rate per frame, a rate per minute for the whole table, or an hourly rate shared by the players through a separate timer for each player.",
  },
  {
    q: "What if one player joins late or leaves early?",
    a: "On a table with player timers, the rate is shared by the players who are on the table at that minute. A player who joins late or leaves early pays only for their own time.",
  },
  {
    q: "Does the software switch the table lights on and off?",
    a: "No. AADANT28 does not control the table lights. It runs the timer, the running bill, the payments and the reports.",
  },
  {
    q: "Do I need a special machine?",
    a: "No. It opens in the browser of any phone, tablet or computer. A printer is needed only if you want paper bills.",
  },
];

export default function SnookerTableTimerPage() {
  return (
    <PublicPage
      title="Snooker table timer software"
      intro="AADANT28 (Aadant 28) runs a timer for every snooker, pool and carom table in your club. Start a game in two taps, watch the amount grow on the screen, and stop it to get the bill."
    >
      <h2>Every table live on one screen</h2>
      <p>
        The counter screen shows each table with its clock, the players and the amount due so far. You can see which table
        is free without walking around the hall, and the owner can open the same screen from home.
      </p>

      <h2>How the table timer works</h2>
      <ul>
        <li>Add your tables once and set the rate for each one.</li>
        <li>Staff start the game in two taps, or the players scan the QR on the table and start it themselves.</li>
        <li>The clock and the amount run on the table card.</li>
        <li>Stop the game and the bill is ready. Nobody has to note the time on paper or use a calculator.</li>
      </ul>

      <h2>Three ways to charge</h2>
      <ul>
        <li><strong>Per frame:</strong> a fixed amount for every frame played.</li>
        <li><strong>Per minute for the whole table:</strong> the table has one clock and one bill.</li>
        <li><strong>A timer for each player:</strong> the hourly rate is shared by the players on the table at that minute.</li>
      </ul>
      <p>
        Each table can have its own way and its own rate, so your best snooker table and a small pool table need not cost
        the same. You can also set a minimum bill. If you change a rate, it applies from the next game, and a game that is
        already running keeps its old rate.
      </p>

      <h2>When the loser pays</h2>
      <p>
        Many clubs follow the rule that the loser pays for the table. On per frame and per minute tables you can pick who
        lost and put the amount on that player.
      </p>

      <h2>Why it is better than a wall clock and a notebook</h2>
      <ul>
        <li>Nobody has to remember or write down the start time</li>
        <li>Players can see the running bill on their own phone, so there is less to argue about at the counter</li>
        <li>Every game of the day stays in the history with its time, players and payment</li>
        <li>The owner sees the day&apos;s collection without calling the club</li>
      </ul>

      <h2>From the timer to the bill</h2>
      <p>
        The timer is one part of our <Link href="/billiard-software">billiard and snooker club software</Link>. See how{" "}
        <Link href="/snooker-club-billing-software">snooker club billing</Link> handles payments, food, GST and customer
        credit.
      </p>

      <h2>Try it on one table today</h2>
      <p>
        <a href="/billiard/register">Register your club</a>, add a table and start a game. New accounts get a 7-day free
        trial. See <Link href="/pricing">pricing</Link> or <Link href="/contact">contact us</Link> for a demo.
      </p>

      <FaqSection faqs={FAQS} />
    </PublicPage>
  );
}
