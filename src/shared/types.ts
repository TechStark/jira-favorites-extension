/** A Jira user (assignee or reporter) referenced by a favorite issue. */
export interface JiraUser {
  displayName?: string;
  avatarUrl?: string;
}

/**
 * Issue info as scraped from the issue view DOM (content script) or fetched
 * from the Jira REST API (options page). Fields may be missing when the
 * source page doesn't expose them or the API call partially fails.
 */
export interface JiraIssueInfo {
  title?: string;
  status?: string;
  updated?: string;
  creator?: JiraUser;
  assignee?: JiraUser;
}

/**
 * A favorited issue, persisted in chrome.storage.sync under a
 * `s<siteIndex>.<ISSUE-KEY>` key (see favorites.ts for the key format).
 */
export interface FavoriteIssue extends JiraIssueInfo {
  /** Issue key, e.g. "CDWEB-6101". */
  key: string;
  /** Epoch milliseconds when the issue was starred. */
  time: number;
  /** Optional user-written note, edited from the favorites list. */
  note?: string;
}

/** Raw contents of chrome.storage.sync: the `sites` array plus favorite entries. */
export type StorageItems = Record<string, unknown>;