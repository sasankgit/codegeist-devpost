import Resolver from '@forge/resolver';
import * as core from './actions';
import { getGraphContext } from './graph';
import { withMonitoring } from './monitor';

const resolver = new Resolver();
resolver.define('getDashboard', async ({ payload }) => withMonitoring(await core.getOpsRiskDashboard(payload.projectKey)));
resolver.define('getEscalationBrief', ({ payload }) => core.getEscalationBrief(payload.accountName, payload.projectKey));
resolver.define('checkDuplicateSpend', ({ payload }) => core.checkDuplicateSpend(payload.toolOrVendorName, payload.projectKey));
resolver.define('updateTicket', ({ payload }) => core.updateOpsTicket(payload.issueKey, payload.actionType, payload.noteOrAssignee));
resolver.define('getGraphContext', ({ payload, context }) => getGraphContext(payload.issueKey, context.cloudId));
export const handler = resolver.getDefinitions();

// Handlers for the `action` modules (Rovo agent and MCP tools)
const safe = (fn) => async (payload = {}, context) => {
  try {
    return await fn(payload, context);
  } catch (e) {
    return { error: e.message };
  }
};
export const escalationBrief = safe((p) => core.getEscalationBrief(p.accountName, p.projectKey || 'all'));
export const duplicateSpend = safe((p) => core.checkDuplicateSpend(p.toolOrVendorName, p.projectKey || 'all'));
export const riskDashboard = safe(async (p) => {
  const dashboard = await withMonitoring(await core.getOpsRiskDashboard(p.projectKey || 'all'));
  return { projects: dashboard.projects, checkedAt: dashboard.monitor.checkedAt, followUps: dashboard.monitor.alerts.slice(0, 15) };
});
export const relatedWork = safe((p, context) => getGraphContext(p.issueKey, p.context?.cloudId || context?.cloudId));
export const updateTicket = safe((p) => core.updateOpsTicket(p.issueKey, p.actionType, p.noteOrAssignee));
