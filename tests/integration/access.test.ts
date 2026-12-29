import { eq } from 'drizzle-orm';
import { checks, pings, users } from '@/db/schema';
import { evaluate, saveCheck, ping } from '@/lib/monitor';

import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { drizzle } from 'drizzle-orm/postgres-js';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import postgres from 'postgres';
import { consumeLink, requestLink } from '@/lib/auth/links';
import { endSession, sessionUser } from '@/lib/auth/sessions';
import { billingProvider } from '@/lib/billing';
import { activePlan, managedPlan, simulate, synchronize } from '@/lib/billing/store';

const url = process.env.DATABASE_URL;
const client = url ? postgres(url, { max: 4 }) : undefined;
const database = client ? drizzle(client) : undefined;

beforeAll(async () => {
  if (database) await migrate(database, { migrationsFolder: 'drizzle' });
});
afterAll(async () => {
  await client?.end();
});

describe.skipIf(!database)('subscription access against Postgres', () => {
  it('redeems once, rejects expired links, and revokes sessions', async () => {
    const db = database!;
    const email = randomUUID() + '@example.invalid';
    const now = new Date();
    const token = await requestLink(db, email, email, now);
    const results = await Promise.all([consumeLink(db, token!), consumeLink(db, token!)]);
    expect(results.filter(Boolean)).toHaveLength(1);
    const session = results.find(Boolean)!;
    expect((await sessionUser(db, session.token))?.email).toBe(email);
    await endSession(db, session.token);
    expect(await sessionUser(db, session.token)).toBeNull();
    const expired = await requestLink(db, email, email, now);
    expect(await consumeLink(db, expired!, new Date(now.getTime() + 900000))).toBeNull();
  });

  it('separates simulation, retries failed sync, and ignores concurrent and late duplicates', async () => {
    const db = database!;
    const id = randomUUID();
    const token = await requestLink(db, id + '@example.invalid', id);
    const session = await consumeLink(db, token!);
    const userId = (await sessionUser(db, session!.token))!.id;
    const stripe = billingProvider({ STRIPE_SECRET_KEY: 'example-stripe' });
    await simulate(db, userId, 'active');
    expect(await activePlan(db, userId, billingProvider({}))).toBeDefined();
    expect(await activePlan(db, userId, stripe)).toBeUndefined();
    const state = { userId, subscriptionId: id, customerId: id, status: 'active', provider: 'stripe' as const };
    const subscription = vi.fn(async () => state).mockRejectedValueOnce(new Error('offline'));
    const deliver = () => synchronize(db, { subscription }, id, id);
    await expect(deliver()).rejects.toThrow('offline');
    await Promise.all([deliver(), deliver()]);
    expect(subscription).toHaveBeenCalledTimes(2);
    expect(await activePlan(db, userId, stripe)).toBeDefined();
    for (const late of ['past_due', 'unpaid', 'incomplete', 'paused']) {
      await synchronize(db, { subscription: async () => ({ ...state, status: late }) }, randomUUID(), id);
      expect(await activePlan(db, userId, stripe)).toBeUndefined();
      expect((await managedPlan(db, userId, stripe))?.customerId).toBe(id);
    }
    await synchronize(db, { subscription: async () => ({ ...state, status: 'canceled' }) }, randomUUID(), id);
    await deliver();
    expect(await activePlan(db, userId, stripe)).toBeUndefined();
    expect(await managedPlan(db, userId, stripe)).toBeUndefined();
  });
});

describe.skipIf(!database)('heartbeat monitoring', () => {
  const settings = { name: 'Backup', intervalSeconds: 300, graceSeconds: 10 };
  async function owner() {
    const [user] = await database!
      .insert(users)
      .values({ name: 'Tester', email: randomUUID() + '@example.invalid', createdAt: new Date() })
      .returning();
    return user.id;
  }

  it('serializes plan limits and scopes edits', async () => {
    const db = database!;
    const id = await owner();
    await expect(saveCheck(db, id, { ...settings, intervalSeconds: 60 })).rejects.toThrow(/300/);
    await expect(saveCheck(db, id, { ...settings, webhookUrl: 'http://127.0.0.1' })).rejects.toThrow();
    const check = await saveCheck(db, id, settings);
    await expect(saveCheck(db, await owner(), settings, check.id)).rejects.toThrow(/found/);
    const attempts = await Promise.allSettled(Array.from({ length: 5 }, () => saveCheck(db, id, settings)));
    expect(attempts.filter((a) => a.status === 'fulfilled')).toHaveLength(4);
    await simulate(db, id, 'active');
    await expect(saveCheck(db, id, { ...settings, intervalSeconds: 59 })).rejects.toThrow(/60/);
    await saveCheck(db, id, { ...settings, intervalSeconds: 60 });
    await db
      .insert(checks)
      .values(Array.from({ length: 94 }, () => ({ ...settings, userId: id, token: randomUUID() })));
    await expect(saveCheck(db, id, settings)).rejects.toThrow(/100/);
  });

  it('deduplicates concurrent outages, explicit failures and recoveries', async () => {
    const db = database!;
    const id = await owner();
    const check = await saveCheck(db, id, settings);
    const send = vi.fn<(entry: typeof check, email: string) => Promise<void>>().mockResolvedValue(undefined);
    const beat = (kind: 'success' | 'fail') =>
      ping(db, check.token, kind, { durationMs: 123, exitCode: 0, note: '💚'.repeat(700) }, send);
    await beat('success');
    expect(send).not.toHaveBeenCalled();
    await db
      .update(checks)
      .set({ nextDueAt: new Date(Date.now() - 11000) })
      .where(eq(checks.id, check.id));
    await Promise.all([evaluate(db, id, send), evaluate(db, id, send)]);
    await beat('fail');
    expect(send).toHaveBeenCalledTimes(1);
    await Promise.all([beat('success'), beat('success')]);
    await beat('fail');
    expect(send.mock.calls.map((call) => call[0].status)).toEqual(['down', 'up', 'down']);
    const rows = await db.select().from(pings).where(eq(pings.checkId, check.id));
    expect(rows).toHaveLength(5);
    expect(Array.from(rows[0].note!)).toHaveLength(500);
    expect(rows[0]).toMatchObject({ durationMs: 123, exitCode: 0 });
    await db.delete(checks).where(eq(checks.id, check.id));
    expect(await db.select().from(pings).where(eq(pings.checkId, check.id))).toHaveLength(0);
  });
});
