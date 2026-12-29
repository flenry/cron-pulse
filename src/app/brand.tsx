import Link from 'next/link';

export function Brand() {
  return (
    <Link href="/" className="brand">
      <svg width="32" height="30" viewBox="0 0 32 30" fill="none" aria-hidden="true">
        <path d="M1 16h6l4-12 7 22 4-15 3 5h6" stroke="currentColor" strokeWidth="2.6" strokeLinejoin="round" />
      </svg>
      Cron Pulse
    </Link>
  );
}
