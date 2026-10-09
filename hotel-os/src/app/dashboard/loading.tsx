import { PageSkeleton } from "@/app/dashboard/page-skeleton";

// Page badalte hi turant ye dikhta hai (server ka jawab aane tak) — click pe screen atki hui nahi lagti.
// Sidebar layout mein hai, woh waisa hi rehta hai; sirf beech ka hissa skeleton banta hai.
export default function DashboardLoading() {
  return <PageSkeleton />;
}
