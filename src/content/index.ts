import { isJiraPage } from './jira';
import { initStarButtonFeature } from './starButton';

/**
 * Entry point for the content script declared in manifest.config.ts (static
 * broad browse-path match — see the rationale there and in
 * docs/architecture.md). Keep this file a thin bootstrapper; actual
 * enhancements live in their own modules under src/content/.
 */
if (isJiraPage()) {
  initStarButtonFeature();
}