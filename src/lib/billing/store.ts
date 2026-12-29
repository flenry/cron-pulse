import { and, eq, inArray, sql } from 'drizzle-orm';
import { billingEvents, subscriptions } from '@/db/schema';
import type { Db } from '@/lib/auth/sessions';
import { MANAGED_STATUSES, PAID_STATUSES, type BillingProvider, type StripeBillingProvider } from './index';

export async function activePlan(db: Db, userId: number, provider: BillingProvider) {
  const [plan] = await db.select().from(subscriptions).where(and(
    eq(subscriptions.userId, userId), eq(subscriptions.provider, provider.mode),
    inArray(subscriptions.status, [...PAID_STATUSES]),
  )).limit(1);
  return plan;
}

export async function managedPlan(db: Db, userId: number, provider: BillingProvider) {
  const [plan] = await db.select().from(subscriptions).where(and(
    eq(subscriptions.userId, userId), eq(subscriptions.provider, provider.mode),
    inArray(subscriptions.status, [...MANAGED_STATUSES]),
  )).limit(1);
  return plan;
}

export async function simulate(db: Db, userId: number, status: 'active' | 'canceled') {
  const id = 'test-' + userId;
  await db.insert(subscriptions).values({ userId, subscriptionId: id, customerId: id, status, provider: 'test' })
    .onConflictDoUpdate({ target: subscriptions.subscriptionId, set: { status } });
}

export async function synchronize(db: Db, provider: Pick<StripeBillingProvider, 'subscription'>, eventId: string, id: string) {
  await db.transaction(async tx => {
    const [fresh] = await tx.insert(billingEvents).values({ id: eventId }).onConflictDoNothing().returning();
    if (!fresh) return;
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${id}))`);
    const subscription = await provider.subscription(id);
    if (!subscription) return;
    await tx.insert(subscriptions).values(subscription).onConflictDoUpdate({
      target: subscriptions.subscriptionId, set: { status: subscription.status },
    });
  });
}
