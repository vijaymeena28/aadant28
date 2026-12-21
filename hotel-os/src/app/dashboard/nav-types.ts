import type { LucideIcon } from "lucide-react";
import type { Section } from "@/lib/permissions";

// Sidebar menu ka dhaancha (nav.ts isi shape mein)
// tone = icon dabbe ka rang (bg + text)
// preview = sirf preview wale hotels ko dikhe (lib/hotel/preview.ts)
export type NavItem = { name: string; href: string; icon: LucideIcon; section: Section; tone: string; preview?: boolean };
export type NavGroup = { title: string; items: NavItem[] };
