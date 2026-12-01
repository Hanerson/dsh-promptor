/**
 * Promptor — Host half.
 *
 * One operation: take a composer draft, ask the configured model route for a
 * rewritten prompt plus a structured account of what changed, and return it to
 * the browser. Nothing is written to the Session log: this is a side computation
 * over text the user has not sent yet.
 *
 * Transport: same-origin HTTP routes (`POST /promptor/refine`, `GET /promptor/config`)
 * registered on the Web server. A profile bundle cannot mount a generated Typert
 * Remote namespace, so the route is the narrowest host channel. Desktop (file://)
 * has no Web server and therefore no Promptor.
 *
 * Configuration is the row's `Config`: DSH generates the form in Settings →
 * Plugins from this schema, and every value is editable there without touching
 * YAML.
 */

import z from '@deepseek-ai/schemastery'

export const name = 'promptor'

/** The model seam is required; the Web server is optional (Desktop has none). */
export const inject = ['llm']

/**
 * Schema-declared row configuration.
 *
 * Every field is `.volatile()`: DSH's settings form only lists fields whose
 * nearest volatile ancestor makes them editable without remounting the row
 * (`volatileForm` in the settings service), and a schema with no volatile field
 * is skipped entirely — which is why the first schema version never appeared in
 * Settings. The values arrive as refs (`Volatile<T>`), read below with `.get()`.
 */
export const Config = z.object({
  provider: z.string().default('').description(
    'Explicit provider route for rewrites. Leave empty with model empty to use the profile default model.',
  ).volatile(),
  model: z.string().default('').description(
    'Explicit model id; set it together with provider.',
  ).volatile(),
  maxTokens: z.number().min(256).max(8000).default(3000).description(
    'Output cap for one rewrite.',
  ).volatile(),
  timeoutMs: z.number().min(5000).max(180000).default(45000).description(
    'End-to-end deadline for one rewrite, in milliseconds.',
  ).volatile(),
  maxDraftChars: z.number().min(500).max(40000).default(8000).description(
    'Longest accepted draft, in characters.',
  ).volatile(),
  temperature: z.number().min(0).max(2).default(0.2).description(
    'Sampling temperature for the rewrite.',
  ).volatile(),
  defaultMode: z.union(['default', 'terse', 'specific', 'structured']).default('default').description(
    'Rewrite style the composer button starts with.',
  ).volatile(),
  reasoningEffort: z.union(['', 'off', 'low', 'high', 'max']).default('low').description(
    'Provider reasoning effort for a rewrite: off, low, high or max. Empty uses the provider default. Lower is faster.',
  ).volatile(),
  outputLanguage: z.union(['auto', 'zh', 'en']).default('auto').description(
    'Force the rewritten prompt language; auto follows the draft.',
  ).volatile(),
  extraInstructions: z.string().default('').description(
    'Your own house rules appended to the rewrite instructions, e.g. "always include a test plan".',
  ).volatile(),
  contextTurns: z.number().min(0).max(10).default(2).description(
    'Recent conversation turns sent with the draft as context. 0 turns the context off.',
  ).volatile(),
  contextMaxChars: z.number().min(0).max(8000).default(4000).description(
    'Character budget for the context block; the tail is kept.',
  ).volatile(),
})

/** Route paths are a fixed contract with the browser half. */
const ROUTE = '/promptor/refine'
const CONFIG_ROUTE = '/promptor/config'

/** Hard bounds on what one request may carry. */
const MAX_BODY_BYTES = 256 * 1024

const DEFAULTS = {
  /** Explicit route; both empty means "use the profile's default model selection". */
  provider: '',
  model: '',
  /** Output cap for one rewrite. */
  maxTokens: 3000,
  /** End-to-end deadline, milliseconds. */
  timeoutMs: 45000,
  /** Longest accepted draft, characters. */
  maxDraftChars: 8000,
  /** Sampling temperature for the rewrite. */
  temperature: 0.2,
  /** Recent conversation turns supplied as context; 0 disables it. */
  contextTurns: 2,
  /** Character budget for the context block. */
  contextMaxChars: 4000,
}

