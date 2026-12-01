# Changelog

All notable changes to this plugin are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow
[Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## 1.1.0 — 2026-12-01

### Added

- **Recent conversation as context.** The rewrite now receives the last N turns of the current Session, so "continue what we were doing" drafts can name the right things. The composer forwards the newest turn previews; the Host applies `contextTurns` (default 2) and `contextMaxChars` (default 4000), keeping the tail when the budget is exceeded.
- Two new settings: **Context turns** (`contextTurns`, 0 disables it) and **Context budget** (`contextMaxChars`).
- The review card reports how many turns of context the rewrite used, next to the model and elapsed time.
- `normalizeContext()` also accepts a plain string from third-party callers, and the Host service contract stays the same signature.

### Changed

- The model-visible user message now carries an optional `Context from the conversation so far` block, introduced as reference material only ("use it to name things correctly; never invent from it").

## 1.0.0 — 2026-12-01

First public release. The feature set below is the same one that shipped as
0.1.0 into a local profile; 1.0.0 adds the project scaffolding a public release
needs and a check that runs in CI.

### Added

- `LICENSE` (MIT), `CONTRIBUTING.md`, `.editorconfig`, and a full README with
  install, usage, configuration, architecture, and limitations.
- GitHub Actions CI: syntax checks for both halves plus `scripts/check.mjs`
  (`pnpm check`), which validates the manifest and exports, that every `Config`
  field is volatile, that the bundle patch matches the schema field names, the
  locale metadata and detail document, and the client bundle's id, slots, and
  `remote.settings` dependency.
- Package metadata: license, author, repository, homepage, bugs, keywords,
  engines, and a `check` script.

### Changed

- Version `0.1.0` → `1.0.0` to mark the first supported release.

## 0.1.0 — 2026-12-01

### Added

- **Composer button** (`conversation.input.left`): rewrites the current draft into a precise prompt. Disabled on an empty draft, while a message is sending, and beyond the configured draft limit.
- **Review panel** (`conversation.input.dock`): editable rewritten prompt, per-change before → after with reasons, terminology upgrades, open questions, and the section breakdown with kept/rewritten/added provenance. Nothing is applied until adopted; adopting is one undo away.
- **Styles**: balanced, shorter, more specific, structured — selectable per rewrite and as the starting default.
- **Settings page** (`settings.section`): provider, model, output limit, timeout, draft limit, temperature, starting style, reasoning effort, output language, and free-form house rules. Values live in the plugin row's `Config` and are written through the standard settings path into the profile patch.
- **Structured rewrite contract**: the model returns sections, changes, terms, and questions as JSON; the final prompt is assembled from the sections, so the "what changed" account and the prompt can never drift apart.
- **Anti-invention rules**: missing facts become `{{placeholders}}` plus at most two questions instead of invented requirements.
- **Host service**: `ctx.get('promptor').refine({ draft, mode, context })` for other Host plugins.
- **Client service**: `ctx.get('promptor')` with `rewrite`, `open`, `close`, `getSnapshot`, `subscribe` for other Web plugins.
- Locale dictionaries (en, zh), plugin icon, and the detail document on the plugin page.

### Known limitations

- Web profile only: the browser half talks to `POST /promptor/refine`, and Desktop (file://) has no Web server.
- Adopting rewrites the whole draft through the composer text API, which drops inline `@` reference chips.
- Nothing about a rewrite is written to the Session log, so rewrites cannot be replayed.
- Latency is dominated by rewritten-prompt length: about 5 s for a short draft, about 10 s for a long structured one.
