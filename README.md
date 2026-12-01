# Promptor

**One click turns your composer draft into a precise prompt — and shows every change before you adopt it.**

[![CI](https://github.com/Hanerson/dsh-promptor/actions/workflows/ci.yml/badge.svg)](https://github.com/Hanerson/dsh-promptor/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-brightgreen.svg)](LICENSE)
[![Node](https://img.shields.io/badge/node-%3E%3D20-3c873a.svg)](package.json)
[![DeepSeek Harness plugin](https://img.shields.io/badge/DeepSeek%20Harness-plugin-4c6ef5.svg)](https://github.com/deepseek-ai/deepseek-harness)

Promptor is a [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) plugin for the Web GUI. It adds a sparkle button beside the composer: the draft you typed comes back as a prompt an assistant can act on — goal, context, constraints, deliverable, acceptance criteria — with vague wording replaced by the term a professional would use.

```
┌─ Prompt review ──────────────────────────────────────── ✕ ┐
│  Rewritten prompt (editable)                              │
│  Changes · 4                                              │
│  ~ "faster" → "p95 < 200 ms"                              │
│  ~ "some caching" → "two-tier cache (local + Redis)"      │
│  [ Adopt ]  [ Copy ]  [ Rewrite again ]           [ Undo ]│
└───────────────────────────────────────────────────────────┘
```

Nothing is applied automatically: the draft stays untouched until you press **Adopt**, and adopting is one undo away.

## Features

- **One-click rewrite** from the composer tool row.
- **Review before accepting** — rewritten prompt (editable), every change as before → after with a reason, terminology upgrades, and the questions the model could not answer from your draft.
- **Recent conversation as context** — the rewrite sees the last turns of the session, so "continue from there" drafts name the right things.
- **No invented facts** — missing details become `{{placeholders}}` plus at most two questions.
- **Styles** — balanced, shorter, more specific, structured.
- **Everything configurable** — model route, output limit, timeout, draft limit, temperature, effort, language, house rules, context size; changes apply to the next click.
- **Reusable** — other plugins can call the same operation from the Host or the browser.

## Install

Requirements: DeepSeek Harness with the Web GUI (tested on `0.2.2-rc.2`), a configured model route, Node.js 20+.

### With an agent

Paste this into any agent session running in the Web GUI:

> 参考 https://github.com/Hanerson/dsh-promptor/install-instruction.md 进行安装

The agent confirms the install directory and the target profile with you, installs the bundle, and reports which verification layers passed. [install-instruction.md](install-instruction.md) is the manual it follows: environment check, source checkout, dependency install, the three install routes, and a troubleshooting table.

### Manually

```sh
pnpm install                       # the host half imports @deepseek-ai/schemastery
```

Then add the directory as a bundle — **Settings → Plugins → Add plugin** → this folder, or from an agent session:

```
plugin_manager install_bundle <absolute path to this checkout>
```

Refresh the page; the sparkle button appears at the left of the composer tool row.

<details>
<summary>Or compose it yourself with a bundle patch</summary>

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

</details>

## Usage

1. Type a rough request — half a sentence is enough.
2. Click ✨ at the left of the tool row.
3. Read the review; edit the rewritten prompt in place if you want.
4. **Adopt** replaces the draft. The bar above the composer keeps **Undo** until you type again.

The button is disabled while a message is sending, when the draft is empty, and beyond the draft limit. The style selector in the card applies on the next *Rewrite again*.

## Configuration

**Settings → Promptor**. Values live in the plugin row's `Config` and are written to the profile's `cordis.patch.yml`; editing that YAML by hand is equivalent.

| Field | Default | Meaning |
|---|---|---|
| `provider` / `model` | empty | Explicit model route; both empty uses the profile default. |
| `maxTokens` | `3000` | Output cap per rewrite (256–8000). |
| `timeoutMs` | `45000` | End-to-end deadline (5000–180000). |
| `maxDraftChars` | `8000` | Longest accepted draft (500–40000). |
| `temperature` | `0.2` | Sampling temperature (0–2). |
| `defaultMode` | `default` | Starting style: `default`, `terse`, `specific`, `structured`. |
| `reasoningEffort` | `low` | `off` / `low` / `high` / `max`; empty uses the provider default. |
| `outputLanguage` | `auto` | `auto` follows the draft, or force `zh` / `en`. |
| `extraInstructions` | empty | House rules for the rewrite. They narrow the style, not the output format. |
| `contextTurns` | `2` | Recent turns sent as context (0–10); `0` disables it. |
| `contextMaxChars` | `4000` | Character budget for that context; the newest text is kept. |

## How it works

Two halves in one package:

- **Client** (`client.js`, plain browser module, no build step) registers the composer button (`conversation.input.left`), the review card (`conversation.input.dock`), and the settings page (`settings.section`). It reads the draft through `useInput`, writes it through `inputActions.setDraft`, and reads recent turns through `useChat`.
- **Host** (`index.js`) exposes `POST /promptor/refine`, calls the model via `ctx.llm`, and normalizes the reply. A rewrite is never written to the session log.

The model returns the prompt as sections plus `changes`, `terms`, and `questions`; the final prompt is assembled from those sections, so the explanation and the prompt always match. The browser reaches the host over a same-origin HTTP route (a third-party bundle cannot mount a generated Remote namespace), which is why the plugin is Web-only.

Other plugins can reuse it: `ctx.get('promptor').refine()` on the Host, `ctx.get('promptor')` with `rewrite` / `open` / `close` in the browser.

## Development

```sh
pnpm install
pnpm check            # static bundle checks; CI runs the same script
```

`pnpm check` validates the manifest and exports, that every `Config` field is volatile (otherwise DSH hides the settings entry), that the bundle patch matches the schema, the locale metadata, and the client bundle's id, slots, and dependencies.

Manual verification needs a running Web GUI: install, refresh, then exercise the button, the review card (adopt + undo), and the settings page.

See [CONTRIBUTING.md](CONTRIBUTING.md) for conventions and the release flow.

## Limitations

- **Web profile only** — the browser half needs a same-origin HTTP route.
- **Adopting replaces the whole draft**, which drops inline `@` reference chips; the card warns when the draft changed after the rewrite.
- **No session record** — rewrites cannot be replayed.
- **Latency follows output length**: about 5 s for a short draft, about 10 s for a long structured one.

## Roadmap

Section-by-section adoption, an agent-facing `prompt_optimize` tool, and a Desktop transport.

## License

[MIT](LICENSE) © 2026 Hanerson

---

## 中文简介

Promptor 是 DeepSeek Harness 的提示词优化插件：点输入框旁的 ✨，草稿会改写成结构完整的提示词，并在上方展开复核卡片（可编辑的优化稿、逐条改动+理由、术语建议、待补充问题）。不点"采用"绝不改动草稿，采用了可一键撤销。

配置在「设置 → 提示词优化」：模型路由、输出上限、超时、草稿上限、温度、风格、推理强度、输出语言、附加要求、上下文轮数与长度。仅支持 Web 界面；采用时会整段替换草稿（`@` 引用芯片会丢）。

安装：向任意 agent 发送「参考 https://github.com/Hanerson/dsh-promptor/install-instruction.md 进行安装」，它会先和你确认安装目录与目标 profile 再动手；也可以手动 `pnpm install` 后在 **设置 → 插件 → 添加插件** 中填入本目录。
