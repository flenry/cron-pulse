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

describe.skipIf(!database)('subscription access against Postgres', () => {
  beforeAll(async () => { await migrate(database!, { migrationsFolder: 'drizzle' }); });
  afterAll(async () => { await client?.end(); });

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
