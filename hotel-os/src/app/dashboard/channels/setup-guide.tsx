"use client";

import { useState } from "react";

// OTA sync ka setup — har site pe kahan kya daalna hai (hotel wala khud kar sake). Site ke menu ke naam kabhi thode badalte hain
const SITES: { key: string; name: string; steps: React.ReactNode[]; note?: React.ReactNode }[] = [
  {
    key: "airbnb",
    name: "Airbnb",
    steps: [
      <>On Airbnb, open <b>Listings</b> → the listing for this room → <b>Availability</b> → <b>Connect calendars</b> (also called <b>Sync calendars</b>).</>,
      <><b>Our calendar → Airbnb:</b> choose <b>Connect to another website</b>, paste the room&apos;s link from <b>Copy our link</b> below, name it &ldquo;AADANT28&rdquo; and save.</>,
      <><b>Airbnb → here:</b> on the same screen, copy the <b>Export calendar</b> link. Below, press <b>Add site</b> on the same room, name it &ldquo;Airbnb&rdquo;, paste the link and save.</>,
      <>Do this for every room that is listed on Airbnb.</>,
    ],
  },
  {
    key: "booking",
    name: "Booking.com",
    steps: [
      <>In the Booking.com <b>Extranet</b>, open <b>Rates &amp; Availability</b> → <b>Sync calendars</b>.</>,
      <><b>Our calendar → Booking.com:</b> choose the room, press <b>Import calendar</b>, paste the room&apos;s link from <b>Copy our link</b> below and save.</>,
      <><b>Booking.com → here:</b> press <b>Export calendar</b> and copy the link. Below, press <b>Add site</b> on the same room, name it &ldquo;Booking.com&rdquo;, paste the link and save.</>,
    ],
    note: <>Booking.com allows calendar sync only for a room type that has <b>one room</b> (and at most 20 room types). If a room type has several rooms, do not use calendar sync for it: keep all its rooms open on Booking.com and use <b>Room counts</b> below.</>,
  },
  {
    key: "agoda",
    name: "Agoda",
    steps: [
      <>In Agoda <b>YCS</b>, open <b>Calendar</b> and look for <b>iCal</b> / <b>Calendar sync</b>.</>,
      <><b>Our calendar → Agoda:</b> press <b>Import</b>, paste the room&apos;s link from <b>Copy our link</b> below and save.</>,
      <><b>Agoda → here:</b> copy Agoda&apos;s <b>Export</b> link. Below, press <b>Add site</b> on the same room, name it &ldquo;Agoda&rdquo;, paste the link and save.</>,
    ],
    note: <>Calendar sync is mostly available for Agoda Homes listings. For a hotel listing, use <b>Room counts</b> below instead.</>,
  },
];

export function SetupGuide() {
  const [tab, setTab] = useState(SITES[0].key);
  const site = SITES.find((x) => x.key === tab)!;
  return (
    <details className="bg-white rounded-xl border border-gray-200 p-4 mb-4 text-sm text-gray-700">
      <summary className="font-semibold text-gray-900 cursor-pointer">How to connect Airbnb, Booking.com or Agoda (step by step)</summary>
      <p className="mt-2 text-gray-500">हर room के लिए एक बार: हमारा link उस site पर डालें, और उस site का link यहाँ।</p>
      <div role="tablist" aria-label="Booking site" className="mt-3 flex flex-wrap gap-2">
        {SITES.map((x) => (
          <button
            key={x.key}
            role="tab"
            aria-selected={tab === x.key}
            onClick={() => setTab(x.key)}
            className={`h-9 px-3 rounded-lg border text-sm font-medium ${tab === x.key ? "bg-[#1E6FD9] border-[#1E6FD9] text-white" : "bg-white hover:bg-gray-50"}`}
          >
            {x.name}
          </button>
        ))}
      </div>
      <ol role="tabpanel" className="mt-3 space-y-2 list-decimal pl-5">
        {site.steps.map((step, i) => (
          <li key={i}>{step}</li>
        ))}
      </ol>
      {site.note && <p className="mt-3 bg-amber-50 border border-amber-200 rounded-lg p-2">{site.note}</p>}
      <p className="mt-3 text-xs text-gray-500">
        When a guest from the site arrives, open the room on the room board and press <b>Check in … guest</b>. Their booking from the site is then linked to the stay here.
        Menu names on the sites can change a little over time.
      </p>
    </details>
  );
}
