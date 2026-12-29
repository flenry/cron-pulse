'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState, type FormEvent } from 'react';
import type { Check, Ping } from '@/db/schema';
import { computeStatus, planLimits } from '@/lib/status';
import { Copy, Status } from '../controls';

function span(seconds: number) {
  const s = Math.abs(Math.round(seconds));
  if (s < 60) return s + 's';
  if (s < 3600) return Math.floor(s / 60) + 'm ' + (s % 60 ? (s % 60) + 's' : '');
  return Math.floor(s / 3600) + 'h ' + (Math.floor((s % 3600) / 60) || 0) + 'm';
}

async function change(id: number | undefined, data?: object) {
  const response = await fetch('/api/checks' + (id ? '/' + id : ''), {
    method: !data ? 'DELETE' : id ? 'PATCH' : 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  if (!response.ok) throw new Error((await response.json()).error || 'Could not save. Try again.');
}

function Editor({ check, paid, close }: { check?: Check; paid: boolean; close: () => void }) {
  const router = useRouter();
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setPending(true);
    try {
      await change(check?.id, {
        name: form.get('name'),
        intervalSeconds: Number(form.get('interval')),
        graceSeconds: Number(form.get('grace')),
        webhookUrl: form.get('webhook'),
      });
      router.refresh();
      close();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save.');
      setPending(false);
    }
  }
  return (
    <form onSubmit={submit} className="editor">
      <label>
        Check name
        <input className="k-field" name="name" required maxLength={80} defaultValue={check?.name} />
      </label>
      <label>
        Interval (seconds)
        <input
          className="k-field"
          type="number"
          required
          name="interval"
          min={planLimits(paid).minimum}
          max={31536000}
          defaultValue={check?.intervalSeconds ?? 300}
        />
      </label>
      <label>
        Grace (seconds)
        <input
          className="k-field"
          type="number"
          required
          name="grace"
          min={0}
          max={31536000}
          defaultValue={check?.graceSeconds ?? 60}
        />
      </label>
      <label className="wide">
        {paid ? 'Webhook URLs (optional, one per line)' : 'Webhook URL (optional)'}
        <textarea
          name="webhook"
          className="k-field"
          maxLength={16384}
          rows={paid ? 3 : 1}
          defaultValue={check?.webhookUrl ?? ''}
        />
      </label>
      {error && (
        <p className="wide down" role="alert">
          {error}
        </p>
      )}
      <div className="wide actions">
        <button className="control solid" disabled={pending}>
          {check ? 'Save changes' : 'Create check'}
        </button>
        <button type="button" className="control" onClick={close}>
          Cancel
        </button>
      </div>
    </form>
  );
}

function History({ check, origin }: { check: Check; origin: string }) {
  const [rows, setRows] = useState<Ping[]>();
  const [error, setError] = useState(false);
  const [before, setBefore] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/checks/' + check.id + '?before=' + before, { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error();
        const data = await response.json();
        if (!controller.signal.aborted) {
          setRows(data.history);
          setError(false);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setError(true);
      });
    return () => controller.abort();
  }, [check.id, check.lastPingAt, before]);
  return (
    <div className="inset">
      <div className="spread">
        <h3>Ping history</h3>
        <Copy label="Copy badge URL" value={origin + '/api/badge/' + check.badgeToken + '.svg'} />
      </div>
      <p className="k-muted">
        Append <code>/fail</code> to the ping URL to report a failed run.
      </p>
      {error ? (
        <p role="alert">History unavailable. Reopen to retry.</p>
      ) : !rows ? (
        <p>Loading…</p>
      ) : !rows.length ? (
        <p>No pings yet. Copy the curl command and run it in your terminal.</p>
      ) : (
        rows.map((row) => (
          <div className="event" key={row.id}>
            <time>{new Date(row.receivedAt).toLocaleString()}</time>
            <strong className={row.kind === 'success' ? 'up' : 'down'}>{row.kind}</strong>
            <span>{row.durationMs == null ? '—' : row.durationMs + ' ms'}</span>
            <span>Exit {row.exitCode ?? '—'}</span>
            <span>{row.note}</span>
          </div>
        ))
      )}
      <div className="actions">
        {before > 0 && (
          <button className="control" onClick={() => setBefore(0)}>
            Latest
          </button>
        )}
        {rows?.length === 50 && (
          <button className="control" onClick={() => setBefore(rows[49].id)}>
            Older
          </button>
        )}
      </div>
    </div>
  );
}

