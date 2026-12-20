import { useState } from 'react';
import { invoke } from '@forge/bridge';
import { IssueLink, RiskBadge, RiskSummary, TicketAction, Worklist } from './Dashboard';
import { useFilter } from './useDashboard';

function EscalationBrief({ projectKey }) {
  const [account, setAccount] = useState('');
  const [brief, setBrief] = useState(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');

  async function loadBrief(event) {
    event.preventDefault();
    setPending(true);
    setError('');
    setBrief(null);
    try {
      setBrief(await invoke('getEscalationBrief', { accountName: account.trim(), projectKey }));
    } catch (exception) {
      setError(exception.message || 'Could not load the escalation brief.');
    } finally {
      setPending(false);
    }
  }

  return <section className="panel lookup">
    <form className="lookup-form" onSubmit={loadBrief}>
      <div>
        <h2>Account brief</h2>
        <p>See recent Jira updates and customer commitments.</p>
      </div>
      <div className="flex flex-wrap items-end gap-2">
        <label className="field-label flex-1">Account name
          <input value={account} onChange={(event) => setAccount(event.target.value)} placeholder="All accounts" />
        </label>
        <button className="button primary" type="submit" disabled={pending}>{pending ? 'Loading…' : 'Get brief'}</button>
      </div>
    </form>
    {error && <p className="notice notice-error" role="alert">{error}</p>}
    {brief && <div className="lookup-results" aria-live="polite">
      <h3>{brief.account === 'all' ? 'All accounts' : brief.account} · {brief.totalOpen} open</h3>
      {brief.shown < brief.totalOpen && <p>Showing the first {brief.shown} ordered by Jira priority.</p>}
      {brief.items.length === 0 && <p>No open escalations matched this account.</p>}
      {brief.items.map((item) => <article className="result-item" key={item.key}>
        <div className="result-heading">
          <div><IssueLink issueKey={item.key} /> <strong>{item.summary}</strong></div>
          <RiskBadge risk={item.risk} />
        </div>
        <p>{item.status} · {item.assignee}{item.dueDate && ` · Due ${item.dueDate}`}</p>
        {item.latestPromise && <div className="comment-block">
          <span>Detected commitment{item.latestPromise.author && ` · ${item.latestPromise.author}`}</span>
          <blockquote>{item.latestPromise.text}</blockquote>
        </div>}
        {item.latestComment && item.latestComment.text !== item.latestPromise?.text && <div className="comment-block">
          <span>Latest comment{item.latestComment.author && ` · ${item.latestComment.author}`}</span>
          <blockquote>{item.latestComment.text}</blockquote>
        </div>}
        {!item.latestComment && <p>No recent comments.</p>}
      </article>)}
    </div>}
  </section>;
}

const ACTIONS = {
  comment: { title: 'Add comment', success: 'Comment added', required: true },
  escalate: { title: 'Escalate', success: 'Escalated in Jira', description: 'Sets Jira priority to Highest and adds the escalated label.' },
};

export default function EscalationsPage({ section, updateTicket, projectKey }) {
  const filter = useFilter(section.items);
  const [action, setAction] = useState(null);
  const [success, setSuccess] = useState('');

  function chooseAction(key, type) {
    setSuccess('');
    setAction({ ...ACTIONS[type], key, type });
  }

  return <div className="page-stack">
    <RiskSummary counts={section.counts} risk={filter.risk} setRisk={filter.setRisk} />
    <EscalationBrief projectKey={projectKey} />
    {success && <p className="notice notice-success" role="status">{success}</p>}
    <Worklist title="Open escalations" filter={filter} columns={['Status', 'Assignee', 'Due date']}
      empty="No open Jira work items have the escalation label."
      renderCells={(item) => <><td>{item.status}</td><td>{item.assignee}</td><td>{item.dueDate || '—'}</td></>}
      actions={(item) => <>
        <button className="button compact" type="button" disabled={Boolean(action)} aria-label={`Comment on ${item.key}`}
          onClick={() => chooseAction(item.key, 'comment')}>Comment</button>
        <button className="button compact" type="button" disabled={Boolean(action)} aria-label={`Escalate ${item.key}`}
          onClick={() => chooseAction(item.key, 'escalate')}>Escalate</button>
      </>}
      actionEditor={action && <TicketAction action={action} onCancel={() => setAction(null)}
        onSubmit={(note) => updateTicket(action.key, action.type, note)}
        onSuccess={(message) => { setAction(null); setSuccess(message); }} />}
    />
  </div>;
}
