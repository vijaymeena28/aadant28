// Database ka schema sirf restro-os mein likha jaata hai (teeno project ek hi database use karte hain).
// Ye script wahan se copy karta hai taaki billiard-os ka Prisma client hamesha same rahe.
// billiard-os se kabhi `prisma db push` mat chalao — restro-os se chalao.
import { copyFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));
const source = path.resolve(here, "../../restro-os/prisma/schema.prisma");
const target = path.resolve(here, "../prisma/schema.prisma");

if (!existsSync(source)) {
  console.log("sync-schema: restro-os schema nahi mila — purana copy hi use hoga");
  process.exit(0);
}
copyFileSync(source, target);
const banner = "// AUTO-COPY from restro-os/prisma/schema.prisma — yahan edit mat karo, db push sirf restro-os se.\n";
const text = readFileSync(target, "utf8");
if (!text.startsWith(banner)) writeFileSync(target, banner + text);
console.log("sync-schema: restro-os se schema copy hua");
