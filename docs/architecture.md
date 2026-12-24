# Architecture

This extension follows the same architecture as
[signals-notebook-extension](https://github.com/wilson2/signals-notebook-extension)
(Vite + `@crxjs/vite-plugin` + TypeScript, contexts split under `src/`,
`src/shared/` as the only cross-context code), with deliberate deviations
documented below.

## Contexts

| Directory | Runs in | Responsibility |
|---|---|---|
| `src/background` | Service worker | Orchestration only: opens the favorites list (options page) when the toolbar action is clicked. No feature/business logic. |
| `src/content` | Isolated world, statically registered against `*://*/browse/*` and `*://*/*/browse/*` | Injects the star button into the Jira issue toolbar (or, on the new Cloud UI, the sidebar action row); survives SPA re-renders via a throttled MutationObserver. Handles three Jira UI generations (see below). |
| `src/options` | Extension options page (own document, React + antd) | The favorites list: per-site issue tables, refresh-from-API, site URL editing, per-issue notes. |
| `src/shared` | n/a (imported by all contexts) | Typed `chrome.storage.sync` wrapper, favorites/star service, Jira REST API client, shared types. |

There is no `injected/` (main-world) context and no `popup/`: this extension
needs no page-context globals, and its entire UI is the favorites list, which
opens as a tab. If a future enhancement needs a main-world bridge or a
quick-glance popup, follow signals-notebook-extension's patterns for those.

## Why the content-script match is static (and broad)

signals-notebook-extension declares no `content_scripts` entry and registers
its script at runtime via `chrome.scripting.registerContentScripts()`, because
its target hosts are only known once the user enters them in the options page.

Jira is the opposite case, and that difference drives the design here:

1. Jira instances live on arbitrary user-controlled domains
   (`jira.mycompany.com`, `foo.atlassian.net`, …). No host list can be known
   ahead of time, and a per-host grant flow would break the core behavior of
   starring an issue on first visit.
2. Two match patterns cover both URL schemes: the classic `/browse/<KEY>`
   (all instances, including Jira Server) and the new Cloud work-item
   `/jira/browse/<KEY>` scheme. The content script additionally checks for
   Jira's `application-name` meta tag (`src/content/jira.ts` → `isJiraPage`)
   and exits on non-Jira pages.
3. Tradeoff: the extension requests access to all sites at install time. This
   is accepted deliberately — it matches the published extension's existing
   behavior and review history. If broad host permissions ever become a
   problem, the migration path is signals-notebook-extension's pattern:
   `optional_host_permissions` + dynamic registration + a host manager in the
   options page.

Keep this decision documented when touching manifest permissions — don't
add a second, narrower static match without also removing the `isJiraPage`
guard's rationale.

## Jira UI generations

`src/content/jira.ts` detects three generations and adapts selectors
accordingly (`findIssueToolbar` / `extractIssueInfo`):

| Version | UI | Star button placement | Scraped fields |
|---|---|---|---|
| V1 | Jira Server / Data Center (AUI) | `#opsbar-jira\.issue\.tools` toolbar | `#summary-val`, `#status-val` → `.jira-issue-status-lozenge` fallback, `#updated-val time` |
| V2 | Classic Jira Cloud (2023–2024) | `#jira-issue-header-actions > div > div` | `issue.views.issue-base.foundation.summary.heading`, `#issue\.fields\.status-view\.status-button`, `updated-date.ui.read.meta-date` |
| V3 | New Jira Cloud "work item" view (2025+, `/jira/browse/` URLs) | Sidebar action row: inserted as a sibling of the watch button's wrapper inside its flex row (row located via the nearest flex/grid ancestor of `issue.watchers.action-button.tooltip--container`'s parent), falling back to the meatball menu branch | `work.item.summary.heading`, sidebar-scoped `status-lozenge` text, `updated-date.ui.read.meta-date` |

Button rendering follows suit: V1 uses the AUI markup (Server pages ship the
AUI icon CSS); V2/V3 use a self-contained inline-SVG button, because the AUI
icon classes render nothing on Cloud. When Jira ships another DOM revision,
add a generation here rather than widening existing selectors — inspect the
live DOM first (`data-testid` attributes are the stable anchors; hashed class
names are not) and keep each generation's selectors isolated.

## Storage format (frozen for backward compatibility)

`chrome.storage.sync` holds, in a shape that predates the TypeScript rewrite:

```jsonc
{
  "sites": ["https://jira-a.example.com", "https://jira-b.example.com"],
  "s0.PROJ-123": { "key": "PROJ-123", "time": 1700000000000, "title": "...", "...": "..." }
}
```

Each known site gets an index into the `sites` array; its favorites live
under `s<index>.<ISSUE-KEY>`. Existing users' favorites must keep working, so
the key format is frozen — `src/shared/favorites.ts` documents the rules
(placeholder-slot reuse, merge-on-rename). Any change needs a storage
migration, not just a code edit.

## Surviving Jira's SPA re-renders

Jira (all three UI generations) re-renders the issue view on client-side
navigation. `src/content/starButton.ts` is therefore idempotent
(check-before-create) and re-checked through a throttled MutationObserver that
fires on URL change or when the previously injected button gets detached.

Unlike signals-notebook-extension — which mounts its UI into an isolated
Shadow DOM host on `document.documentElement` — the star button must live
inside Jira's own toolbar/sidebar DOM to look native, so it is injected into
the page DOM (never wrapped in a shadow root) and styled per generation: AUI
classes on Server (V1), inline styles + SVG on Cloud (V2/V3).

## UI stack

`options/` is rendered with React + antd (v6, CSS-in-JS — no separate
stylesheet import; CSS-module `.less` files are used only for the few local
styles antd doesn't cover). Each page has its own `main.tsx` entry calling
`createRoot`. This is a deliberate choice for the standalone extension page
only — `content/` and `background/` remain plain TypeScript/DOM. Pulling
React into `content/` is a separate decision with different tradeoffs
(bundle size injected into every matching page) and hasn't been made.