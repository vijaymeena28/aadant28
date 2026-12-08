import { unstable_cache, revalidateTag } from "next/cache";
import { db } from "@/lib/db";
import { revalidatePublicPages } from "@/lib/public-pages";
import { TUTORIAL_SETTING_KEY, readTutorials, type TutorialMap, type TutorialVideo } from "@/lib/tutorial-videos";

// "How to use" videos — website (landing pages) aur restaurant app. Admin save kare toh turant naya.
const TAG = "site-settings";

export const getTutorials = unstable_cache(
  async (): Promise<TutorialMap> => {
    try {
      const row = await db.siteSetting.findUnique({ where: { key: TUTORIAL_SETTING_KEY } });
      return readTutorials(row?.value);
    } catch {
      return readTutorials(null);
    }
  },
  ["tutorial-videos"],
  { tags: [TAG], revalidate: 3600 }
);

// Restaurant app ka "How to use" page
export async function getAppTutorials(): Promise<TutorialVideo[]> {
  return (await getTutorials()).restaurant;
}

export async function saveTutorials(map: TutorialMap) {
  const value = JSON.stringify(map);
  await db.siteSetting.upsert({ where: { key: TUTORIAL_SETTING_KEY }, create: { key: TUTORIAL_SETTING_KEY, value }, update: { value } });
  revalidateTag(TAG);
  revalidatePublicPages();
}

// Naya owner (register ke 14 din ke andar, setup ho chuka) — pehli baar Training video ka popup. Warna null.
const WELCOME_DAYS = 14;
export async function trainingWelcomeFor(userId: string, role: string, ready: boolean): Promise<string | null> {
  if (!ready || role !== "OWNER") return null;
  const u = await db.user.findUnique({ where: { id: userId }, select: { createdAt: true } });
  return u && Date.now() - u.createdAt.getTime() < WELCOME_DAYS * 86_400_000 ? userId : null;
}
