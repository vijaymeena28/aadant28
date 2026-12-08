import { db } from "@/lib/db";
import { TUTORIAL_SETTING_KEY, readTutorials, type TutorialVideo } from "@/lib/tutorial-videos";

// Is app ka "How to use" page — videos admin panel (restro-os) ke Settings se aati hain. Har baar DB se, taaki badla hua turant dikhe.
export async function getAppTutorials(): Promise<TutorialVideo[]> {
  try {
    const row = await db.siteSetting.findUnique({ where: { key: TUTORIAL_SETTING_KEY } });
    return readTutorials(row?.value).billiard;
  } catch {
    return readTutorials(null).billiard;
  }
}

// Naya owner (register ke 14 din ke andar, setup ho chuka) — pehli baar Training video ka popup. Warna null.
const WELCOME_DAYS = 14;
export async function trainingWelcomeFor(userId: string, role: string, ready: boolean): Promise<string | null> {
  if (!ready || role !== "OWNER") return null;
  const u = await db.user.findUnique({ where: { id: userId }, select: { createdAt: true } });
  return u && Date.now() - u.createdAt.getTime() < WELCOME_DAYS * 86_400_000 ? userId : null;
}
