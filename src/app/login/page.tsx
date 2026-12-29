import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Button, Field } from '@/factory/ui/ui';
import { currentUser } from '@/lib/auth/current';
import { local } from '@/lib/site';
import { Confirm } from './confirm';

export const metadata = { title: 'Sign in', robots: { index: false } };

export default async function Login({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  if (await currentUser()) redirect('/app');
  const query = await searchParams;
  const preview = local && process.env.NODE_ENV !== 'production' && !process.env.RESEND_API_KEY;
  return (
    <main className="k-container k-section">
      <div className="k-narrow grid gap-6">
        <Link className="k-link" href="/">cron-pulse</Link>
        <h1 className="k-h2">Sign in</h1>
        {preview && <p className="k-muted">Local preview opens the link here without sending email.</p>}
        <Confirm>
          {query.sent && <p role="status">Check your inbox. Your link expires in 15 minutes.</p>}
          {query.expired && <p role="alert">That link is invalid or has expired. Request a new one.</p>}
          {query.failed && <p role="alert">We could not send the email. Try again later.</p>}
          {query.limited && <p role="alert">Too many requests. Try again in 15 minutes.</p>}
          <form action="/api/auth/request" method="post" className="grid gap-5">
            <Field id="email" name="email" label="Email address" type="email" required autoComplete="email"
              error={query.invalid ? 'Enter a valid email address.' : undefined} />
            <Button>{preview ? 'Preview sign-in link' : 'Email me a sign-in link'}</Button>
          </form>
        </Confirm>
      </div>
    </main>
  );
}
