import hotkeys from 'hotkeys-js';
import throttle from 'lodash.throttle';
import { createStarService } from '@shared/favorites';
import type { FavoriteIssue } from '@shared/types';
import {
  extractIssueInfo,
  findIssueToolbar,
  getIssueKey,
  type JiraUiVersion,
} from './jira';

/**
 * Injects a star button into the Jira issue toolbar that toggles the current
 * issue in chrome.storage.sync (synced across devices via the user's Google
 * account). Also binds the alt+shift+f shortcut.
 *
 * Jira is a SPA: the toolbar is re-rendered on navigation, so everything
 * here is idempotent (check-before-create) and re-checked through a
 * throttled MutationObserver — the same resilience pattern as
 * signals-notebook-extension's content scripts.
 */

const TOOLBAR_RECHECK_THROTTLE_MS = 200;
const SHORTCUT = 'alt+shift+f';
const STARRED_COLOR = 'orange';

const starService = createStarService(window.location.origin);

let lastUrl = window.location.href;
let isStarred = false;
let starButton: HTMLElement | null = null;
let uiVersion: JiraUiVersion | null = null;

function createStarButton(): HTMLElement {
  const button = document.createElement('a');
  button.className = 'jira-star aui-button toolbar-trigger';
  const icon = document.createElement('span');
  icon.className = 'icon aui-icon aui-icon-small aui-iconfont-unstar';
  button.appendChild(icon);
  button.addEventListener('click', () => {
    void toggleStar();
  });
  return button;
}

function updateButtonState(favorite?: FavoriteIssue): void {
  isStarred = (!!favorite && favorite.key === getIssueKey()) || false;

  const icon = starButton?.querySelector<HTMLElement>('.aui-icon');
  if (!starButton || !icon) return;

  if (isStarred) {
    starButton.title = 'Remove from favorites';
    icon.style.color = STARRED_COLOR;
    icon.classList.add('aui-iconfont-star');
    icon.classList.remove('aui-iconfont-unstar');
  } else {
    starButton.title = 'Add to favorites';
    icon.style.color = '';
    icon.classList.add('aui-iconfont-unstar');
    icon.classList.remove('aui-iconfont-star');
  }
}

function initStarButton(): void {
  const issueKey = getIssueKey();
  if (!issueKey) return;

  const toolbar = findIssueToolbar();
  if (!toolbar) return; // unsupported Jira version/page layout
  uiVersion = toolbar.version;

  if (!(starButton && starButton.isConnected)) {
    starButton = createStarButton();
    toolbar.container.appendChild(starButton);
  }
  void starService.getStar(issueKey).then(updateButtonState);
}

async function toggleStar(): Promise<void> {
  const issueKey = getIssueKey();
  if (!issueKey || !uiVersion) return;

  if (isStarred) {
    void starService.removeStar(issueKey).then(() => updateButtonState(undefined));
    return;
  }

  const favorite: FavoriteIssue = {
    ...extractIssueInfo(uiVersion),
    key: issueKey,
    time: Date.now(),
  };
  try {
    await starService.addStar(issueKey, favorite);
    updateButtonState(favorite);
    // Refresh title/status/assignee etc. from the Jira REST API.
    await starService.updateIssueInfo(issueKey);
  } catch (error) {
    console.error('[Jira Favorites] Failed to add favorite:', error);
  }
}

/**
 * Re-runs initStarButton when the SPA navigates (URL change) or when the
 * Jira re-render detaches the previously injected button.
 */
function monitorPageChange(): void {
  const handler = throttle(() => {
    const newUrl = window.location.href;
    if (newUrl !== lastUrl) {
      lastUrl = newUrl;
      initStarButton();
    } else if (!starButton || !starButton.isConnected) {
      initStarButton();
    }
  }, TOOLBAR_RECHECK_THROTTLE_MS);

  const observer = new MutationObserver(handler);
  observer.observe(document.body, { subtree: true, childList: true });
}

/** Entry point called by content/index.ts on Jira pages. */
export function initStarButtonFeature(): void {
  initStarButton();
  monitorPageChange();
  hotkeys(SHORTCUT, () => {
    void toggleStar();
  });
}