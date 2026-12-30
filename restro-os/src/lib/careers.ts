// Careers — vacancy ke type / jagah aur application ka status. Public page, admin page aur API teeno yahi list use karte hain.
export const JOB_TYPES = ["FULL_TIME", "PART_TIME", "INTERNSHIP", "FREELANCE", "COMMISSION"] as const;
export type JobType = (typeof JOB_TYPES)[number];
export const JOB_TYPE_LABEL: Record<JobType, string> = {
  FULL_TIME: "Full time",
  PART_TIME: "Part time",
  INTERNSHIP: "Internship",
  FREELANCE: "Freelance",
  COMMISSION: "Commission based",
};

export const WORK_MODES = ["ONSITE", "REMOTE", "HYBRID"] as const;
export type WorkMode = (typeof WORK_MODES)[number];
export const WORK_MODE_LABEL: Record<WorkMode, string> = { ONSITE: "Office", REMOTE: "Work from home", HYBRID: "Office + home" };

export const APPLICATION_STATUSES = ["NEW", "CONTACTED", "SELECTED", "REJECTED"] as const;
export type ApplicationStatus = (typeof APPLICATION_STATUSES)[number];
export const APPLICATION_STATUS_LABEL: Record<ApplicationStatus, string> = { NEW: "New", CONTACTED: "Contacted", SELECTED: "Selected", REJECTED: "Rejected" };

export const jobTypeLabel = (v: string) => JOB_TYPE_LABEL[v as JobType] ?? v;
// "Work from home" / "Jaipur" / "Jaipur · Office + home" / "" (jagah nahi dikhani)
export function jobPlace(job: { workMode: string; city: string | null }) {
  if (job.workMode === "REMOTE") return WORK_MODE_LABEL.REMOTE;
  if (job.workMode === "HYBRID") return [job.city, WORK_MODE_LABEL.HYBRID].filter(Boolean).join(" · ");
  // Office + city khaali = jagah wali line dikhti hi nahi (jaise sales partner)
  return job.city || "";
}

// Resume / portfolio ka link — sirf http(s); "drive.google.com/..." likha ho toh aage https:// lag jaata hai. Galat = null
export function cleanLink(raw: string | null | undefined): string | null {
  const v = (raw ?? "").trim();
  if (!v) return "";
  try {
    const url = new URL(/^https?:\/\//i.test(v) ? v : `https://${v}`);
    if (!["http:", "https:"].includes(url.protocol) || !url.hostname.includes(".") || url.username || url.password) return null;
    return url.toString();
  } catch {
    return null;
  }
}
