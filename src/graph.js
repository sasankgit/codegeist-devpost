import api from '@forge/api';
import { validateIssueKey } from './actions';
import { getIssue } from './jira';

const HIERARCHY = `query opsreview_connections($workItemAri: ID!) {
  blockers: jiraWorkItemHierarchy(id: $workItemAri, kinds: [BLOCKED_BY], first: 8) {
    edges { node { ... on JiraWorkItem { id key title: summary } } }
    pageInfo { hasNextPage }
  }
  related: jiraWorkItemHierarchy(id: $workItemAri, kinds: [PARENT, CHILD, BLOCKS, LINKED], first: 12) {
    edges { node { ... on JiraWorkItem { id key title: summary } } }
    pageInfo { hasNextPage }
  }
}`;

export async function getGraphContext(issueKey, cloudId) {
  const key = validateIssueKey(issueKey);
  if (!cloudId) throw new Error('The Jira site context is unavailable.');
  const issue = await getIssue(key);
  const variables = { workItemAri: `ari:cloud:jira:${cloudId}:issue/${issue.id}` };
  const response = await api.asUser().requestTeamworkGraph(HIERARCHY, variables);
  const body = await response.json();
  if (!response.ok || body.errors?.length) {
    console.warn('Teamwork Graph query failed', response.status, body.errors?.map(({ message }) => message));
    throw new Error(body.errors?.[0]?.message || `Teamwork Graph returned ${response.status}.`);
  }
  const read = (connection) => (connection?.edges || []).flatMap(({ node }) => (
    node?.id && node.title ? [{ id: node.id, key: node.key, title: node.title }] : []
  ));
  const blockers = read(body.data?.blockers);
  const related = read(body.data?.related).filter((item) => !blockers.some(({ id }) => id === item.id));
  return {
    key: issue.key,
    title: issue.fields.summary,
    blockers,
    related,
    hasMore: Boolean(body.data?.blockers?.pageInfo?.hasNextPage || body.data?.related?.pageInfo?.hasNextPage),
  };
}