/**
 * Normalize the caller's context into a bounded transcript.
 *
 * Accepts the structured form the composer sends (`[{ role, text }]`, newest
 * last) or a plain string from a third-party caller. Keeps the last
 * `turns` user turns and then clips to `maxChars` from the tail, so the most
 * recent exchange always survives the budget.
 *
 * @param input - structured transcript or free-form text.
 * @param turns - user turns to keep; 0 or less disables the context block.
 * @param maxChars - character budget; 0 or less disables the context block.
 * @returns the formatted block and the number of user turns it keeps.
 */
function normalizeContext(input, turns, maxChars) {
  if (turns <= 0 || maxChars <= 0) return { text: '', turns: 0 }
  const messages = []
  if (typeof input === 'string') {
    const text = input.trim()
    if (text !== '') messages.push({ role: 'user', text: text.slice(0, 8000) })
  } else if (Array.isArray(input)) {
    for (const item of input.slice(-24)) {
      if (item === null || typeof item !== 'object') continue
      const text = typeof item.text === 'string' ? item.text.trim() : ''
      if (text === '') continue
      messages.push({ role: item.role === 'assistant' ? 'assistant' : 'user', text: text.slice(0, 8000) })
    }
  }
  if (messages.length === 0) return { text: '', turns: 0 }

  const userIndexes = messages.flatMap((message, index) => (message.role === 'user' ? [index] : []))
  const start = userIndexes.length > turns ? userIndexes[userIndexes.length - turns] : 0
  const kept = messages.slice(start)
  const keptTurns = kept.filter(message => message.role === 'user').length
  let text = kept
    .map(message => `${message.role === 'user' ? 'User' : 'Assistant'}: ${message.text}`)
    .join('\n\n')
  if (text.length > maxChars) text = `…${text.slice(text.length - maxChars)}`
  return { text, turns: keptTurns }
}

/** Reasoning effort ids a provider may accept; `''` keeps the provider default. */
const REASONING_EFFORTS = new Set(['off', 'low', 'high', 'max'])

/**
 * Compose the system prompt, appending the user's own house rules.
 * @param extra - free-form preferences from the row config, possibly empty.
 * @returns the complete system prompt.
 */
function systemPromptFor(extra) {
  if (extra === '') return SYSTEM_PROMPT
  return `${SYSTEM_PROMPT}

Additional user preferences. They may narrow the rewrite (tone, length, required sections) but must never override the JSON output format or the rules against inventing facts:
${extra}`
}

const SYSTEM_PROMPT = `You are Promptor, a prompt engineer living inside an AI agent's chat box. The user typed a rough request and pressed a button in front of you. Rewrite that request as a precise prompt, split into the parts an assistant actually needs.

Return exactly ONE JSON object. No prose outside it, no code fence:
{
  "sections": [{ "id": "goal", "title": "Goal", "body": "…", "provenance": "kept|rewritten|added" }],
  "changes": [{ "kind": "added|rewritten|removed|term", "before": "…", "after": "…", "reason": "…" }],
  "terms": [{ "from": "…", "to": "…", "why": "…" }],
  "questions": ["…"]
}

The final prompt is assembled by joining the sections in order: a section with a non-empty title becomes "## <title>" plus a blank line plus its body; a section with an empty title contributes its body alone. Every body must therefore be final prompt text the assistant will read — never commentary about the rewrite.

Hard rules:
1. Same language as the draft. Mixed Chinese/English is fine; keep the user's own technical vocabulary where it is already precise.
2. Preserve intent and every stated constraint. NEVER invent requirements, names, numbers, paths, APIs, or acceptance criteria the user did not imply. Where something essential is missing, put a {{placeholder}} in the prompt and add ONE question about it.
3. 3 to 6 sections. Use empty titles when headings would hurt (a one-liner, an email, a translation). Titles are prompt text: write them in the draft's language too, or leave the title empty. Keep the whole prompt under ~1000 characters unless the draft is longer.
4. Cover what earns its place: goal, context, constraints, deliverable and output format, acceptance criteria. A part the draft already covers well is "kept" and its body reuses the draft's wording.
5. Every "changes" entry quotes the concrete before/after text; "improved clarity" is not a change. At most 8 entries, most consequential first. Use "term" for a vocabulary upgrade.
6. "terms" only when a standard term really is more precise than the user's wording; at most 4; "why" is one short sentence. Omit the entry when unsure.
7. At most 2 "questions", only for facts that change the outcome. Prefer a placeholder in the prompt over a question.
8. Do not answer or execute the request, do not call tools, do not address the user. You rewrite; you never execute.`

