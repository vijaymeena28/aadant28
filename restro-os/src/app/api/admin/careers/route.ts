import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { jsonError } from "@/lib/api";
import { requireAdmin } from "@/lib/admin";
import { logAdmin } from "@/lib/admin-log";
import { APPLICATION_STATUSES, JOB_TYPES, WORK_MODES } from "@/lib/careers";

// GET — vacancies (har ek pe kitni application) + applications (nayi pehle)
export async function GET(request: Request) {
  try {
    const auth = await requireAdmin();
    if (auth.error) return auth.error;
    // ?count=1 — admin menu ke badge ke liye sirf nayi applications ki ginti
    if (new URL(request.url).searchParams.get("count")) {
      const count = await db.jobApplication.count({ where: { status: "NEW" } });
      return NextResponse.json({ success: true, data: { count } });
    }
    const [jobs, applications] = await Promise.all([
      db.jobOpening.findMany({ orderBy: [{ isOpen: "desc" }, { createdAt: "desc" }], include: { _count: { select: { applications: true } } } }),
      db.jobApplication.findMany({ orderBy: { createdAt: "desc" }, take: 500 }),
    ]);
    return NextResponse.json({
      success: true,
      data: { jobs: jobs.map(({ _count, ...j }) => ({ ...j, applications: _count.applications })), applications },
    });
  } catch (error) {
    console.error("Careers load failed:", error);
    return jsonError("Could not load careers", 500);
  }
}

const jobFields = {
  title: z.string().trim().min(3, "Please enter the job title").max(120),
  jobType: z.enum(JOB_TYPES),
  workMode: z.enum(WORK_MODES),
  city: z.string().trim().max(80).optional(),
  salary: z.string().trim().max(120).optional(),
  description: z.string().trim().min(20, "Please write a few lines about the job").max(6000),
};
const jobData = (d: z.infer<z.ZodObject<typeof jobFields>>) => ({ title: d.title, jobType: d.jobType, workMode: d.workMode, city: d.city || null, salary: d.salary || null, description: d.description });
// Careers page 1 minute ka cache rakhta hai — admin ka badlav turant dikhe
const refreshPage = () => revalidatePath("/careers");

// POST — nayi vacancy (turant khuli)
export async function POST(request: Request) {
  try {
    const auth = await requireAdmin();
    if (auth.error) return auth.error;
    const parsed = z.object(jobFields).safeParse(await request.json().catch(() => null));
    if (!parsed.success) return jsonError(parsed.error.issues[0]?.message || "Please check the details", 400);
    const job = await db.jobOpening.create({ data: { ...jobData(parsed.data), createdBy: auth.admin.email } });
    await logAdmin(request, auth.admin.id, "JOB_CREATE", "JobOpening", job.id, { title: job.title });
    refreshPage();
    return NextResponse.json({ success: true, data: { id: job.id } });
  } catch (error) {
    console.error("Vacancy create failed:", error);
    return jsonError("Could not add the vacancy", 500);
  }
}

const id = z.string().uuid();
const actionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("updateJob"), id, ...jobFields }),
  z.object({ action: z.literal("setOpen"), id, isOpen: z.boolean() }),
  z.object({ action: z.literal("deleteJob"), id }),
  z.object({ action: z.literal("setStatus"), id, status: z.enum(APPLICATION_STATUSES) }),
  z.object({ action: z.literal("deleteApplication"), id }),
]);

export async function PATCH(request: Request) {
  try {
    const auth = await requireAdmin();
    if (auth.error) return auth.error;
    const parsed = actionSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return jsonError(parsed.error.issues[0]?.message || "Please check the details", 400);
    const body = parsed.data;
    const ok = (message: string) => NextResponse.json({ success: true, data: { message } });
    const log = (action: string, entity: string, details?: Record<string, unknown>) => logAdmin(request, auth.admin.id, action, entity, body.id, details);

    switch (body.action) {
      case "updateJob": {
        const { count } = await db.jobOpening.updateMany({ where: { id: body.id }, data: jobData(body) });
        if (!count) return jsonError("Vacancy not found", 404);
        await log("JOB_EDIT", "JobOpening", { title: body.title });
        refreshPage();
        return ok("Saved");
      }
      case "setOpen": {
        const { count } = await db.jobOpening.updateMany({ where: { id: body.id }, data: { isOpen: body.isOpen } });
        if (!count) return jsonError("Vacancy not found", 404);
        await log(body.isOpen ? "JOB_OPEN" : "JOB_CLOSE", "JobOpening");
        refreshPage();
        return ok(body.isOpen ? "Vacancy is open again" : "Vacancy closed. It no longer shows on the Careers page.");
      }
      case "deleteJob": {
        // Applications rehti hain (unme vacancy ka naam likha hai) — sirf vacancy hatti hai
        const job = await db.jobOpening.findUnique({ where: { id: body.id }, select: { title: true } });
        if (!job) return jsonError("Vacancy not found", 404);
        await db.jobOpening.delete({ where: { id: body.id } });
        await log("JOB_DELETE", "JobOpening", { title: job.title });
        refreshPage();
        return ok("Vacancy deleted. Its applications are kept.");
      }
      case "setStatus": {
        const { count } = await db.jobApplication.updateMany({ where: { id: body.id }, data: { status: body.status } });
        if (!count) return jsonError("Application not found", 404);
        await log("JOB_APPLICATION_STATUS", "JobApplication", { status: body.status });
        return ok("Saved");
      }
      case "deleteApplication": {
        const { count } = await db.jobApplication.deleteMany({ where: { id: body.id } });
        if (!count) return jsonError("Application not found", 404);
        // Naam / phone record mein nahi
        await log("JOB_APPLICATION_DELETE", "JobApplication");
        return ok("Application deleted");
      }
    }
  } catch (error) {
    console.error("Careers update failed:", error);
    return jsonError("Could not save", 500);
  }
}
