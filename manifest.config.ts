import { defineManifest } from '@crxjs/vite-plugin';
import pkg from './package.json' with { type: 'json' };

/**
 * Every file path referenced by this manifest. Passed explicitly as
 * defineManifest's type argument: the plugin's `ManifestFilePath<T>` is a
 * conditional type whose array-element positions (content_scripts[].js) are
 * not inferred into T, so listing the paths here keeps all of them — icons,
 * background worker, options page, and content script — checked against the
 * same literal union.
 */
type ManifestPaths =
  | 'public/icons/icon-16.png'
  | 'public/icons/icon-32.png'
  | 'public/icons/icon-48.png'
  | 'public/icons/icon-128.png'
  | 'src/background/index.ts'
  | 'src/options/index.html'
  | 'src/content/index.ts';

export default defineManifest<ManifestPaths>({
  manifest_version: 3,
  name: 'Jira Favorites',
  description: pkg.description,
  version: pkg.version,
  icons: {
    16: 'public/icons/icon-16.png',
    48: 'public/icons/icon-48.png',
    128: 'public/icons/icon-128.png',
  },
  action: {
    default_icon: {
      16: 'public/icons/icon-16.png',
      32: 'public/icons/icon-32.png',
    },
  },
  // The favorites list doubles as the options page; clicking the toolbar
  // action opens it in a tab (see src/background/index.ts).
  options_page: 'src/options/index.html',
  background: {
    service_worker: 'src/background/index.ts',
    type: 'module',
  },
  // Unlike signals-notebook-extension (whose target hosts are user-configured
  // at runtime and therefore registered dynamically via
  // chrome.scripting.registerContentScripts()), Jira instances live on
  // arbitrary user-controlled domains that are only identifiable at runtime —
  // the content script checks for Jira's `application-name` meta tag and
  // exits on non-Jira pages. Broad static matches keep the "star on any Jira
  // instance" behavior without a per-host grant flow. Two patterns cover
  // both URL schemes: the classic `/browse/<KEY>` (and Jira Server) plus the
  // new Cloud `/jira/browse/<KEY>` work-item URLs. See docs/architecture.md.
  content_scripts: [
    {
      matches: ['*://*/browse/*', '*://*/*/browse/*'],
      match_about_blank: true,
      all_frames: true,
      run_at: 'document_idle',
      js: ['src/content/index.ts'],
    },
  ],
  permissions: ['storage'],
});