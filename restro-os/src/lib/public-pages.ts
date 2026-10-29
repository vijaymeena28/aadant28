import { revalidatePath } from "next/cache";

// Plans / coupon dikhane wale public pages — 5 min cache (tez khulte hain); admin plan ya coupon badle toh turant naya
export function revalidatePublicPages() {
  for (const p of ["/", "/pricing", "/hotel-software", "/billiard-software", "/gym-software"]) revalidatePath(p);
}
