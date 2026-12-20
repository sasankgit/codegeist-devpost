const projectKeys = (value) => (value || '').toUpperCase().split(',').map((key) => key.trim())
  .filter((key) => /^[A-Z][A-Z0-9]+$/.test(key));

export const PROJECT = projectKeys(process.env.OPS_PROJECT_KEY)[0] || 'OPS';
export const PROJECTS = [...new Set([PROJECT, ...projectKeys(process.env.OPS_PROJECT_KEYS)])];
export const FINANCE_ID = process.env.FINANCE_ACCOUNT_ID || '';
export const HIGH_COST = Number(process.env.HIGH_COST_THRESHOLD) || 10000;
export const LABELS = { escalation: 'escalation', spend: 'vendor-spend', duplicate: 'duplicate-spend', escalated: 'escalated' };
export const TOOL_CATEGORIES = {
  docs: ['notion', 'confluence', 'coda', 'slab'],
  video: ['loom', 'vidyard', 'zoom clips'],
  chat: ['slack', 'microsoft teams'],
  meetings: ['zoom', 'google meet', 'webex'],
  design: ['figma', 'sketch', 'adobe xd'],
  boards: ['miro', 'mural', 'lucidspark'],
  projects: ['asana', 'monday', 'trello', 'clickup'],
  crm: ['salesforce', 'hubspot', 'pipedrive'],
};
