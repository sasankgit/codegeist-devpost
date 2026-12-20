import { useCallback, useEffect, useState } from 'react';
import { invoke } from '@forge/bridge';

export function useDashboard(projectKey) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const refresh = useCallback(async () => {
    if (!projectKey) return;
    setLoading(true);
    setError(null);
    try {
      setData(await invoke('getDashboard', { projectKey }));
    } catch (e) {
      setError(e.message || 'Could not load Jira work items.');
    } finally {
      setLoading(false);
    }
  }, [projectKey]);

  useEffect(() => { refresh(); }, [refresh]);

  const updateTicket = async (issueKey, actionType, noteOrAssignee) => {
    await invoke('updateTicket', { issueKey, actionType, noteOrAssignee });
    await refresh();
  };

  return { data, loading, error, refresh, updateTicket };
}

export function useFilter(items = []) {
  const [query, setQuery] = useState('');
  const [risk, setRisk] = useState('all');
  const q = query.trim().toLowerCase();
  const rows = items.filter(
    (i) => (risk === 'all' || i.risk === risk) && `${i.key} ${i.summary} ${i.assignee}`.toLowerCase().includes(q),
  );
  return { rows, query, setQuery, risk, setRisk };
}
