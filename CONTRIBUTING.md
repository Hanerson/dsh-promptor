# Contributing

Thanks for taking a look. This is a small, dependency-light plugin; contributions that keep it that way are welcome.

## Development loop

```sh
pnpm install          # the host half imports @deepseek-ai/schemastery
pnpm check            # static checks, the same set CI runs
```

There is no build step. `index.js` is the host half (Node ESM), `client.js` is the client half (a plain browser module registered through `window.__ModuleLoader__`), and `client.js` is therefore written in `React.createElement`, not JSX.

To try a change end to end:

1. Install the directory as a bundle (`Settings → Plugins → Add plugin`, or `plugin_manager install_bundle <absolute path>`). Installing a local directory links it, so file edits apply to the next load.
2. Refresh the page to pick up `client.js`; toggle the `promptor` row to reload the host half after an `index.js` change.
3. Exercise the button, the review card (adopt + undo), and the settings page (change a value, save, confirm the next rewrite uses it).

## Conventions

- **Commits**: [Conventional Commits](https://www.conventionalcommits.org/) — `feat:`, `fix:`, `docs:`, `chore:`, `refactor:`. Body explains *why*.
- **Config fields** must be `.volatile()`, or DSH will not list the entry in its settings form.
- **User-visible text** goes through the client locale dictionaries (`locale` namespace `promptor` in `client.js`), not inline strings.
- **The model contract** (`sections`, `changes`, `terms`, `questions`) is what makes "what changed" trustworthy. If you change it, update `SYSTEM_PROMPT`, `normalizeReview`, the client renderer, and the docs together.

## Reporting bugs

Include: DSH version, the profile name, the draft text (or a minimal version of it), what the card showed, and the browser console error if the slot went blank — a crashed slot entry renders as an empty element on purpose.

## Release

1. Bump `version` in `package.json`, add a `CHANGELOG.md` section.
2. `git commit -m "chore(release): vX.Y.Z"`.
3. `git tag -a vX.Y.Z -m "promptor X.Y.Z" && git push origin main --tags`.
