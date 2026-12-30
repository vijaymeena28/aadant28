import { redirect } from "next/navigation";
import { getTeamUser } from "@/lib/team";
import { TeamLoginForm } from "./login-form";

export const dynamic = "force-dynamic";

export default async function TeamLoginPage() {
  if (await getTeamUser()) redirect("/team");
  return <TeamLoginForm />;
}
