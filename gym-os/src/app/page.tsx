import { redirect } from "next/navigation";

// aadant28.in/gym — seedha dashboard (login nahi hai toh middleware login pe bhejta hai)
export default function GymHome() {
  redirect("/dashboard");
}
