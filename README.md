# Jira Favorites

A Chrome extension that lets you add Jira issues to favorites and sync them among your devices (via `chrome.storage.sync`).

## Installation

[Install from the Chrome Web Store](https://chrome.google.com/webstore/detail/jira-favorites/ichkpfkanonmdnheglakiapmjmjhpmme)

To load from source instead, see [CONTRIBUTING.md](CONTRIBUTING.md).

## Usage

1. Open any issue in Jira — Jira Cloud (including the new `/jira/browse/` work-item view) and Jira Server/Data Center (on-prem) are all supported.
2. Click the star button in the issue toolbar (or press <kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>F</kbd>) to add or remove the favorite.
3. Click the extension icon in the toolbar to open the favorites list. It groups your favorites by Jira site and shows starred time, issue key, title, status, updated time, assignee, reporter, and a per-issue note. The refresh button re-fetches issue info from the Jira REST API; the site URL is inline-editable (renaming a site merges its favorites into another entry).

## Development

```bash
pnpm install
pnpm dev        # vite dev server, builds to dist/ in watch mode
pnpm build      # TypeScript check + production build
pnpm test       # vitest
```

For the architecture, see [docs/architecture.md](docs/architecture.md).

---

_For development setup, project structure, and the release process, see [CONTRIBUTING.md](CONTRIBUTING.md)._