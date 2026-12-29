import { listChecks } from '@/lib/monitor';
import { origin } from '@/lib/site';
import { Brand } from '../brand';
import { Dashboard } from './dashboard';
import { Button } from '@/factory/ui/ui';
import { db } from '@/db/client';
import { requireUser } from '@/lib/auth/current';
import { billingProvider, billingState } from '@/lib/billing';
import { activePlan, managedPlan } from '@/lib/billing/store';

export const metadata = { title: 'Workspace', robots: { index: false } };

export default async function Workspace({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const user = await requireUser();
  const provider = billingProvider();
  const test = provider.mode === 'test';
  const existing = (await activePlan(db(), user.id, provider)) ?? (await managedPlan(db(), user.id, provider));
  const state = billingState(existing?.status);
  const query = await searchParams;
  const checks = await listChecks(db(), user.id);
  return (
    <main className="k-container workspace">
      <div className="spread mast rule">
        <Brand />
        <form method="post" action="/api/auth/logout">
          <Button variant="secondary">Sign out</Button>
        </form>
      </div>
      <h1>Workspace</h1>
      <p className="k-muted wrap-anywhere">{user.email}</p>
      <Dashboard checks={checks} paid={state.paid} origin={origin} initial={new Date().getTime()} />
      <section className="spread billing">
        <div>
          <h2 className="k-h3">{state.paid ? 'Pro' : 'Free'} plan</h2>
          {test && <p className="k-muted mt-2">Test mode · No money is taken</p>}
          {state.managed && !state.paid && (
            <p role="status">
              Payment attention needed ({existing?.status}). Manage billing to update your existing subscription.
            </p>
          )}
          {query.unconfigured && (
            <p role="alert">Checkout is disabled because Stripe billing is not configured for production.</p>
          )}
          {query.failed && <p role="alert">Billing is unavailable. Try again later.</p>}
          {query.checkout && !state.paid && (
            <p role="status">Waiting for payment confirmation. Refresh to check your plan.</p>
          )}
        </div>
        <form method="post" action={state.action}>
          <Button>{state.managed ? (test ? 'Cancel test plan' : 'Manage billing') : 'Upgrade to Pro'}</Button>
        </form>
      </section>
    </main>
  );
}
