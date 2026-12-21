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

// Dish photo — Blob storage pe upload ke liye file
export async function resizeToBlob(file: File, size = 600): Promise<Blob> {
  const canvas = await squareCanvas(file, size);
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("blob"))), "image/jpeg", 0.8)
  );
}

// Website ki photo (cover / gallery) — kaat-ti nahi, sirf chhoti karti hai: lamba kinara `maxSide` tak, JPEG
export function resizeToFit(file: File, maxSide = 1600): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(img.width * scale));
      canvas.height = Math.max(1, Math.round(img.height * scale));
      const ctx = canvas.getContext("2d");
      URL.revokeObjectURL(url);
      if (!ctx) return reject(new Error("canvas"));
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("blob"))), "image/jpeg", 0.82);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("image"));
    };
    img.src = url;
  });
}
