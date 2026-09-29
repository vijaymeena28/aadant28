"use client";

// Printable QR card — upar restaurant ka naam, area + table, beech mein QR
// Browser canvas se banta hai (koi server package nahi). PNG data URL return karta hai.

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

export function tableTitle(label: string) {
  return /^table\b/i.test(label.trim()) ? label.trim() : `Table ${label.trim()}`;
}

export async function makeQrCard(opts: {
  qrImage: string;
  restaurantName: string;
  areaName: string;
  tableLabel: string;
  brand?: string;
}) {
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d")!;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  // Card + border (kaatne ke liye)
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, W, H);
  ctx.save();
  roundRect(ctx, 16, 16, W - 32, H - 32, 40);
  ctx.clip();

  // Upar blue patti — restaurant ka naam
  ctx.fillStyle = "#0F2E57";
  ctx.fillRect(0, 0, W, 190);
  ctx.fillStyle = "#FFFFFF";
  const name = fitText(ctx, opts.restaurantName, W - 140, 64, 34);
  ctx.fillText(name, W / 2, 105);
  ctx.restore();

  ctx.strokeStyle = "#CFE3F9";
  ctx.lineWidth = 6;
  roundRect(ctx, 16, 16, W - 32, H - 32, 40);
  ctx.stroke();

  // Area (jaise "First Floor") + bada table naam
  ctx.fillStyle = "#5B6B82";
  const area = fitText(ctx, opts.areaName.toUpperCase(), W - 160, 38, 24, "600");
  ctx.fillText(area, W / 2, 265);

  ctx.fillStyle = "#0B2545";
  const table = fitText(ctx, tableTitle(opts.tableLabel), W - 160, 86, 40);
  ctx.fillText(table, W / 2, 345);

  // QR
  const qr = await loadImage(opts.qrImage);
  const qrSize = 680;
  ctx.drawImage(qr, (W - qrSize) / 2, 410, qrSize, qrSize);

  // Neeche instruction
  ctx.fillStyle = "#1E6FD9";
  ctx.font = "bold 44px Arial, Helvetica, sans-serif";
  ctx.fillText("Scan to view menu & order", W / 2, 1160);
  if (opts.brand) {
    ctx.fillStyle = "#9FB3C8";
    ctx.font = "28px Arial, Helvetica, sans-serif";
    ctx.fillText(`Powered by ${opts.brand}`, W / 2, 1235);
  }

  return canvas.toDataURL("image/png");
}

// File naam: "Spice-Garden-First-Floor-Table-1.png"
export function qrFileName(restaurantName: string, areaName: string, tableLabel: string) {
  const clean = (s: string) => s.trim().replace(/[^a-zA-Z0-9]+/g, "-").replace(/^-|-$/g, "");
  return `${clean(restaurantName)}-${clean(areaName)}-${clean(tableTitle(tableLabel))}.png`;
}
