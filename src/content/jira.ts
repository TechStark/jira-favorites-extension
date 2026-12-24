/**
 * Jira page identification and DOM extraction helpers.
 *
 * Supports both Jira UI generations:
 *  - V1: Jira Server/Data Center (on-prem), AUI-based DOM
 *  - V2: Jira Cloud, the newer issue view
 */

export type JiraUiVersion = 'V1' | 'V2';

/** Selectors for the issue toolbar the star button is appended to. */
const TOOLBAR_SELECTORS: Record<JiraUiVersion, string> = {
  V1: '#opsbar-jira\\.issue\\.tools', // on-prem version
  V2: '#jira-issue-header-actions > div > div', // Jira Cloud version
};

/** True when the current page identifies itself as JIRA. */
export function isJiraPage(): boolean {
  const meta = document.querySelector('meta[name="application-name"][content="JIRA"]');
  return !!meta;
}

/**
 * Extracts the issue key (e.g. "CDWEB-6101") from a `/browse/<KEY>` URL.
 * Pure string logic, kept separate from `getIssueKey` for testability.
 */
export function parseIssueKeyFromUrl(href: string): string | null {
  const matches = href.match(/\/browse\/([\w-]+)\b/);
  return matches?.[1] ?? null;
}

export function getIssueKey(): string | null {
  return parseIssueKeyFromUrl(window.location.href);
}

export interface JiraToolbar {
  version: JiraUiVersion;
  container: Element;
}

/**
 * Locates the issue toolbar to inject into. Returns null when neither known
 * Jira UI version's toolbar is present (unsupported page/layout).
 */
export function findIssueToolbar(): JiraToolbar | null {
  for (const version of ['V1', 'V2'] as const) {
    const container = document.querySelector(TOOLBAR_SELECTORS[version]);
    if (container) return { version, container };
  }
  return null;
}

const textOf = (selector: string): string =>
  document.querySelector(selector)?.textContent?.trim() ?? '';

/**
 * Scrapes title/status/updated from the issue view DOM. Version-specific
 * because the two Jira UI generations expose different selectors; the Jira
 * REST API (shared/jiraApi.ts) provides richer info later via
 * StarService.updateIssueInfo.
 */
export function extractIssueInfo(version: JiraUiVersion): {
  title: string;
  status: string;
  updated: string;
} {
  if (version === 'V1') {
    return {
      title: textOf('#summary-val'),
      status: textOf('#status-val'),
      updated: document.querySelector('#updated-val time')?.getAttribute('datetime') ?? '',
    };
  }

  // V2: e.g. "Updated December 15, 2023 at 10:11 AM"
  const updatedText = textOf('[data-testid="updated-date.ui.read.meta-date"]');
  const dateTimeStr = updatedText.replace('Updated ', '').replace(' at ', ' ');
  const dt = new Date(dateTimeStr);
  const updated = Number.isNaN(dt.getTime()) ? '' : dt.toISOString();

  return {
    title: textOf('[data-testid="issue.views.issue-base.foundation.summary.heading"]'),
    status: textOf('#issue\\.fields\\.status-view\\.status-button'),
    updated,
  };
}