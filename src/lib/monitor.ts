import { and, count, eq, inArray, lt } from 'drizzle-orm';
import { checks, pings, users, type Check, type Ping } from '@/db/schema';
import type { Db } from './auth/sessions';
import { issueToken } from './auth/token';
import { activePlan } from './billing/store';
import { billingProvider } from './billing';
import { computeStatus, planLimits } from './status';
import { notify, webhookTarget } from './alerts';

export class Invalid extends Error {
  constructor(
    message: string,
    readonly status = 400,
  ) {
    super(message);
  }
}

export function owned(userId: number, id: number) {
  return and(eq(checks.userId, userId), eq(checks.id, id));
}

function seconds(value: unknown, minimum: number) {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < minimum || value > 31536000)
    throw new Invalid('Enter whole seconds from ' + minimum + ' to 31536000.');
  return value;
}

export async function saveCheck(db: Db, userId: number, data: Record<string, unknown>, id?: number) {
  const raw = data.webhookUrl;
  if (raw != null && (typeof raw !== 'string' || raw.length > 16384)) throw new Invalid('Invalid webhook list.');
  const urls = [...new Set(typeof raw === 'string' ? raw.split(/\s+/).filter(Boolean) : [])];
  try {
    for (const url of urls) await webhookTarget(url);
  } catch {
    throw new Invalid('Use a public HTTP or HTTPS webhook with an IPv4 address.');
  }
  return db.transaction(async (tx) => {
    await tx.select({ id: users.id }).from(users).where(eq(users.id, userId)).for('update');
    const [old] = id === undefined ? [] : await tx.select().from(checks).where(owned(userId, id)).for('update');
    if (id !== undefined && !old) throw new Invalid('Check not found.', 404);
    const paid = Boolean(await activePlan(tx, userId, billingProvider()));
    const { maximum, minimum } = planLimits(paid);
    if (!old) {
      const [total] = await tx.select({ n: count() }).from(checks).where(eq(checks.userId, userId));
      if (total.n >= maximum) throw new Invalid('Plan limit reached. Maximum ' + maximum + ' checks.', 403);
    }
    const now = new Date();
    if (old && typeof data.paused === 'boolean') {
      if (!data.paused && old.intervalSeconds < minimum)
        throw new Invalid('Increase the interval to ' + minimum + ' seconds first.');
      if ((old.status === 'paused') === data.paused) return old;
      const [row] = await tx
        .update(checks)
        .set({
          status: data.paused ? 'paused' : old.lastPingAt ? 'up' : 'new',
          lastAlertedStatus: null,
          updatedAt: now,
          nextDueAt: !data.paused && old.lastPingAt ? new Date(+now + old.intervalSeconds * 1000) : null,
        })
        .where(eq(checks.id, old.id))
        .returning();
      return row;
    }
    const name = data.name ?? old?.name;
    if (typeof name !== 'string' || !name.trim() || name.length > 80 || /\p{Cc}/u.test(name))
      throw new Invalid('Enter a name of 1–80 characters.');
    const intervalSeconds = seconds(data.intervalSeconds ?? old?.intervalSeconds, minimum);
    const graceSeconds = seconds(data.graceSeconds ?? old?.graceSeconds ?? 0, 0);
    const webhookUrl = raw === undefined ? old?.webhookUrl : urls.join('\n') || null;
    if (!paid && webhookUrl?.includes('\n')) throw new Invalid('Free checks support one webhook.', 403);
    const values = { name: name.trim(), intervalSeconds, graceSeconds, webhookUrl, updatedAt: now };
    if (!old) {
      const [row] = await tx
        .insert(checks)
        .values({ ...values, userId, token: issueToken().token })
        .returning();
      return row;
    }
    const nextDueAt =
      old.lastPingAt && old.status !== 'paused' && intervalSeconds !== old.intervalSeconds
        ? new Date(+old.lastPingAt + intervalSeconds * 1000)
        : old.nextDueAt;
    const [row] = await tx
      .update(checks)
      .set({ ...values, nextDueAt })
      .where(eq(checks.id, old.id))
      .returning();
    return row;
  });
}

async function transition(
  tx: Db,
  check: Check,
  status: Check['status'],
  now: Date,
  patch: Partial<Pick<Check, 'lastPingAt' | 'lastDurationMs' | 'nextDueAt'>> = {},
) {
  const failure = status === 'down' && check.lastAlertedStatus !== 'down';
  const recovery = status === 'up' && check.lastAlertedStatus === 'down';
  const alert = failure || recovery;
  const [row] = await tx
    .update(checks)
    .set({
      ...patch,
      status,
      updatedAt: now,
      lastAlertedStatus: failure ? 'down' : recovery ? 'up' : check.lastAlertedStatus,
    })
    .where(eq(checks.id, check.id))
    .returning();
  if (!alert) return { row };
  const [owner] = await tx.select({ email: users.email }).from(users).where(eq(users.id, check.userId));
  return { row, email: owner.email };
}

export async function ping(
  db: Db,
  token: string,
  kind: Ping['kind'],
  details: Partial<Pick<Ping, 'durationMs' | 'exitCode' | 'note'>>,
  send = notify,
) {
  const result = await db.transaction(async (tx) => {
    const [check] = await tx.select().from(checks).where(eq(checks.token, token)).for('update');
    if (!check) return null;
    const now = new Date();
    const note =
      Array.from(details.note?.replaceAll('\0', '') ?? '')
        .slice(0, 500)
        .join('') || null;
    await tx.insert(pings).values({ ...details, note, checkId: check.id, kind, receivedAt: now });
    const paused = check.status === 'paused';
    return transition(tx, check, paused ? 'paused' : kind === 'fail' ? 'down' : 'up', now, {
      lastPingAt: now,
      lastDurationMs: details.durationMs ?? null,
      nextDueAt: paused ? null : new Date(+now + check.intervalSeconds * 1000),
    });
  });
  if (!result) return null;
  if (result.email) await send(result.row, result.email);
  return { ok: true, status: result.row.status, receivedAt: result.row.lastPingAt };
}

export async function evaluate(db: Db, userId?: number, send = notify) {
  const due = await db
    .select({ id: checks.id })
    .from(checks)
    .where(
      and(
        userId === undefined ? undefined : eq(checks.userId, userId),
        inArray(checks.status, ['up', 'late']),
        lt(checks.nextDueAt, new Date()),
      ),
    );
  let alerts = 0;
  for (const { id } of due) {
    const result = await db.transaction(async (tx) => {
      const [check] = await tx.select().from(checks).where(eq(checks.id, id)).for('update');
      if (!check) return;
      const now = new Date();
      const status = computeStatus(check, now);
      if (status !== check.status) return transition(tx, check, status, now);
    });
    if (result?.email) {
      alerts++;
      await send(result.row, result.email);
    }
  }
  return alerts;
}

export async function listChecks(db: Db, userId: number) {
  await evaluate(db, userId);
  return db.select().from(checks).where(eq(checks.userId, userId)).orderBy(checks.id);
}
