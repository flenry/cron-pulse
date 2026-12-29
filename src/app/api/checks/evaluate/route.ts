import { lt } from 'drizzle-orm';
import { db } from '@/db/client';
import { pings } from '@/db/schema';
import { evaluate } from '@/lib/monitor';

export async function POST(request: Request) {
  const secret = process.env.CRON_EVAL_SECRET?.trim();
  if (!secret) return Response.json({ error: 'Evaluator disabled.' }, { status: 503 });
  if (
    request.headers.get('authorization') !== 'Bearer ' + secret &&
    request.headers.get('x-cron-secret') !== secret
  )
    return Response.json({ error: 'Unauthorized.' }, { status: 401 });
  const alerts = await evaluate(db());
  await db()
    .delete(pings)
    .where(lt(pings.receivedAt, new Date(Date.now() - 90 * 86400000)));
  return Response.json({ alerts });
}
