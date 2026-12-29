import { eq } from 'drizzle-orm';
import { db } from '@/db/client';
import { checks } from '@/db/schema';
import { computeStatus, labels } from '@/lib/status';

const colors = { up: '#08633f', late: '#884600', down: '#ac2530', paused: '#515265', new: '#334f80' };

export async function GET(_: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!token.endsWith('.svg')) return new Response(null, { status: 404 });
  const key = token.slice(0, -4);
  const badge = /^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(key);
  const [row] = await db()
    .select()
    .from(checks)
    .where(eq(badge ? checks.badgeToken : checks.token, key));
  if (!row) return new Response(null, { status: 404 });
  const status = computeStatus(row, new Date());
  const name = row.name.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
  const width = row.name.length * 8 + 20;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width + 66}" height="24" role="img"><title>${name} · ${labels[status]}</title>
  <rect width="100%" height="24" rx="4" fill="#27272a"/><rect x="${width}" width="66" height="24" rx="4" fill="${colors[status]}"/>
  <g font-family="monospace" font-size="12" text-anchor="middle" fill="white"><text x="${width / 2}" y="16">${name}</text><text x="${width + 33}" y="16">${labels[status]}</text></g></svg>`;
  return new Response(svg, {
    headers: {
      'Content-Type': 'image/svg+xml',
      'Cache-Control': 'no-store',
      'Content-Security-Policy': "default-src 'none'",
    },
  });
}
