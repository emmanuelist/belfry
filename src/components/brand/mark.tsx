import Link from "next/link";

// The mark: the belfry's lit arch with the bell hanging in it (chosen 2026-12-05 from three, D-010).
// Same geometry as src/app/icon.svg. Decorative beside the wordmark, so hidden from assistive tech.
const BELL =
  "M16 3.5a2 2 0 0 1 2 2v.75c4.4 1.2 6.5 4.9 6.5 9.25v4.25L27.5 24h-23l3-4.25V15.5c0-4.35 2.1-8.05 6.5-9.25V5.5a2 2 0 0 1 2-2z";
const CLAP = "M12.5 25.5h7a3.5 3.5 0 0 1-7 0z";
const ARCH = "M5 29.5V14.5C5 8.6 9.6 4.3 16 2.5c6.4 1.8 11 6.1 11 12v15z";

export function Mark({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 32 32" aria-hidden="true" focusable="false">
      <path d={ARCH} fill="var(--color-bronze)" />
      <g transform="translate(7.36 8.6) scale(.54)" fill="var(--color-surface)">
        <path d={BELL} />
        <path d={CLAP} />
      </g>
    </svg>
  );
}

/** The mark and the name, linking home. */
export function Wordmark({ className, markClassName }: { className?: string; markClassName?: string }) {
  return (
    <Link href="/" className={className} aria-label="Belfry, home">
      <Mark className={markClassName} />
      <span aria-hidden="true">Belfry</span>
    </Link>
  );
}
