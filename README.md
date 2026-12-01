# Promptor

**Rewrite the composer draft into a precise prompt — and see exactly what changed before you send it.**

[![CI](https://github.com/Hanerson/dsh-promptor/actions/workflows/ci.yml/badge.svg)](https://github.com/Hanerson/dsh-promptor/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-brightgreen.svg)](LICENSE)
[![Node](https://img.shields.io/badge/node-%3E%3D20-3c873a.svg)](package.json)
[![DeepSeek Harness plugin](https://img.shields.io/badge/DeepSeek%20Harness-plugin-4c6ef5.svg)](https://github.com/deepseek-ai/deepseek-harness)

Promptor is a [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) plugin. It adds one sparkle button beside the composer: press it and the draft you have typed is rewritten into a prompt an assistant can actually act on — goal, context, constraints, deliverable, acceptance criteria — with vague wording replaced by the terminology a professional would use.

The rewrite is never applied behind your back. It arrives as a review card above the composer: the rewritten prompt (editable), every change with the text it replaced and one line of reasoning, the terminology upgrades, and the questions the model could not answer from your draft. Adopt it, copy it, or close the card. Adopting is one undo away.

```
┌─ Prompt review ─────────────────────────────────────────── ✕ ┐
│  Rewritten prompt (editable)                                 │
│  ─────────────────────────────────────────────────────────   │
│  Changes · 4                                                 │
│  + Added "acceptance criteria": makes completion testable    │
│  ~ Constraint: "faster" → "p95 < 200 ms"                     │
│  ~ Term: "some caching" → "two-tier cache (local + Redis)"   │
│  − Removed: background unrelated to the goal                 │
│  ─────────────────────────────────────────────────────────   │
│  [ Adopt ]  [ Copy ]  [ Rewrite again ]              [ Undo ]│
└──────────────────────────────────────────────────────────────┘
```

## Why

Most "my prompt is bad" problems are missing structure, not missing effort. You do not need to learn a prompt framework to type a request, and you should not have to guess which term a senior engineer would use. Promptor does the translation, then shows its work so you keep control:

- **Nothing is auto-applied.** The draft is untouched until you press Adopt.
- **Every change is quoted.** "Improved clarity" is not a change; the model must show the before and after text.
- **Nothing is invented.** Missing facts become `{{placeholders}}` plus at most two questions — never fabricated file paths, numbers, or requirements.
- **It knows where you are.** The rewrite receives the last couple of turns of the current Session, so "keep going from there" drafts name the right files, functions, and constraints.
- **The prompt and the explanation cannot drift apart.** The model returns the prompt as sections; the plugin assembles the final text from those same sections.

## Install

Requirements:

- A DeepSeek Harness installation with the **Web** GUI (`dsh web`, or `dsh --profile <name>` with a web profile). Tested against DSH `0.2.2-rc.2`.
- A model route configured in DSH (a default model, or `provider` + `model` on the plugin row).
- Node.js 20 or newer for the host half.

### From a local checkout (recommended)

```sh
pnpm install          # the host half imports @deepseek-ai/schemastery
```

Then install the directory as a bundle, either from the Settings → **Plugins** page (**Add plugin** → local directory), or from an agent session:

```
plugin_manager install_bundle <absolute path to this checkout>
```

The bundle inserts one Host row (`promptor`) and declares one `dsh.client` module. Refresh the page once; the sparkle button appears at the left of the composer tool row.

### From a bundle patch

If you prefer to compose it yourself, this is everything the bundle patch contains:

```yaml
- insert:
    - id: promptor
      name: '@local/dsh-promptor'
      config:
        maxTokens: 3000
        timeoutMs: 45000
        maxDraftChars: 8000
        temperature: 0.2
```

## Usage

1. Type a rough request in the composer. Half a sentence is enough.
2. Click the ✨ button at the left of the tool row. The button is disabled while a message is being sent, and when the draft is empty.
3. Read the review. Edit the rewritten prompt in place if you want.
4. **Adopt** replaces the draft. A slim bar keeps **Undo** available until you type again.

The style selector in the card switches the next rewrite between **Balanced**, **Shorter**, **More specific**, and **Structured**. Each rewrite shows the model and elapsed time it used.

## Configuration

Everything is edited in **Settings → Promptor** (a full settings page) and stored in the plugin row's `Config`, so the same values are visible in the profile's `cordis.patch.yml`. Changes apply on the next click — no restart, no plugin reload.

| Field | Default | Meaning |
|---|---|---|
| `provider` / `model` | empty | Explicit model route. Both empty uses the profile's default model selection. |
| `maxTokens` | `3000` | Output cap for one rewrite (256–8000). |
| `timeoutMs` | `45000` | End-to-end deadline (5000–180000). |
| `maxDraftChars` | `8000` | Longest accepted draft (500–40000); the button disables beyond it. |
| `temperature` | `0.2` | Sampling temperature (0–2). |
| `defaultMode` | `default` | Starting style: `default`, `terse`, `specific`, `structured`. |
| `reasoningEffort` | `low` | Provider reasoning effort: empty (provider default), `off`, `low`, `high`, `max`. Lower is cheaper. |
| `outputLanguage` | `auto` | Force the rewritten prompt language: `auto` (follow the draft), `zh`, `en`. |
| `extraInstructions` | empty | Your house rules, appended to the rewrite instructions. They may narrow the style but cannot override the JSON contract or the anti-invention rules. |
| `contextTurns` | `2` | Recent conversation turns sent with the draft as context (0–10); `0` turns context off. |
| `contextMaxChars` | `4000` | Character budget for that context block; the newest text is kept when it overflows. |

## How it works

Two halves in one package:

```
composer draft ──▶ [client.js] ──POST /promptor/refine──▶ [index.js] ──▶ ctx.llm
                       ▲                                      │
        review card ◀───┴──────── { sections, changes, terms, questions }
```

- **Client half** (`client.js`, plain browser module, no build step) registers a button into `conversation.input.left`, a review card into `conversation.input.dock`, and a settings page into `settings.section`. It reads and writes the draft through the slot props the composer already provides (`useInput`, `inputActions`), and reads recent turns through `useChat` / `ChatTurnNavigationIndex` to build the context block.
- **Host half** (`index.js`) exposes `POST /promptor/refine` on the Web server, calls the model through `ctx.llm.prepareCall()` → `stream()`, and normalizes the reply. Nothing about a rewrite is written to the Session log — it is a side computation over text you have not sent yet.
- **Structured contract**: the model returns `sections`, `changes`, `terms`, and `questions`. The final prompt is assembled by joining the sections, so the explanation and the prompt are always the same data.

Two design notes that took a while to get right, both documented in the code:

- The transport is a same-origin HTTP route rather than a generated Remote namespace, because a third-party bundle cannot mount one. Desktop (file://) has no Web server, which is why the plugin is Web-only.
- Every `Config` field is `.volatile()`. DSH's settings service only lists entries whose schema has a live (volatile) field; a plain schema is silently skipped. Volatile fields arrive as refs and are read with `.get()` at call time.

### For other plugins

The capability is reusable:

- Host: `ctx.get('promptor').refine({ draft, mode, context })`.
- Client: `ctx.get('promptor')` with `rewrite(draft, options)`, `open(review, { draft })`, `close()`, `getSnapshot()`, `subscribe(listener)`.

## Development

There is no build step: the host half is ESM, the client half is a plain browser module registered through `window.__ModuleLoader__`.

```sh
pnpm install
pnpm check            # static bundle checks (also what CI runs)
node --check index.js
node --check client.js
```

`pnpm check` verifies the manifest and exports, that every `Config` field is volatile, that the bundle patch matches the schema field names, the locale metadata and detail document, and the client bundle's id, slots, and `remote.settings` dependency.

Manual verification needs a running Web GUI: install the bundle, refresh, then exercise the button, the review card (adopt + undo), and the settings page (change a value, save, and confirm the next rewrite uses it).

### Release

1. Bump `version` in `package.json` and add a `CHANGELOG.md` section.
2. Commit (`feat:` / `fix:` / `docs:` / `chore:`), then tag: `git tag -a vX.Y.Z -m "promptor X.Y.Z"`.
3. Push `main` and the tag.

## Limitations

- **Web profile only.** The browser half calls a same-origin HTTP route; Desktop (file://) has no Web server.
- **Adopting replaces the whole draft.** It goes through the composer's text API, which drops inline `@` reference chips; the card warns when you adopt over text you edited after the rewrite.
- **No session record.** A rewrite is not written to the Session log, so it cannot be replayed or audited.
- **Latency follows output length**, not the effort setting: about 5 s for a short draft, about 10 s for a long structured rewrite on `deepseek-flash`.
- **No per-section adoption yet.** The section breakdown is shown, but adopting applies the whole prompt.

## Roadmap

- Adopt selected sections instead of the whole prompt.
- An agent-facing `prompt_optimize` tool over the same host operation.
- A Desktop transport.

## Contributing

Issues and pull requests are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md) for the development loop, commit style, and release steps.

## License

[MIT](LICENSE) © 2026 Hanerson

---

## 中文简介

Promptor 是 DeepSeek Harness 的提示词优化插件。输入框左侧的 ✨ 按钮会把你的草稿改写成结构完整的提示词，并在输入框上方展开复核卡片：可编辑的优化稿、逐条"原文→改写+理由"的改动清单、术语升级建议、以及需要你补充的问题（缺失信息用 `{{占位符}}` 表示，不会替你编造）。**不点"采用"绝不改动草稿，采用了还能一键撤销。**

配置在「设置 → 提示词优化」里：模型路由、输出上限、超时、草稿上限、温度、默认风格、推理强度、输出语言、附加要求，改完下一次点击即生效。

仅支持 Web 图形界面；采用优化稿会整段替换草稿，因此会丢掉 `@` 引用芯片；改写过程不写入会话日志。
