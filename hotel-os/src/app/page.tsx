import { redirect } from "next/navigation";

// aadant28.in/hotel — seedha dashboard (login nahi hai toh middleware login pe bhejta hai)
export default function HotelHome() {
  redirect("/dashboard");
}
