import { db } from '@/db/client';
import { clientAddress } from '@/lib/visitor';
import { requestLink } from '@/lib/auth/links';
import { MemoryEmailProvider, ResendEmailProvider } from '@/lib/email';
import { back, form, local, origin } from '@/lib/site';

export const POST = form(async request => {
  const email = String((await request.formData()).get('email') ?? '').trim().toLowerCase();
  if (email.length > 254 || !/^[^\s@,;<>]+@[^\s@,;<>.]+(\.[^\s@,;<>.]+)+$/.test(email)) return back('/login?invalid=1');
  const token = await requestLink(db(), email, await clientAddress());
  if (!token) return back('/login?limited=1');
  const link = origin + '/login#' + token;
  const preview = local && process.env.NODE_ENV !== 'production' && !process.env.RESEND_API_KEY;
  const emailProvider = preview ? new MemoryEmailProvider() : new ResendEmailProvider();
  try {
    await emailProvider.send({ to: email, subject: 'Sign in to cron-pulse', text: 'This link expires in 15 minutes.\n' + link });
  } catch {
    return back('/login?failed=1');
  }
  return back(preview ? link : '/login?sent=1');
});
