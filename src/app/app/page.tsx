import { Button, PageHeader } from '@/factory/ui/ui';
import { db } from '@/db/client';
import { requireUser } from '@/lib/auth/current';
import { billingProvider, billingState } from '@/lib/billing';
import { managedPlan } from '@/lib/billing/store';

export const metadata = { title: 'Workspace', robots: { index: false } };

export default async function Workspace({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const user = await requireUser();
  const provider = billingProvider();
  const test = provider.mode === 'test';
  const existing = await managedPlan(db(), user.id, provider);
  const state = billingState(existing?.status);
  const query = await searchParams;
  return (
    <main className="k-container k-section">
      <PageHeader title="Workspace" action={<form method="post" action="/api/auth/logout"><Button variant="secondary">Sign out</Button></form>} />
      <p className="k-muted wrap-anywhere">{user.email}</p>
      <section className="mt-12 flex flex-wrap items-center justify-between gap-6 border-y border-[var(--line)] py-8">
        <div>
          <h2 className="k-h3">{state.paid ? 'Pro' : 'Free'} plan</h2>
          {test && <p className="k-muted mt-2">Test mode · No money is taken</p>}
          {state.managed && !state.paid && <p role="status">Payment attention needed ({existing?.status}). Manage billing to update your existing subscription.</p>}
          {query.unconfigured && <p role="alert">Checkout is disabled because Stripe billing is not configured for production.</p>}
          {query.failed && <p role="alert">Billing is unavailable. Try again later.</p>}
          {query.checkout && !state.paid && <p role="status">Waiting for payment confirmation. Refresh to check your plan.</p>}
        </div>
        <form method="post" action={state.action}>
          <Button>{state.managed ? (test ? 'Cancel test plan' : 'Manage billing') : 'Upgrade to Pro'}</Button>
        </form>
      </section>
    </main>
  );
}
