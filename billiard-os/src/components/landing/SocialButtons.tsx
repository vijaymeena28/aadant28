import { Instagram } from "lucide-react";
// Links admin panel ke Settings se aate hain (lib/site-settings)
export interface SocialHrefs {
  whatsappHref: string;
  instagramHref: string | null;
}

// WhatsApp ka logo (lucide mein brand icon nahi hai)
export function WhatsAppIcon({ className = "w-5 h-5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M17.47 14.38c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.17-.17.2-.35.22-.64.07-.3-.15-1.26-.46-2.4-1.48-.89-.79-1.49-1.77-1.66-2.07-.17-.3-.02-.46.13-.6.13-.14.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.03-.52-.07-.15-.67-1.61-.92-2.2-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48s1.07 2.88 1.21 3.07c.15.2 2.1 3.2 5.08 4.49.71.31 1.26.49 1.69.63.71.22 1.36.19 1.87.12.57-.09 1.76-.72 2.01-1.41.25-.7.25-1.29.17-1.41-.07-.12-.27-.2-.57-.35zM12.05 21.5h-.01a9.4 9.4 0 0 1-4.8-1.31l-.34-.2-3.56.93.95-3.47-.22-.36a9.38 9.38 0 0 1-1.44-5c0-5.19 4.23-9.41 9.43-9.41a9.4 9.4 0 0 1 9.41 9.42c0 5.19-4.23 9.41-9.42 9.41zm8.02-17.43A11.27 11.27 0 0 0 12.05.75C5.8.75.7 5.84.7 12.1c0 2 .52 3.95 1.52 5.67L.6 23.65l6.02-1.58a11.33 11.33 0 0 0 5.42 1.38h.01c6.25 0 11.34-5.09 11.35-11.35 0-3.03-1.18-5.88-3.33-8.03z" />
    </svg>
  );
}

const ext = { target: "_blank", rel: "noopener noreferrer" } as const;

// Bade button — Contact Us form aur Contact page pe
export function SocialButtons({ links }: { links: SocialHrefs }) {
  return (
    <div className={`grid gap-2.5 ${links.instagramHref ? "grid-cols-2" : "grid-cols-1"}`}>
      <a {...ext} href={links.whatsappHref} className="h-12 rounded-xl bg-[#25D366] hover:bg-[#1EBE5A] !text-white font-semibold flex items-center justify-center gap-2 !no-underline">
        <WhatsAppIcon /> WhatsApp
      </a>
      {links.instagramHref && (
        <a
          {...ext}
          href={links.instagramHref}
          className="h-12 rounded-xl !text-white font-semibold flex items-center justify-center gap-2 !no-underline bg-[linear-gradient(45deg,#F58529,#DD2A7B_50%,#8134AF)] hover:opacity-90"
        >
          <Instagram className="w-5 h-5" aria-hidden="true" /> Instagram
        </a>
      )}
    </div>
  );
}

// Chhote gol icon — footer ke liye
export function SocialIcons({ links }: { links: SocialHrefs }) {
  const cls = "w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center";
  return (
    <div className="flex gap-2 mt-4">
      <a {...ext} href={links.whatsappHref} aria-label="Chat on WhatsApp" className={cls}>
        <WhatsAppIcon />
      </a>
      {links.instagramHref && (
        <a {...ext} href={links.instagramHref} aria-label="Instagram" className={cls}>
          <Instagram className="w-5 h-5" aria-hidden="true" />
        </a>
      )}
    </div>
  );
}