function Row({ check, now, origin, paid }: { check: Check; now: number; origin: string; paid: boolean }) {
  const router = useRouter();
  const [panel, setPanel] = useState('');
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const status = computeStatus(check, new Date(now));
  const due = check.nextDueAt && Math.round((+check.nextDueAt - now) / 1000);
  const close = () => setPanel('');
  async function update(data?: object) {
    setPending(true);
    setError('');
    try {
      await change(check.id, data);
      router.refresh();
      close();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not update.');
    } finally {
      setPending(false);
    }
  }
  return (
    <article className="rule">
      <div className="checkrow">
        <div>
          <h3>{check.name}</h3>
          <p className="k-muted">
            Every {span(check.intervalSeconds)} · {span(check.graceSeconds)} grace
          </p>
        </div>
        <Status status={status} />
        <div>
          <p className="k-muted">Last ping</p>
          {check.lastPingAt ? span(Math.max(0, now - Number(check.lastPingAt)) / 1000) + ' ago' : 'Never'}
        </div>
        <div>
          <p className="k-muted">Next due</p>
          {due == null ? '—' : due < 0 ? span(due) + ' overdue' : 'In ' + span(due)}
        </div>
        <div className="actions">
          <Copy value={'curl -fsS -m 10 ' + origin + '/api/ping/' + check.token} label="Copy curl" />
          {['History', 'Edit'].map((name) => (
            <button
              key={name}
              className="control"
              aria-expanded={panel === name}
              onClick={() => setPanel(panel === name ? '' : name)}
            >
              {name}
            </button>
          ))}
          <button className="control" disabled={pending} onClick={() => update({ paused: status !== 'paused' })}>
            {status === 'paused' ? 'Resume' : 'Pause'}
          </button>
          <button className="control down" onClick={() => setPanel('Delete')}>
            Delete
          </button>
        </div>
      </div>
      {panel === 'History' && <History check={check} origin={origin} />}
      {panel === 'Edit' && <Editor check={check} paid={paid} close={close} />}
      {panel === 'Delete' && (
        <div className="actions inset">
          <p>Delete this check and its ping history?</p>
          <button className="control down" disabled={pending} onClick={() => update()}>
            Confirm delete
          </button>
          <button className="control" onClick={close}>
            Cancel
          </button>
        </div>
      )}
      {error && (
        <p role="alert" className="down">
          {error}
        </p>
      )}
    </article>
  );
}

export function Dashboard({
  checks,
  origin,
  paid,
  initial,
}: {
  checks: Check[];
  origin: string;
  paid: boolean;
  initial: number;
}) {
  const router = useRouter();
  const [now, setNow] = useState(initial);
  const [create, setCreate] = useState(false);
  useEffect(() => {
    const tick = setInterval(() => setNow(Date.now()), 1000);
    const refresh = setInterval(() => {
      if (!document.hidden) router.refresh();
    }, 15000);
    return () => {
      clearInterval(tick);
      clearInterval(refresh);
    };
  }, [router]);
  const maximum = planLimits(paid).maximum;
  return (
    <section className="dashboard">
      <div className="spread rule toolbar">
        <h2>
          Checks{' '}
          <span className="k-muted">
            {checks.length} / {maximum}
          </span>
        </h2>
        <button
          className="control solid"
          disabled={checks.length >= maximum || create}
          onClick={() => setCreate(true)}
        >
          New check
        </button>
      </div>
      {create && <Editor paid={paid} close={() => setCreate(false)} />}
      {!checks.length && !create && (
        <div className="empty rule">
          <h3>Monitor your first job</h3>
          <p className="k-muted">
            Create a check, then run its curl command after your job succeeds. The first ping starts the clock.
          </p>
        </div>
      )}
      {checks.map((check) => (
        <Row key={check.id} check={check} now={now} origin={origin} paid={paid} />
      ))}
    </section>
  );
}
