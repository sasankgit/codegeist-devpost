import { useState } from 'react';
import { invoke } from '@forge/bridge';
import { IssueLink, RiskSummary, TicketAction, Worklist } from './Dashboard';
import { useFilter } from './useDashboard';

const dollars = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 2 });
const formatCost = (cost) => cost == null ? '—' : dollars.format(cost);

function SpendLookup({ projectKey }) {
  const [tool, setTool] = useState('');
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);

  async function checkTool(event) {
    event.preventDefault();
    if (!tool.trim()) return;
    setPending(true);
    setError('');
    setResult(null);
    try {
      setResult(await invoke('checkDuplicateSpend', { toolOrVendorName: tool.trim(), projectKey }));
    } catch (exception) {
      setError(exception.message || 'Could not check Jira for related spend.');
    } finally {
      setPending(false);
    }
  }

  return <section className="panel lookup">
    <form className="lookup-form" onSubmit={checkTool}>
      <div>
        <h2>Check for duplicate spend</h2>
        <p>Find work items for the same tool or tools in the same category.</p>
      </div>
      <div className="flex flex-wrap items-end gap-2">
        <label className="field-label flex-1">Tool or vendor
          <input value={tool} onChange={(event) => setTool(event.target.value)} required />
        </label>
        <button className="button primary" type="submit" disabled={pending || !tool.trim()}>
          {pending ? 'Checking…' : 'Check spend'}
        </button>
      </div>
    </form>
    {error && <p className="notice notice-error" role="alert">{error}</p>}
    {result && <div className="lookup-results" aria-live="polite">
      <h3>{result.possibleDuplicate ? `${result.matches.length} related work items` : 'No related work items'} · {result.tool}</h3>
      {result.matches.map((item) => <article className="result-item" key={item.key}>
        <div className="result-heading">
          <div><IssueLink issueKey={item.key} /> <strong>{item.summary}</strong></div>
          <span className="tag">{item.match === 'same-tool' ? 'Same tool' : 'Similar tool'}</span>
        </div>
        <p>{item.status} · {formatCost(item.cost)}{item.category && ` · ${item.category}`}</p>
      </article>)}
    </div>}
  </section>;
}

const ACTIONS = {
  'flag-duplicate': { title: 'Flag duplicate', success: 'Flagged for review', description: 'Adds the duplicate-spend label to the Jira work item.' },
  assign: { title: 'Assign to Finance', success: 'Assigned to Finance', description: 'Changes the assignee to the configured Finance reviewer.', note: false },
};

export default function SpendPage({ section, updateTicket, financeConfigured, projectKey }) {
  const filter = useFilter(section.items);
  const [action, setAction] = useState(null);
  const [success, setSuccess] = useState('');

  function chooseAction(key, type) {
    setSuccess('');
    setAction({ ...ACTIONS[type], key, type });
  }

  return <div className="page-stack">
    <RiskSummary counts={section.counts} risk={filter.risk} setRisk={filter.setRisk} />
    <SpendLookup projectKey={projectKey} />
    {!financeConfigured && <p className="notice" role="status">Set <code>FINANCE_ACCOUNT_ID</code> in Forge to enable Finance assignment.</p>}
    {success && <p className="notice notice-success" role="status">{success}</p>}
    <Worklist title="Vendor spend" filter={filter} columns={['Cost', 'Signals', 'Assignee']}
      empty="No Jira work items have the vendor-spend label."
      renderCells={(item) => <>
        <td className="whitespace-nowrap tabular-nums">{formatCost(item.cost)}</td>
        <td><div className="flex flex-wrap gap-1">
          {item.labels.includes('duplicate-spend') ? <span className="tag">Flagged</span>
            : item.duplicate && <span className="tag">Possible overlap</span>}
          {item.highCost && <span className="tag">High cost</span>}
          {!item.duplicate && !item.highCost && '—'}
        </div></td>
        <td>{item.assignee}</td>
      </>}
      actions={(item) => <>
        <button className="button compact" type="button" disabled={Boolean(action) || item.labels.includes('duplicate-spend')}
          aria-label={`Flag ${item.key} as a duplicate`} onClick={() => chooseAction(item.key, 'flag-duplicate')}>Flag</button>
        {financeConfigured && <button className="button compact" type="button" disabled={Boolean(action)}
          aria-label={`Assign ${item.key} to Finance`} onClick={() => chooseAction(item.key, 'assign')}>Assign to Finance</button>}
      </>}
      actionEditor={action && <TicketAction action={action} onCancel={() => setAction(null)}
        onSubmit={(note) => updateTicket(action.key, action.type, action.type === 'assign' ? 'finance' : note)}
        onSuccess={(message) => { setAction(null); setSuccess(message); }} />}
    />
  </div>;
}
