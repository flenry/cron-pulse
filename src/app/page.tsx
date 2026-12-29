import Script from 'next/script';
import { ButtonLink } from '@/factory/ui/ui';
import { origin } from '@/lib/site';
import { Brand } from './brand';
import { Simulator } from './simulator';

export default function Home() {
  const domain = process.env.NEXT_PUBLIC_ANALYTICS_DOMAIN;
  const src = process.env.NEXT_PUBLIC_ANALYTICS_SRC;
  return (
    <>
      {domain && src?.startsWith('https://') && <Script src={src} data-domain={domain} />}
      <header className="rule">
        <nav className="k-container spread mast">
          <Brand />
          <div className="actions">
            <a href="#pricing" className="k-navlink">
              Pricing
            </a>
            <ButtonLink variant="secondary" href="/login">
              Sign in
            </ButtonLink>
          </div>
        </nav>
      </header>
      <main className="k-container">
        <div className="hero">
          <div>
            <p className="micro">Cron & heartbeat monitoring</p>
            <h1>
              Know when a job <span>goes quiet.</span>
            </h1>
            <p className="k-lead">
              Add one curl command to your backup, sync or scheduled task. Get an email or webhook when it fails or
              misses a run.
            </p>
            <div className="actions">
              <ButtonLink href="/app">Start free</ButtonLink>
              <span className="k-muted">5 checks · No card required</span>
            </div>
          </div>
          <Simulator origin={origin} />
        </div>
        <section className="proof">
          <h2 className="k-h2">
            From the first ping
            <br />
            to recovery.
          </h2>
          <div>
            <p>
              <strong>After a successful run</strong>Send a GET or POST to your private ping URL. Include duration
              and exit code to keep a run history.
            </p>
            <p>
              <strong>When a job runs late</strong>Set a grace period for slow runs. Append <code>/fail</code> to
              report a failure immediately.
            </p>
            <p>
              <strong>When it comes back</strong>Get one outage alert and one recovery notice in email, Slack or
              Discord.
            </p>
          </div>
        </section>
        <section id="pricing">
          <h2 className="k-h2">Pricing</h2>
          <div className="price">
            <h3>Free</h3>
            <strong>$0</strong>
            <p>5 checks · Every 5 minutes or longer · One webhook per check</p>
            <ButtonLink href="/app" variant="secondary">
              Create account
            </ButtonLink>
          </div>
          <div className="price">
            <h3>Pro</h3>
            <strong>$19/month</strong>
            <p>100 checks · Every minute or longer · Webhook &amp; email alerts · 90-day history</p>
            <ButtonLink href="/app">Sign in to upgrade</ButtonLink>
          </div>
        </section>
      </main>
    </>
  );
}
