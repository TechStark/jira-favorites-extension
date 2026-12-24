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
| `src/content` | Isolated world, statically registered against `*://*/browse/*` | Injects the star button into the Jira issue toolbar; survives SPA re-renders via a throttled MutationObserver. |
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
2. The match `*://*/browse/*` narrows injection to URLs that look like Jira
   issue views, and the content script additionally checks for Jira's
   `application-name` meta tag (`src/content/jira.ts` → `isJiraPage`) and
   exits on non-Jira pages.
3. Tradeoff: the extension requests access to all sites at install time. This
   is accepted deliberately — it matches the published extension's existing
   behavior and review history. If broad host permissions ever become a
   problem, the migration path is signals-notebook-extension's pattern:
   `optional_host_permissions` + dynamic registration + a host manager in the
   options page.

Keep this decision documented when touching manifest permissions — don't
add a second, narrower static match without also removing the `isJiraPage`
guard's rationale.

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

Jira (both Cloud and Server) re-renders the issue view on client-side
navigation. `src/content/starButton.ts` is therefore idempotent
(check-before-create) and re-checked through a throttled MutationObserver that
fires on URL change or when the previously injected button gets detached.

Unlike signals-notebook-extension — which mounts its UI into an isolated
Shadow DOM host on `document.documentElement` — the star button must live
inside Jira's own toolbar DOM to look native, so it uses the page's AUI button
classes and is never wrapped in a shadow root.

## UI stack

`options/` is rendered with React + antd (v6, CSS-in-JS — no separate
stylesheet import; CSS-module `.less` files are used only for the few local
styles antd doesn't cover). Each page has its own `main.tsx` entry calling
`createRoot`. This is a deliberate choice for the standalone extension page
only — `content/` and `background/` remain plain TypeScript/DOM. Pulling
React into `content/` is a separate decision with different tradeoffs
(bundle size injected into every matching page) and hasn't been made.