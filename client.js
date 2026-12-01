/**
 * Promptor — browser half.
 *
 * A compact button at the left of the composer tool row and a review panel above
 * the composer. The panel never edits the draft by itself: the user adopts the
 * rewrite (and can undo it) or closes the review.
 *
 * The Host half exposes `POST /promptor/refine`; this module also provides a
 * client service `promptor` so other Web plugins can reuse the operation without
 * owning a button.
 */
window.__ModuleLoader__.load({
  id: '@local/dsh-promptor',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useCallback, useEffect, useRef, useState } = React

    const NS = 'promptor'
    const ENDPOINT = '/promptor/refine'
    const CONFIG_ENDPOINT = '/promptor/config'
    const MODES = ['default', 'terse', 'specific', 'structured']

    const EN = {
      'button.label': 'Improve prompt',
      'button.title': 'Rewrite this draft into a precise prompt',
      'button.busy': 'Rewriting… (click to cancel)',
      'button.locked': 'Wait for the current message to be sent',
      'button.empty': 'Type something first',
      'button.toolong': 'This draft is longer than the configured limit',
      'panel.title': 'Prompt review',
      'panel.subtitle': 'Nothing is applied until you adopt it.',
      'panel.busy': 'Rewriting the draft…',
      'panel.cancel': 'Cancel',
      'panel.close': 'Close',
      'panel.adopt': 'Adopt',
      'panel.adoptConfirm': 'Overwrite draft',
      'panel.copy': 'Copy',
      'panel.copied': 'Copied',
      'panel.regenerate': 'Rewrite again',
      'panel.retry': 'Retry',
      'panel.stale': 'The draft changed after this review was made.',
      'panel.staleHint': 'Adopting replaces the current draft.',
      'panel.changes': 'Changes',
      'panel.terms': 'Terminology',
      'panel.questions': 'Open questions',
      'panel.structure': 'Sections',
      'panel.degraded': 'The model answered outside the expected format; only the raw rewrite is shown.',
      'panel.failed': 'The rewrite failed.',
      'panel.mode': 'Style',
      'undo.text': 'Rewrite adopted',
      'undo.action': 'Undo',
      'settings.nav': 'Promptor',
      'settings.title': 'Promptor prompt rewriting',
      'settings.subtitle': 'The sparkle button beside the composer rewrites your draft into a precise prompt. These are the values it uses.',
      'settings.provider': 'Provider',
      'settings.providerHint': 'Leave both empty to use the profile default model.',
      'settings.model': 'Model',
      'settings.modelHint': 'Model id on that provider, e.g. deepseek-flash.',
      'settings.maxTokens': 'Output limit',
      'settings.maxTokensHint': 'Maximum tokens for one rewrite (256–8000).',
      'settings.timeout': 'Timeout',
      'settings.timeoutHint': 'Milliseconds before a rewrite gives up (5000–180000).',
      'settings.maxDraft': 'Draft limit',
      'settings.maxDraftHint': 'Longest draft in characters; the button disables beyond it (500–40000).',
      'settings.temperature': 'Temperature',
      'settings.temperatureHint': '0 keeps the rewrite close to your wording; 1 allows more invention (0–2).',
      'settings.mode': 'Starting style',
      'settings.modeHint': 'The style the composer button starts with.',
      'settings.reasoning': 'Reasoning effort',
      'settings.reasoningHint': 'Lower is faster. Provider default keeps the model’s own balance.',
      'settings.language': 'Output language',
      'settings.languageHint': 'Auto follows the draft.',
      'settings.contextTurns': 'Context turns',
      'settings.contextTurnsHint': 'Recent conversation turns sent with the draft. 0 turns context off.',
      'settings.contextChars': 'Context budget',
      'settings.contextCharsHint': 'Character budget for that context; the newest text is kept.',
      'panel.context': '{turns} turns of context',
      'settings.extra': 'House rules',
      'settings.extraHint': 'Appended to the rewrite instructions. They narrow the rewrite but cannot break the output format.',
      'settings.extraPlaceholder': 'e.g. always end with an acceptance checklist',
      'effort.provider': 'Provider default',
      'effort.off': 'Off',
      'effort.low': 'Low',
      'effort.high': 'High',
      'effort.max': 'Max',
      'lang.auto': 'Auto (follow draft)',
      'lang.zh': 'Chinese',
      'lang.en': 'English',
      'settings.save': 'Save',
      'settings.saving': 'Saving…',
      'settings.saved': 'Saved',
      'settings.retry': 'Retry',
      'settings.reset': 'Default values',
      'settings.failed': 'Save failed',
      'settings.loading': 'Reading configuration…',
      'settings.readonly': 'This profile does not accept configuration writes.',
      'settings.unavailable': 'Configuration is unavailable: the settings service did not answer.',
      'settings.badNumber': 'Enter a number for this field.',
      'button.settings': 'Promptor settings',
      'prov.added': 'added',
      'prov.rewritten': 'rewritten',
      'prov.kept': 'kept',
      'prov.removed': 'removed',
      'kind.added': '+',
      'kind.rewritten': '~',
      'kind.removed': '−',
      'kind.term': 'A',
      'mode.default': 'Balanced',
      'mode.terse': 'Shorter',
      'mode.specific': 'More specific',
      'mode.structured': 'Structured',
    }

    const ZH = {
      'button.label': '优化提示词',
      'button.title': '把这段草稿改写成更精确的提示词',
      'button.busy': '正在改写…（点击取消）',
      'button.locked': '等当前消息发送完成',
      'button.empty': '先输入内容',
      'button.toolong': '草稿超过了配置的长度上限',
      'panel.title': '提示词优化',
      'panel.subtitle': '未经你采用，草稿不会被修改。',
      'panel.busy': '正在改写草稿…',
      'panel.cancel': '取消',
      'panel.close': '关闭',
      'panel.adopt': '采用',
      'panel.adoptConfirm': '仍然覆盖',
      'panel.copy': '复制',
      'panel.copied': '已复制',
      'panel.regenerate': '重新改写',
      'panel.retry': '重试',
      'panel.stale': '生成之后草稿又被修改过。',
      'panel.staleHint': '采用会覆盖当前草稿。',
      'panel.changes': '改动',
      'panel.terms': '术语',
      'panel.questions': '待确认',
      'panel.structure': '分节',
      'panel.degraded': '模型没有按要求返回结构化结果，这里只显示原始改写。',
      'panel.failed': '改写失败。',
      'panel.mode': '风格',
      'undo.text': '已采用优化',
      'undo.action': '撤销',
      'settings.nav': '提示词优化',
      'settings.title': 'Promptor 提示词优化',
      'settings.subtitle': '输入框旁的 ✨ 按钮会把你写的草稿改写成更精确的提示词，这里调整它使用的参数。',
      'settings.provider': '供应商',
      'settings.providerHint': '供应商与模型都留空时，使用 profile 的默认模型。',
      'settings.model': '模型',
      'settings.modelHint': '该供应商下的模型 ID，例如 deepseek-flash。',
      'settings.maxTokens': '输出上限',
      'settings.maxTokensHint': '单次改写的最大 token 数（256–8000）。',
      'settings.timeout': '超时',
      'settings.timeoutHint': '单次改写的超时毫秒数（5000–180000）。',
      'settings.maxDraft': '草稿上限',
      'settings.maxDraftHint': '草稿最长字符数，超过后按钮会禁用（500–40000）。',
      'settings.temperature': '温度',
      'settings.temperatureHint': '0 更贴近你原本的措辞，1 允许更多发挥（0–2）。',
      'settings.mode': '默认风格',
      'settings.modeHint': '输入框旁按钮启动时使用的风格。',
      'settings.reasoning': '推理强度',
      'settings.reasoningHint': '越低越快；「供应商默认」沿用模型自身的平衡点。',
      'settings.language': '输出语言',
      'settings.languageHint': '自动=跟随草稿语言。',
      'settings.contextTurns': '上下文轮数',
      'settings.contextTurnsHint': '随草稿一起发送的最近对话轮数；0 表示不带上下文。',
      'settings.contextChars': '上下文字数',
      'settings.contextCharsHint': '上下文块的字符预算，超出时保留最新内容。',
      'panel.context': '{turns} 轮上下文',
      'settings.extra': '附加要求',
      'settings.extraHint': '追加到改写指令末尾，用来收窄风格（比如"最后附验收清单"），但不能改变输出格式。',
      'settings.extraPlaceholder': '例如：最后总是附一个验收清单',
      'effort.provider': '供应商默认',
      'effort.off': '关闭',
      'effort.low': '低',
      'effort.high': '高',
      'effort.max': '最高',
      'lang.auto': '自动（跟随草稿）',
      'lang.zh': '中文',
      'lang.en': '英文',
      'settings.save': '保存',
      'settings.saving': '保存中…',
      'settings.saved': '已保存',
      'settings.retry': '重试',
      'settings.reset': '恢复默认值',
      'settings.failed': '保存失败',
      'settings.loading': '正在读取配置…',
      'settings.readonly': '当前 profile 不接受配置写入。',
      'settings.unavailable': '配置不可用：设置服务没有响应。',
      'settings.badNumber': '这个字段需要填数字。',
      'button.settings': 'Promptor 设置',
      'prov.added': '新增',
      'prov.rewritten': '改写',
      'prov.kept': '保留',
      'prov.removed': '删除',
      'kind.added': '+',
      'kind.rewritten': '~',
      'kind.removed': '−',
      'kind.term': 'A',
      'mode.default': '均衡',
      'mode.terse': '更简洁',
      'mode.specific': '更具体',
      'mode.structured': '结构化',
    }

    const COLORS = {
      primary: 'var(--dsw-alias-label-primary)',
      secondary: 'var(--dsw-alias-label-secondary)',
      border: 'var(--dsw-alias-border-l1)',
      borderStrong: 'var(--dsw-alias-border-l2)',
      surface: 'var(--dsw-alias-bg-layer-1)',
      base: 'var(--dsw-alias-bg-base)',
      brand: 'var(--dsw-alias-brand-primary)',
      success: 'var(--dsw-alias-state-success-primary)',
      warn: 'var(--dsw-alias-state-warn-primary)',
      error: 'var(--dsw-alias-state-error-primary)',
      idle: 'var(--dsw-alias-state-idle-primary)',
    }

    const PROVENANCE_COLOR = {
      added: COLORS.success,
      rewritten: COLORS.brand,
      kept: COLORS.secondary,
      removed: COLORS.error,
    }

    const KIND_COLOR = {
      added: COLORS.success,
      rewritten: COLORS.brand,
      removed: COLORS.error,
      term: COLORS.warn,
    }

    /* ------------------------------------------------------------------ store */

    function createStore() {
      const listeners = new Set()
      let controller
      let state = {
        status: 'idle',
        review: undefined,
        error: undefined,
        baseDraft: '',
        mode: 'default',
        maxDraftChars: 8000,
        undo: undefined,
      }
      const store = {
        get: () => state,
        set(patch) {
          state = { ...state, ...patch }
          for (const listener of [...listeners]) {
            try {
              listener()
            } catch {
              /* a dead subscriber must not break the others */
            }
          }
        },
        subscribe(listener) {
          listeners.add(listener)
          return () => { listeners.delete(listener) }
        },
        abort() {
          if (controller !== undefined) {
            controller.abort()
            controller = undefined
          }
        },
        track(next) {
          controller = next
        },
        isTracking: candidate => controller === candidate,
        reset() {
          store.abort()
          state = {
            status: 'idle', review: undefined, error: undefined, baseDraft: '',
            mode: state.mode, maxDraftChars: state.maxDraftChars, undo: undefined,
          }
        },
      }
      return store
    }

    function useSnapshot(store) {
      const [, bump] = useState(0)
      useEffect(() => store.subscribe(() => bump(value => value + 1)), [store])
      return store.get()
    }

    /* -------------------------------------------------------------- transport */

    async function rewrite(store, input) {
      store.abort()
      const controller = new AbortController()
      store.track(controller)
      store.set({ status: 'loading', review: undefined, error: undefined, baseDraft: input.draft, mode: input.mode })
      try {
        const response = await fetch(ENDPOINT, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ draft: input.draft, mode: input.mode, context: input.context }),
          signal: controller.signal,
        })
        const payload = await response.json().catch(() => undefined)
        if (!response.ok || payload === undefined || payload.ok !== true) {
          const message = payload && payload.error && payload.error.message
            ? payload.error.message
            : `HTTP ${response.status}`
          throw new Error(message)
        }
        store.set({ status: 'ready', review: payload.review })
      } catch (error) {
        if (controller.signal.aborted) {
          store.set({ status: 'idle' })
          return
        }
        store.set({ status: 'error', error: error instanceof Error ? error.message : String(error) })
      } finally {
        if (store.isTracking(controller)) store.track(undefined)
      }
    }

    /** Read the row settings once so the button starts in the configured style. */
    let configRequest
    function loadConfig(store) {
      if (configRequest !== undefined) return configRequest
      configRequest = fetch(CONFIG_ENDPOINT, { method: 'GET' })
        .then(response => (response.ok ? response.json() : undefined))
        .then((payload) => {
          if (payload === undefined || payload.ok !== true || payload.config === undefined) return
          const config = payload.config
          const patch = {}
          if (typeof config.mode === 'string' && MODES.includes(config.mode)) patch.mode = config.mode
          if (typeof config.maxDraftChars === 'number' && config.maxDraftChars > 0) patch.maxDraftChars = config.maxDraftChars
          store.set(patch)
        })
        .catch(() => {
          /* settings are optional: the built-in defaults cover an unreachable route */
        })
      return configRequest
    }

    /* --------------------------------------------------------------- context */

    /** How many recent turns the browser forwards; the Host applies the real budget. */
    const CONTEXT_TURN_LIMIT = 6
    const EMPTY_TURNS = []

    /**
     * Turn the Chat navigation index into a bounded transcript of the recent
     * exchange. The index is the only public read of turn previews, and its
     * prompt/response previews are already bounded text.
     * @param items - `ChatTurnNavigationIndex.items()` output.
     * @param limit - newest turns to keep.
     * @returns `[{ role, text }]` messages, oldest first.
     */
    function contextMessages(items, limit) {
      if (!Array.isArray(items)) return []
      const messages = []
      for (const item of items.slice(-limit)) {
        if (item === null || typeof item !== 'object') continue
        const prompt = typeof item.prompt === 'string' ? item.prompt.trim() : ''
        const response = typeof item.response === 'string' ? item.response.trim() : ''
        if (prompt !== '') messages.push({ role: 'user', text: prompt.slice(0, 2000) })
        if (response !== '') messages.push({ role: 'assistant', text: response.slice(0, 2000) })
      }
      return messages
    }

    /**
     * Subscribe to the current Session's turn previews and project them into
     * context messages. A session without turns yields an empty transcript.
     * @param props - slot props carrying `useChat`.
     * @returns recent `{ role, text }` messages.
     */
    function useContextMessages(props) {
      const useChat = props.useChat
      const items = typeof useChat === 'function'
        ? useChat((snapshot) => {
          const navigation = snapshot === null || snapshot === undefined ? undefined : snapshot.navigation
          if (navigation === undefined || typeof navigation.items !== 'function') return EMPTY_TURNS
          return navigation.items()
        })
        : EMPTY_TURNS
      return contextMessages(items, CONTEXT_TURN_LIMIT)
    }

    /* ------------------------------------------------------------------- icons */

    function SparkleIcon(props) {
      return h('svg', {
        viewBox: '0 0 16 16', width: props.size || 15, height: props.size || 15,
        'aria-hidden': true, focusable: 'false', style: { display: 'block' },
      }, h('path', {
        fill: 'currentColor',
        d: 'M6.9 1.6l1.2 3.4 3.4 1.2-3.4 1.2-1.2 3.4-1.2-3.4L2.3 6.2l3.4-1.2L6.9 1.6z',
      }), h('path', {
        fill: 'currentColor',
        d: 'M12.1 9.2l.6 1.7 1.7.6-1.7.6-.6 1.7-.6-1.7-1.7-.6 1.7-.6.6-1.7z',
      }))
    }

    function SpinnerIcon(props) {
      return h('svg', {
        viewBox: '0 0 16 16', width: props.size || 15, height: props.size || 15,
        'aria-hidden': true, focusable: 'false', style: { display: 'block' },
      }, h('circle', {
        cx: 8, cy: 8, r: 5.6, fill: 'none', stroke: 'currentColor', strokeWidth: 1.9,
        strokeLinecap: 'round', strokeDasharray: '22 13',
      }, h('animateTransform', {
        attributeName: 'transform', type: 'rotate', from: '0 8 8', to: '360 8 8',
        dur: '0.9s', repeatCount: 'indefinite',
      })))
    }

    function CloseIcon() {
      return h('svg', {
        viewBox: '0 0 16 16', width: 13, height: 13, 'aria-hidden': true, focusable: 'false',
        style: { display: 'block' },
      }, h('path', {
        fill: 'none', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round',
        d: 'M4 4l8 8M12 4l-8 8',
      }))
    }

    /* -------------------------------------------------------------------- ui */

    const buttonStyle = primary => ({
      appearance: 'none',
      border: primary ? '1px solid transparent' : `1px solid ${COLORS.border}`,
      background: primary ? COLORS.brand : 'transparent',
      color: primary ? '#ffffff' : COLORS.primary,
      borderRadius: 7,
      padding: '4px 10px',
      fontFamily: 'inherit',
      fontSize: 12,
      lineHeight: '18px',
      cursor: 'pointer',
      whiteSpace: 'nowrap',
    })

    const iconButtonStyle = {
      appearance: 'none',
      border: 'none',
      background: 'transparent',
      color: COLORS.secondary,
      borderRadius: 6,
      width: 22,
      height: 22,
      display: 'inline-flex',
      alignItems: 'center',
      justifyContent: 'center',
      cursor: 'pointer',
      padding: 0,
    }

    /** Compact trigger at the left of the composer tool row. */
    function PromptorButton(props) {
      const store = props.store
      const t = typeof props.t === 'function' ? props.t : key => key
      const draft = props.useInput(state => state.draft)
      const phase = props.useInput(state => state.phase)
      const context = useContextMessages(props)
      const snapshot = useSnapshot(store)
      const busy = snapshot.status === 'loading'
      const empty = draft.trim() === ''
      const locked = phase !== 'plain'
      const overLimit = draft.length > snapshot.maxDraftChars
      const disabled = empty || locked || overLimit
      const [hover, setHover] = useState(false)

      const title = busy
        ? t('button.busy')
        : locked
          ? t('button.locked')
          : empty
            ? t('button.empty')
            : overLimit ? t('button.toolong') : t('button.title')

      const onClick = () => {
        if (busy) {
          store.abort()
          store.set({ status: 'idle' })
          return
        }
        if (disabled) return
        void rewrite(store, { draft, mode: snapshot.mode, context })
      }

      return h('button', {
        type: 'button',
        title,
        'aria-label': t('button.label'),
        'aria-busy': busy ? 'true' : 'false',
        'aria-disabled': disabled ? 'true' : 'false',
        disabled,
        onClick,
        onMouseEnter: () => setHover(true),
        onMouseLeave: () => setHover(false),
        style: {
          appearance: 'none',
          border: 'none',
          borderRadius: 8,
          height: 28,
          width: 28,
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: 0,
          cursor: disabled && !busy ? 'not-allowed' : 'pointer',
          color: busy || snapshot.status === 'ready' ? COLORS.brand : COLORS.secondary,
          background: hover && !disabled ? COLORS.surface : 'transparent',
          opacity: disabled && !busy ? 0.45 : 1,
          transition: 'background 120ms ease, color 120ms ease',
        },
      }, busy ? h(SpinnerIcon) : h(SparkleIcon))
    }

    function Chip(props) {
      return h('span', {
        style: {
          display: 'inline-flex',
          alignItems: 'center',
          height: 18,
          padding: '0 6px',
          borderRadius: 5,
          border: `1px solid ${props.color}`,
          color: props.color,
          fontSize: 11,
          lineHeight: '16px',
          flex: '0 0 auto',
        },
      }, props.children)
    }

    function SectionLabel(props) {
      return h('div', {
        style: {
          fontSize: 11,
          letterSpacing: '0.04em',
          textTransform: 'uppercase',
          color: COLORS.secondary,
          margin: '10px 0 4px',
        },
      }, props.children)
    }

    function ChangeRow(props) {
      const change = props.change
      const t = props.t
      return h('div', {
        style: {
          display: 'flex',
          gap: 8,
          padding: '4px 0',
          borderTop: `1px solid ${COLORS.border}`,
        },
      },
      h('span', {
        style: {
          flex: '0 0 auto', width: 16, textAlign: 'center', fontWeight: 600,
          color: KIND_COLOR[change.kind] || COLORS.brand, fontFamily: 'inherit',
        },
      }, t(`kind.${change.kind}`)),
      h('div', { style: { minWidth: 0, flex: '1 1 auto' } },
        h('div', { style: { color: COLORS.primary, wordBreak: 'break-word' } },
          change.before !== '' && change.after !== ''
            ? h('span', null,
              h('span', { style: { color: COLORS.secondary, textDecoration: 'line-through' } }, change.before),
              h('span', { style: { color: COLORS.secondary } }, ' → '),
              h('span', null, change.after))
            : h('span', null, change.after !== '' ? change.after : change.before)),
        change.reason !== ''
          ? h('div', { style: { color: COLORS.secondary, fontSize: 12, marginTop: 1 } }, change.reason)
          : null))
    }

    function TermRow(props) {
      const term = props.term
      return h('div', {
        style: { display: 'flex', gap: 8, alignItems: 'baseline', padding: '3px 0', flexWrap: 'wrap' },
      },
      h('span', { style: { color: COLORS.secondary, textDecoration: 'line-through' } }, term.from),
      h('span', { style: { color: COLORS.secondary } }, '→'),
      h('span', { style: { color: COLORS.primary, fontWeight: 500 } }, term.to),
      term.why !== ''
        ? h('span', { style: { color: COLORS.secondary, fontSize: 12 } }, `· ${term.why}`)
        : null)
    }

    /** The review card above the composer. */
    function PromptorPanel(props) {
      const store = props.store
      const t = typeof props.t === 'function' ? props.t : key => key
      const snapshot = useSnapshot(store)
      const draft = props.useInput(state => state.draft)
      const phase = props.useInput(state => state.phase)
      const context = useContextMessages(props)
      const inputActions = props.inputActions
      const review = snapshot.review
      const [edited, setEdited] = useState('')
      const [copied, setCopied] = useState(false)
      const [confirming, setConfirming] = useState(false)

      useEffect(() => {
        setEdited(review !== undefined && review !== null ? review.prompt : '')
        setCopied(false)
        setConfirming(false)
      }, [review])

      const close = useCallback(() => {
        store.abort()
        store.set({ status: 'idle', review: undefined, error: undefined })
      }, [store])

      const adopt = () => {
        if (review === undefined || review === null) return
        const next = edited.trim()
        if (next === '') return
        const stale = draft !== snapshot.baseDraft
        if (stale && !confirming) {
          setConfirming(true)
          return
        }
        inputActions.setDraft(next)
        store.set({
          status: 'idle',
          review: undefined,
          error: undefined,
          undo: { before: draft, applied: next },
        })
      }

      const copy = () => {
        const text = edited
        if (text.trim() === '') return
        void Promise.resolve(navigator.clipboard.writeText(text)).then(() => {
          setCopied(true)
          setTimeout(() => setCopied(false), 1600)
        }, () => {})
      }

      if (snapshot.undo !== undefined) {
        const canUndo = draft === snapshot.undo.applied
        return h('div', {
          style: {
            display: 'flex', alignItems: 'center', gap: 8, justifyContent: 'space-between',
            margin: '0 0 8px', padding: '6px 10px', borderRadius: 10,
            border: `1px solid ${COLORS.border}`, background: COLORS.surface,
            color: COLORS.secondary, fontSize: 12,
          },
        },
        h('span', { style: { display: 'inline-flex', alignItems: 'center', gap: 6 } },
          h('span', { style: { color: COLORS.success } }, h(SparkleIcon, { size: 12 })),
          t('undo.text')),
        h('div', { style: { display: 'flex', gap: 6, alignItems: 'center' } },
          h('button', {
            type: 'button',
            disabled: !canUndo,
            onClick: () => {
              if (!canUndo) return
              inputActions.setDraft(snapshot.undo.before)
              store.set({ undo: undefined })
            },
            style: { ...buttonStyle(false), opacity: canUndo ? 1 : 0.4, cursor: canUndo ? 'pointer' : 'not-allowed' },
          }, t('undo.action')),
          h('button', {
            type: 'button', title: t('panel.close'), 'aria-label': t('panel.close'),
            onClick: () => store.set({ undo: undefined }), style: iconButtonStyle,
          }, h(CloseIcon))))
      }

      if (snapshot.status === 'idle' && review === undefined) return null

      const header = h('div', {
        style: { display: 'flex', alignItems: 'center', gap: 8, justifyContent: 'space-between' },
      },
      h('div', { style: { display: 'flex', alignItems: 'center', gap: 7, minWidth: 0 } },
        h('span', { style: { color: COLORS.brand, display: 'inline-flex' } }, h(SparkleIcon, { size: 14 })),
        h('span', { style: { fontWeight: 600, fontSize: 12.5, color: COLORS.primary } }, t('panel.title')),
        review !== undefined && review !== null && review.meta !== undefined
          ? h('span', { style: { color: COLORS.secondary, fontSize: 11 } },
            `${review.meta.model} · ${review.meta.ms} ms`
            + (typeof review.meta.contextTurns === 'number' && review.meta.contextTurns > 0
              ? ` · ${t('panel.context', { turns: review.meta.contextTurns })}`
              : ''))
          : null),
      h('button', {
        type: 'button', title: t('panel.close'), 'aria-label': t('panel.close'),
        onClick: close, style: iconButtonStyle,
      }, h(CloseIcon)))

      const body = []

      if (snapshot.status === 'loading') {
        body.push(h('div', { style: { color: COLORS.secondary, fontSize: 12.5, padding: '10px 0' } }, t('panel.busy')))
        body.push(h('div', null, h('button', {
          type: 'button', onClick: close, style: buttonStyle(false),
        }, t('panel.cancel'))))
      } else if (snapshot.status === 'error') {
        body.push(h('div', {
          style: { color: COLORS.error, fontSize: 12.5, padding: '6px 0' },
        }, `${t('panel.failed')} ${snapshot.error === undefined ? '' : snapshot.error}`))
        body.push(h('div', { style: { display: 'flex', gap: 6 } },
          h('button', {
            type: 'button',
            onClick: () => void rewrite(store, { draft: snapshot.baseDraft, mode: snapshot.mode, context }),
            style: buttonStyle(true),
          }, t('panel.retry')),
          h('button', { type: 'button', onClick: close, style: buttonStyle(false) }, t('panel.close'))))
      } else if (review !== undefined && review !== null) {
        body.push(h('div', { style: { color: COLORS.secondary, fontSize: 11, marginTop: 2 } }, t('panel.subtitle')))
        if (review.meta !== undefined && review.meta.degraded === true) {
          body.push(h('div', { style: { color: COLORS.warn, fontSize: 12, marginTop: 4 } }, t('panel.degraded')))
        }
        body.push(h('textarea', {
          value: edited,
          onChange: event => setEdited(event.target.value),
          spellCheck: false,
          rows: 6,
          'aria-label': t('panel.title'),
          style: {
            width: '100%', boxSizing: 'border-box', marginTop: 8, minHeight: 96, maxHeight: 220,
            resize: 'vertical', padding: '8px 10px', borderRadius: 8,
            border: `1px solid ${COLORS.border}`, background: COLORS.base,
            color: COLORS.primary, fontSize: 13, lineHeight: 1.55, fontFamily: 'inherit',
          },
        }))

        if (review.sections !== undefined && review.sections.length > 0) {
          const rows = review.sections.map((section, index) => {
            const heading = h('div', { style: { display: 'flex', gap: 6, alignItems: 'center' } },
              h('span', { style: { fontWeight: 500, color: COLORS.primary, fontSize: 12.5 } },
                section.title === '' ? `#${index + 1}` : section.title),
              h(Chip, { color: PROVENANCE_COLOR[section.provenance] || COLORS.secondary },
                t(`prov.${section.provenance}`)))
            const text = h('div', {
              style: { color: COLORS.secondary, fontSize: 12.5, whiteSpace: 'pre-wrap', marginTop: 2 },
            }, section.body)
            return h('div', { key: section.id, style: { padding: '5px 0' } }, heading, text)
          })
          body.push(h('details', { style: { marginTop: 8 } },
            h('summary', {
              style: { cursor: 'pointer', fontSize: 12, color: COLORS.secondary, userSelect: 'none' },
            }, `${t('panel.structure')} · ${review.sections.length}`),
            h('div', { style: { paddingTop: 4 } }, rows)))
        }

        if (review.changes !== undefined && review.changes.length > 0) {
          body.push(h(SectionLabel, null, `${t('panel.changes')} · ${review.changes.length}`))
          body.push(h('div', null, review.changes.map((change, index) =>
            h(ChangeRow, { key: `change-${index}`, change, t }))))
        }

        if (review.terms !== undefined && review.terms.length > 0) {
          body.push(h(SectionLabel, null, `${t('panel.terms')} · ${review.terms.length}`))
          body.push(h('div', null, review.terms.map((term, index) =>
            h(TermRow, { key: `term-${index}`, term }))))
        }

        if (review.questions !== undefined && review.questions.length > 0) {
          body.push(h(SectionLabel, null, `${t('panel.questions')} · ${review.questions.length}`))
          body.push(h('ul', { style: { margin: 0, paddingLeft: 18, color: COLORS.primary, fontSize: 12.5 } },
            review.questions.map((question, index) => h('li', { key: `question-${index}` }, question))))
        }

        const stale = draft !== snapshot.baseDraft
        if (stale) {
          body.push(h('div', { style: { color: COLORS.warn, fontSize: 12, marginTop: 6 } },
            `${t('panel.stale')} ${t('panel.staleHint')}`))
        }

        body.push(h('div', {
          style: { display: 'flex', gap: 6, alignItems: 'center', marginTop: 10, flexWrap: 'wrap' },
        },
        h('button', {
          type: 'button',
          disabled: phase !== 'plain' || edited.trim() === '',
          onClick: adopt,
          title: phase === 'plain' ? t('panel.adopt') : t('button.locked'),
          style: {
            ...buttonStyle(true),
            opacity: phase === 'plain' && edited.trim() !== '' ? 1 : 0.5,
            cursor: phase === 'plain' && edited.trim() !== '' ? 'pointer' : 'not-allowed',
          },
        }, confirming ? t('panel.adoptConfirm') : t('panel.adopt')),
        h('button', { type: 'button', onClick: copy, style: buttonStyle(false) },
          copied ? t('panel.copied') : t('panel.copy')),
        h('button', {
          type: 'button',
          disabled: phase !== 'plain',
          onClick: () => void rewrite(store, { draft, mode: snapshot.mode, context }),
          style: { ...buttonStyle(false), opacity: phase === 'plain' ? 1 : 0.5 },
        }, t('panel.regenerate')),
        h('select', {
          value: snapshot.mode,
          'aria-label': t('panel.mode'),
          onChange: event => store.set({ mode: event.target.value }),
          style: {
            marginLeft: 'auto', appearance: 'none', border: `1px solid ${COLORS.border}`,
            borderRadius: 7, padding: '3px 8px', background: 'transparent', color: COLORS.secondary,
            fontFamily: 'inherit', fontSize: 12, cursor: 'pointer',
          },
        }, MODES.map(mode => h('option', { key: mode, value: mode }, t(`mode.${mode}`)))),
        ))
      }

      return h('div', {
        style: {
          margin: '0 0 8px',
          padding: '10px 12px',
          borderRadius: 12,
          border: `1px solid ${COLORS.borderStrong}`,
          background: COLORS.surface,
          boxShadow: '0 6px 20px rgba(0, 0, 0, 0.08)',
          maxHeight: '48vh',
          overflowY: 'auto',
          color: COLORS.primary,
          fontSize: 12.5,
          lineHeight: 1.55,
          width: '100%',
          boxSizing: 'border-box',
        },
      }, header, ...body)
    }

    /* -------------------------------------------------------------- settings */

    const SETTINGS_DEFAULTS = {
      provider: '',
      model: '',
      maxTokens: 3000,
      timeoutMs: 45000,
      maxDraftChars: 8000,
      temperature: 0.2,
      defaultMode: 'default',
      reasoningEffort: 'low',
      outputLanguage: 'auto',
      extraInstructions: '',
      contextTurns: 2,
      contextMaxChars: 4000,
    }
    const SETTINGS_KEYS = Object.keys(SETTINGS_DEFAULTS)
    const TEXT_FIELDS = new Set([
      'provider', 'model', 'defaultMode', 'reasoningEffort', 'outputLanguage', 'extraInstructions',
    ])
    const EFFORTS = ['', 'off', 'low', 'high', 'max']
    const LANGUAGES = ['auto', 'zh', 'en']

    /** Read one namespace's resolved values out of a describe view. */
    function settingsFields(value) {
      const source = value !== null && typeof value === 'object' ? value : {}
      const fields = {}
      for (const key of SETTINGS_KEYS) {
        const raw = source[key]
        fields[key] = typeof raw === 'number' ? String(raw) : typeof raw === 'string' ? raw : ''
      }
      return fields
    }

    /** Pick this plugin's namespace out of the settings describe view. */
    function settingsNamespace(namespaces) {
      if (!Array.isArray(namespaces)) return undefined
      return namespaces.find(entry => entry && entry.ns === 'promptor')
        ?? namespaces.find(entry => entry && typeof entry.ns === 'string' && entry.ns.endsWith(':promptor'))
    }

    /** Unwrap one RemoteResult, turning a typed failure into a thrown error. */
    function unwrapRemote(result) {
      if (result === null || typeof result !== 'object' || !('ok' in result)) return result
      if (result.ok === true) return result.value
      const failure = result.error
      if (failure !== null && typeof failure === 'object') {
        if (typeof failure.message === 'string' && failure.message !== '') throw new Error(failure.message)
        if (typeof failure.code === 'string' && failure.code !== '') throw new Error(failure.code)
      }
      throw new Error('remote call failed')
    }

    function SettingsRow(props) {
      return h('div', {
        style: {
          display: 'flex', alignItems: 'center', gap: 16, padding: '11px 0',
          borderTop: `1px solid ${COLORS.border}`,
        },
      },
      h('div', { style: { flex: '1 1 auto', minWidth: 0 } },
        h('div', { style: { color: COLORS.primary, fontSize: 13 } }, props.label),
        props.hint ? h('div', { style: { color: COLORS.secondary, fontSize: 12, marginTop: 2 } }, props.hint) : null),
      h('div', { style: { flex: '0 0 auto', display: 'flex', alignItems: 'center', gap: 6 } }, props.children))
    }

    const inputStyle = {
      width: 190, boxSizing: 'border-box', padding: '5px 8px', borderRadius: 8,
      border: `1px solid ${COLORS.border}`, background: COLORS.base, color: COLORS.primary,
      fontFamily: 'inherit', fontSize: 13, lineHeight: '20px',
    }

    /** The Settings → Promptor page: the same row Config the Host reads. */
    function SettingsSection(props) {
      const t = typeof props.t === 'function' ? props.t : key => key
      const remote = typeof props.getSettings === 'function' ? props.getSettings() : undefined
      // `describe` is read over Remote and must run exactly once per mount: a
      // service accessor that mints a new proxy object per read would otherwise
      // re-key the load callback, re-run the effect, and pin the page at "loading".
      const loaded = useRef(false)
      const remoteRef = useRef(remote)
      remoteRef.current = remote
      const [view, setView] = useState(undefined)
      const [fields, setFields] = useState(settingsFields(undefined))
      const [status, setStatus] = useState('loading')
      const [error, setError] = useState('')
      const [detail, setDetail] = useState('')

      const load = useCallback(async () => {
        const service = remoteRef.current
        setStatus('loading')
        setError('')
        setDetail('')
        if (service === undefined || service === null || typeof service.describe !== 'function') {
          setStatus('unavailable')
          setDetail('settings service missing')
          return
        }
        try {
          // Client Remote methods answer with `RemoteResult<T>` ({ ok, value } or
          // { ok: false, error }), not the bare value.
          const described = unwrapRemote(await service.describe())
          const namespaces = described && Array.isArray(described.namespaces) ? described.namespaces : []
          const view = settingsNamespace(namespaces)
          if (view === undefined) {
            setStatus('unavailable')
            setDetail(`namespaces: ${namespaces.map(entry => (entry && entry.ns) || '?').slice(0, 10).join(', ') || '(none)'}`)
            return
          }
          setView(view)
          setFields(settingsFields(view.value))
          setStatus('ready')
        } catch (failure) {
          setStatus('unavailable')
          setDetail(failure && failure.message ? failure.message : String(failure))
        }
      }, [])

      useEffect(() => {
        if (loaded.current) return
        loaded.current = true
        void load()
      }, [load])

      const save = useCallback(async (values) => {
        if (view === undefined) return
        setStatus('saving')
        setError('')
        try {
          const ops = []
          for (const key of SETTINGS_KEYS) {
            const raw = values[key]
            if (TEXT_FIELDS.has(key)) {
              ops.push({ op: 'set', path: [key], value: typeof raw === 'string' ? raw.trim() : '' })
              continue
            }
            const numeric = Number(raw)
            if (!Number.isFinite(numeric) || String(raw).trim() === '') throw new Error(t('settings.badNumber'))
            ops.push({ op: 'set', path: [key], value: numeric })
          }
          const service = remoteRef.current
          if (service === undefined || service === null) throw new Error('settings service missing')
          const next = unwrapRemote(await service.mutate(view.ns, ops, view.revision))
          setView(next)
          setFields(settingsFields(next.value))
          setStatus('saved')
        } catch (failure) {
          setStatus('error')
          setError(failure && failure.message ? failure.message : String(failure))
        }
      }, [view, t])

      const title = h('div', null,
        h('div', { style: { fontSize: 15, fontWeight: 600, color: COLORS.primary } }, t('settings.title')),
        h('div', { style: { fontSize: 12, color: COLORS.secondary, marginTop: 4, marginBottom: 6 } }, t('settings.subtitle')))

      if (status === 'loading') {
        return h('div', { style: { padding: '4px 2px' } }, title,
          h('div', { style: { color: COLORS.secondary, fontSize: 12.5 } }, t('settings.loading')),
          h('div', { style: { marginTop: 8 } },
            h('button', {
              type: 'button',
              onClick: () => void load(),
              style: buttonStyle(false),
            }, t('settings.retry'))))
      }
      if (status === 'unavailable') {
        return h('div', { style: { padding: '4px 2px' } }, title,
          h('div', { style: { color: COLORS.error, fontSize: 12.5 } }, `${t('settings.unavailable')} ${detail}`),
          h('div', { style: { marginTop: 8 } },
            h('button', {
              type: 'button',
              onClick: () => void load(),
              style: buttonStyle(false),
            }, t('settings.retry'))))
      }

      const writable = view !== undefined && view.writable !== false
      const disabled = !writable || status === 'saving'
      const update = key => (event) => {
        setFields(previous => ({ ...previous, [key]: event.target.value }))
        if (status === 'saved' || status === 'error') {
          setStatus('ready')
          setError('')
        }
      }

      const rows = h('div', { style: { marginTop: 4 } },
        h(SettingsRow, { label: t('settings.provider'), hint: t('settings.providerHint') },
          h('input', {
            type: 'text', value: fields.provider, disabled, spellCheck: false,
            onChange: update('provider'), style: inputStyle,
          })),
        h(SettingsRow, { label: t('settings.model'), hint: t('settings.modelHint') },
          h('input', {
            type: 'text', value: fields.model, disabled, spellCheck: false,
            onChange: update('model'), style: inputStyle,
          })),
        h(SettingsRow, { label: t('settings.maxTokens'), hint: t('settings.maxTokensHint') },
          h('input', {
            type: 'number', min: 256, max: 8000, step: 64, value: fields.maxTokens, disabled,
            onChange: update('maxTokens'), style: inputStyle,
          })),
        h(SettingsRow, { label: t('settings.timeout'), hint: t('settings.timeoutHint') },
          h('input', {
            type: 'number', min: 5000, max: 180000, step: 1000, value: fields.timeoutMs, disabled,
            onChange: update('timeoutMs'), style: inputStyle,
          })),
        h(SettingsRow, { label: t('settings.maxDraft'), hint: t('settings.maxDraftHint') },
          h('input', {
            type: 'number', min: 500, max: 40000, step: 500, value: fields.maxDraftChars, disabled,
            onChange: update('maxDraftChars'), style: inputStyle,
          })),
        h(SettingsRow, { label: t('settings.temperature'), hint: t('settings.temperatureHint') },
          h('input', {
            type: 'number', min: 0, max: 2, step: 0.1, value: fields.temperature, disabled,
            onChange: update('temperature'), style: inputStyle,
          })),
        h(SettingsRow, { label: t('settings.mode'), hint: t('settings.modeHint') },
          h('select', {
            value: fields.defaultMode, disabled, onChange: update('defaultMode'),
            style: { ...inputStyle, cursor: disabled ? 'not-allowed' : 'pointer' },
          }, MODES.map(mode => h('option', { key: mode, value: mode }, t(`mode.${mode}`))))),
        h(SettingsRow, { label: t('settings.reasoning'), hint: t('settings.reasoningHint') },
          h('select', {
            value: fields.reasoningEffort, disabled, onChange: update('reasoningEffort'),
            style: { ...inputStyle, cursor: disabled ? 'not-allowed' : 'pointer' },
          }, EFFORTS.map(level => h('option', { key: level === '' ? 'provider' : level, value: level },
            t(`effort.${level === '' ? 'provider' : level}`))))),
        h(SettingsRow, { label: t('settings.language'), hint: t('settings.languageHint') },
          h('select', {
            value: fields.outputLanguage, disabled, onChange: update('outputLanguage'),
            style: { ...inputStyle, cursor: disabled ? 'not-allowed' : 'pointer' },
          }, LANGUAGES.map(language => h('option', { key: language, value: language }, t(`lang.${language}`))))),
        h(SettingsRow, { label: t('settings.contextTurns'), hint: t('settings.contextTurnsHint') },
          h('input', {
            type: 'number', min: 0, max: 10, step: 1, value: fields.contextTurns, disabled,
            onChange: update('contextTurns'), style: inputStyle,
          })),
        h(SettingsRow, { label: t('settings.contextChars'), hint: t('settings.contextCharsHint') },
          h('input', {
            type: 'number', min: 0, max: 8000, step: 500, value: fields.contextMaxChars, disabled,
            onChange: update('contextMaxChars'), style: inputStyle,
          })))

      const extra = h('div', { style: { marginTop: 14 } },
        h('div', { style: { color: COLORS.primary, fontSize: 13 } }, t('settings.extra')),
        h('div', { style: { color: COLORS.secondary, fontSize: 12, marginTop: 2 } }, t('settings.extraHint')),
        h('textarea', {
          value: fields.extraInstructions,
          disabled,
          rows: 3,
          spellCheck: false,
          placeholder: t('settings.extraPlaceholder'),
          onChange: update('extraInstructions'),
          style: {
            width: '100%', boxSizing: 'border-box', marginTop: 6, padding: '8px 10px',
            borderRadius: 8, border: `1px solid ${COLORS.border}`, background: COLORS.base,
            color: COLORS.primary, fontSize: 13, lineHeight: 1.5, fontFamily: 'inherit',
            resize: 'vertical', minHeight: 64,
          },
        }))

      const actions = h('div', { style: { display: 'flex', alignItems: 'center', gap: 8, marginTop: 14 } },
        h('button', {
          type: 'button', disabled, onClick: () => void save(fields),
          style: { ...buttonStyle(true), opacity: disabled ? 0.5 : 1, cursor: disabled ? 'not-allowed' : 'pointer' },
        }, status === 'saving' ? t('settings.saving') : t('settings.save')),
        h('button', {
          type: 'button', disabled,
          onClick: () => {
            setFields(settingsFields(SETTINGS_DEFAULTS))
            void save(settingsFields(SETTINGS_DEFAULTS))
          },
          style: { ...buttonStyle(false), opacity: disabled ? 0.5 : 1 },
        }, t('settings.reset')),
        h('span', {
          style: {
            fontSize: 12,
            color: status === 'error' ? COLORS.error : status === 'saved' ? COLORS.success : COLORS.secondary,
            minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
          },
        }, status === 'error'
          ? `${t('settings.failed')}: ${error}`
          : status === 'saved'
            ? t('settings.saved')
            : writable ? '' : t('settings.readonly')))

      return h('div', { style: { padding: '4px 2px' } }, title, rows, extra, actions)
    }

    /** Nav glyph for the settings section. */
    function SettingsIcon(props) {
      return h('span', { style: { display: 'inline-flex', width: props.size || 16, height: props.size || 16 } },
        h(SparkleIcon, { size: props.size || 16 }))
    }

    /** Local boundary: a broken page must show its reason instead of a blank panel. */
    class SettingsPageBoundary extends React.Component {
      constructor(props) {
        super(props)
        this.state = { failure: null }
      }

      static getDerivedStateFromError(failure) {
        return { failure }
      }

      render() {
        if (this.state.failure !== null) {
          const failure = this.state.failure
          const message = failure !== null && typeof failure === 'object' && typeof failure.message === 'string'
            ? failure.message
            : String(failure)
          const stack = failure !== null && typeof failure === 'object' && typeof failure.stack === 'string'
            ? failure.stack.split('\n').slice(0, 6).join('\n')
            : ''
          return h('div', { style: { padding: '8px 2px', color: COLORS.error, fontSize: 12 } },
            h('div', { style: { fontWeight: 600 } }, `Promptor settings failed to render: ${message}`),
            stack === '' ? null : h('pre', {
              style: {
                marginTop: 6, padding: 8, borderRadius: 8, background: COLORS.base,
                border: `1px solid ${COLORS.border}`, color: COLORS.secondary,
                fontSize: 11, whiteSpace: 'pre-wrap', overflow: 'auto', maxHeight: 160,
              },
            }, stack))
        }
        return this.props.children
      }
    }

    function SettingsPage(props) {
      return h(SettingsPageBoundary, null, h(SettingsSection, props))
    }

    /* --------------------------------------------------------------- assembly */

    return {
      inject: ['slots', 'locale', 'remote'],

      apply(ctx) {
        const store = createStore()
        void loadConfig(store)

        ctx.effect(() => {
          const offEnglish = ctx.locale.register(NS, 'en', EN)
          const offChinese = ctx.locale.register(NS, 'zh', ZH)
          return () => {
            offEnglish()
            offChinese()
          }
        }, 'promptor: dictionaries')

        const translate = ctx.locale.bind(NS)
        const injected = () => ({ store })

        ctx.slots.inject('conversation.input.left', () => ctx.slots.register({
          name: 'conversation.input.left', id: 'promptor', order: 20, locale: NS, inject: injected,
        }, PromptorButton))

        ctx.slots.inject('conversation.input.dock', () => ctx.slots.register({
          name: 'conversation.input.dock', id: 'promptor', order: 30, locale: NS, inject: injected,
        }, PromptorPanel))

        // Settings page: the row Config, edited through the standard settings
        // write path (configEditor → profile patch → live row reload).
        //
        // `remote.settings` is a dotted namespace service: a client plugin only
        // sees `ctx.remote.settings` after declaring it, exactly as voice input
        // declares `remote.speech`. Without the dependency the accessor resolves
        // to undefined, which is what made the first two versions of this page
        // report "settings service did not answer".
        ctx.inject(['remote.settings'], (scoped) => {
          // Resolved once: a service accessor may mint a new proxy per read, and
          // an unstable identity would re-key the page's load effect forever.
          let resolvedSettings
          const readSettings = () => {
            if (resolvedSettings !== undefined) return resolvedSettings
            try {
              const direct = scoped.get('remote.settings')
              if (direct !== undefined) {
                resolvedSettings = direct
                return direct
              }
            } catch {
              /* fall through to the dotted accessor */
            }
            try {
              const dotted = scoped.remote === undefined ? undefined : scoped.remote.settings
              if (dotted !== undefined) resolvedSettings = dotted
            } catch {
              /* no namespace in this composition */
            }
            return resolvedSettings
          }
          // Cached: the renderer re-invokes `inject` on every render, and a fresh
          // object identity would restart the section's load effect forever.
          let face
          const settingsFace = () => {
            face ??= {
              t: typeof translate === 'function' ? translate : key => key,
              getSettings: readSettings,
            }
            return face
          }
          scoped.slots.inject('settings.section', () => scoped.slots.register({
            name: 'settings.section', id: 'promptor', order: 30,
            label: () => translate('settings.nav'), inject: settingsFace,
          }, SettingsPage))
          scoped.slots.inject('settings.section.icon', () => scoped.slots.register({
            name: 'settings.section.icon', id: 'promptor', order: 30,
          }, SettingsIcon))
        })

        // Infrastructure seat: another Web plugin can rewrite text without owning
        // a composer button, and can surface a caller-produced review to the user.
        try {
          ctx.provide('promptor', {
            /** Rewrite text through the configured Host model route. */
            rewrite: async (draft, options = {}) => {
              const response = await fetch(ENDPOINT, {
                method: 'POST',
                headers: { 'content-type': 'application/json' },
                body: JSON.stringify({ draft, mode: options.mode || 'default', context: options.context }),
                signal: options.signal,
              })
              const payload = await response.json().catch(() => undefined)
              if (!response.ok || payload === undefined || payload.ok !== true) {
                throw new Error(payload && payload.error ? payload.error.message : `HTTP ${response.status}`)
              }
              return payload.review
            },
            /** Show a review the caller already produced. */
            open: (review, options = {}) => {
              store.set({ status: 'ready', review, baseDraft: options.draft || '', error: undefined })
            },
            close: () => store.set({ status: 'idle', review: undefined, error: undefined }),
            getSnapshot: () => store.get(),
            subscribe: listener => store.subscribe(listener),
          })
        } catch {
          /* a profile that already owns the key keeps its own service */
        }

        ctx.effect(() => () => store.reset(), 'promptor: state')
      },
    }
  },
})
