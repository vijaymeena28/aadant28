// "How to use" videos (YouTube) — har business ki list. Admin panel ke Settings se badalti hai (SiteSetting "tutorials").
// Ye file charon apps (restro-os, hotel-os, billiard-os, gym-os) mein ek jaisi hai — badlo toh charon mein badlo.
// Client aur server dono pe chalti hai (DB import yahan nahi).

export type TutorialBusiness = "restaurant" | "hotel" | "billiard" | "gym";
export const TUTORIAL_BUSINESSES: { key: TutorialBusiness; label: string }[] = [
  { key: "restaurant", label: "Restaurant / Cafe" },
  { key: "hotel", label: "Hotel" },
  { key: "billiard", label: "Billiard / Snooker" },
  { key: "gym", label: "Gym" },
];

export interface TutorialVideo {
  title: string;
  // YouTube video id (11 akshar)
  id: string;
}
export type TutorialMap = Record<TutorialBusiness, TutorialVideo[]>;

export const TUTORIAL_SETTING_KEY = "tutorials";
export const MAX_TUTORIALS = 8;

// Admin ne abhi kuch save nahi kiya toh yahi (AADANT28 channel ki training videos)
export const DEFAULT_TUTORIALS: TutorialMap = {
  restaurant: [{ title: "Full training — every feature, step by step", id: "kXxPHtd1wmA" }],
  hotel: [{ title: "Full training — every feature, step by step", id: "auZ3pS38_TY" }],
  billiard: [{ title: "Full training — every feature, step by step", id: "RgNsmEu-oJY" }],
  gym: [{ title: "Full training — every feature, step by step", id: "Bw64_AWAKu4" }],
};

const ID = /^[A-Za-z0-9_-]{11}$/;

// youtu.be/ID, youtube.com/watch?v=ID, /shorts/ID, /embed/ID, /live/ID ya sirf ID → ID; YouTube nahi toh null
export function youTubeId(input: string): string | null {
  const s = input.trim();
  if (ID.test(s)) return s;
  let u: URL;
  try {
    u = new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`);
  } catch {
    return null;
  }
  const host = u.hostname.toLowerCase().replace(/^(www|m|music)\./, "");
  let id: string | null = null;
  if (host === "youtu.be") id = u.pathname.split("/")[1] || null;
  else if (host === "youtube.com" || host === "youtube-nocookie.com") {
    if (u.pathname === "/watch") id = u.searchParams.get("v");
    else id = u.pathname.match(/^\/(?:embed|shorts|live|v)\/([^/?#]+)/)?.[1] ?? null;
  }
  return id && ID.test(id) ? id : null;
}

export const youTubeLink = (id: string) => `https://youtu.be/${id}`;

// DB ki JSON value → har business ki list. Jo business save nahi hua (ya value kharab) uski default list.
export function readTutorials(raw: string | null | undefined): TutorialMap {
  let saved: Record<string, unknown> = {};
  try {
    const v = raw ? JSON.parse(raw) : null;
    if (v && typeof v === "object" && !Array.isArray(v)) saved = v as Record<string, unknown>;
  } catch {
    saved = {};
  }
  const out = { ...DEFAULT_TUTORIALS };
  for (const { key } of TUTORIAL_BUSINESSES) {
    const list = saved[key];
    if (!Array.isArray(list)) continue;
    out[key] = list
      .filter((x): x is TutorialVideo => !!x && typeof x.title === "string" && typeof x.id === "string" && ID.test(x.id))
      .slice(0, MAX_TUTORIALS)
      .map((x) => ({ title: x.title.slice(0, 100), id: x.id }));
  }
  return out;
}
