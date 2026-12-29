import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { origin } from '@/lib/site';
import './globals.css';

export const dynamic = 'force-dynamic';
const title = 'cron-pulse';
const description = 'Start with a free workspace and manage your Pro subscription in one place.';
export const metadata: Metadata = {
  title, description, metadataBase: new URL(origin),
  openGraph: { type: 'website', siteName: title, title, description, url: origin },
  referrer: 'same-origin',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return <html lang="en"><body className="k-page">{children}</body></html>;
}
