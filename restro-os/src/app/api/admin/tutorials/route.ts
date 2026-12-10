import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonError } from "@/lib/api";
import { requireAdmin } from "@/lib/admin";
import { logAdmin } from "@/lib/admin-log";
import { getTutorials, saveTutorials } from "@/lib/tutorials";
import { MAX_TUTORIALS, TUTORIAL_BUSINESSES, youTubeId, youTubeLink, type TutorialMap } from "@/lib/tutorial-videos";

// "How to use" videos — har business ki list (title + YouTube link). Charon apps aur landing pages pe dikhti hai.
export async function GET() {
  try {
    const auth = await requireAdmin();
    if (auth.error) return auth.error;
    const map = await getTutorials();
    const data = Object.fromEntries(TUTORIAL_BUSINESSES.map(({ key }) => [key, map[key].map((v) => ({ title: v.title, url: youTubeLink(v.id) }))]));
    return NextResponse.json({ success: true, data });
  } catch (error) {
    console.error("Tutorials load failed:", error);
    return jsonError("Could not load videos", 500);
  }
}

const row = z.object({ title: z.string().trim().max(100), url: z.string().trim().max(300) });
const schema = z.object(
  Object.fromEntries(TUTORIAL_BUSINESSES.map(({ key }) => [key, z.array(row).max(MAX_TUTORIALS, `Up to ${MAX_TUTORIALS} videos for each business`)])) as Record<
    (typeof TUTORIAL_BUSINESSES)[number]["key"],
    z.ZodArray<typeof row>
  >
);

export async function PUT(request: Request) {
  try {
    const auth = await requireAdmin();
    if (auth.error) return auth.error;
    const parsed = schema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return jsonError(parsed.error.issues[0]?.message || "Please check the videos", 400);

    const map = {} as TutorialMap;
    for (const { key, label } of TUTORIAL_BUSINESSES) {
      map[key] = [];
      for (const [i, v] of parsed.data[key].entries()) {
        // Poori khaali line — chhod do
        if (!v.title && !v.url) continue;
        const id = youTubeId(v.url);
        if (!id) return jsonError(`${label}, video ${i + 1}: please paste a YouTube video link`, 400);
        if (!v.title) return jsonError(`${label}, video ${i + 1}: please write a title`, 400);
        map[key].push({ title: v.title, id });
      }
    }
    await saveTutorials(map);
    await logAdmin(request, auth.admin.id, "TRAINING_VIDEOS", "SiteSetting", "tutorials", map);
    const data = Object.fromEntries(TUTORIAL_BUSINESSES.map(({ key }) => [key, map[key].map((v) => ({ title: v.title, url: youTubeLink(v.id) }))]));
    return NextResponse.json({ success: true, data });
  } catch (error) {
    console.error("Tutorials save failed:", error);
    return jsonError("Could not save videos", 500);
  }
}
