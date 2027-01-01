import Link from "next/link";

// App ke bade page (hotel / snooker / gym) ke neeche — usi kaam ke baaki pages ke link (log aur Google dono ke liye)
export function RelatedPages({ links }: { links: { label: string; href: string }[] }) {
  return (
    <nav aria-label="Related pages" className="mx-auto max-w-3xl px-4 sm:px-6 pb-16 text-center text-sm text-[#5B6B82]">
      Read more:{" "}
      {links.map((l, i) => (
        <span key={l.href}>
          {i > 0 && " · "}
          <Link href={l.href} className="text-[#1E6FD9] font-medium underline underline-offset-2">{l.label}</Link>
        </span>
      ))}
    </nav>
  );
}
