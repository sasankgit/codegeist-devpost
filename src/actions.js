import { PROJECT, PROJECTS, FINANCE_ID, HIGH_COST, LABELS, TOOL_CATEGORIES } from './config';
import { search, latestComments, editIssue, addComment, adfToText } from './jira';

const clean = (s) => String(s || '').replace(/["\\]/g, ' ').trim();
const DAY_MS = 86_400_000;

function baseJql(label, projectKey = PROJECT) {
  const keys = projectKey === 'all' ? PROJECTS : [projectKey.toUpperCase()];
  if (keys.some((key) => !PROJECTS.includes(key))) throw new Error('Choose a project configured for Ops Review.');
  return `project in (${keys.map((key) => `"${key}"`).join(', ')}) AND labels = "${label}"`;
}

export function validateIssueKey(issueKey) {
  const key = String(issueKey || '').trim().toUpperCase();
  const match = /^([A-Z][A-Z0-9]+)-\d+$/.exec(key);
  if (!match || !PROJECTS.includes(match[1])) throw new Error('Choose a work item from a configured project.');
  return key;
}

export function daysUntil(date, now = new Date()) {
  if (!date) return Infinity;
  const today = now.toISOString().slice(0, 10);
  return (Date.parse(date) - Date.parse(today)) / DAY_MS;
}

function risk(f) {
  const days = daysUntil(f.duedate);
  if (f.priority?.name === 'Highest' || days < 0) return 'red';
  if (f.priority?.name === 'High' || days <= 3) return 'yellow';
  return 'green';
}

const toRow = ({ key, fields: f }) => ({
  key,
  project: key.slice(0, key.lastIndexOf('-')),
  summary: f.summary,
  status: f.status?.name,
  priority: f.priority?.name,
  assignee: f.assignee?.displayName || 'Unassigned',
  dueDate: f.duedate,
  labels: f.labels || [],
  risk: risk(f),
});

const textOf = (f) => `${f.summary} ${adfToText(f.description)}`.toLowerCase();
const mentions = (text, tool) => new RegExp(`\\b${tool.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(text);
const categoryOf = (text) => Object.keys(TOOL_CATEGORIES).find((c) => TOOL_CATEGORIES[c].some((t) => mentions(text, t)));
const costOf = (text) => {
  const m = text.match(/\$\s?([\d,]+(?:\.\d+)?)\s?(k\b)?/i);
  return m ? Number(m[1].replace(/,/g, '')) * (m[2] ? 1000 : 1) : null;
};

export async function getEscalationBrief(accountName, projectKey) {
  const name = clean(accountName);
  const filter = name ? ` AND text ~ "\\"${name}\\""` : '';
  const issues = await search(`${baseJql(LABELS.escalation, projectKey)} AND statusCategory != Done${filter} ORDER BY priority DESC`);
  const top = issues.slice(0, 10);
  const items = await Promise.all(top.map(async (issue) => {
    const comments = await latestComments(issue.key);
    const promise = comments.find((c) => /promis|commit|\bwe('ll| will)\b|\beta\b/i.test(c.text));
    return { ...toRow(issue), latestPromise: promise || null, latestComment: comments[0] || null };
  }));
  return { account: name || 'all', totalOpen: issues.length, shown: items.length, items };
}

function spendRow(issue) {
  const text = textOf(issue.fields);
  const cost = costOf(text);
  return { ...toRow(issue), category: categoryOf(text) || null, cost, highCost: cost >= HIGH_COST };
}

export async function checkDuplicateSpend(toolOrVendorName, projectKey) {
  const name = clean(toolOrVendorName).toLowerCase();
  if (!name) throw new Error('toolOrVendorName is required');
  const category = categoryOf(name);
  const peers = category ? TOOL_CATEGORIES[category] : [];
  const issues = await search(baseJql(LABELS.spend, projectKey));
  const matches = issues.flatMap((issue) => {
    const text = textOf(issue.fields);
    const exact = mentions(text, name);
    if (!exact && !peers.some((p) => mentions(text, p))) return [];
    return [{ ...spendRow(issue), match: exact ? 'same-tool' : 'similar-tool' }];
  });
  return { tool: name, category: category || null, possibleDuplicate: matches.length > 0, matches };
}

const count = (rows) => rows.reduce((acc, r) => ({ ...acc, [r.risk]: acc[r.risk] + 1 }), { red: 0, yellow: 0, green: 0 });

export async function getOpsRiskDashboard(projectKey, searchIssues = search) {
  const [esc, spend] = await Promise.all([
    searchIssues(`${baseJql(LABELS.escalation, projectKey)} AND statusCategory != Done ORDER BY priority DESC`),
    searchIssues(`${baseJql(LABELS.spend, projectKey)} ORDER BY updated DESC`),
  ]);
  const escalations = esc.map(toRow);
  const rows = spend.map(spendRow);
  const perCategory = rows.reduce((a, r) => (r.category ? { ...a, [r.category]: (a[r.category] || 0) + 1 } : a), {});
  const spendRows = rows.map((r) => {
    const duplicate = r.labels.includes(LABELS.duplicate) || perCategory[r.category] > 1;
    const riskLevel = r.risk === 'red' || (duplicate && r.highCost) ? 'red' : duplicate || r.highCost ? 'yellow' : r.risk;
    return { ...r, duplicate, risk: riskLevel };
  });
  return {
    escalations: { counts: count(escalations), items: escalations },
    spend: { counts: count(spendRows), items: spendRows },
    projects: PROJECTS,
    financeConfigured: Boolean(FINANCE_ID),
  };
}

export async function updateOpsTicket(issueKey, actionType, noteOrAssignee) {
  const key = validateIssueKey(issueKey);
  const value = String(noteOrAssignee || '').trim();
  const addLabel = (label) => editIssue(key, { update: { labels: [{ add: label }] } });

  switch (actionType) {
    case 'flag-duplicate':
      await addLabel(LABELS.duplicate);
      if (value) await addComment(key, value);
      break;
    case 'escalate':
      await editIssue(key, {
        update: { labels: [{ add: LABELS.escalated }] },
        fields: { priority: { name: 'Highest' } },
      });
      if (value) await addComment(key, value);
      break;
    case 'set-priority':
      await editIssue(key, { fields: { priority: { name: value } } });
      break;
    case 'assign': {
      const accountId = value.toLowerCase() === 'finance' ? FINANCE_ID : value;
      if (!accountId) throw new Error('Provide an accountId, or set FINANCE_ACCOUNT_ID');
      await editIssue(key, { fields: { assignee: { accountId } } });
      break;
    }
    case 'comment':
      if (!value) throw new Error('Comment text is required');
      await addComment(key, value);
      break;
    default:
      throw new Error(`Unknown actionType: ${actionType}`);
  }
  return { ok: true, issueKey: key, actionType };
}
