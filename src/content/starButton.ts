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
 *
 * Button rendering differs by Jira generation: V1 (Server) pages ship the
 * AUI icon CSS the original button markup relies on, while the Cloud UIs
 * (V2/V3) don't — there the button is a self-contained inline-SVG icon so
 * it stays visible without depending on page styles.
 */

const TOOLBAR_RECHECK_THROTTLE_MS = 200;
const SHORTCUT = 'alt+shift+f';
const STARRED_COLOR = 'orange';

const starService = createStarService(window.location.origin);

/** A rendered star button; `setState` reflects the favorited state. */
interface StarButton {
  element: HTMLElement;
  setState(starred: boolean): void;
}

let lastUrl = window.location.href;
let isStarred = false;
let starButton: StarButton | null = null;
let uiVersion: JiraUiVersion | null = null;

/** Original AUI-markup button for Jira Server (V1), where AUI CSS exists. */
function createAuiStarButton(): StarButton {
  const element = document.createElement('a');
  element.className = 'jira-star aui-button toolbar-trigger';
  const icon = document.createElement('span');
  icon.className = 'icon aui-icon aui-icon-small aui-iconfont-unstar';
  element.appendChild(icon);

  return {
    element,
    setState(starred: boolean) {
      element.title = starred ? 'Remove from favorites' : 'Add to favorites';
      icon.style.color = starred ? STARRED_COLOR : '';
      icon.classList.toggle('aui-iconfont-star', starred);
      icon.classList.toggle('aui-iconfont-unstar', !starred);
    },
  };
}

const SVG_NS = 'http://www.w3.org/2000/svg';
// 24x24 five-point star outline (Lucide "star" path).
const STAR_PATH_POINTS = '12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2';

/**
 * Self-contained SVG button for the Cloud UIs (V2/V3). All styling is inline
 * (style attributes + SVG presentation attributes) so it renders correctly
 * regardless of the page's stylesheets.
 */
function createSvgStarButton(): StarButton {
  const element = document.createElement('a');
  element.className = 'jira-star';
  element.setAttribute('role', 'button');
  element.tabIndex = 0;
  element.style.cssText =
    'display:inline-flex;align-items:center;justify-content:center;' +
    'width:32px;height:32px;border-radius:16px;cursor:pointer;' +
    'color:#44546A;text-decoration:none;flex-shrink:0;';

  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', '18');
  svg.setAttribute('height', '18');
  svg.setAttribute('aria-hidden', 'true');
  const polygon = document.createElementNS(SVG_NS, 'polygon');
  polygon.setAttribute('points', STAR_PATH_POINTS);
  svg.appendChild(polygon);
  element.appendChild(svg);

  element.addEventListener('mouseenter', () => {
    element.style.backgroundColor = 'rgba(9, 30, 66, 0.08)';
  });
  element.addEventListener('mouseleave', () => {
    element.style.backgroundColor = '';
  });

  return {
    element,
    setState(starred: boolean) {
      element.title = starred ? 'Remove from favorites' : 'Add to favorites';
      if (starred) {
        polygon.setAttribute('fill', STARRED_COLOR);
        polygon.setAttribute('stroke', STARRED_COLOR);
        polygon.setAttribute('stroke-width', '1.5');
      } else {
        polygon.setAttribute('fill', 'none');
        polygon.setAttribute('stroke', 'currentColor');
        polygon.setAttribute('stroke-width', '2');
      }
    },
  };
}

function createStarButton(version: JiraUiVersion): StarButton {
  const button = version === 'V1' ? createAuiStarButton() : createSvgStarButton();
  button.element.addEventListener('click', () => {
    void toggleStar();
  });
  // Don't take focus on mouse press: Jira's global focus styles paint a blue
  // outline ring around the focused element, which is visual noise right
  // after a click. Keyboard (Tab) focus is unaffected and keeps its ring.
  button.element.addEventListener('mousedown', (event) => {
    event.preventDefault();
  });
  if (version !== 'V1') {
    // The SVG button is an anchor without href; make it keyboard-operable.
    button.element.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        void toggleStar();
      }
    });
  }
  return button;
}

function applyStarState(favorite?: FavoriteIssue): void {
  isStarred = (!!favorite && favorite.key === getIssueKey()) || false;
  starButton?.setState(isStarred);
}

function initStarButton(): void {
  const issueKey = getIssueKey();
  if (!issueKey) return;

  const toolbar = findIssueToolbar();
  if (!toolbar) return; // unsupported Jira version/page layout
  uiVersion = toolbar.version;

  if (!(starButton && starButton.element.isConnected)) {
    starButton = createStarButton(toolbar.version);
    toolbar.place(starButton.element);
  }
  void starService.getStar(issueKey).then(applyStarState);
}

async function toggleStar(): Promise<void> {
  const issueKey = getIssueKey();
  if (!issueKey || !uiVersion) return;

  if (isStarred) {
    void starService.removeStar(issueKey).then(() => applyStarState(undefined));
    return;
  }

  const favorite: FavoriteIssue = {
    ...extractIssueInfo(uiVersion),
    key: issueKey,
    time: Date.now(),
  };
  try {
    await starService.addStar(issueKey, favorite);
    applyStarState(favorite);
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
    } else if (!starButton || !starButton.element.isConnected) {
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