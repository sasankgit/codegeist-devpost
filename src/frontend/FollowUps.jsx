import { useEffect, useRef, useState } from 'react';
import { invoke } from '@forge/bridge';
import { IssueLink, RiskBadge } from './Dashboard';

function Connections({ issues, selection }) {
  const [issueKey, setIssueKey] = useState(selection.key || '');
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const heading = useRef(null);
  const displayedKey = issueKey || issues[0]?.key || '';

  useEffect(() => {
    if (selection.key) heading.current?.focus();
  }, [selection]);

  async function load(event) {
    event.preventDefault();
    setPending(true);
    setError('');
    setResult(null);
    try {
      setResult(await invoke('getGraphContext', { issueKey: displayedKey }));
    } catch (exception) {
      setError(exception.message || 'Teamwork Graph is currently unavailable.');
    } finally {
      setPending(false);
    }
  }

  function renderGroup(label, items) {
    if (!items.length) return null;
    return <div className="mt-3">
      <h4 className="text-sm font-semibold">{label}</h4>
      <ul className="mt-1 space-y-2 text-sm">
        {items.map((item) => <li className="border-l-2 border-teal-200 pl-2" key={item.id}>
          {item.key && <><IssueLink issueKey={item.key} />{' '}</>}{item.title}
        </li>)}
      </ul>
    </div>;
  }

  return <section className="panel lookup" aria-labelledby="linked-work">
    <h2 id="linked-work" tabIndex={-1} ref={heading}>Linked work</h2>
    <p>Find blockers and related Jira work through Teamwork Graph.</p>
    {issues.length ? <form className="mt-4 flex flex-wrap items-end gap-2" onSubmit={load}>
      <label className="field-label flex-1">Jira work item
        <select value={displayedKey} disabled={pending} onChange={(event) => {
          setIssueKey(event.target.value);
          setResult(null);
          setError('');
        }}>
          {issues.map((item) => <option key={item.key} value={item.key}>{item.key} · {item.summary}</option>)}
        </select>
      </label>
      <button className="button primary" type="submit" disabled={pending}>{pending ? 'Checking…' : 'Find links'}</button>
    </form> : <p>No work items in this project selection.</p>}
    {error && <p className="notice notice-error" role="alert">{error}</p>}
    {result && <section className="lookup-results" aria-live="polite">
      <h3><IssueLink issueKey={result.key} /> {result.title}</h3>
      {!result.blockers.length && !result.related.length && <p>Teamwork Graph returned no visible links for this work item.</p>}
      {renderGroup('Blocked by', result.blockers)}
      {renderGroup('Related work', result.related)}
      {result.hasMore && <p>Showing the first page of results.</p>}
    </section>}
  </section>;
}

export default function FollowUps({ monitor, escalations, spend, projects, projectKey, setProjectKey }) {
  const [selection, setSelection] = useState({ key: '', revision: 0 });
  const issues = [...new Map([...escalations, ...spend].map((item) => [item.key, item])).values()];
  const totals = projects.map((key) => ({
    key,
    escalations: escalations.filter((item) => item.project === key).length,
    spend: spend.filter((item) => item.project === key).length,
    urgent: monitor.alerts.filter((item) => item.project === key).length,
  }));
  const { checkedAt, unavailable, alerts } = monitor;

  return <div className="page-stack">
    {projectKey === 'all' && projects.length > 1 && <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" aria-label="Project totals">
      {totals.map(({ key, escalations: open, spend: requests, urgent }) => <button className="stat" type="button" key={key}
        onClick={() => setProjectKey(key)}>
        <span className="font-mono text-xs font-semibold text-teal-800">{key}</span>
        <strong>{urgent} {urgent === 1 ? 'follow-up' : 'follow-ups'}</strong>
        <span className="text-xs text-slate-600">{open} open escalations · {requests} spend requests</span>
      </button>)}
    </div>}
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
      <section className="panel lookup" aria-labelledby="follow-up-heading">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="follow-up-heading">Needs your attention</h2>
          <span className="tag">{alerts.length} {alerts.length === 1 ? 'follow-up' : 'follow-ups'}</span>
        </div>
        <p>{checkedAt ? `Last scheduled check ${new Date(checkedAt).toLocaleString()}.` : unavailable
          ? 'Scheduled check history is unavailable. Showing live Jira results.'
          : 'Showing live Jira results while waiting for the first hourly check.'}</p>
        {!alerts.length && <p className="empty">No follow-ups for this project selection.</p>}
        <ul className="mt-3 space-y-2">
          {alerts.map((item) => <li className="result-item" key={`${item.kind}-${item.key}`}>
            <div className="result-heading">
              <div><IssueLink issueKey={item.key} /> <strong>{item.summary}</strong></div>
              <RiskBadge risk={item.risk} />
            </div>
            <p>{item.kind} · {item.assignee}{item.dueDate && ` · Due ${item.dueDate}`}</p>
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              {item.reasons.map((reason) => <span className="tag" key={reason}>{reason}</span>)}
              {item.seenOnScan && <span className="tag">Seen by monitor</span>}
              <button type="button" className="button compact ml-auto" onClick={() => {
                setSelection(({ revision }) => ({ key: item.key, revision: revision + 1 }));
              }}>Inspect links</button>
            </div>
          </li>)}
        </ul>
      </section>
      <Connections key={`${projectKey}-${selection.revision}`} issues={issues}
        selection={issues.some((item) => item.key === selection.key) ? selection : { key: '' }} />
    </div>
  </div>;
}
