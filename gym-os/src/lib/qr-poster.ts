"use client";

import QRCode from "qrcode";

// Gym ke QR — beech mein gym ka logo (logo na ho toh naam ke pehle akshar), aur chhapne layak poster:
// upar logo + gym naam, rangeen patti mein "ye QR kis kaam ka hai", QR, neeche kya kya hota hai.
// QR "H" error-correction se banta hai — beech ka ~20% logo se dhaka ho tab bhi scan hota hai.

export function loadImage(src: string) {
  return new Promise<HTMLImageElement>((res, rej) => {
    const i = new Image();
    i.onload = () => res(i);
    i.onerror = rej;
    i.src = src;
  });
}

// Gym logo — /api/restaurant/logo (same site, canvas pe chal jaata hai); na ho toh null
export async function loadGymLogo() {
  try {
    const r = await fetch(`/gym/api/restaurant/logo?t=${Date.now()}`);
    if (!r.ok || !(r.headers.get("content-type") || "").startsWith("image/")) return null;
    return await loadImage(URL.createObjectURL(await r.blob()));
  } catch {
    return null;
  }
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawLogo(ctx: CanvasRenderingContext2D, logo: HTMLImageElement | null, gym: string, cx: number, cy: number, size: number) {
  // Safed dabba (QR ke dots se alag dikhe)
  const pad = size * 0.12;
  ctx.fillStyle = "#fff";
  roundRect(ctx, cx - size / 2 - pad, cy - size / 2 - pad, size + pad * 2, size + pad * 2, size * 0.22);
  ctx.fill();
  ctx.save();
  roundRect(ctx, cx - size / 2, cy - size / 2, size, size, size * 0.18);
  ctx.clip();
  if (logo) {
    // Beech se square (cover)
    const side = Math.min(logo.width, logo.height);
    ctx.drawImage(logo, (logo.width - side) / 2, (logo.height - side) / 2, side, side, cx - size / 2, cy - size / 2, size, size);
  } else {
    ctx.fillStyle = "#0F2E57";
    ctx.fillRect(cx - size / 2, cy - size / 2, size, size);
    const letters = gym.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("") || "G";
    ctx.fillStyle = "#fff";
    ctx.font = `bold ${size * 0.42}px Arial`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(letters, cx, cy + size * 0.02);
  }
  ctx.restore();
}

// QR + beech mein logo → PNG data URL
export async function qrWithLogo(text: string, logo: HTMLImageElement | null, gym: string, size = 900) {
  const c = document.createElement("canvas");
  await QRCode.toCanvas(c, text, { errorCorrectionLevel: "H", width: size, margin: 1, color: { dark: "#0B2545", light: "#ffffff" } });
  drawLogo(c.getContext("2d")!, logo, gym, size / 2, size / 2, size * 0.2);
  return c.toDataURL("image/png");
}

export interface PosterSpec {
  // Rangeen patti — "MEMBERS", "STAFF ONLY"...
  tag: string;
  title: string;
  lines: string[];
  color: string;
}

// A4 jaisa poster (1240 x 1754)
export async function makePoster(qrDataUrl: string, gym: string, logo: HTMLImageElement | null, p: PosterSpec) {
  const W = 1240, H = 1754;
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, W, H);

  // Upar — logo + gym naam
  ctx.fillStyle = "#0F2E57";
  ctx.fillRect(0, 0, W, 330);
  drawLogo(ctx, logo, gym, W / 2, 120, 140);
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = "#fff";
  let size = 78;
  ctx.font = `bold ${size}px Arial`;
  while (ctx.measureText(gym).width > W - 120 && size > 36) ctx.font = `bold ${(size -= 4)}px Arial`;
  ctx.fillText(gym, W / 2, 290);

  // Kis kaam ka — rangeen patti
  ctx.fillStyle = p.color;
  roundRect(ctx, 120, 370, W - 240, 110, 55);
  ctx.fill();
  ctx.fillStyle = "#fff";
  ctx.font = "bold 54px Arial";
  ctx.fillText(p.tag, W / 2, 445);

  ctx.fillStyle = "#0B2545";
  size = 66;
  ctx.font = `bold ${size}px Arial`;
  while (ctx.measureText(p.title).width > W - 120 && size > 36) ctx.font = `bold ${(size -= 4)}px Arial`;
  ctx.fillText(p.title, W / 2, 570);

  // QR — rangeen frame ke andar
  const q = await loadImage(qrDataUrl);
  const qs = 720, qx = (W - qs) / 2, qy = 620;
  ctx.fillStyle = p.color;
  roundRect(ctx, qx - 24, qy - 24, qs + 48, qs + 48, 40);
  ctx.fill();
  ctx.fillStyle = "#fff";
  roundRect(ctx, qx - 10, qy - 10, qs + 20, qs + 20, 28);
  ctx.fill();
  ctx.drawImage(q, qx, qy, qs, qs);

  ctx.fillStyle = "#1E293B";
  ctx.font = "bold 44px Arial";
  p.lines.forEach((l, i) => ctx.fillText(l, W / 2, 1460 + i * 66));
  ctx.fillStyle = "#9FB3C8";
  ctx.font = "28px Arial";
  ctx.fillText("Scan with your phone camera  ·  Powered by AADANT28", W / 2, H - 46);
  return c.toDataURL("image/png");
}

// Har QR ka kaam — poster aur page pe ek jaisa
export const POSTERS = {
  counter: { tag: "MEMBERS", title: "Scan for your membership", lines: ["Days left · Renew · Pay by UPI", "Your workout & diet plan", "Review us · Follow us"], color: "#1E6FD9" },
  gate: { tag: "CHECK-IN", title: "Scan to mark your attendance", lines: ["Members: scan at the entry", "Plan ended? Renew right there"], color: "#059669" },
  join: { tag: "NEW HERE?", title: "Scan to join the gym", lines: ["See plans · Book a free trial", "Free workout & diet tips"], color: "#EA580C" },
  staff: { tag: "STAFF ONLY", title: "Staff attendance", lines: ["Scan with your own phone", "Log in → Check in / Check out"], color: "#7C3AED" },
  fitness: { tag: "FREE FOR ALL", title: "Fitness Corner", lines: ["Workout plans · Indian diet", "Daily health tips"], color: "#0891B2" },
} satisfies Record<string, PosterSpec>;
