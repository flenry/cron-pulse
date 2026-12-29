import { and, eq, gt, lt, sql } from 'drizzle-orm';
import { attempts, magicLinks, users } from '@/db/schema';
import { createSession, hashToken, type Db } from './sessions';
import { issueToken } from './token';

export async function requestLink(db: Db, email: string, visitor: string, now = new Date()) {
  const keys = ['visitor:' + visitor, 'email:' + email].map(value => hashToken((process.env.VISITOR_SALT ?? '') + value)).sort();
  return db.transaction(async tx => {
    const cutoff = new Date(now.getTime() - 15 * 60_000);
    for (const key of keys) {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${key}))`);
      const [recent] = await tx.select({ n: sql<number>`count(*)::int` }).from(attempts)
        .where(and(eq(attempts.key, key), gt(attempts.createdAt, cutoff)));
      if (recent.n >= 5) return null;
    }
    await tx.delete(attempts).where(lt(attempts.createdAt, cutoff));
    await tx.delete(magicLinks).where(lt(magicLinks.expiresAt, now));
    await tx.insert(attempts).values(keys.map(key => ({ key, createdAt: now })));
    const { token, tokenHash, expiresAt } = issueToken(now.getTime());
    await tx.insert(magicLinks).values({ tokenHash, email, expiresAt });
    return token;
  });
}

export async function consumeLink(db: Db, token: string, now = new Date()) {
  if (!/^[\w-]{43}$/.test(token)) return null;
  return db.transaction(async tx => {
    const [link] = await tx.delete(magicLinks).where(and(
      eq(magicLinks.tokenHash, hashToken(token)), gt(magicLinks.expiresAt, now),
    )).returning();
    if (!link) return null;
    const { email } = link;
    const [user] = await tx.insert(users).values({ email, name: email, createdAt: now })
      .onConflictDoUpdate({ target: users.email, set: { email } }).returning();
    return createSession(tx, user.id, now);
  });
}
