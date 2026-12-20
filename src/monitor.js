import { kvs } from '@forge/kvs';
import { daysUntil, getOpsRiskDashboard } from './actions';
import { searchAsApp } from './jira';

const SNAPSHOT_KEY = 'operations-monitor-v1';

export function followUps(dashboard, now = new Date()) {
  const alerts = dashboard.escalations.items.flatMap((item) => {
    const days = daysUntil(item.dueDate, now);
    const reasons = [];
    if (days < 0) reasons.push('Overdue');
    else if (days === 0) reasons.push('Due today');
    else if (days <= 3) reasons.push('Due within 3 days');
    if (item.assignee === 'Unassigned') reasons.push('Unassigned');
    if (item.priority === 'Highest') reasons.push('Highest priority');
    return reasons.length ? [{ ...item, risk: item.risk === 'green' ? 'yellow' : item.risk, reasons, kind: 'Escalation' }] : [];
  });

  for (const item of dashboard.spend.items) {
    if (item.labels.includes('duplicate-spend') || !item.duplicate || !item.highCost) continue;
    alerts.push({ ...item, kind: 'Vendor spend', reasons: ['High cost', 'Possible duplicate'] });
  }

  const order = { red: 0, yellow: 1, green: 2 };
  return alerts.sort((left, right) => order[left.risk] - order[right.risk] || left.key.localeCompare(right.key));
}

export async function runMonitoring() {
  const now = new Date();
  const dashboard = await getOpsRiskDashboard('all', searchAsApp);
  const keys = followUps(dashboard, now).map(({ key }) => key);
  await kvs.set(SNAPSHOT_KEY, { checkedAt: now.toISOString(), keys });
  console.info(`Ops monitor checked ${dashboard.escalations.items.length + dashboard.spend.items.length} work items and identified ${keys.length} follow-ups.`);
}

export async function withMonitoring(dashboard) {
  const alerts = followUps(dashboard);
  try {
    const snapshot = await kvs.get(SNAPSHOT_KEY);
    return {
      ...dashboard,
      monitor: {
        checkedAt: snapshot?.checkedAt || null,
        alerts: alerts.map((item) => ({ ...item, seenOnScan: snapshot?.keys.includes(item.key) || false })),
      },
    };
  } catch (error) {
    console.warn('Could not read the Ops monitoring snapshot.', error.message);
    return { ...dashboard, monitor: { unavailable: true, checkedAt: null, alerts } };
  }
}
