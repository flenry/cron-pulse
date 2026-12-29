import Script from 'next/script';
import { ButtonLink } from '@/factory/ui/ui';
import { billingProvider } from '@/lib/billing';

export default function Home() {
  const domain = process.env.NEXT_PUBLIC_ANALYTICS_DOMAIN;
  const src = process.env.NEXT_PUBLIC_ANALYTICS_SRC;
  const test = billingProvider().mode === 'test';
  return (
    <>
      {domain && src?.startsWith('https://') && <Script src={src} data-domain={domain} />}
      <header className="k-nav">
        <div className="k-container flex items-center justify-between gap-4 py-3">
          <span className="k-strong wrap-anywhere">cron-pulse</span>
          <ButtonLink className="shrink-0" variant="secondary" href="/login">Sign in</ButtonLink>
        </div>
      </header>
      <main className="k-container k-section">
        <p className="k-eyebrow">Plans</p>
        <h1 className="k-display mt-4">Choose your workspace</h1>
        <p className="k-lead mt-5">Use your email to sign in. You can change plans from your account.</p>
        {test && <p className="k-badge mt-6">Test mode · No money is taken</p>}
        <div className="mt-12 divide-y divide-[var(--line)] border-y border-[var(--line)]">
          {[
            ['Free', 'No payment required', 'Personal workspace with email sign-in.', 'Start free'],
            ['Pro', test ? 'Simulated subscription' : 'See price at checkout', 'Pro access with self-service billing.', 'Sign in to upgrade'],
          ].map(([name, price, note, action]) => (
            <section key={name} className="grid items-center gap-5 py-8 md:grid-cols-[1fr_2fr_1fr]">
              <h2 className="k-h2">{name}</h2>
              <div><p className="k-strong">{price}</p><p className="k-muted mt-1">{note}</p></div>
              <ButtonLink className="md:justify-self-end" variant={name === 'Free' ? 'secondary' : 'primary'} href="/app">{action}</ButtonLink>
            </section>
          ))}
        </div>
      </main>
    </>
  );
}
