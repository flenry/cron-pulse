import { and, desc, eq, lt } from 'drizzle-orm';
import { db } from '@/db/client';
import { checks, pings } from '@/db/schema';
import { currentUser } from './auth/current';
import { body, failure, object } from './intake';
import { Invalid, listChecks, owned, saveCheck } from './monitor';
import { computeStatus } from './status';
import { origin } from './site';

export async function handle(request: Request, key?: string) {
  const user = await currentUser();
  if (!user) return Response.json({ error: 'Sign in first.' }, { status: 401 });
  const method = request.method;
  if (method !== 'GET' && request.headers.get('origin') !== origin)
    return Response.json({ error: 'Invalid origin.' }, { status: 403 });
  try {
    const id = key === undefined ? undefined : Number(key);
    if (id !== undefined && (!Number.isInteger(id) || id < 1 || id > 2147483647))
      throw new Invalid('Check not found.', 404);
    if (method === 'GET' && id === undefined) return Response.json(await listChecks(db(), user.id));
    if (method === 'GET' && id) {
      const [check] = await db().select().from(checks).where(owned(user.id, id));
      if (!check) throw new Invalid('Check not found.', 404);
      const before = Number(new URL(request.url).searchParams.get('before'));
      const history = await db()
        .select()
        .from(pings)
        .where(
          and(
            eq(pings.checkId, id),
            before > 0 && Number.isSafeInteger(before) && before < 2147483648 ? lt(pings.id, before) : undefined,
          ),
        )
        .orderBy(desc(pings.id))
        .limit(50);
      return Response.json({ check: { ...check, status: computeStatus(check, new Date()) }, history });
    }
    if (method === 'DELETE' && id) {
      const [row] = await db().delete(checks).where(owned(user.id, id)).returning({ id: checks.id });
      if (!row) throw new Invalid('Check not found.', 404);
      return new Response(null, { status: 204 });
    }
    return Response.json(await saveCheck(db(), user.id, object(await body(request)), id), {
      status: id ? 200 : 201,
    });
  } catch (error) {
    return failure(error);
  }
}
