"use client";

// Printable QR card — upar hotel ka naam, beech mein QR, neeche kya karna hai.
// Browser canvas se banta hai. PNG data URL deta hai.

const W = 1000;
const H = 1320;

function loadImage(src: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

// Lamba naam — font chhota karo, phir bhi na aaye toh "…"
function fitText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, start: number, min: number, weight = "bold") {
  let size = start;
  ctx.font = `${weight} ${size}px Arial, Helvetica, sans-serif`;
  while (ctx.measureText(text).width > maxWidth && size > min) {
    size -= 2;
    ctx.font = `${weight} ${size}px Arial, Helvetica, sans-serif`;
  }
  let out = text;
  while (ctx.measureText(out).width > maxWidth && out.length > 1) out = out.slice(0, -2) + "…";
  return out;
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

export async function makeQrCard(opts: { qrImage: string; hotelName: string; small: string; big: string; instruction: string; brand?: string }) {
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d")!;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, W, H);
  ctx.save();
  roundRect(ctx, 16, 16, W - 32, H - 32, 40);
  ctx.clip();
  ctx.fillStyle = "#0F2E57";
  ctx.fillRect(0, 0, W, 190);
  ctx.fillStyle = "#FFFFFF";
  ctx.fillText(fitText(ctx, opts.hotelName, W - 140, 64, 34), W / 2, 105);
  ctx.restore();

  ctx.strokeStyle = "#CFE3F9";
  ctx.lineWidth = 6;
  roundRect(ctx, 16, 16, W - 32, H - 32, 40);
  ctx.stroke();

  ctx.fillStyle = "#5B6B82";
  ctx.fillText(fitText(ctx, opts.small.toUpperCase(), W - 160, 38, 24, "600"), W / 2, 265);
  ctx.fillStyle = "#0B2545";
  ctx.fillText(fitText(ctx, opts.big, W - 160, 86, 40), W / 2, 345);

  const qr = await loadImage(opts.qrImage);
  const qrSize = 680;
  ctx.drawImage(qr, (W - qrSize) / 2, 410, qrSize, qrSize);

  ctx.fillStyle = "#1E6FD9";
  ctx.fillText(fitText(ctx, opts.instruction, W - 120, 44, 28), W / 2, 1160);
  if (opts.brand) {
    ctx.fillStyle = "#9FB3C8";
    ctx.font = "28px Arial, Helvetica, sans-serif";
    ctx.fillText(`Powered by ${opts.brand}`, W / 2, 1235);
  }
  return canvas.toDataURL("image/png");
}

// Room ke andar ka card — "May I help you?", room number, QR, neeche services ke icon + naam
export async function makeRoomCard(opts: { qrImage: string; hotelName: string; roomNumber: string; services: { emoji: string; label: string }[]; brand?: string }) {
  const RH = 1500;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = RH;
  const ctx = canvas.getContext("2d")!;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, W, RH);
  ctx.save();
  roundRect(ctx, 16, 16, W - 32, RH - 32, 40);
  ctx.clip();
  // Upar patti — "May I help you?" + hotel
  ctx.fillStyle = "#0F2E57";
  ctx.fillRect(0, 0, W, 250);
  ctx.fillStyle = "#FFFFFF";
  ctx.fillText(fitText(ctx, "May I help you?", W - 120, 78, 44), W / 2, 105);
  ctx.fillStyle = "#BFD8F5";
  ctx.fillText(fitText(ctx, opts.hotelName, W - 160, 40, 24, "600"), W / 2, 190);
  ctx.restore();

  ctx.strokeStyle = "#CFE3F9";
  ctx.lineWidth = 6;
  roundRect(ctx, 16, 16, W - 32, RH - 32, 40);
  ctx.stroke();

  ctx.fillStyle = "#0B2545";
  ctx.fillText(fitText(ctx, `Room ${opts.roomNumber}`, W - 160, 60, 32), W / 2, 315);

  const qr = await loadImage(opts.qrImage);
  const qrSize = 560;
  ctx.drawImage(qr, (W - qrSize) / 2, 365, qrSize, qrSize);

  ctx.fillStyle = "#1E6FD9";
  ctx.fillText(fitText(ctx, "Scan with your phone camera", W - 120, 40, 26), W / 2, 965);

  // Services — 4 kolam ki jaali, har ek mein emoji + naam
  const cols = 4;
  const cellW = (W - 120) / cols;
  const top = 1030;
  const cellH = 170;
  opts.services.forEach((svc, i) => {
    const cx = 60 + cellW * (i % cols) + cellW / 2;
    const cy = top + cellH * Math.floor(i / cols);
    ctx.fillStyle = "#F1F7FE";
    roundRect(ctx, cx - cellW / 2 + 10, cy, cellW - 20, cellH - 20, 22);
    ctx.fill();
    ctx.font = "56px 'Segoe UI Emoji', 'Apple Color Emoji', 'Noto Color Emoji', sans-serif";
    ctx.fillStyle = "#0B2545";
    ctx.fillText(svc.emoji, cx, cy + 58);
    ctx.fillStyle = "#0B2545";
    ctx.fillText(fitText(ctx, svc.label, cellW - 36, 28, 18, "600"), cx, cy + 118);
  });

  if (opts.brand) {
    ctx.fillStyle = "#9FB3C8";
    ctx.font = "26px Arial, Helvetica, sans-serif";
    ctx.fillText(`Powered by ${opts.brand}`, W / 2, RH - 50);
  }
  return canvas.toDataURL("image/png");
}

export function fileName(...parts: string[]) {
  return parts.map((s) => s.trim().replace(/[^a-zA-Z0-9]+/g, "-").replace(/^-|-$/g, "")).filter(Boolean).join("-") + ".png";
}
