import { useEffect, useId, useRef, useState } from 'react';
import { router } from '@forge/bridge';

export const RISK_LEVELS = [
  ['red', 'Critical'],
  ['yellow', 'Needs review'],
  ['green', 'On track'],
];

export function RiskBadge({ risk }) {
  const label = RISK_LEVELS.find(([value]) => value === risk)?.[1] || 'Unknown';
  return <span className={`risk-badge risk-${risk}`}><span aria-hidden="true" />{label}</span>;
}

export function IssueLink({ issueKey }) {
  const [error, setError] = useState('');
  async function openIssue(event) {
    event.preventDefault();
    setError('');
    try {
      await router.open(`/browse/${encodeURIComponent(issueKey)}`);
    } catch {
      setError(`Could not open ${issueKey} in Jira.`);
    }
  }
  return <>
    <a className="issue-link" href={`/browse/${encodeURIComponent(issueKey)}`} onClick={openIssue}>{issueKey}</a>
    {error && <small className="block text-red-800" role="alert">{error}</small>}
  </>;
}

export function RiskSummary({ counts, risk, setRisk }) {
  return <div className="grid grid-cols-3 gap-2 sm:gap-3" aria-label="Risk totals">
    {RISK_LEVELS.map(([value, label]) => (
      <button className="stat" key={value} type="button" aria-pressed={value === risk}
        onClick={() => setRisk(value === risk ? 'all' : value)}>
        <span className={`stat-label risk-${value}`}><i aria-hidden="true" />{label}</span>
        <strong className="tabular-nums">{counts[value]}</strong>
      </button>
    ))}
  </div>;
}

export function Worklist({ title, filter, columns, renderCells, actions, actionEditor, empty }) {
  const id = useId();
  return <section className="panel" aria-labelledby={id}>
    <div className="worklist-heading">
      <h2 id={id}>{title}</h2>
      <div className="flex flex-wrap gap-2">
        <input aria-label={`Search ${title.toLowerCase()}`} type="search" placeholder="Search key, title, or assignee"
          value={filter.query} onChange={(event) => filter.setQuery(event.target.value)} />
        <select aria-label="Filter by risk" value={filter.risk} onChange={(event) => filter.setRisk(event.target.value)}>
          <option value="all">All risk levels</option>
          {RISK_LEVELS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </div>
    </div>
    {actionEditor}
    {filter.rows.length ? <div className="overflow-x-auto">
      <table>
        <thead><tr>
          <th scope="col">Work item</th><th scope="col">Risk</th>
          {columns.map((label) => <th scope="col" key={label}>{label}</th>)}
          <th scope="col">Actions</th>
        </tr></thead>
        <tbody>{filter.rows.map((item) => <tr key={item.key}>
          <th scope="row">
            <IssueLink issueKey={item.key} />
            <span className="issue-summary">{item.summary}</span>
          </th>
          <td><RiskBadge risk={item.risk} /></td>
          {renderCells(item)}
          <td><div className="flex flex-wrap gap-2">{actions(item)}</div></td>
        </tr>)}</tbody>
      </table>
    </div> : <p className="empty">{filter.query.trim() || filter.risk !== 'all' ? 'No work items match these filters.' : empty}</p>}
  </section>;
}

export function TicketAction({ action, onSubmit, onCancel, onSuccess }) {
  const [note, setNote] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const id = useId();
  const form = useRef(null);

  useEffect(() => { form.current?.focus(); }, []);

  async function submit(event) {
    event.preventDefault();
    if (pending || (action.required && !note.trim())) return;
    setPending(true);
    setError('');
    try {
      await onSubmit(note.trim());
      onSuccess(`${action.key} · ${action.success}`);
    } catch (exception) {
      setError(exception.message || 'The Jira update failed.');
      setPending(false);
    }
  }

  return <form className="ticket-action" ref={form} tabIndex={-1} aria-labelledby={id} onSubmit={submit}>
    <h3 id={id}>{action.title} · {action.key}</h3>
    {action.description && <p>{action.description}</p>}
    {action.note !== false && <label className="field-label">
      {action.required ? 'Comment' : 'Comment (optional)'}
      <textarea rows="3" value={note} onChange={(event) => setNote(event.target.value)} required={action.required} disabled={pending} />
    </label>}
    {error && <p className="notice notice-error" role="alert">{error}</p>}
    <div className="flex gap-2">
      <button className="button primary" type="submit" disabled={pending || (action.required && !note.trim())}>
        {pending ? 'Saving…' : action.title}
      </button>
      <button className="button" type="button" onClick={onCancel} disabled={pending}>Cancel</button>
    </div>
  </form>;
}
