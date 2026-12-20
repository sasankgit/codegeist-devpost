import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { rovo, view } from '@forge/bridge';
import EscalationsPage from './EscalationsPage';
import SpendPage from './SpendPage';
import FollowUps from './FollowUps';
import { useDashboard } from './useDashboard';
import './styles.css';

const TABS = [
  { id: 'follow-ups', label: 'Follow-ups', description: 'See overdue work, missing owners, and spending overlaps across projects.' },
  { id: 'escalations', label: 'Customer escalations', description: 'Review open customer issues and follow up on commitments.' },
  { id: 'spend', label: 'Vendor spend', description: 'Review costs and check for overlapping tools before approving spend.' },
];

function filterSection(section, projectKey) {
  if (projectKey === 'all') return section;
  const items = section.items.filter((item) => item.project === projectKey);
  const counts = { red: 0, yellow: 0, green: 0 };
  for (const item of items) counts[item.risk]++;
  return { items, counts };
}

function Dashboard({ projectKey }) {
  const { data, loading, error, refresh, updateTicket } = useDashboard('all');
  const [active, setActive] = useState('follow-ups');
  const [selectedProject, setSelectedProject] = useState('all');
  const [agentError, setAgentError] = useState('');
  const tab = TABS.find(({ id }) => id === active);
  const Page = active === 'escalations' ? EscalationsPage : SpendPage;
  const section = data && active !== 'follow-ups' ? filterSection(data[active], selectedProject) : null;

  async function openAgent() {
    setAgentError('');
    try {
      await rovo.open({ type: 'forge', agentKey: 'ops-review-agent', agentName: 'Ops Review Assistant' });
    } catch (exception) {
      setAgentError(exception.message || 'Could not open Rovo in this Jira site.');
    }
  }

  return <main className="shell">
    <header className="masthead">
      <div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <h1>Ops Review</h1>
          <span className="project-key">{projectKey}</span>
        </div>
        <p>{tab.description}</p>
      </div>
      <div className="flex flex-wrap items-end gap-2">
        {data?.projects.length > 1 && <label className="field-label">Project
          <select value={selectedProject} onChange={(event) => setSelectedProject(event.target.value)}>
            <option value="all">All projects</option>
            {data.projects.map((key) => <option key={key} value={key}>{key}</option>)}
          </select>
        </label>}
        <button className="button" type="button" disabled={loading} onClick={refresh}>{loading ? 'Refreshing…' : 'Refresh'}</button>
        <button className="button primary" type="button" onClick={openAgent}>Ask Ops Review Assistant</button>
      </div>
    </header>
    <nav className="section-nav" aria-label="Dashboard section">
      {TABS.map(({ id, label }) => <button type="button" key={id} aria-current={active === id ? 'page' : undefined}
        onClick={() => setActive(id)}>{label}</button>)}
    </nav>
    <section aria-label={tab.label} aria-busy={loading}>
      {error && <p className="notice notice-error mb-4" role="alert">{error}</p>}
      {agentError && <p className="notice notice-error mb-4" role="alert">{agentError}</p>}
      {data && active === 'follow-ups' && <FollowUps
        monitor={{ ...data.monitor, alerts: data.monitor.alerts.filter((item) => selectedProject === 'all' || item.project === selectedProject) }}
        escalations={filterSection(data.escalations, selectedProject).items} spend={filterSection(data.spend, selectedProject).items}
        projects={data.projects} projectKey={selectedProject} setProjectKey={setSelectedProject}
      />}
      {section && <Page key={`${active}-${selectedProject}`} section={section} projectKey={selectedProject}
        updateTicket={updateTicket} financeConfigured={data.financeConfigured} />}
      {!data && loading && <p className="panel empty" role="status">Loading Jira work items…</p>}
    </section>
  </main>;
}

function App() {
  const [projectKey, setProjectKey] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    async function getProject() {
      try {
        const context = await view.getContext();
        const key = context.extension?.project?.key;
        if (!key) throw new Error('Open Ops Review from a Jira space to load its work items.');
        setProjectKey(key);
      } catch (exception) {
        setError(exception.message || 'Could not read the Jira project context.');
      }
    }
    getProject();
  }, []);

  if (projectKey) return <Dashboard projectKey={projectKey} />;
  return <main className="shell">
    <h1>Ops Review</h1>
    {error ? <p className="notice notice-error mt-4" role="alert">{error}</p>
      : <p className="panel empty mt-4" role="status">Connecting to Jira…</p>}
  </main>;
}

createRoot(document.getElementById('root')).render(<App />);
