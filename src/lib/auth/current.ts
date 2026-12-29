import { cookies } from 'next/headers';
import { origin } from '@/lib/site';
import { redirect } from 'next/navigation';
import { db } from '@/db/client';
import { endSession, sessionUser, type NewSession, type SessionUser } from './sessions';

const COOKIE = 'session';

export async function currentUser(): Promise<SessionUser | null> {
  return sessionUser(db(), (await cookies()).get(COOKIE)?.value);
}

export async function requireUser(): Promise<SessionUser> {
  const user = await currentUser();
  if (!user) redirect('/login');
  return user;
}

export async function setSessionCookie(session: NewSession): Promise<void> {
  const secure = origin.startsWith('https://');
  (await cookies()).set(COOKIE, session.token, { httpOnly: true, sameSite: 'lax', secure, path: '/', expires: session.expiresAt });
}

export async function stopSession(): Promise<void> {
  const jar = await cookies();
  await endSession(db(), jar.get(COOKIE)?.value);
  jar.delete(COOKIE);
}

export { clientAddress } from '@/lib/visitor';