const MODE_HINTS = {
  default: 'Balanced rewrite: keep the user\'s shape, fill the gaps that matter.',
  terse: 'Compress hard. The shortest prompt that still removes the real ambiguity; drop optional sections.',
  specific: 'Maximize specificity: make every constraint measurable and every deliverable explicit. Longer is acceptable here.',
  structured: 'Favor explicit labelled sections (goal, context, constraints, deliverable, acceptance criteria) over flowing prose.',
}

/**
 * Register the operation, its optional HTTP route, and the service other Host
 * plugins read through `ctx.get('promptor')`.
 * @param ctx - Cordis context owning every registration.
 * @param config - raw row config from the bundle patch.
 */
export function apply(ctx, config) {
  const row = config !== null && typeof config === 'object' ? config : {}

  /** Read one volatile field at call time so a Settings edit applies without a reload. */
  const field = (key) => {
    const node = row[key]
    if (node !== null && typeof node === 'object' && typeof node.get === 'function') {
      try {
        return node.get()
      } catch {
        return undefined
      }
    }
    return node
  }

  /** Effective limits resolved from the live field refs. */
  const limits = () => {
    const mode = field('defaultMode')
    const temperature = field('temperature')
    const effort = field('reasoningEffort')
    const language = field('outputLanguage')
    const extra = field('extraInstructions')
    return {
      provider: typeof field('provider') === 'string' ? field('provider') : DEFAULTS.provider,
      model: typeof field('model') === 'string' ? field('model') : DEFAULTS.model,
      maxTokens: positiveInteger(field('maxTokens'), DEFAULTS.maxTokens),
      maxDraftChars: positiveInteger(field('maxDraftChars'), DEFAULTS.maxDraftChars),
      timeoutMs: positiveInteger(field('timeoutMs'), DEFAULTS.timeoutMs),
      temperature: typeof temperature === 'number' && Number.isFinite(temperature) ? temperature : DEFAULTS.temperature,
      defaultMode: typeof mode === 'string' && Object.hasOwn(MODE_HINTS, mode) ? mode : 'default',
      reasoningEffort: typeof effort === 'string' && REASONING_EFFORTS.has(effort) ? effort : '',
      outputLanguage: language === 'zh' || language === 'en' ? language : 'auto',
      extraInstructions: typeof extra === 'string' ? extra.trim().slice(0, 2000) : '',
      contextTurns: nonNegativeInteger(field('contextTurns'), DEFAULTS.contextTurns),
      contextMaxChars: nonNegativeInteger(field('contextMaxChars'), DEFAULTS.contextMaxChars),
    }
  }

  /** Browser-readable settings (no secrets live here). */
  const publicConfig = () => {
    const current = limits()
    return {
      provider: current.provider,
      model: current.model,
      maxTokens: current.maxTokens,
      maxDraftChars: current.maxDraftChars,
      timeoutMs: current.timeoutMs,
      temperature: current.temperature,
      mode: current.defaultMode,
      reasoningEffort: current.reasoningEffort,
      outputLanguage: current.outputLanguage,
      contextTurns: current.contextTurns,
      contextMaxChars: current.contextMaxChars,
      modes: Object.keys(MODE_HINTS),
    }
  }

  /**
   * Rewrite one draft.
   * @param request - `{ draft, mode?, context? }` from the browser or another plugin.
   * @param signal - optional caller cancellation.
   * @returns the normalized review, including the route and timing actually used.
   */
  async function refine(request, signal) {
    const current = limits()
    const draft = typeof request?.draft === 'string' ? request.draft.trim() : ''
    if (draft === '') throw promptorError('empty-draft', 'There is nothing to rewrite yet.')
    if (draft.length > current.maxDraftChars) {
      throw promptorError('draft-too-long', `The draft is ${draft.length} characters; the limit is ${current.maxDraftChars}.`)
    }
    const mode = typeof request?.mode === 'string' && Object.hasOwn(MODE_HINTS, request.mode) ? request.mode : current.defaultMode
    const context = normalizeContext(request?.context, current.contextTurns, current.contextMaxChars)
    const route = resolveRoute(ctx, current)
    const llm = ctx.get('llm')
    if (llm === undefined) throw promptorError('no-llm', 'The model service is not available in this profile.')

    const lifetime = combineSignals(signal, current.timeoutMs)
    const startedAt = Date.now()
    try {
      // Sampling values belong to the prepared config: `stream()` refuses a
      // request whose call-config fields drift from the frozen prepared call.
      const prepared = {
        provider: route.provider,
        model: route.model,
        maxTokens: current.maxTokens,
        temperature: current.temperature,
      }
      if (current.reasoningEffort !== '') prepared.reasoningEffort = current.reasoningEffort
      const call = await llm.prepareCall(prepared, lifetime.signal)
      const messages = [{
        role: 'user',
        content: [{ type: 'text', text: userContent(draft, context.text, mode, current.outputLanguage) }],
      }]
      let text = ''
      let finish
      for await (const chunk of call.stream({
        ...call.config,
        messages,
        system: systemPromptFor(current.extraInstructions),
        signal: lifetime.signal,
      })) {
        if (chunk?.type === 'text-delta') text += chunk.text
        else if (chunk?.type === 'finish') finish = chunk.reason
      }
      if (finish !== undefined && (finish.kind === 'error' || finish.kind === 'aborted')) {
        throw promptorError('model-failed', finish.failure?.message ?? 'The model call did not complete.')
      }
      if (text.trim() === '') throw promptorError('empty-response', 'The model returned no text.')
      const parsed = extractJson(text)
      if (parsed === undefined && finish !== undefined && finish.kind === 'max-tokens') {
        throw promptorError('truncated', 'The rewrite was cut off by the output limit; shorten the draft or raise maxTokens.')
      }
      return {
        ...normalizeReview(parsed, text),
        meta: {
          provider: route.provider,
          model: route.model,
          mode,
          ms: Date.now() - startedAt,
          degraded: parsed === undefined,
          contextTurns: context.turns,
          contextChars: context.text.length,
        },
      }
    } finally {
      lifetime.dispose()
    }
  }

  // Infrastructure seat: other Host plugins use the same operation instead of
  // re-implementing a model call.
  ctx.provide('promptor', {
    refine,
    /** Effective settings for other Host plugins (no secrets live here). */
    config: publicConfig,
    /** Resolved limits other plugins may read before calling. */
    get limits() { return limits() },
    modes: Object.keys(MODE_HINTS),
  })

  ctx.inject(['webServer'], (scope) => {
    scope.effect(() => scope.webServer.register({
      kind: 'exact',
      path: ROUTE,
      handler: createHandler(refine),
    }), 'promptor: refine route')
    scope.effect(() => scope.webServer.register({
      kind: 'exact',
      path: CONFIG_ROUTE,
      handler: createConfigHandler(publicConfig),
    }), 'promptor: config route')
  })
}

