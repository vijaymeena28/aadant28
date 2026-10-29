// Browser mein photo chhoti karo — upload se pehle hi. Beech se square kaat ke `size`x`size` JPEG.
// 5 MB ki phone photo bhi ~30-60 KB ban jaati hai — server, storage aur customer ka data sab bachta hai.

export const MAX_SOURCE_BYTES = 5 * 1024 * 1024;

export function isAllowedImage(file: File) {
  return /^image\/(png|jpeg|webp)$/.test(file.type);
}

function squareCanvas(file: File, size: number): Promise<HTMLCanvasElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const side = Math.min(img.width, img.height);
      const canvas = document.createElement("canvas");
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext("2d");
      URL.revokeObjectURL(url);
      if (!ctx) return reject(new Error("canvas"));
      // Transparent PNG ka background safed — JPEG mein kaala na ho jaaye
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, size, size);
      ctx.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, size, size);
      resolve(canvas);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("image"));
    };
    img.src = url;
  });
}

// Logo — DB mein data URL (ek hi chhoti photo)
export async function resizeToDataUrl(file: File, size = 300) {
  return (await squareCanvas(file, size)).toDataURL("image/jpeg", 0.85);
}

// Member / join photo — kitne bhi MB ki ho, DB mein 100 KB se kam hi jaaye.
// Pehle 400px, phir quality kam, phir size kam — jab tak limit mein na aa jaaye.
export const PHOTO_MAX_BYTES = 100 * 1024;
// Server pe data URL ki lambai (base64 ~4/3 + "data:image/jpeg;base64,")
export const PHOTO_MAX_CHARS = Math.ceil((PHOTO_MAX_BYTES * 4) / 3) + 40;

export function isAnyImage(file: File) {
  // iPhone HEIC bhi image/* hai — browser khol paaye toh chalega, warna "read nahi hui"
  return file.type.startsWith("image/") || /\.(jpe?g|png|webp|heic|heif)$/i.test(file.name);
}

export async function compressPhoto(file: File, maxBytes = PHOTO_MAX_BYTES) {
  const bytes = (url: string) => Math.floor(((url.length - url.indexOf(",") - 1) * 3) / 4);
  let last = "";
  for (const size of [400, 320, 240, 180]) {
    const canvas = await squareCanvas(file, size);
    for (const q of [0.82, 0.7, 0.58, 0.45]) {
      last = canvas.toDataURL("image/jpeg", q);
      if (bytes(last) <= maxBytes) return last;
    }
  }
  return last;
}

// Dish photo — Blob storage pe upload ke liye file
export async function resizeToBlob(file: File, size = 600): Promise<Blob> {
  const canvas = await squareCanvas(file, size);
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("blob"))), "image/jpeg", 0.8)
  );
}
