import type { MetadataRoute } from 'next';
import { origin } from '@/lib/site';

export const dynamic = 'force-dynamic';

export default function sitemap(): MetadataRoute.Sitemap {
  return [{ url: origin + '/' }];
}
