import { inflateRawSync } from "zlib";

// Excel (.xlsx) asal mein ek zip hai. Jaan-boojh ke banayi 8 MB ki zip khul ke kai GB ban sakti hai ("zip bomb") aur
// server ki memory bhar ke use rok de. Isliye Excel kholne se pehle har andar ki file ko sach mein khol ke ginte hain —
// zip mein likhe size pe bharosa nahi (nakli file wahan jhooth likh sakti hai). Hadd se zyada → mana.
const MAX_TOTAL = 60 * 1024 * 1024; // khulne ke baad kul — member list isse bahut chhoti hoti hai
const MAX_ENTRIES = 2000;
const TOO_BIG = "This Excel file is too large once opened. Please keep only the member list (one sheet) and try again.";
const INVALID = "This file is not a valid Excel (.xlsx) file. Please open it in Excel and 'Save As' .xlsx.";

// null = theek hai; warna galti ka message
export function checkXlsxZip(buf: Buffer, maxTotal = MAX_TOTAL, maxEntries = MAX_ENTRIES): string | null {
  // Zip ke aakhir mein "End of central directory" (22 byte + 64 KB tak comment)
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) return INVALID;
  const count = buf.readUInt16LE(eocd + 10);
  if (count === 0 || count > maxEntries) return count ? TOO_BIG : INVALID;

  let p = buf.readUInt32LE(eocd + 16);
  let total = 0;
  for (let n = 0; n < count; n++) {
    if (p + 46 > buf.length || buf.readUInt32LE(p) !== 0x02014b50) return INVALID;
    const method = buf.readUInt16LE(p + 10);
    const compressed = buf.readUInt32LE(p + 20);
    const local = buf.readUInt32LE(p + 42);
    p += 46 + buf.readUInt16LE(p + 28) + buf.readUInt16LE(p + 30) + buf.readUInt16LE(p + 32);
    // ZIP64 (4 GB se badi) — Excel ki member list mein kabhi nahi
    if (compressed === 0xffffffff || local === 0xffffffff) return INVALID;
    if (local + 30 > buf.length || buf.readUInt32LE(local) !== 0x04034b50) return INVALID;
    const start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
    if (start + compressed > buf.length) return INVALID;
    const data = buf.subarray(start, start + compressed);

    let size: number;
    if (method === 0) {
      size = compressed; // bina dabaye rakhi file
    } else if (method === 8) {
      try {
        // Bachi hadd se ek byte bhi zyada khule toh zlib khud ruk jaata hai — poori file memory mein nahi aati
        size = inflateRawSync(data, { maxOutputLength: maxTotal - total + 1 }).length;
      } catch (e) {
        return (e as { code?: string }).code === "ERR_BUFFER_TOO_LARGE" ? TOO_BIG : INVALID;
      }
    } else {
      return INVALID;
    }
    total += size;
    if (total > maxTotal) return TOO_BIG;
  }
  return null;
}
