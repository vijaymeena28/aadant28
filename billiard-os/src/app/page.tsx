import { redirect } from "next/navigation";

// aadant28.in/billiard — seedha dashboard (login nahi hai toh middleware login pe bhejta hai)
export default function BilliardHome() {
  redirect("/dashboard");
}
