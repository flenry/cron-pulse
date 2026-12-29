import { db } from '@/db/client';
import { setSessionCookie } from '@/lib/auth/current';
import { consumeLink } from '@/lib/auth/links';
import { back, form } from '@/lib/site';

export const POST = form(async request => {
  const session = await consumeLink(db(), String((await request.formData()).get('token') ?? ''));
  if (!session) return back('/login?expired=1');
  await setSessionCookie(session);
  return back('/app');
});
