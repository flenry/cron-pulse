import { index, integer, pgTable, serial, text, timestamp, char } from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  email: text('email').notNull().unique(),
  name: text('name').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
});


export const sessions = pgTable('sessions', {
  id: serial('id').primaryKey(),
  tokenHash: char('token_hash', { length: 64 }).notNull().unique(),
  userId: integer('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
}, (t) => [index('sessions_user').on(t.userId), index('sessions_expiry').on(t.expiresAt)]);

export const attempts = pgTable('attempts', {
  id: serial('id').primaryKey(),
  key: char('key', { length: 64 }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
}, (t) => [index('attempts_key_time').on(t.key, t.createdAt), index('attempts_time').on(t.createdAt)]);

export const magicLinks = pgTable('magic_links', {
  tokenHash: char('token_hash', { length: 64 }).primaryKey(),
  email: text('email').notNull(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
});

export const subscriptions = pgTable('subscriptions', {
  userId: integer('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  provider: text('provider').notNull(),
  subscriptionId: text('subscription_id').primaryKey(),
  customerId: text('customer_id').notNull(),
  status: text('status').notNull(),
}, t => [index('subscriptions_user').on(t.userId, t.provider)]);

export const billingEvents = pgTable('billing_events', {
  id: text('id').primaryKey(),
});
