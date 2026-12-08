/**
 * Anexar comentário — quote a text selection of a file preview with a comment.
 *
 * The native "quote text" action works on the conversation text. This module
 * adds the same gesture to the right-sidebar document preview: selecting text
 * in a plain-text, code, or Markdown preview shows a floating "Citar texto"
 * button; it opens a small popover asking for a comment. Confirming attaches a
 * composer chip (a reference attachment, like an @file reference) whose label
 * is a title derived from the comment and the quoted passage. Clicking the
 * chip reopens the popover to edit the comment or remove the attachment; the
 * model receives the passage and the comment when the message is sent.
 *
 * The chip is a normal input reference: the composer owns it, Backspace
 * deletes it whole, and the draft keeps only its short reference. The comment
 * body lives in browser storage under that reference and is serialized into
 * the outgoing message by this module's reference codec.
 */

window.__ModuleLoader__.load({
  id: '@teintinu/dhp-anexar-comentario',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useEffect, useRef, useState, useSyncExternalStore } = React

    /** Locale namespace of this plugin. */
    const NS = 'anexarComentario'
    /** Reference-source name; also the composer chip's `data-composer-chip` value. */
    const SOURCE = 'comment'
    /** Browser-storage prefix of one attachment payload. */
    const STORAGE_PREFIX = 'dsh.anexar-comentario.v1.'
    /** Attachments older than this are pruned on load. */
    const KEEP_MS = 30 * 24 * 60 * 60 * 1000
    const MAX_COMMENT = 4000
    /** Ceiling for one quoted passage; longer selections are cut and the popover says so. */
    const MAX_QUOTE = 12_000
    const TITLE_MAX = 56
    /** The preview region the plain-text and code bodies render inside. */
    const PREVIEW_BODY = '[data-textpreview-body]'
    /** The tab root that names the previewed file address. */
    const PREVIEW_ROOT = '[data-textpreview-url]'

    /** Copy registered under the plugin's locale namespace. */
    const en = {
      action: 'Quote text',
      newTitle: 'Quote with comment',
      editTitle: 'Edit comment',
      comment: 'Comment',
      placeholder: 'What do you want to say about this passage?',
      attach: 'Attach',
      save: 'Save',
      cancel: 'Cancel',
      remove: 'Remove',
      close: 'Close',
      empty: 'Write a comment before attaching.',
      failed: 'Could not attach the comment. The message may be sending, or the session is no longer open.',
      storage: 'Could not save the comment in this browser. Check that local storage is available.',
      sessionGone: 'That session is no longer open, so the attachment could not be added.',
      composerRefused: 'The message box did not accept the attachment. Try again when it is idle.',
      conversation: 'Conversation',
      goto: 'Go to passage',
      gotoFailed: 'Could not open the file in the right panel.',
      unreadable: 'This attachment is no longer available. Remove it and attach the passage again.',
      truncated: 'Long passage: only the first {max} characters are attached.',
    }
    const pt = {
      action: 'Citar texto',
      newTitle: 'Citar com comentário',
      editTitle: 'Editar comentário',
      comment: 'Comentário',
      placeholder: 'O que você quer dizer sobre este trecho?',
      attach: 'Anexar',
      save: 'Salvar',
      cancel: 'Cancelar',
      remove: 'Remover',
      close: 'Fechar',
      empty: 'Escreva um comentário antes de anexar.',
      failed: 'Não foi possível anexar o comentário. A mensagem pode estar sendo enviada, ou a sessão não está mais aberta.',
      storage: 'Não foi possível guardar o comentário neste navegador. Verifique se o armazenamento local está disponível.',
      sessionGone: 'A sessão do arquivo não está mais aberta; não foi possível anexar.',
      composerRefused: 'A caixa de mensagem não aceitou o anexo. Tente de novo quando ela estiver livre.',
      conversation: 'Conversa',
      goto: 'Ir para o trecho',
      gotoFailed: 'Não foi possível abrir o arquivo no painel da direita.',
      unreadable: 'Este anexo não está mais disponível. Remova-o e anexe o trecho de novo.',
      truncated: 'Trecho longo: apenas os primeiros {max} caracteres serão anexados.',
    }
    const zh = {
      action: '引用文本',
      newTitle: '带评论引用',
      editTitle: '编辑评论',
      comment: '评论',
      placeholder: '你想对这段文字说什么？',
      attach: '附加',
      save: '保存',
      cancel: '取消',
      remove: '删除',
      close: '关闭',
      empty: '请先写一条评论。',
      failed: '无法附加评论。消息可能正在发送，或会话已关闭。',
      storage: '无法把评论保存在此浏览器中。请检查本地存储是否可用。',
      sessionGone: '该会话已关闭，无法附加。',
      composerRefused: '消息框未接受该附件，请在空闲时重试。',
      conversation: '对话',
      goto: '定位到所选内容',
      gotoFailed: '无法在右侧打开该文件。',
      unreadable: '此附件已不可用。请删除它并重新附加所选文本。',
      truncated: '选中内容较长：只会附加前 {max} 个字符。',
    }

    /** Injected stylesheet, removed with the plugin. */
    const CSS = `
      .dhp-ac-button {
        position: fixed;
        z-index: 1000;
        display: inline-flex;
        align-items: center;
        gap: 4px;
        padding: 5px 10px;
        border: none;
        border-radius: 999px;
        background: var(--dsw-alias-button-floating-fill);
        box-shadow: var(--dsw-elevation-panel);
        color: var(--dsw-alias-label-primary);
        font: var(--dsw-font-xs-13);
        cursor: pointer;
        white-space: nowrap;
      }
      .dhp-ac-button:focus-visible { outline: 2px solid var(--dsw-alias-state-business-primary); }
      @media (hover: hover) {
        .dhp-ac-button:hover { background: var(--dsw-alias-button-floating-hover); }
      }

      .dhp-ac-chat-action {
        border: none;
        border-radius: 999px;
        padding: 5px 10px;
        background: var(--dsw-alias-button-floating-fill);
        box-shadow: var(--dsw-elevation-panel);
        color: var(--dsw-alias-label-primary);
        font: var(--dsw-font-xs-13);
        cursor: pointer;
        white-space: nowrap;
      }
      .dhp-ac-chat-action:focus-visible { outline: 2px solid var(--dsw-alias-state-business-primary); }
      @media (hover: hover) {
        .dhp-ac-chat-action:hover { background: var(--dsw-alias-button-floating-hover); }
      }

      .dhp-ac-popover {
        position: fixed;
        z-index: 1001;
        box-sizing: border-box;
        width: 360px;
        max-width: calc(100vw - 16px);
        max-height: calc(100vh - 16px);
        overflow: auto;
        display: flex;
        flex-direction: column;
        gap: 10px;
        padding: 14px;
        border-radius: var(--dsw-radius-lg);
        background: var(--dsw-alias-bg-layer-2);
        box-shadow: var(--dsw-elevation-prominent);
        color: var(--dsw-alias-label-primary);
        font-family: var(--dsw-font-family);
        font-size: var(--dsh-content-font-size-secondary, 13px);
      }

      .dhp-ac-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
      .dhp-ac-heading { font-weight: 500; }
      .dhp-ac-icon {
        display: inline-flex; align-items: center; justify-content: center;
        width: 22px; height: 22px; padding: 0; border: none; border-radius: var(--dsw-radius-sm);
        background: transparent; color: var(--dsw-alias-label-secondary); cursor: pointer;
      }
      .dhp-ac-icon:focus-visible { outline: 2px solid var(--dsw-alias-state-business-primary); }
      @media (hover: hover) {
        .dhp-ac-icon:hover { background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-primary); }
      }

      .dhp-ac-pathrow { display: flex; align-items: center; gap: 8px; }
      .dhp-ac-path {
        flex: 1; min-width: 0;
        overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
        color: var(--dsw-alias-label-secondary); font-size: 12px;
      }
      .dhp-ac-goto {
        flex: none;
        padding: 3px 8px;
        border: none; border-radius: var(--dsw-radius-sm);
        background: transparent;
        color: var(--dsw-alias-state-business-primary);
        font: inherit; font-size: 12px; cursor: pointer;
      }
      .dhp-ac-goto:focus-visible { outline: 2px solid var(--dsw-alias-state-business-primary); }
      @media (hover: hover) {
        .dhp-ac-goto:hover { background: var(--dsw-alias-interactive-bg-hover); }
      }
      .dhp-ac-quote {
        max-height: 96px; overflow: auto;
        padding: 8px 10px;
        border-left: 2px solid var(--dsw-alias-border-l3);
        background: var(--dsw-alias-bg-layer-3);
        border-radius: var(--dsw-radius-sm);
        color: var(--dsw-alias-label-secondary);
        font-size: 12px; line-height: 1.5;
        white-space: pre-wrap; word-break: break-word;
      }
      .dhp-ac-quote::before { content: '“'; }
      .dhp-ac-quote::after { content: '”'; }

      .dhp-ac-note { margin: 0; color: var(--dsw-alias-state-warn-label); font-size: 12px; line-height: 1.45; }

      .dhp-ac-textarea {
        box-sizing: border-box; width: 100%; min-height: 76px; max-height: 220px; resize: vertical;
        padding: 8px 10px;
        border: 0.5px solid var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-md);
        background: var(--dsw-alias-bg-base);
        color: var(--dsw-alias-label-primary);
        font-family: inherit; font-size: var(--dsh-content-font-size-secondary, 13px); line-height: 1.5;
      }
      .dhp-ac-textarea:focus { border-color: var(--dsw-alias-border-l3); }
      .dhp-ac-textarea::placeholder { color: var(--dsw-alias-label-tertiary); }

      .dhp-ac-error { margin: 0; color: var(--dsw-alias-label-error); font-size: 12px; line-height: 1.45; }

      .dhp-ac-actions { display: flex; align-items: center; gap: 8px; }
      .dhp-ac-spacer { flex: 1; }
      .dhp-ac-action {
        padding: 6px 12px; border: none; border-radius: var(--dsw-radius-md);
        font: inherit; cursor: pointer;
      }
      .dhp-ac-action:focus-visible { outline: 2px solid var(--dsw-alias-state-business-primary); }
      .dhp-ac-primary { background: var(--dsw-alias-button-primary-fill); color: var(--dsw-alias-label-primary-foreground); }
      .dhp-ac-ghost { background: transparent; color: var(--dsw-alias-label-secondary); }
      .dhp-ac-danger { background: transparent; color: var(--dsw-alias-label-error); }
      @media (hover: hover) {
        .dhp-ac-primary:hover { background: var(--dsw-alias-button-primary-hover); }
        .dhp-ac-ghost:hover { background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-primary); }
        .dhp-ac-danger:hover { background: var(--dsw-alias-interactive-bg-hover-danger); }
      }

      /* The host draws the chip; this only hints that its own click reopens the comment. */
      [data-composer-chip='comment'] { cursor: pointer; }
      @media (hover: hover) {
        [data-composer-chip='comment']:hover::after {
          content: '✎';
          margin-left: 3px;
          color: var(--dsw-alias-state-business-primary);
          font-size: 11px;
        }
      }
    `

    /** Minimal observable store driving the overlay's editor state. */
    function createStore(initial) {
      let value = initial
      const listeners = new Set()
      return {
        getSnapshot: () => value,
        subscribe: (listener) => {
          listeners.add(listener)
          return () => { listeners.delete(listener) }
        },
        set: (next) => {
          value = next
          for (const listener of listeners) listener()
        },
      }
    }

    /** Clamp a number into an inclusive range. */
    function clamp(value, min, max) {
      return Math.min(Math.max(value, min), max)
    }

    /** Read a `dsh-resource://file/…` address into its session and path parts. */
    function parseFileAddress(address) {
      if (typeof address !== 'string' || !address.startsWith('dsh-resource://file/')) return undefined
      const end = address.search(/[?#]/)
      const body = address.slice('dsh-resource://file/'.length, end === -1 ? undefined : end)
      const parts = body.split('/')
      const scope = parts[0]
      if (scope === 'session') {
        const [id, ...segments] = parts.slice(1)
        if (!id || segments.length === 0) return undefined
        try {
          return { scope, sessionId: decodeURIComponent(id), path: segments.map(decodeURIComponent).join('/') }
        } catch { return undefined }
      }
      if (scope === 'absolute') {
        const segments = parts.slice(1)
        if (segments.length === 0) return undefined
        try {
          return { scope, path: '/' + segments.map(decodeURIComponent).join('/') }
        } catch { return undefined }
      }
      return undefined
    }

    /** Build the `dsh-resource://file/session/<id>/<path>` address of one previewed file. */
    function fileAddressOf(sessionId, path) {
      const encode = segment => encodeURIComponent(segment).replace(/%3A/gi, ':')
      return `dsh-resource://file/session/${encode(sessionId)}/${path.split('/').map(encode).join('/')}`
    }

    /** Whether a DOM range reaches one element, tolerating detached nodes. */
    function intersects(range, node) {
      try { return range.intersectsNode(node) } catch { return false }
    }

    /** Collapse the line numbers a selection touched into its first and last line. */
    function lineRangeOf(lines) {
      if (lines.length === 0) return undefined
      return { lineStart: Math.min(...lines), lineEnd: Math.max(...lines) }
    }

    /**
     * Read the source lines a selection covers, when the preview exposes them.
     * Plain text carries one row per line; the code viewer's rows are `pre .line`
     * in document order. The rendered Markdown view has no line anchors, so it
     * yields no range and the attachment can still open the file without scrolling.
     * @param range - the browser selection.
     * @param body - the preview's scrolling body.
     * @returns the first and last line, or undefined when the view has no anchors.
     */
    function capturePassageLines(range, body) {
      const plain = body.querySelector('[data-textpreview-plain]')
      if (plain !== null) {
        const lines = Array.from(plain.querySelectorAll('[data-textpreview-line]'))
          .filter(row => intersects(range, row))
          .map(row => Number(row.getAttribute('data-textpreview-line')))
          .filter(Number.isFinite)
        return lineRangeOf(lines)
      }
      const code = body.querySelector('[data-code-preview]')
      if (code !== null) {
        const rows = Array.from(code.querySelectorAll('pre .line'))
        const lines = []
        rows.forEach((row, index) => { if (intersects(range, row)) lines.push(index + 1) })
        if (lines.length === 0) {
          // The selection may end inside the highlighted spans; fall back to
          // the row holding each endpoint.
          for (const node of [range.startContainer, range.endContainer]) {
            const element = node.nodeType === 1 ? node : node.parentElement
            const row = element === null ? null : element.closest('.line')
            const index = row === null ? -1 : rows.indexOf(row)
            if (index >= 0) lines.push(index + 1)
          }
        }
        return lineRangeOf(lines)
      }
      return undefined
    }

    /** Read one attachment payload from browser storage. */
    function readPayload(ref) {
      try {
        const raw = localStorage.getItem(STORAGE_PREFIX + ref)
        if (raw === null) return null
        const value = JSON.parse(raw)
        if (value === null || typeof value !== 'object') return null
        if (typeof value.quote !== 'string' || typeof value.comment !== 'string' || typeof value.path !== 'string') return null
        return value
      } catch { return null }
    }

    /**
     * Store one attachment payload.
     * @returns whether the browser accepted the write.
     */
    function writePayload(ref, payload) {
      try {
        localStorage.setItem(STORAGE_PREFIX + ref, JSON.stringify(payload))
        return true
      } catch { return false }
    }

    /** Drop attachment payloads nobody can reach anymore. */
    function prunePayloads() {
      const now = Date.now()
      try {
        for (let index = localStorage.length - 1; index >= 0; index -= 1) {
          const key = localStorage.key(index)
          if (key === null || !key.startsWith(STORAGE_PREFIX)) continue
          let createdAt = 0
          try {
            const value = JSON.parse(localStorage.getItem(key) ?? '{}')
            createdAt = typeof value.createdAt === 'number' ? value.createdAt : 0
          } catch { createdAt = 0 }
          if (createdAt === 0 || now - createdAt > KEEP_MS) localStorage.removeItem(key)
        }
      } catch { /* storage unavailable */ }
    }

    /** One attachment reference identity; unique per attachment. */
    function newRef() {
      return `c-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
    }

    /** Strip inline Markdown so a title reads as plain text. */
    function plainText(value) {
      return value
        .replace(/```[\s\S]*?```/g, ' ')
        .replace(/`([^`]*)`/g, '$1')
        .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
        .replace(/[#>*_~|]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
    }

    /** Cut text at a word boundary, adding an ellipsis. */
    function shorten(value, max) {
      if (value.length <= max) return value
      const cut = value.slice(0, max)
      const at = cut.lastIndexOf(' ')
      return `${(at > max * 0.6 ? cut.slice(0, at) : cut).trimEnd()}…`
    }

    /** First sentence of a plain-text comment. */
    function firstSentence(value) {
      const match = value.match(/^[\s\S]*?[.!?](?=\s|$)/)
      return (match === null ? value : match[0]).trim()
    }

    /**
     * Derive the attachment title from the comment and the quoted passage.
     * A descriptive comment becomes the title on its own; a short one is
     * completed by the beginning of the quoted text, so the chip still says
     * what the passage is about.
     * @param comment - the user's comment.
     * @param quote - selected passage.
     * @param path - file path.
     * @returns a one-line title.
     */
    function buildTitle(comment, quote, path) {
      const name = path.slice(path.lastIndexOf('/') + 1) || path
      const cleanComment = plainText(comment)
      const cleanQuote = plainText(quote)
      if (cleanComment !== '') {
        let title = firstSentence(cleanComment)
        if (title.length < 16 && cleanQuote !== '') title = `${title} — ${shorten(cleanQuote, 34)}`
        return shorten(title === '' ? name : title, TITLE_MAX)
      }
      if (cleanQuote !== '') return shorten(cleanQuote, TITLE_MAX)
      return name === '' ? 'Comment' : name
    }

    /** The model-visible body of one attachment. */
    function modelText(payload) {
      const quoted = payload.quote
        .replace(/\r\n?/g, '\n')
        .split('\n')
        .map(line => (line === '' ? '>' : `> ${line}`))
        .join('\n')
      const lines = typeof payload.lineStart === 'number'
        ? `Lines: ${payload.lineEnd === undefined || payload.lineEnd === payload.lineStart
          ? payload.lineStart : `${payload.lineStart}-${payload.lineEnd}`}`
        : null
      return [
        `## Comment: ${payload.title}`,
        payload.origin === 'chat' ? 'Source: conversation' : `File: ${payload.path}`,
        ...(lines === null ? [] : [lines]),
        '',
        'Quoted text:',
        quoted,
        '',
        'Comment:',
        payload.comment,
      ].join('\n')
    }

    /** The composer reference produced for one attachment. */
    function referenceOf(payload, ref) {
      return {
        source: SOURCE,
        ref,
        label: payload.title,
        appearance: 'file',
        clipboardText: `[comment] ${payload.title}`,
      }
    }

    /** Resolve one session's scoped context and input facade. */
    function sessionInput(ctx, sessionId) {
      const actx = ctx.sessions.scope(sessionId)
      if (actx === undefined) throw Object.assign(new Error('anexar-comentario: session scope is not retained'), { code: 'session' })
      try {
        return { actx, input: ctx.conversation.input.for(actx) }
      } catch (cause) {
        throw Object.assign(new Error('anexar-comentario: the composer is unavailable', { cause }), { code: 'session' })
      }
    }

    /**
     * Detect-coordinate span of one attachment chip in the current draft.
     *
     * Chip occurrences are reported in clipboard coordinates, where every
     * atomic node expands to its clipboard text, while span events address the
     * detect projection, where each atomic node occupies one U+FFFC. Both the
     * semantic draft (with quotes and the leading command chip) and the
     * occurrence offsets come from the composer's own persisted projection.
     */
    function chipSpan(input, ref) {
      const state = input.state.getSnapshot()
      const occurrence = state.occurrences.find(item => item.source === SOURCE && item.ref === ref)
      if (occurrence === undefined) return null
      let snapshot
      try { snapshot = input.draftSnapshot } catch { return null }
      if (snapshot === null || typeof snapshot !== 'object') return null
      const atoms = []
      for (const reference of snapshot.references ?? []) {
        atoms.push({ offset: reference.offset, length: reference.length })
      }
      for (const quote of snapshot.quotes ?? []) {
        atoms.push({ offset: quote.offset, length: quote.length })
      }
      const token = snapshot.command?.token
      if (typeof token === 'string' && token.trimEnd() !== '') {
        atoms.push({ offset: 0, length: token.trimEnd().length })
      }
      let detect = occurrence.offset
      for (const atom of atoms) {
        if (atom.offset >= occurrence.offset) continue
        // A boundary inside an atomic node cannot be addressed; refuse instead
        // of deleting the wrong passage.
        if (atom.offset + atom.length > occurrence.offset) return null
        detect -= atom.length - 1
      }
      return { start: detect, end: detect + 1, draftRev: state.draftRev }
    }

    /** Resolve the composer's live insertion span through whichever face exposes it. */
    function captureInsertion(input) {
      if (typeof input.captureInsertion === 'function') return input.captureInsertion()
      if (input.actions !== undefined && typeof input.actions.captureInsertion === 'function') {
        return input.actions.captureInsertion()
      }
      throw Object.assign(new Error('anexar-comentario: the composer exposes no insertion point'), { code: 'composer' })
    }

    /** Insert one attachment chip at the composer's live selection. */
    function insertChip(ctx, sessionId, reference) {
      const { actx, input } = sessionInput(ctx, sessionId)
      const span = captureInsertion(input)
      const applied = actx.bail(actx, 'slash/input-insert-reference', { reference, span }) === true
      if (!applied) throw Object.assign(new Error('anexar-comentario: the composer refused the attachment'), { code: 'composer' })
      input.focus()
      return input
    }

    /** Replace one attachment chip in place, keeping its position. */
    function replaceChip(ctx, sessionId, ref, reference) {
      const { actx, input } = sessionInput(ctx, sessionId)
      const before = input.state.getSnapshot()
      const occurrence = before.occurrences.find(item => item.source === SOURCE && item.ref === ref)
      const span = chipSpan(input, ref)
      if (span === null || occurrence === undefined) throw new Error('anexar-comentario: the attachment chip is gone')
      const removed = actx.bail(actx, 'slash/input-insert-text', { text: '', span }) === true
      if (!removed) throw Object.assign(new Error('anexar-comentario: the composer refused the edit'), { code: 'composer' })
      const insertAt = () => {
        const after = input.state.getSnapshot()
        return actx.bail(actx, 'slash/input-insert-reference', {
          reference, span: { start: span.start, end: span.start, draftRev: after.draftRev },
        }) === true
      }
      if (!insertAt()) {
        // Never leave the removal behind: restore the previous chip in place.
        actx.bail(actx, 'slash/input-insert-reference', {
          reference: {
            source: SOURCE,
            ref: occurrence.ref,
            label: occurrence.label,
            ...(occurrence.appearance === undefined ? {} : { appearance: occurrence.appearance }),
            clipboardText: occurrence.clipboardText,
          },
          span: { start: span.start, end: span.start, draftRev: input.state.getSnapshot().draftRev },
        })
        throw new Error('anexar-comentario: the composer refused the replacement')
      }
      input.focus()
      return input
    }

    /** Remove one attachment chip; its payload stays reachable for undo. */
    function removeChip(ctx, sessionId, ref) {
      const { actx, input } = sessionInput(ctx, sessionId)
      const span = chipSpan(input, ref)
      if (span === null) throw new Error('anexar-comentario: the attachment chip is gone')
      const removed = actx.bail(actx, 'slash/input-insert-text', { text: '', span }) === true
      if (!removed) throw Object.assign(new Error('anexar-comentario: the composer refused the removal'), { code: 'composer' })
      input.focus()
      return input
    }

    /**
     * Reveal the attachment's file in the right sidebar and scroll to its first
     * line. The file need not be open: openResource claims it, expands the
     * column, and records the line as navigation.
     */
    function gotoPassage(ctx, sessionId, path, lineStart) {
      const options = { destination: 'sidebar' }
      if (typeof lineStart === 'number' && Number.isFinite(lineStart)) options.params = { line: lineStart }
      ctx.sidebarRight.openResource(fileAddressOf(sessionId, path), options)
    }

    /** Last client rect of a selection, or its bounding rect. */
    function endRect(range) {
      const rects = range.getClientRects()
      const rect = rects.length > 0 ? rects[rects.length - 1] : range.getBoundingClientRect()
      return { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom }
    }

    /**
     * Read a selection made inside a file preview.
     * @returns the passage, its file and session, and the anchor rect, or null.
     */
    function readPreviewSelection() {
      const selection = window.getSelection()
      if (selection === null || selection.isCollapsed || selection.rangeCount === 0) return null
      const range = selection.getRangeAt(0)
      const node = range.commonAncestorContainer
      const element = node.nodeType === 1 ? node : node.parentElement
      if (element === null || typeof element.closest !== 'function') return null
      // Preview chrome (Load more, Retry, toolbar buttons, hidden labels) is not
      // source text, even though it lives inside the scrolling body.
      if (element.closest('button, [role="button"], [aria-hidden="true"]') !== null) return null
      const body = element.closest(PREVIEW_BODY)
      if (body === null) return null
      const root = body.closest(PREVIEW_ROOT)
      if (root === null) return null
      const file = parseFileAddress(root.getAttribute('data-textpreview-url'))
      if (file === undefined || file.scope !== 'session') return null
      const text = range.toString()
      if (text.trim() === '') return null
      const rect = endRect(range)
      const lines = capturePassageLines(range, body)
      return { text, sessionId: file.sessionId, path: file.path, rect, ...(lines === undefined ? {} : lines) }
    }

    /** Fixed placement of the floating action beside one selection. */
    function actionPlacement(rect) {
      const width = 116
      const height = 30
      const left = clamp(rect.right - width / 2, 8, window.innerWidth - width - 8)
      const above = rect.top - height - 8
      const top = above >= 8 ? above : clamp(rect.bottom + 8, 8, window.innerHeight - height - 8)
      return { left, top }
    }

    /** Fixed placement of the editor popover beside one anchor point. */
    function popoverPlacement(anchor) {
      const width = 360
      const height = 340
      const left = clamp(anchor.x - 60, 8, Math.max(8, window.innerWidth - width - 8))
      const above = anchor.y - height - 12
      const top = above >= 8 ? above : clamp(anchor.y + 12, 8, Math.max(8, window.innerHeight - height - 8))
      return { left, top }
    }

    /**
     * Build the overlay entry: the selection action and its comment editor.
     * @param ctx - plugin context (services used at gesture time).
     * @param store - shared editor state, also driven by the reference source.
     * @returns the slot component.
     */
    function createOverlay(ctx, store) {
      return function AnexarComentarioOverlay({ t }) {
        const editor = useSyncExternalStore(store.subscribe, store.getSnapshot)
        const [selection, setSelection] = useState(null)

        // Track selections inside a file preview; the action lives while one exists.
        useEffect(() => {
          let frame = 0
          const update = () => {
            frame = 0
            setSelection(previous => {
              const next = readPreviewSelection()
              if (next === null) return null
              if (previous !== null && previous.text === next.text && previous.path === next.path
                && Math.abs(previous.rect.top - next.rect.top) < 1
                && Math.abs(previous.rect.right - next.rect.right) < 1) return previous
              return next
            })
          }
          const schedule = () => { if (frame === 0) frame = window.requestAnimationFrame(update) }
          document.addEventListener('selectionchange', schedule)
          window.addEventListener('scroll', schedule, true)
          window.addEventListener('resize', schedule)
          return () => {
            if (frame !== 0) window.cancelAnimationFrame(frame)
            document.removeEventListener('selectionchange', schedule)
            window.removeEventListener('scroll', schedule, true)
            window.removeEventListener('resize', schedule)
          }
        }, [])

        const openEditor = (value) => { store.set({ ...value, key: Date.now() }) }

        const close = React.useCallback(() => { store.set(null) }, [store])

        const submit = (text) => {
          const payload = {
            title: buildTitle(text, editor.quote, editor.path),
            path: editor.path,
            origin: editor.origin === 'chat' ? 'chat' : 'file',
            quote: editor.quote,
            comment: text.trim(),
            ...(editor.lineStart === undefined ? {} : { lineStart: editor.lineStart }),
            ...(editor.lineEnd === undefined ? {} : { lineEnd: editor.lineEnd }),
            createdAt: Date.now(),
          }
          if (editor.mode === 'edit' && typeof editor.ref === 'string') {
            // A fresh reference keeps undo honest: the restored chip still
            // resolves to the payload the user was editing.
            const ref = newRef()
            if (!writePayload(ref, payload)) throw Object.assign(new Error('storage'), { code: 'storage' })
            const input = replaceChip(ctx, editor.sessionId, editor.ref, referenceOf(payload, ref))
            input.focus()
          } else {
            const ref = newRef()
            if (!writePayload(ref, payload)) throw Object.assign(new Error('storage'), { code: 'storage' })
            insertChip(ctx, editor.sessionId, referenceOf(payload, ref))
          }
          close()
        }

        const remove = () => {
          removeChip(ctx, editor.sessionId, editor.ref)
          close()
        }

        const action = selection === null || editor !== null ? null : h('button', {
          type: 'button',
          className: 'dhp-ac-button',
          style: actionPlacement(selection.rect),
          onMouseDown: event => { event.preventDefault() },
          onClick: () => {
            const place = actionPlacement(selection.rect)
            openEditor({
              mode: 'new', ref: null, sessionId: selection.sessionId, origin: 'file',
              path: selection.path, quote: selection.text.slice(0, MAX_QUOTE),
              truncated: selection.text.length > MAX_QUOTE, comment: '',
              lineStart: selection.lineStart, lineEnd: selection.lineEnd,
              anchor: { x: place.left, y: place.top },
            })
          },
        }, t('action'))

        const popover = editor === null ? null : h(CommentEditor, {
          key: editor.key,
          t,
          editor,
          anchor: editor.anchor,
          onCancel: close,
          onSubmit: submit,
          onRemove: editor.mode === 'edit' ? remove : null,
          onGoto: editor.mode === 'edit' && editor.path !== ''
            ? () => { gotoPassage(ctx, editor.sessionId, editor.path, editor.lineStart) }
            : null,
        })

        return h(React.Fragment, null, action, popover)
      }
    }

    /**
     * Quote action of the chat transcript. It shadows the shipped quote button
     * under the same keyed seat: selecting transcript text still opens this
     * seat, but the action asks for a comment instead of inserting a plain
     * quote. The surface that hosts the button owns its placement.
     * @param store - shared editor state read by the overlay popover.
     * @returns the seat component.
     */
    function createChatQuoteAction(store) {
      return function CommentQuoteAction({ dismiss, readText, clearSelection, useSession, t }) {
        const enabled = useSession(s => !s.removed && (s.subagent === null
          || s.subagent.address.mode === 'continuable'))
        const sessionId = useSession(s => s.sessionId)
        const buttonRef = useRef(null)
        useEffect(() => {
          if (!enabled) dismiss()
        }, [enabled, dismiss])
        if (!enabled) return null
        return h('button', {
          ref: buttonRef,
          type: 'button',
          className: 'dhp-ac-chat-action',
          onMouseDown: event => { event.preventDefault() },
          onClick: () => {
            const text = readText()
            if (text === null || sessionId === undefined) { dismiss(); return }
            const rect = buttonRef.current === null ? undefined : buttonRef.current.getBoundingClientRect()
            store.set({
              mode: 'new', ref: null, sessionId, origin: 'chat',
              path: '', quote: text.slice(0, MAX_QUOTE),
              truncated: text.length > MAX_QUOTE, comment: '',
              anchor: rect === undefined ? { x: 24, y: 24 } : { x: rect.left + rect.width / 2, y: rect.top },
              key: Date.now(),
            })
            clearSelection()
            dismiss()
          },
        }, t('action'))
      }
    }

    /** Comment editor popover: new attachment or an existing one. */
    function CommentEditor({ t, editor, anchor, onCancel, onSubmit, onRemove, onGoto }) {
      const [text, setText] = useState(editor.comment)
      const [error, setError] = useState(null)
      const [placement, setPlacement] = useState(() => popoverPlacement(anchor))
      const rootRef = useRef(null)
      const areaRef = useRef(null)
      const initial = useRef(editor.comment)
      const current = useRef(editor.comment)
      current.current = text

      useEffect(() => {
        const area = areaRef.current
        if (area !== null) area.focus()
      }, [])

      // The estimate only covers the first paint; the measured card decides the
      // final position so it never leaves the viewport.
      React.useLayoutEffect(() => {
        const root = rootRef.current
        if (root === null) return
        const rect = root.getBoundingClientRect()
        const maxLeft = Math.max(8, window.innerWidth - rect.width - 8)
        const maxTop = Math.max(8, window.innerHeight - rect.height - 8)
        setPlacement({
          left: clamp(anchor.x - 60, 8, maxLeft),
          top: clamp(anchor.y - rect.height - 12, 8, maxTop),
        })
      }, [anchor.x, anchor.y])

      useEffect(() => {
        // A typed comment is work in progress: a stray click or Escape must not
        // throw it away. Cancel is the explicit discard.
        const dismiss = () => {
          if (current.current.trim() !== initial.current.trim()) return
          onCancel()
        }
        const onPointerDown = (event) => {
          const root = rootRef.current
          if (root !== null && root.contains(event.target)) return
          dismiss()
        }
        const onKeyDown = (event) => {
          if (event.key !== 'Escape') return
          event.stopPropagation()
          dismiss()
        }
        document.addEventListener('pointerdown', onPointerDown, true)
        document.addEventListener('keydown', onKeyDown, true)
        return () => {
          document.removeEventListener('pointerdown', onPointerDown, true)
          document.removeEventListener('keydown', onKeyDown, true)
        }
      }, [onCancel])

      const save = () => {
        if (editor.unreadable === true) return
        const value = text.trim()
        if (value === '') { setError(t('empty')); return }
        try {
          onSubmit(value)
        } catch (cause) {
          console.error('[anexar-comentario]', cause)
          const code = cause !== null && typeof cause === 'object' ? cause.code : undefined
          setError(code === 'storage' ? t('storage') : code === 'session' ? t('sessionGone')
            : code === 'composer' ? t('composerRefused') : t('failed'))
        }
      }

      const attemptRemove = () => {
        if (onRemove === null) return
        try {
          onRemove()
        } catch (cause) {
          console.error('[anexar-comentario]', cause)
          setError(t('failed'))
        }
      }

      // Going to the passage is navigation, not a commit: it closes only when
      // there is nothing typed to lose.
      const attemptGoto = () => {
        if (onGoto === null) return
        try {
          onGoto()
          if (current.current.trim() === initial.current.trim()) onCancel()
        } catch (cause) {
          console.error('[anexar-comentario]', cause)
          setError(t('gotoFailed'))
        }
      }

      const lineSuffix = typeof editor.lineStart === 'number'
        ? editor.lineEnd !== undefined && editor.lineEnd !== editor.lineStart
          ? `#L${editor.lineStart}-L${editor.lineEnd}` : `#L${editor.lineStart}`
        : ''
      const sourceLabel = editor.path !== ''
        ? `${editor.path}${lineSuffix}`
        : (editor.origin === 'chat' ? t('conversation') : '')

      const heading = editor.mode === 'edit' ? t('editTitle') : t('newTitle')
      const unreadable = editor.unreadable === true
      return h('div', {
        ref: rootRef,
        className: 'dhp-ac-popover',
        style: { left: placement.left, top: placement.top },
        role: 'dialog',
        'aria-label': heading,
        onKeyDown: (event) => {
          if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
            event.preventDefault()
            save()
          }
        },
      },
      h('div', { className: 'dhp-ac-head' },
        h('span', { className: 'dhp-ac-heading' }, heading),
        h('button', {
          type: 'button', className: 'dhp-ac-icon', 'aria-label': t('close'),
          onMouseDown: event => { event.preventDefault() },
          onClick: onCancel,
        }, h('svg', { width: 14, height: 14, viewBox: '0 0 14 14', 'aria-hidden': true, fill: 'none' },
          h('path', {
            d: 'M3.2 3.2 10.8 10.8M10.8 3.2 3.2 10.8',
            stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round',
          }))),
      ),
      unreadable
        ? h('p', { className: 'dhp-ac-error', role: 'alert' }, t('unreadable'))
        : h(React.Fragment, null,
          sourceLabel === '' ? null : h('div', { className: 'dhp-ac-pathrow' },
            h('span', { className: 'dhp-ac-path', title: editor.path }, sourceLabel),
            onGoto === null ? null : h('button', {
              type: 'button', className: 'dhp-ac-goto', onClick: attemptGoto,
            }, t('goto')),
          ),
          h('div', { className: 'dhp-ac-quote' }, editor.quote.length > 1200 ? `${editor.quote.slice(0, 1200)}…` : editor.quote),
          editor.truncated === true
            ? h('p', { className: 'dhp-ac-note' }, t('truncated', { max: String(MAX_QUOTE) }))
            : null,
          h('textarea', {
            ref: areaRef,
            className: 'dhp-ac-textarea',
            'aria-label': t('comment'),
            'aria-describedby': error === null ? undefined : 'dhp-ac-error',
            placeholder: t('placeholder'),
            rows: 3,
            maxLength: MAX_COMMENT,
            value: text,
            onChange: event => { setText(event.target.value); setError(null) },
          }),
          error === null ? null : h('p', { id: 'dhp-ac-error', className: 'dhp-ac-error', role: 'alert' }, error),
        ),
      h('div', { className: 'dhp-ac-actions' },
        onRemove === null ? null : h('button', {
          type: 'button', className: 'dhp-ac-action dhp-ac-danger', onClick: attemptRemove,
        }, t('remove')),
        h('span', { className: 'dhp-ac-spacer' }),
        h('button', {
          type: 'button', className: 'dhp-ac-action dhp-ac-ghost', onClick: onCancel,
        }, t('cancel')),
        unreadable ? null : h('button', {
          type: 'button', className: 'dhp-ac-action dhp-ac-primary', onClick: save,
        }, editor.mode === 'edit' ? t('save') : t('attach')),
      ))
    }

    /** Injected stylesheet installer; returns its own remover. */
    function installStyles() {
      const tagId = '@teintinu/dhp-anexar-comentario/client.css'
      const existing = document.querySelector(`style[data-plugin-css="${tagId}"]`)
      if (existing !== null) return () => {}
      const tag = document.createElement('style')
      tag.dataset.plugin = '@teintinu/dhp-anexar-comentario'
      tag.dataset.pluginCss = tagId
      tag.textContent = CSS
      document.head.append(tag)
      return () => { tag.remove() }
    }

    return {
      inject: ['slots', 'locale', 'sessions', 'conversation', 'inputTriggers', 'sidebarRight'],
      apply(ctx) {
        const store = createStore(null)
        const pointer = { x: 0, y: 0 }

        ctx.effect(() => ctx.locale.register(NS, { zh, en, pt }), 'anexar-comentario: dictionaries')
        ctx.effect(installStyles, 'anexar-comentario: styles')
        ctx.effect(prunePayloads, 'anexar-comentario: payload prune')

        // Remember the gesture point so a chip click can anchor its editor.
        ctx.effect(() => {
          const track = (event) => { pointer.x = event.clientX; pointer.y = event.clientY }
          document.addEventListener('pointerdown', track, true)
          return () => { document.removeEventListener('pointerdown', track, true) }
        }, 'anexar-comentario: pointer tracking')

        // The composer routes a chip click to the source that owns it.
        ctx.effect(() => ctx.inputTriggers.registerSource({
          trigger: '@',
          name: SOURCE,
          async candidates() { return [] },
          onPick() { return undefined },
          openReference(session, reference) {
            // An open editor keeps its place: clicking another attachment must
            // not throw away a comment already typed.
            if (store.getSnapshot() !== null) return true
            const payload = readPayload(reference.ref)
            store.set({
              mode: 'edit',
              ref: reference.ref,
              sessionId: session.sessionId,
              origin: payload === null ? 'file' : (payload.origin === 'chat' ? 'chat' : 'file'),
              path: payload === null ? '' : payload.path,
              quote: payload === null ? '' : payload.quote,
              comment: payload === null ? '' : payload.comment,
              truncated: false,
              lineStart: payload === null ? undefined : payload.lineStart,
              lineEnd: payload === null ? undefined : payload.lineEnd,
              unreadable: payload === null,
              anchor: { x: pointer.x, y: pointer.y },
              key: Date.now(),
            })
            return true
          },
          codec: {
            clipboardText(ref) {
              const payload = readPayload(ref)
              return payload === null ? `[comment] ${ref}` : `[comment] ${payload.title}`
            },
            async serialize(ref) {
              const payload = readPayload(ref)
              if (payload === null) throw new Error('anexar-comentario: the attachment is no longer available')
              return modelText(payload)
            },
          },
        }), 'anexar-comentario: reference source')

        // Lower shadowing rank than the shipped quote action: selecting chat
        // text opens the same seat, rendered by this component.
        const ChatQuoteAction = createChatQuoteAction(store)
        ctx.effect(() => ctx.slots.inject('conversation.chat.text-interaction', () => ctx.slots.register({
          name: 'conversation.chat.text-interaction',
          key: 'quote',
          priority: -100,
          locale: NS,
        }, ChatQuoteAction)), 'anexar-comentario: chat quote action')

        const Overlay = createOverlay(ctx, store)
        ctx.effect(() => ctx.slots.inject('shell.overlay', () => ctx.slots.register({
          name: 'shell.overlay',
          id: 'anexar-comentario',
          order: 100,
          locale: NS,
        }, Overlay)), 'anexar-comentario: overlay')
      },
    }
  },
})