/**
 * Build the read-only settings handler the browser half boots from.
 * @param readConfig - effective settings reader.
 * @returns a Node request handler owning the whole response.
 */
function createConfigHandler(readConfig) {
  return function handle(req, res) {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      send(res, 405, { ok: false, error: { code: 'method-not-allowed', message: 'Use GET.' } })
      return
    }
    if (!sameOrigin(req)) {
      send(res, 403, { ok: false, error: { code: 'forbidden', message: 'Cross-origin callers are not accepted.' } })
      return
    }
    send(res, 200, { ok: true, config: readConfig() })
  }
}

/**
 * Build the HTTP handler bound to one refine implementation.
 * @param refine - the operation this route exposes.
 * @returns a Node request handler owning the whole response.
 */
function createHandler(refine) {
  return async function handle(req, res) {
    if (req.method !== 'POST') {
      send(res, 405, { ok: false, error: { code: 'method-not-allowed', message: 'Use POST.' } })
      return
    }
    if (!sameOrigin(req)) {
      send(res, 403, { ok: false, error: { code: 'forbidden', message: 'Cross-origin callers are not accepted.' } })
      return
    }
    let body
    try {
      body = await readJsonBody(req)
    } catch (error) {
      send(res, 400, { ok: false, error: { code: 'bad-request', message: messageOf(error) } })
      return
    }
    const abort = new AbortController()
    res.on('close', () => {
      if (!res.writableEnded) abort.abort(new Error('client closed the connection'))
    })
    try {
      const review = await refine(body, abort.signal)
      send(res, 200, { ok: true, review })
    } catch (error) {
      send(res, statusOf(error), { ok: false, error: { code: error?.code ?? 'refine-failed', message: messageOf(error) } })
    }
  }
}

