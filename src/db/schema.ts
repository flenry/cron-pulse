import { index, uuid, integer, pgTable, serial, text, timestamp, char } from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  email: text('email').notNull().unique(),
  name: text('name').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
});

export const sessions = pgTable(
  'sessions',
  {
    id: serial('id').primaryKey(),
    tokenHash: char('token_hash', { length: 64 }).notNull().unique(),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  },
  (t) => [index('sessions_user').on(t.userId), index('sessions_expiry').on(t.expiresAt)],
);

export const attempts = pgTable(
  'attempts',
  {
    id: serial('id').primaryKey(),
    key: char('key', { length: 64 }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
  },
  (t) => [index('attempts_key_time').on(t.key, t.createdAt), index('attempts_time').on(t.createdAt)],
);

export const magicLinks = pgTable('magic_links', {
  tokenHash: char('token_hash', { length: 64 }).primaryKey(),
  email: text('email').notNull(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
});

export const subscriptions = pgTable(
  'subscriptions',
  {
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    provider: text('provider').notNull(),
    subscriptionId: text('subscription_id').primaryKey(),
    customerId: text('customer_id').notNull(),
    status: text('status').notNull(),
  },
  (t) => [index('subscriptions_user').on(t.userId, t.provider)],
);

export const billingEvents = pgTable('billing_events', {
  id: text('id').primaryKey(),
});

const instant = (name: string) => timestamp(name, { withTimezone: true });

export const checks = pgTable(
  'checks',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    token: text('token').notNull().unique(),
    badgeToken: uuid('badge_token').notNull().unique().defaultRandom(),
    intervalSeconds: integer('interval_seconds').notNull(),
    graceSeconds: integer('grace_seconds').notNull(),
    status: text('status', { enum: ['new', 'up', 'late', 'down', 'paused'] })
      .notNull()
      .default('new'),
    lastPingAt: instant('last_ping_at'),
    nextDueAt: instant('next_due_at'),
    lastDurationMs: integer('last_duration_ms'),
    webhookUrl: text('webhook_url'),
    lastAlertedStatus: text('last_alerted_status', { enum: ['up', 'down'] }),
    createdAt: instant('created_at').notNull().defaultNow(),
    updatedAt: instant('updated_at').notNull().defaultNow(),
  },
  (t) => [index('checks_owner').on(t.userId), index('checks_due').on(t.nextDueAt)],
);

export const pings = pgTable(
  'pings',
  {
    id: serial('id').primaryKey(),
    checkId: integer('check_id')
      .notNull()
      .references(() => checks.id, { onDelete: 'cascade' }),
    kind: text('kind', { enum: ['success', 'fail'] }).notNull(),
    durationMs: integer('duration_ms'),
    exitCode: integer('exit_code'),
    note: text('note'),
    receivedAt: instant('received_at').notNull().defaultNow(),
  },
  (t) => [index('pings_history').on(t.checkId, t.receivedAt)],
);

export type Check = typeof checks.$inferSelect;
export type Ping = typeof pings.$inferSelect;
