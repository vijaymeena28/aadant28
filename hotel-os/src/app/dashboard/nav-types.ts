import type { LucideIcon } from "lucide-react";
import type { Section } from "@/lib/permissions";

// Sidebar menu ka dhaancha (nav.ts isi shape mein)
// tone = icon dabbe ka rang (bg + text)
export type NavItem = { name: string; href: string; icon: LucideIcon; section: Section; tone: string };
export type NavGroup = { title: string; items: NavItem[] };