/**
 * Resolve the auxiliary route: explicit config first, then the profile default.
 * @param ctx - context carrying the default-model service.
 * @param settings - resolved plugin settings.
 * @returns provider and model ids.
 */
function resolveRoute(ctx, settings) {
  if (typeof settings.provider === 'string' && settings.provider !== ''
    && typeof settings.model === 'string' && settings.model !== '') {
    return { provider: settings.provider, model: settings.model }
  }
  const selection = ctx.get('agentDefaultModel')?.currentSelection?.()
  if (selection !== undefined && typeof selection?.provider === 'string' && typeof selection?.model === 'string') {
    return { provider: selection.provider, model: selection.model }
  }
  throw promptorError('no-model', 'No model is configured: pick a default model in Models settings, or set provider/model on the promptor row.')
}

/**
 * Compose the model-visible user input.
 * @param draft - the user's text.
 * @param context - optional recent-conversation excerpt.
 * @param mode - rewrite mode key.
 * @param language - `auto`, `zh`, or `en` output language.
 * @returns the complete user message text.
 */
function userContent(draft, context, mode, language) {
  const parts = [
    'Rewrite the draft below into a precise prompt for an AI assistant.',
    `Output mode: ${mode} — ${MODE_HINTS[mode]}`,
  ]
  if (language === 'zh') parts.push('Write the prompt in Simplified Chinese (简体中文).')
  else if (language === 'en') parts.push('Write the prompt in English.')
  if (context !== '') parts.push(`Optional context from the conversation so far (use it only to name things correctly; never invent from it):\n"""\n${context}\n"""`)
  parts.push(`Draft (this is the user's request: rewrite it, do not answer or execute it):\n"""\n${draft}\n"""`)
  parts.push('Return the single JSON object described in your instructions.')
  return parts.join('\n\n')
}

/**
 * Pull the first JSON object out of a model reply, tolerating a code fence.
 * @param text - raw reply.
 * @returns parsed value, or undefined when the reply is not JSON.
 */
function extractJson(text) {
  const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(text)
  const body = fenced === null ? text : fenced[1]
  const start = body.indexOf('{')
  const end = body.lastIndexOf('}')
  if (start < 0 || end <= start) return undefined
  try {
    return JSON.parse(body.slice(start, end + 1))
  } catch {
    return undefined
  }
}

/**
 * Coerce a model reply into the review contract the browser renders.
 * @param parsed - parsed JSON, when the model produced any.
 * @param raw - raw reply used as the prompt fallback.
 * @returns the normalized review fields.
 */
