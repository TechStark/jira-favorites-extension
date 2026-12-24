# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
pnpm install
pnpm dev        # vite dev server, builds to dist/ in watch mode
pnpm build      # tsc --noEmit then vite build
pnpm test       # vitest run (CI runs this before build)
pnpm test:watch # vitest watch mode
```

There is no lint or format setup yet (`.prettierrc` is kept for editors only). Don't invent commands for them. Tests live alongside the module they cover as `*.test.ts` (see `vitest.config.ts`).

Load the extension in Chrome via `chrome://extensions` → enable Developer mode → "Load unpacked" → select `dist/`. The content script only does anything on pages matching `*://*/browse/*` that identify as JIRA via the `application-name` meta tag.

## Architecture

Chrome MV3 extension. It mirrors the architecture of `signals-notebook-extension` (same owner): Vite + `@crxjs/vite-plugin` + TypeScript, contexts split under `src/<context>/`, `src/shared/` as the only cross-context code. Two decisions deviate from that project on purpose — don't "fix" them back without re-reading the rationale in `docs/architecture.md`.

### The content script is statically declared, not dynamically registered

signals-notebook-extension has no `content_scripts` manifest entry and registers its script at runtime against user-configured hosts, because its target domains are unknown until configured. Jira is the inverse: instances live on arbitrary domains, so this extension declares one static broad match (`*://*/browse/*`) in `manifest.config.ts` and gates on Jira's `application-name` meta tag in `src/content/index.ts`. The broad match is a deliberate, documented tradeoff (all-sites access at install) that preserves the published extension's behavior — see `docs/architecture.md` ("Why the content-script match is static (and broad)"). Because the script is manifest-declared, `@crxjs/vite-plugin` processes it directly: there is no esbuild `dynamic-scripts` plugin or dev-reload virtual module like signals-notebook-extension has — crxjs's own dev reload covers manifest content scripts.

### The storage shape is frozen

`chrome.storage.sync` keeps the pre-rewrite shape: a `sites: string[]` array plus favorites under `s<siteIndex>.<ISSUE-KEY>` keys (placeholder `""` slots get reused; renaming a site merges entries — all in `src/shared/favorites.ts`). Existing users' favorites must keep working; changing the format requires a migration, not just a code edit.

### Context boundaries (`src/<context>/`)

- **`background/`** — service worker. Orchestration only: opens the options page (the favorites list) on toolbar-action click. No feature/business logic — it's non-persistent and gets killed/woken by Chrome at will.
- **`content/`** — isolated world, statically registered. Entry point (`index.ts`) stays a thin bootstrapper; feature logic lives in sibling modules (`starButton.ts`, `jira.ts`). Must stay idempotent (check-before-create) and MutationObserver-guarded — Jira is a SPA that re-renders the issue view. `jira.ts` detects three Jira UI generations (V1 Server/AUI, V2 classic Cloud, V3 new Cloud "work item" view incl. `/jira/browse/` URLs) and keeps their selectors isolated — when Jira ships a DOM revision, add a generation instead of widening existing selectors (see docs/architecture.md).
- **`options/`** — the favorites list, which doubles as the options page (`options_page` in the manifest). React + antd, own HTML entry. There is no `popup/` or `injected/` context; add them following signals-notebook-extension's patterns only if a real need appears.
- **`shared/`** — the only code imported across contexts: `storage.ts` (typed `chrome.storage.sync` wrapper), `favorites.ts` (sites + favorites service, owns the key format), `jiraApi.ts` (Jira REST client), `types.ts`. Add new shared data shapes here rather than inlining ad-hoc objects in a context file.

Cross-context imports must go through `@shared/*` (aliased to `src/shared`) — configured in both `tsconfig.json` paths and `vite.config.ts` resolve.alias.

### crxjs typing gotcha: `defineManifest` needs an explicit path union

`@crxjs/vite-plugin`'s `ManifestFilePath<T>` is a conditional type that T is not inferred from at `content_scripts[].js` array-element positions. `manifest.config.ts` therefore passes the `ManifestPaths` union explicitly as `defineManifest`'s type argument. When you add a new manifest-referenced file path (icon, page, script), add it to that union too.

### No patch for `@crxjs/vite-plugin` (on ^3.0.0)

While on 2.7.1 this project carried a local patch (`patches/@crxjs__vite-plugin.patch`, wired via `patchedDependencies` in `pnpm-workspace.yaml`) making the dev-mode service-worker HMR client use `.replaceAll("__LIVE_RELOAD__", …)` instead of `.replace(…)`. The fix landed upstream in 3.0.0 (it now uses a global regex), so the patch was dropped with the upgrade. Don't re-add a patch unless downgrading below 3.0.0; if dev live-reload ever regresses, check the plugin's HMR client string replacements first.

### UI stack: React + antd, but only in `options/`

antd v6 uses CSS-in-JS (no separate stylesheet import); `ConfigProvider` wraps the page root. Local styling beyond antd uses CSS-module `.less` files (Vite handles `.module.less` natively — no loader config). `content/` and `background/` stay plain TypeScript/DOM; don't pull React into the content script without revisiting the bundle-size tradeoff documented in `docs/architecture.md`.