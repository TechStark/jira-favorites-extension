# Contributing

Development setup and guidelines for Jira Favorites.

## Project Structure

```
src/
  background/    # Service worker: orchestration only (opens the favorites list on action click)
  content/       # Content script injected into Jira issue pages (isolated world)
  options/       # The favorites list page — doubles as the options page (React + antd)
  shared/        # Cross-context code: storage wrapper, favorites service, Jira API client, types
public/          # Static assets (icons referenced by the manifest)
images/          # Design source assets (PSD, master icon)
docs/            # Architecture and design notes
```

## Development

```bash
pnpm install
pnpm dev        # Vite dev server, builds to dist/ in watch mode
pnpm build      # TypeScript check + production build
pnpm test       # Run tests with vitest
pnpm test:watch # Test watch mode
```

## Loading the Extension

1. Go to `chrome://extensions`
2. Enable "Developer mode"
3. Click "Load unpacked" and select the `dist/` directory
4. Open any Jira issue page (Cloud or Server) — the star button appears in the issue toolbar. The favorites list opens from the toolbar action icon.

The content script only activates on pages that (a) match `*://*/browse/*` and (b) identify themselves as JIRA via the `application-name` meta tag, so loading the extension on unrelated sites is harmless.

## Architecture

Each directory under `src/` is a distinct runtime context:

- **background/** — service worker for orchestration only
- **content/** — isolated-world script declared statically in `manifest.config.ts`
- **options/** — standalone HTML document with React + antd (the favorites list)
- **shared/** — the only code imported across contexts

Cross-context imports go through `@shared/*` (aliased to `src/shared`).

See [docs/architecture.md](docs/architecture.md) for detailed design notes, including why the content-script match is static here while signals-notebook-extension registers its script dynamically.

## Code Style

- No linting/formatting setup yet — follow existing patterns (a `.prettierrc` is kept for editor use only)
- Add tests alongside the module they cover, in `*.test.ts` files

## Testing

Tests use [vitest](https://vitest.dev/). Run with:

```bash
pnpm test
```

CI runs tests before build.

## Release Process

1. Update `version` in `package.json` — it is the single source of truth; the manifest version is derived from it at build time
2. Run `pnpm build`
3. ZIP the `dist/` folder
4. Upload the ZIP from the Chrome Web Store Developer Dashboard