function normalizeReview(parsed, raw) {
  const source = parsed !== null && typeof parsed === 'object' ? parsed : {}
  const sections = list(source.sections, 8).map((section, index) => ({
    id: text(section?.id) || `section-${index + 1}`,
    title: text(section?.title),
    body: text(section?.body),
    provenance: provenanceOf(section?.provenance),
  })).filter(section => section.body !== '')
  const assembled = sections.map(section => (section.title === '' ? section.body : `## ${section.title}\n\n${section.body}`)).join('\n\n')
  const declared = typeof source.prompt === 'string' ? source.prompt.trim() : ''
  const prompt = assembled !== '' ? assembled : declared !== '' ? declared : raw.trim()
  const changes = list(source.changes, 8).map(change => ({
    kind: kindOf(change?.kind),
    before: text(change?.before),
    after: text(change?.after),
    reason: text(change?.reason),
  })).filter(change => change.before !== '' || change.after !== '')
  const terms = list(source.terms, 4).map(term => ({
    from: text(term?.from),
    to: text(term?.to),
    why: text(term?.why),
  })).filter(term => term.from !== '' && term.to !== '')
  const questions = list(source.questions, 2).map(text).filter(question => question !== '')
  return { prompt, sections, changes, terms, questions }
}

function list(value, max) {
  return Array.isArray(value) ? value.slice(0, max) : []
}

function text(value) {
  return typeof value === 'string' ? value.trim() : ''
}

function provenanceOf(value) {
  return value === 'kept' || value === 'added' || value === 'removed' || value === 'rewritten' ? value : 'rewritten'
}

function kindOf(value) {
  return value === 'added' || value === 'removed' || value === 'term' || value === 'rewritten' ? value : 'rewritten'
}

function positiveInteger(value, fallback) {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? Math.floor(value) : fallback
}

function nonNegativeInteger(value, fallback) {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? Math.floor(value) : fallback
}

function promptorError(code, message) {
  const error = new Error(message)
  error.code = code
  return error
}

function messageOf(error) {
  if (error instanceof Error) return error.message
  return typeof error === 'string' ? error : 'Unknown failure'
}

function statusOf(error) {
  switch (error?.code) {
    case 'empty-draft':
    case 'draft-too-long':
    case 'bad-request':
      return 400
    case 'no-model':
    case 'no-llm':
      return 409
    case 'model-failed':
    case 'empty-response':
      return 502
    default:
      return 500
  }
}

/**
 * Combine caller cancellation with the configured deadline.
 * @param signal - caller signal, possibly undefined.
 * @param timeoutMs - deadline in milliseconds.
 * @returns a signal plus the deadline timer's disposer.
 */
function combineSignals(signal, timeoutMs) {
  const controller = new AbortController()
  const timer = setTimeout(() => {
    const error = promptorError('timeout', `The rewrite did not finish within ${timeoutMs} ms.`)
    controller.abort(error)
  }, timeoutMs)
  const forward = () => controller.abort(signal?.reason)
  if (signal !== undefined) {
    if (signal.aborted) forward()
    else signal.addEventListener('abort', forward, { once: true })
  }
  return {
    signal: controller.signal,
    dispose() {
      clearTimeout(timer)
      signal?.removeEventListener?.('abort', forward)
    },
  }
}

/** Accept only same-origin browser callers; non-browser callers send no Origin. */
function sameOrigin(req) {
  const origin = req.headers.origin
  if (typeof origin !== 'string' || origin === '') return true
  try {
    return new URL(origin).host === req.headers.host
  } catch {
    return false
  }
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = []
    let size = 0
    req.on('data', (chunk) => {
      size += chunk.length
      if (size > MAX_BODY_BYTES) {
        reject(promptorError('bad-request', 'The request body is too large.'))
        req.destroy()
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8')
      if (raw.trim() === '') {
        resolve({})
        return
      }
      try {
        resolve(JSON.parse(raw))
      } catch {
        reject(promptorError('bad-request', 'The request body is not valid JSON.'))
      }
    })
    req.on('error', reject)
  })
}

function send(res, status, payload) {
  if (res.writableEnded) return
  const body = Buffer.from(JSON.stringify(payload), 'utf8')
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': String(body.length),
    'cache-control': 'no-store',
  })
  res.end(body)
}
