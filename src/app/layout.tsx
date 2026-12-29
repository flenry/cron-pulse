import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { origin } from '@/lib/site';
import './globals.css';

export const dynamic = 'force-dynamic';
const title = 'Cron Pulse | Cron and heartbeat monitoring';
const description =
  'Monitor scheduled jobs with a curl command and get failure and recovery alerts by email or webhook.';
export const metadata: Metadata = {
  title,
  description,
  metadataBase: new URL(origin),
  openGraph: { type: 'website', siteName: title, title, description, url: origin },
  referrer: 'same-origin',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="k-page">{children}</body>
    </html>
  );
}
