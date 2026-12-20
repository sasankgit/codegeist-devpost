import api, { route } from '@forge/api';

// asUser: every read and write respects the caller's own Jira permissions.
async function request(path, method = 'GET', body, client = api.asUser()) {
  const res = await client.requestJira(path, {
    method,
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    ...(body && { body: JSON.stringify(body) }),
  });
  if (!res.ok) throw new Error(`Jira ${res.status}: ${await res.text()}`);
  const text = await res.text();
  return text ? JSON.parse(text) : null;
}

export async function search(jql, client = api.asUser()) {
  const issues = [];
  let nextPageToken;
  do {
    const page = await request(route`/rest/api/3/search/jql`, 'POST', {
      jql,
      maxResults: 50,
      fields: ['summary', 'description', 'status', 'priority', 'assignee', 'duedate', 'labels', 'updated'],
      ...(nextPageToken && { nextPageToken }),
    }, client);
    issues.push(...page.issues);
    nextPageToken = page.nextPageToken;
  } while (nextPageToken && issues.length < 200);
  return issues;
}

export const searchAsApp = (jql) => search(jql, api.asApp());
export const getIssue = (key) => request(route`/rest/api/3/issue/${key}?fields=summary`);

export const adfToText = (node) => {
  if (!node) return '';
  if (node.type === 'text') return node.text;
  const inner = (node.content || []).map(adfToText).join('');
  return ['paragraph', 'heading'].includes(node.type) ? `${inner}\n` : inner;
};

export async function latestComments(key, n = 5) {
  const data = await request(route`/rest/api/3/issue/${key}/comment?orderBy=-created&maxResults=${n}`);
  return data.comments.map((c) => ({ author: c.author?.displayName, created: c.created, text: adfToText(c.body).trim() }));
}

export const editIssue = (key, body) => request(route`/rest/api/3/issue/${key}`, 'PUT', body);

export const addComment = (key, text) =>
  request(route`/rest/api/3/issue/${key}/comment`, 'POST', {
    body: { type: 'doc', version: 1, content: [{ type: 'paragraph', content: [{ type: 'text', text }] }] },
  });
