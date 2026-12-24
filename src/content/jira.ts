/**
 * Jira page identification, UI-version detection, and DOM extraction helpers.
 *
 * Three Jira UI generations are supported:
 *  - V1: Jira Server / Data Center (on-prem), AUI-based DOM
 *  - V2: classic Jira Cloud issue view (2023–2024 era)
 *  - V3: the new Jira Cloud "work item" view (2025+), including the
 *    /jira/browse/<KEY> URL scheme. In V3 the issue actions (watch, more
 *    actions) and the status/updated meta live in the right sidebar instead
 *    of a header toolbar.
 */

export type JiraUiVersion = 'V1' | 'V2' | 'V3';

/** Selectors for the issue toolbar the star button is appended to. */
const TOOLBAR_SELECTORS: Record<'V1' | 'V2', string> = {
  V1: '#opsbar-jira\\.issue\\.tools', // on-prem version
  V2: '#jira-issue-header-actions > div > div', // classic Cloud version
};

/** V3 anchors: the sidebar status container, watch button, and meatball menu. */
const V3_SELECTORS = {
  summaryHeading: '[data-testid="work.item.summary.heading"]',
  stickyStatus: '[data-testid="work-item-layout.layout-sidebar.sticky-status-container"]',
  watchAnchor: '[data-testid="issue.watchers.action-button.tooltip--container"]',
  meatball: '[data-testid="issue-meatball-menu.ui.dropdown-trigger.button"]',
  updatedMetaDate: '[data-testid="updated-date.ui.read.meta-date"]',
  statusLozengeText: '[data-testid*="status-lozenge"][data-testid$="--text"]',
} as const;

/** True when the current page identifies itself as JIRA. */
export function isJiraPage(): boolean {
  const meta = document.querySelector('meta[name="application-name"][content="JIRA"]');
  return !!meta;
}

/**
 * Extracts the issue key (e.g. "CDWEB-6101") from a `/browse/<KEY>` URL.
 * Matches both the classic `https://site/browse/KEY` and the new Cloud
 * `https://site/jira/browse/KEY` schemes (substring match). Pure string
 * logic, kept separate from `getIssueKey` for testability.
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
  /**
   * Inserts the star button into the toolbar. V1/V2 append to the header
   * toolbar; V3 inserts into the sidebar action row (before the watch
   * button, falling back to before the meatball menu).
   */
  place(button: HTMLElement): void;
}

/**
 * Locates the toolbar to inject into, detecting the Jira UI generation.
 * Returns null when no known toolbar is present (unsupported page/layout).
 */
export function findIssueToolbar(): JiraToolbar | null {
  const v1 = document.querySelector(TOOLBAR_SELECTORS.V1);
  if (v1) {
    return { version: 'V1', place: (button) => void v1.appendChild(button) };
  }

  const v2 = document.querySelector(TOOLBAR_SELECTORS.V2);
  if (v2) {
    return { version: 'V2', place: (button) => void v2.appendChild(button) };
  }

  return findV3Toolbar();
}

/**
 * V3 (new Cloud work-item view): no header toolbar exists — the issue
 * actions live in the sidebar. The watch button and the meatball ("More
 * actions") menu sit side by side in a flex row; insert the star as a
 * sibling of the watch button's wrapper inside that row so all three align
 * on one line (inserting inside the wrapper stacks it above the button).
 * Falls back to the meatball branch when watching is disabled.
 */
function findV3Toolbar(): JiraToolbar | null {
  if (!document.querySelector(V3_SELECTORS.summaryHeading)) return null;

  const watchAnchor = document.querySelector(V3_SELECTORS.watchAnchor);
  if (watchAnchor?.parentElement) {
    const watchBranch = watchAnchor.parentElement;
    const row = findFlexRow(watchBranch);
    if (row) {
      return { version: 'V3', place: (button) => void row.insertBefore(button, watchBranch) };
    }
  }

  const meatball = document.querySelector(V3_SELECTORS.meatball);
  if (meatball?.parentElement) {
    const meatballBranch = meatball.parentElement;
    const row = findFlexRow(meatballBranch);
    if (row) {
      return { version: 'V3', place: (button) => void row.insertBefore(button, meatballBranch) };
    }
  }

  return null;
}

/** Nearest flex/grid ancestor of `el` — the layout row holding the action buttons. */
function findFlexRow(el: HTMLElement): HTMLElement | null {
  let node: HTMLElement | null = el.parentElement;
  while (node && node !== document.body) {
    const { display } = getComputedStyle(node);
    if (display === 'flex' || display === 'inline-flex' || display === 'grid') return node;
    node = node.parentElement;
  }
  return null;
}

const textOf = (selector: string): string =>
  document.querySelector(selector)?.textContent?.trim() ?? '';

/**
 * Parses the human-readable "Updated December 15, 2023 at 10:11 AM" meta
 * date shown by both Cloud UI generations into an ISO timestamp. Returns ''
 * when the text can't be parsed (e.g. a relative-time variant).
 */
export function parseMetaDateText(updatedText: string): string {
  const dateTimeStr = updatedText.replace('Updated ', '').replace(' at ', ' ');
  const dt = new Date(dateTimeStr);
  return Number.isNaN(dt.getTime()) ? '' : dt.toISOString();
}

/**
 * Scrapes title/status/updated from the issue view DOM. Version-specific
 * because the Jira UI generations expose different selectors; the Jira
 * REST API (shared/jiraApi.ts) provides richer info later via
 * StarService.updateIssueInfo.
 */
export function extractIssueInfo(version: JiraUiVersion): {
  title: string;
  status: string;
  updated: string;
} {
  if (version === 'V1') {
    // #status-val is the old Server markup; newer Server builds render the
    // status as a lozenge instead.
    return {
      title: textOf('#summary-val'),
      status: textOf('#status-val') || textOf('.jira-issue-status-lozenge'),
      updated: document.querySelector('#updated-val time')?.getAttribute('datetime') ?? '',
    };
  }

  if (version === 'V2') {
    return {
      title: textOf('[data-testid="issue.views.issue-base.foundation.summary.heading"]'),
      status: textOf('#issue\\.fields\\.status-view\\.status-button'),
      updated: parseMetaDateText(textOf(V3_SELECTORS.updatedMetaDate)),
    };
  }

  // V3: title in the main header; status and updated date in the sidebar.
  // Scope the status lozenge to the sticky sidebar container — child-issue
  // tables in the main content render lozenges with the same testid shape.
  const sidebar = document.querySelector(V3_SELECTORS.stickyStatus);
  return {
    title: textOf(V3_SELECTORS.summaryHeading),
    status: sidebar?.querySelector(V3_SELECTORS.statusLozengeText)?.textContent?.trim() ?? '',
    updated: parseMetaDateText(textOf(V3_SELECTORS.updatedMetaDate)),
  };
}