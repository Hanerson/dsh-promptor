# dsh-promptor

Promptor adds one sparkle button to the DSH composer. It rewrites the draft into a precise prompt, explains every change, and lets you adopt the result — or walk away.

- Button slot: `conversation.input.left`
- Review card slot: `conversation.input.dock`
- Host route: `POST /promptor/refine`, backed by `ctx.llm`

Read [docs/DETAIL.md](docs/DETAIL.md) for behavior, configuration, and limitations.

## Install

```
plugin_manager install_bundle <absolute path to this directory>
```

The bundle inserts one Host row (`promptor`) and declares one `dsh.client` module, so the Web profile loads both halves after the page is refreshed.

The Host half imports `@deepseek-ai/schemastery` (the DSH `Config` schema library, pinned to the same 3.19.0 the CLI uses), so this directory needs its own `node_modules`: run `pnpm install` here before installing the bundle elsewhere.

Settings live in the row's `Config` and are edited in **Settings → Plugins → Promptor**, not in this file.

Every Config field is `.volatile()` on purpose: DSH's settings service skips an entry whose schema has no volatile field (`volatileForm` in the settings package), so a plain schema silently never shows up in the form. Volatile fields arrive at `apply()` as refs — read them with `.get()` at call time.
