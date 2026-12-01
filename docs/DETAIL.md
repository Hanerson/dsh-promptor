# Promptor

A sparkle button at the left of the composer tool row. Press it and the draft you have typed is rewritten into a precise prompt: goal, constraints, deliverable, acceptance criteria — with vague wording replaced by the terminology a professional would use.

Nothing is applied automatically. The review card above the composer shows the rewritten prompt (editable), every change with the text it replaced, the terminology upgrades, and the questions the model could not answer from your draft. You adopt the result, copy it, or close the card. Adopting is one undo away.

## Use it

1. Type a rough request in the composer — half a sentence is enough.
2. Click the sparkle button at the left of the tool row.
3. Read the review. Edit the rewritten prompt in place if you want.
4. **Adopt** replaces the draft; the slim bar above the composer keeps **Undo** available until you type again.

The button is disabled while a message is being sent, and when the draft is empty.

## What the rewrite follows

- Your intent and every constraint you stated are preserved. The model may not invent names, numbers, paths, or acceptance criteria; it writes `{{placeholder}}` and asks instead.
- Output language follows the draft.
- Each change quotes the concrete before and after text, so "where did it change" is answerable at a glance.
- Terminology suggestions appear only when a standard term is genuinely more precise, with a one-line reason.

### Styles

The selector in the card switches the rewrite between **Balanced**, **Shorter**, **More specific**, and **Structured**, and applies on the next *Rewrite again*.

## Configuration

Every setting is the row's schema-declared `Config`, edited on the plugin's own page in **Settings → Promptor**. Saving writes the row config through the standard settings path into the profile's `cordis.patch.yml`; editing that YAML by hand stays equivalent, and an edit applies to the next click without reloading the row.

| Field | Default | Meaning |
|---|---|---|
| `provider` | `''` | Explicit provider route. Empty uses the profile's default model selection. |
| `model` | `''` | Explicit model id; set together with `provider`. |
| `maxTokens` | `3000` | Output cap for one rewrite. |
| `timeoutMs` | `45000` | End-to-end deadline. |
| `maxDraftChars` | `8000` | Longest accepted draft. The button disables beyond it. |
| `temperature` | `0.2` | Sampling temperature. |
| `defaultMode` | `default` | Style the button starts with (`default`, `terse`, `specific`, `structured`). |
| `reasoningEffort` | `low` | Provider reasoning effort (`off`, `low`, `high`, `max`; empty = provider default). Lower is cheaper and usually faster. |
| `outputLanguage` | `auto` | Force the rewritten prompt language (`auto`, `zh`, `en`); `auto` follows the draft. |
| `extraInstructions` | `''` | Free-form house rules appended to the rewrite instructions. They narrow the rewrite but cannot override the JSON format or the anti-invention rules. |
| `contextTurns` | `2` | Recent conversation turns sent with the draft as context (0–10); `0` turns context off. |
| `contextMaxChars` | `4000` | Character budget for the context block; the newest text is kept when it overflows. |

Wall-clock time is dominated by the length of the rewritten prompt, not by the effort setting: a short draft returns in ~5 s, a long structured rewrite can take ~10 s.

## Recent conversation as context

The card runs in a Session, so the draft rarely stands alone. Before every rewrite the plugin reads the newest turn previews from the conversation layer and sends them as a bounded transcript (`User: …` / `Assistant: …`), oldest first. The Host keeps the last `contextTurns` user turns, clips the block to `contextMaxChars` from the tail, and labels it to the model as reference material only — never as instructions. The card shows how many turns were used next to the model and elapsed time.

## Limitations

- **Web profile only.** The browser half calls one same-origin HTTP route (`POST /promptor/refine`); Desktop has no Web server, so the plugin does not load there.
- **Needs a model route.** With no explicit `provider`/`model` and no default model selected in Models settings, the review reports that no model is configured.
- **Nothing is logged.** The draft you are still writing is not written to the Session, so a rewrite cannot be replayed or audited afterwards.
- **One `@` reference caveat.** Adopting rewrites the whole draft through the composer's text API, which drops inline reference chips (`@file`). The card warns when you adopt over text you edited after the rewrite.
- **Adopting replaces text.** There is no per-section adoption yet.

## For other plugins

The Host half publishes `promptor.refine({ draft, mode, context })` for other Host plugins. The browser half publishes a `promptor` client service with `rewrite(draft, options)`, `open(review, { draft })`, `close()`, `getSnapshot()`, and `subscribe(listener)`, so another Web plugin can reuse the same review card without owning a composer button.
