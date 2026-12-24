/**
 * Service worker — pure orchestration only, no feature/business logic (it is
 * non-persistent and gets killed/woken by Chrome at will).
 *
 * Unlike signals-notebook-extension's background worker, this one does not
 * manage dynamic content-script registration or host permissions: the Jira
 * content script is declared statically in manifest.config.ts against a
 * broad browse-path match pattern (see docs/architecture.md for why that
 * tradeoff is right for this extension).
 */

// The favorites list doubles as the options page (manifest options_page).
// Clicking the toolbar action opens it in a tab, matching the extension's
// original behavior.
chrome.action.onClicked.addListener(() => {
  chrome.runtime.openOptionsPage();
});