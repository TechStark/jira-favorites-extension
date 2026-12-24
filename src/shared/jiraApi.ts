import type { JiraIssueInfo } from './types';

/** Subset of the Jira REST API issue payload this extension consumes. */
interface JiraApiUser {
  displayName?: string;
  avatarUrls?: Record<string, string>;
}

interface JiraApiIssueResponse {
  fields?: {
    summary?: string;
    status?: { name?: string };
    updated?: string;
    creator?: JiraApiUser;
    assignee?: JiraApiUser;
  };
}

function mapApiUser(user?: JiraApiUser) {
  if (!user) return undefined;
  return {
    displayName: user.displayName,
    avatarUrl: user.avatarUrls?.['48x48'],
  };
}

/**
 * Fetches title/status/updated/creator/assignee for one issue from the Jira
 * REST API of the given site. Used by the favorites list to refresh stale
 * DOM-scraped info.
 */
export async function getIssueInfo(issueKey: string, siteURL = ''): Promise<JiraIssueInfo> {
  const response = await fetch(`${siteURL}/rest/api/2/issue/${issueKey}`, {
    method: 'GET',
    headers: {
      'Content-Type': 'application/json',
    },
  });
  if (!response.ok) {
    throw new Error(`Jira API request failed: ${response.status} ${response.statusText}`);
  }

  const item = (await response.json()) as JiraApiIssueResponse;
  const fields = item.fields ?? {};
  return {
    title: fields.summary,
    status: fields.status?.name,
    updated: fields.updated,
    creator: mapApiUser(fields.creator),
    assignee: mapApiUser(fields.assignee),
  };
}