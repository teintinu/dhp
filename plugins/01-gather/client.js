/**
 * 01-gather — a discreta barra de bloqueios e TODOs do levantamento.
 *
 * Dois contadores ficam no canto inferior direito da página:
 *
 * - vermelho: pendências que impedem seguir para o planejamento — itens do
 *   bloco `revisar` do `TODO.md`, perguntas abertas e erros de gramática que a
 *   validação do repositório acusa;
 * - neutro: todos os TODOs — cada item do `TODO.md` mais as linhas `TODO:`,
 *   `FIXME:` e `REVIEW:` em `01-gather/features/`, `01-gather/domain/` e `01-gather/product/`.
 *
 * Clicar num contador abre o primeiro item daquele tipo no painel da direita,
 * no arquivo e na linha certos. Os contadores somem quando zeram e não
 * aparecem sem sessão à vista.
 *
 * A contagem é feita no navegador lendo os arquivos pelo serviço
 * `remote.workspaceFiles` da sessão; nada é gravado no repositório. O
 * subconjunto de regras de validação aqui espelha `validate()` de `index.js`
 * (que continua sendo a autoridade completa para `req_validate`); links para
 * `.md` são conferidos contra os arquivos varridos.
 */

window.__ModuleLoader__.load({
  id: '@teintinu/dhp-01-gather',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useCallback, useEffect, useState, useSyncExternalStore } = React

    /** Namespace de locale deste plugin. */
    const NS = 'gather'
    /** Pasta da fase; quando a sessão já abre nela, o prefixo fica vazio. */
    const GATHER_DIR = '01-gather'
    /** Lista de pendências do levantamento. */
    const TODO_FILE = 'TODO.md'
    /** Camadas varridas em busca de cards, cenários, casos e marcadores. */
    const ROOTS = ['features', 'criteria', 'rules', 'domain', 'product']
    /** Arquivos de raiz que completam o conjunto de links conhecidos. */
    const EXTRA_FILES = ['AGENTS.md']
    /** Ritmo do relógio; o contador se atualiza sozinho enquanto a aba está visível. */
    const REFRESH_MS = 15_000
    /** Linhas por página de leitura. */
    const PAGE_LINES = 800
    /** Teto de páginas por arquivo. */
    const MAX_PAGES = 40
    /** Teto de arquivos varridos, para não varrer um repositório alheio para sempre. */
    const MAX_FILES = 600
    /** Profundidade máxima de diretórios. */
    const MAX_DEPTH = 8

    const ID_HEAD = /^(#{1,2})\s+`([^`]+)`/
    const LINK_RE = /\]\(([^)\s]+)\)/g
    const MARKER_RE = /^\s*(TODO|FIXME|REVIEW):/
    const BULLET_RE = /^\s*[-*]\s+\S/

    const en = {
      pend: '{n} pending blockers before planning — click to open the first',
      todos: '{n} TODOs — click to open the first',
      pendLabel: 'Pending blockers: {n}',
      todosLabel: 'TODOs: {n}',
    }
    const pt = {
      pend: '{n} pendências antes do planejamento — clique para abrir a primeira',
      todos: '{n} TODOs — clique para abrir o primeiro',
      pendLabel: 'Pendências: {n}',
      todosLabel: 'TODOs: {n}',
    }

    /** Stylesheet owned by the plugin; removing it removes every rule. */
    const CSS = `
      .dhp-req-badges.dhp-req-badges {
        position: fixed;
        right: 14px;
        bottom: 12px;
        z-index: 40;
        display: inline-flex;
        align-items: center;
        gap: 6px;
        pointer-events: none;
      }
      .dhp-req-badge {
        pointer-events: auto;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        min-width: 24px;
        height: 20px;
        padding: 0 7px;
        border-radius: 999px;
        border: 1px solid transparent;
        font-family: inherit;
        font-size: 11px;
        font-weight: 600;
        line-height: 1;
        font-variant-numeric: tabular-nums;
        cursor: pointer;
        opacity: 0.78;
        box-shadow: 0 1px 2px rgba(0, 0, 0, 0.18);
        transition: opacity 0.15s ease, transform 0.15s ease;
      }
      .dhp-req-badge:hover { opacity: 1; transform: translateY(-1px); }
      .dhp-req-badge:focus-visible {
        outline: 2px solid var(--dsw-alias-state-business-primary);
        outline-offset: 2px;
      }
      .dhp-req-badge--pend {
        background: var(--dsw-alias-state-error-primary);
        color: var(--dsw-alias-label-on-color);
      }
      .dhp-req-badge--todo {
        background: var(--dsw-alias-bg-layer-2);
        color: var(--dsw-alias-label-primary);
        border-color: var(--dsw-alias-border-l1);
      }
      @media (prefers-reduced-motion: reduce) {
        .dhp-req-badge { transition: none; }
        .dhp-req-badge:hover { transform: none; }
      }
    `

    /**
     * Preenche marcadores `{nome}` do dicionário de reserva; o serviço de
     * locale faz a mesma substituição no namespace registrado.
     * @param {string} template - valor do dicionário.
     * @param {Record<string, unknown>} [params] - valores dos marcadores.
     * @returns {string} o texto renderizado.
     */
    function fill(template, params) {
      if (params === undefined) return template
      return template.replace(/\{(\w+)\}/g, (match, key) => (key in params ? String(params[key]) : match))
    }

    /**
     * Traduz pelo assento do slot quando ele existe.
     * @param {((key: string, params?: Record<string, unknown>) => string) | undefined} seat - assento `t`.
     * @returns {(key: string, params?: Record<string, unknown>) => string} tradutor.
     */
    function translateWith(seat) {
      if (typeof seat === 'function') return seat
      return (key, params) => fill(en[key] ?? key, params)
    }

    /**
     * Remove linhas de bloco cercado, que a gramática manda ignorar.
     * @param {string[]} lines - linhas do arquivo.
     * @returns {Array<[number, string]>} pares índice/linha fora de cercas.
     */
    function fenceFilter(lines) {
      const out = []
      let inside = false
      for (let i = 0; i < lines.length; i++) {
        if (/^\s*```/.test(lines[i])) { inside = !inside; continue }
        if (!inside) out.push([i, lines[i]])
      }
      return out
    }

    /**
     * Tipo de bloco pelo caminho, igual ao índice do Host.
     * @param {string} file - caminho relativo.
     * @returns {'feature' | 'cenario' | 'caso' | 'outro'} tipo.
     */
    function typeOf(file) {
      if (file.startsWith('product/glossary.md')) return 'term'
      if (file.startsWith('criteria/')) return 'criterion'
      if (file.startsWith('rules/')) return 'rule'
      if (file.startsWith('domain/journeys/')) return 'journey'
      if (file.startsWith('domain/scenarios/') || file.startsWith('domain/cenarios/')) return 'scenario'
      if (file.startsWith('domain/test-cases/')) return 'test-case'
      if (file.startsWith('domain/personas/')) return 'persona'
      if (file.startsWith('domain/entities/') || file.startsWith('domain/places/') || file.startsWith('domain/events/')) return 'entity'
      if (file.startsWith('features/integrations/') || file.startsWith('features/integracoes/')) return 'integration'
      if (file.startsWith('features/')) return 'feature'
      return 'other'
    }

    /**
     * Integração é feature `integracao-*` ou card em `features/integracoes/`.
     * @param {string} file - caminho relativo.
     * @param {object} block - bloco analisado.
     * @returns {boolean} verdadeiro para integração.
     */
    function isIntegration(file, block) {
      return block.type === 'integration' || (block.type === 'feature' && (block.id.startsWith('integracao-') || file.startsWith('features/integrations/') || file.startsWith('features/integracoes/')))
    }

    /**
     * Texto de uma seção `##`, sem o título e sem as seções seguintes.
     * @param {string} body - corpo do card.
     * @param {string} heading - título completo, com `##`.
     * @returns {string | null} conteúdo ou nulo.
     */
    function sectionText(body, heading) {
      const lines = body.split('\n')
      const want = heading.toLowerCase()
      const start = lines.findIndex(line => line.trim().toLowerCase() === want)
      if (start < 0) return null
      let end = lines.length
      for (let i = start + 1; i < lines.length; i++) {
        if (/^##\s+/.test(lines[i])) { end = i; break }
      }
      return lines.slice(start + 1, end).join('\n')
    }

    /**
     * Features relacionadas no card de integração.
     * @param {string} body - corpo do card.
     * @returns {string[]} identificadores.
     */
    function relatedIds(body) {
      const text = sectionText(body, '## features relacionadas') ?? ''
      const ids = []
      for (const line of text.split('\n')) {
        const match = /^\s*-\s*`([^`]+)`/.exec(line)
        if (match) ids.push(match[1])
      }
      return ids
    }

    /**
     * Lê os blocos com identificador de um arquivo, igual a `parseBlocks()` do Host.
     * @param {string} file - caminho relativo.
     * @param {string[]} lines - linhas do arquivo.
     * @returns {Array<object>} blocos na ordem do arquivo.
     */
    function parseBlocks(file, lines) {
      const vis = fenceFilter(lines)
      const heads = []
      for (const [i, line] of vis) {
        const m = ID_HEAD.exec(line)
        if (m) heads.push({ i, level: m[1].length, id: m[2] })
      }
      const blocks = []
      for (let k = 0; k < heads.length; k++) {
        const head = heads[k]
        let end = lines.length
        for (let j = k + 1; j < heads.length; j++) {
          if (heads[j].level <= head.level) { end = heads[j].i; break }
        }
        blocks.push({
          id: head.id,
          level: head.level,
          file,
          start: head.i + 1,
          end,
          body: lines.slice(head.i, end).join('\n'),
          type: typeOf(file),
        })
      }
      return blocks
    }

    /**
     * Resolve um link relativo contra o diretório do arquivo.
     * @param {string} file - caminho relativo do arquivo que cita.
     * @param {string} target - alvo do link, sem âncora.
     * @returns {string} caminho relativo à raiz do repositório.
     */
    function resolveLink(file, target) {
      const parts = file.split('/').slice(0, -1)
      for (const segment of target.split('/')) {
        if (segment === '' || segment === '.') continue
        if (segment === '..') parts.pop()
        else parts.push(segment)
      }
      return parts.join('/')
    }

    /**
     * Coleta os itens do `TODO.md`: todos os marcadores e o bloco de revisão.
     * @param {string} text - conteúdo do arquivo.
     * @param {string} file - caminho do TODO, relativo à sessão.
     * @returns {{all: Array<object>, revisar: Array<object>}} itens.
     */
    function todoItems(text, file) {
      const lines = text.split('\n')
      const all = []
      const revisar = []
      let sectionLevel = null
      for (const [i, line] of fenceFilter(lines)) {
        const heading = /^(#{1,6})\s+(.*)$/.exec(line)
        if (heading) {
          const level = heading[1].length
          if (sectionLevel !== null && level <= sectionLevel) sectionLevel = null
          if (/revis/i.test(heading[2])) sectionLevel = level
          continue
        }
        if (!BULLET_RE.test(line)) continue
        const item = { file, line: i + 1 }
        all.push({ ...item, kind: 'todo' })
        if (sectionLevel !== null) revisar.push({ ...item, kind: 'revisar' })
      }
      return { all, revisar }
    }

    /**
     * Aplica o subconjunto de erros de `validate()` do Host que não exige
     * acesso ao disco além dos arquivos já varridos.
     * @param {string[]} files - caminhos varridos.
     * @param {Map<string, string>} texts - conteúdo por caminho.
     * @param {Set<string>} known - caminhos conhecidos para conferir links.
     * @returns {Array<object>} erros com arquivo e linha.
     */
    function validationItems(files, texts, known) {
      const errors = []
      const push = (file, line, message) => errors.push({ file, line, kind: 'validacao', message })
      const seen = new Map()
      const blocksByFile = new Map()
      const allBlocks = []
      for (const file of files) {
        const text = texts.get(file) ?? ''
        const fileBlocks = parseBlocks(file, text.split('\n'))
        blocksByFile.set(file, fileBlocks)
        allBlocks.push(...fileBlocks)
      }
      const featureIds = new Set(allBlocks.filter(block => block.type === 'feature').map(block => block.id))
      for (const file of files) {
        const text = texts.get(file) ?? ''
        const lines = text.split('\n')
        const fileBlocks = blocksByFile.get(file) ?? []
        for (const b of fileBlocks) {
          if (seen.has(b.id) && seen.get(b.id) !== file) push(file, b.start, `identificador duplicado \`${b.id}\``)
          else seen.set(b.id, file)
          if (b.type === 'scenario' && b.level === 2) {
            for (const label of ['**quem.**', '**onde.**', '**o que acontece.**', '**o que se espera.**']) {
              if (!b.body.includes(label)) push(file, b.start, `cenário \`${b.id}\` sem ${label}`)
            }
          }
          if (b.type === 'test-case' && b.level === 2) {
            for (const verb of ['dado', 'quando', 'então']) {
              if (!new RegExp(`^${verb}\\b`, 'm').test(b.body)) push(file, b.start, `test-case \`${b.id}\` sem ${verb}`)
            }
          }
          if (isIntegration(file, b) && b.level === 1) {
            for (const section of ['## descrição', '## url', '## pricing', '## licenciamento', '## features relacionadas']) {
              if (!b.body.includes(section)) push(file, b.start, `integração \`${b.id}\` sem ${section.slice(3)}`)
            }
            const related = relatedIds(b.body)
            if (b.body.includes('## features relacionadas') && related.length === 0) push(file, b.start, `integração \`${b.id}\` sem features relacionadas`)
            for (const id of related) {
              if (id === b.id) push(file, b.start, `integração \`${b.id}\` relaciona a si mesma`)
              else if (!featureIds.has(id)) push(file, b.start, `integração \`${b.id}\` cita \`${id}\` inexistente`)
            }
            const url = sectionText(b.body, '## url')
            if (b.body.includes('## url') && (!url || !/https?:\/\//.test(url))) push(file, b.start, `integração \`${b.id}\` sem link http(s) em url`)
            const pricing = sectionText(b.body, '## pricing')
            if (b.body.includes('## pricing') && (!pricing || !pricing.trim())) push(file, b.start, `integração \`${b.id}\` sem pricing`)
            const licenciamento = sectionText(b.body, '## licenciamento')
            if (b.body.includes('## licenciamento') && (!licenciamento || !licenciamento.trim())) push(file, b.start, `integração \`${b.id}\` sem licenciamento`)
            const sdk = sectionText(b.body, '## sdk')
            if (b.body.includes('## sdk')) {
              if (!sdk || !sdk.trim()) push(file, b.start, `integração \`${b.id}\` com sdk vazio`)
              else if (!/linguagens/i.test(sdk)) push(file, b.start, `integração \`${b.id}\` com SDK sem linguagens suportadas`)
            }
          }
        }
        // Links relativos: só os que apontam para .md entram na conferência.
        for (const [i, line] of fenceFilter(lines)) {
          LINK_RE.lastIndex = 0
          let m
          while ((m = LINK_RE.exec(line))) {
            const raw = m[1]
            if (raw.startsWith('http') || raw.startsWith('#') || raw.startsWith('mailto:')) continue
            const target = raw.split('#')[0]
            if (!target.endsWith('.md')) continue
            const resolved = resolveLink(file, target)
            if (!known.has(resolved)) push(file, i + 1, `link quebrado ${raw}`)
          }
        }
        // A tabela de mapa é derivada; tabela manual em documento é erro de higiene.
        if (/^##\s+Mapa da família/m.test(text)) push(file, 1, 'mapa manual no documento; use req_mapa e remova a tabela')
      }
      return errors
    }

    /**
     * Lê as perguntas abertas com a linha de cada marcador.
     * @param {string} file - caminho relativo.
     * @param {string} text - conteúdo.
     * @returns {Array<object>} perguntas.
     */
    function questionItems(file, text) {
      const out = []
      let inside = false
      for (const [i, line] of fenceFilter(text.split('\n'))) {
        if (line.startsWith('## Perguntas abertas')) { inside = true; continue }
        if (inside && line.startsWith('## ')) inside = false
        if (inside && /^-\s+\S/.test(line)) out.push({ file, line: i + 1, kind: 'pergunta' })
      }
      return out
    }

    /**
     * Coleta marcadores `TODO:`/`FIXME:`/`REVIEW:` fora de blocos cercados.
     * @param {string} file - caminho relativo.
     * @param {string} text - conteúdo.
     * @returns {Array<object>} marcadores.
     */
    function markerItems(file, text) {
      const out = []
      for (const [i, line] of fenceFilter(text.split('\n'))) {
        if (MARKER_RE.test(line)) out.push({ file, line: i + 1, kind: 'marcador' })
      }
      return out
    }

    /**
     * Ordena por arquivo e linha; o `TODO.md` vem primeiro por ordem natural.
     * @param {object} a - item.
     * @param {object} b - item.
     * @returns {number} comparação.
     */
    function compareItems(a, b) {
      if (a.file !== b.file) return a.file < b.file ? -1 : 1
      if (a.line !== b.line) return a.line - b.line
      return a.kind < b.kind ? -1 : a.kind > b.kind ? 1 : 0
    }

    /**
     * Lê o arquivo inteiro em páginas de linha.
     * @param {object} wf - serviço `workspaceFiles`.
     * @param {string} sessionId - sessão de onde ler.
     * @param {string} file - caminho relativo.
     * @param {AbortSignal} signal - cancelamento.
     * @returns {Promise<string>} conteúdo.
     */
    async function readAll(wf, sessionId, file, signal) {
      let offset = 1
      let text = ''
      for (let page = 0; page < MAX_PAGES; page++) {
        const result = await wf.read(sessionId, file, { offset, limit: PAGE_LINES }, signal)
        if (page > 0) text += '\n'
        text += result.text
        if (result.eof || result.lines === 0) break
        offset += result.lines
      }
      return text
    }

    /**
     * Lista os `.md` de uma árvore de diretórios.
     * @param {object} wf - serviço `workspaceFiles`.
     * @param {string} sessionId - sessão.
     * @param {string} dir - diretório relativo.
     * @param {string[]} out - caminhos encontrados.
     * @param {AbortSignal} signal - cancelamento.
     * @param {number} depth - profundidade atual.
     * @returns {Promise<void>} conclui com `out` preenchido.
     */
    async function collectMarkdown(wf, sessionId, dir, out, signal, depth) {
      if (depth > MAX_DEPTH || out.length >= MAX_FILES) return
      let listing
      try {
        listing = await wf.list(sessionId, dir, signal)
      } catch {
        return
      }
      const base = listing.path ?? dir
      for (const entry of listing.entries) {
        if (out.length >= MAX_FILES) return
        if (entry.name.startsWith('.')) continue
        const child = base === '' ? entry.name : `${base}/${entry.name}`
        if (entry.type === 'directory') await collectMarkdown(wf, sessionId, child, out, signal, depth + 1)
        else if (entry.type === 'file' && entry.name.endsWith('.md')) out.push(child)
      }
    }

    /**
     * Executa `fn` sobre `items` com concorrência limitada.
     * @template T, R
     * @param {T[]} items - entradas.
     * @param {number} limit - concorrência.
     * @param {(item: T) => Promise<R>} fn - tarefa.
     * @returns {Promise<R[]>} resultados na ordem das entradas.
     */
    async function mapLimit(items, limit, fn) {
      const out = new Array(items.length)
      let next = 0
      const workers = []
      const count = Math.max(1, Math.min(limit, items.length))
      for (let w = 0; w < count; w++) {
        workers.push((async () => {
          while (true) {
            const index = next++
            if (index >= items.length) return
            out[index] = await fn(items[index])
          }
        })())
      }
      await Promise.all(workers)
      return out
    }

    /**
     * Varre o repositório da sessão e produz os dois contadores.
     * @param {object} ctx - contexto do plugin.
     * @param {string} sessionId - sessão à vista.
     * @param {AbortSignal} signal - cancelamento.
     * @returns {Promise<{present: boolean, pendencias: Array<object>, todos: Array<object>}>} resultado.
     */
    /**
     * Prefixo das camadas na sessão: `01-gather/` quando a fase existe, vazio
     * quando a sessão já abre dentro dela ou quando o repositório é antigo.
     * @param {object} wf - serviço `workspaceFiles`.
     * @param {string} sessionId - sessão.
     * @param {AbortSignal} signal - cancelamento.
     * @returns {Promise<string>} prefixo com barra final ou vazio.
     */
    async function gatherPrefix(wf, sessionId, signal) {
      try {
        await wf.list(sessionId, GATHER_DIR, signal)
        return `${GATHER_DIR}/`
      } catch {
        return ''
      }
    }

    /**
     * Varre o repositório da sessão e produz os dois contadores.
     * @param {object} ctx - contexto do plugin.
     * @param {string} sessionId - sessão à vista.
     * @param {AbortSignal} signal - cancelamento.
     * @returns {Promise<{present: boolean, pendencias: Array<object>, todos: Array<object>}>} resultado.
     */
    async function scanRepository(ctx, sessionId, signal) {
      const wf = ctx.remote?.workspaceFiles
      if (wf === undefined) return { present: false, pendencias: [], todos: [] }
      const prefix = await gatherPrefix(wf, sessionId, signal)
      const files = []
      for (const root of ROOTS) await collectMarkdown(wf, sessionId, `${prefix}${root}`, files, signal, 0)
      files.sort()
      const todoFile = `${prefix}${TODO_FILE}`
      let todoText = null
      try {
        todoText = await readAll(wf, sessionId, todoFile, signal)
      } catch {
        todoText = null
      }
      if (files.length === 0 && todoText === null) {
        return { present: false, pendencias: [], todos: [] }
      }
      const texts = new Map()
      await mapLimit(files, 5, async (file) => {
        try {
          texts.set(file, await readAll(wf, sessionId, file, signal))
        } catch {
          texts.set(file, '')
        }
        return undefined
      })
      const known = new Set(files)
      for (const extra of EXTRA_FILES) {
        for (const candidate of [`${prefix}${extra}`, extra]) {
          try {
            await wf.stat(sessionId, candidate, signal)
            known.add(candidate)
          } catch {
            // arquivo opcional ausente
          }
        }
      }
      const todo = todoText === null ? { all: [], revisar: [] } : todoItems(todoText, todoFile)
      const questions = []
      const markers = []
      for (const file of files) {
        const text = texts.get(file) ?? ''
        questions.push(...questionItems(file, text))
        markers.push(...markerItems(file, text))
      }
      const validation = validationItems(files, texts, known)
      const pendencias = [...todo.revisar, ...validation, ...questions].sort(compareItems)
      const todos = [...todo.all, ...markers].sort(compareItems)
      return { present: true, pendencias, todos }
    }

    /**
     * Endereço de recurso de um arquivo da sessão.
     * @param {string} sessionId - sessão.
     * @param {string} file - caminho relativo.
     * @returns {string} endereço `dsh-resource://`.
     */
    function fileAddressOf(sessionId, file) {
      const encode = (segment) => encodeURIComponent(segment).replace(/%3A/gi, ':')
      return `dsh-resource://file/session/${encode(sessionId)}/${file.split('/').map(encode).join('/')}`
    }

    /** Estado vazio reutilizado entre renders; `sessionId` evita mostrar contagem de outra sessão. */
    const EMPTY = { sessionId: undefined, pendencias: [], todos: [] }

    /**
     * Cria o componente da barra de contadores.
     * @param {object} ctx - contexto do plugin.
     * @returns {(props: object) => object} componente React.
     */
    function createBadges(ctx) {
      return function ReqBadges(props) {
        const t = translateWith(props.t)
        const sessionId = useSyncExternalStore(
          useCallback((notify) => ctx.sidebarRight.mounted.subscribe(notify), []),
          useCallback(() => ctx.sidebarRight.mounted.getSnapshot(), []),
          () => undefined,
        )
        const [state, setState] = useState(EMPTY)

        useEffect(() => {
          if (sessionId === undefined) {
            setState(EMPTY)
            return undefined
          }
          const controller = new AbortController()
          let stopped = false
          let running = false
          const run = async () => {
            if (running) return
            running = true
            try {
              const result = await scanRepository(ctx, sessionId, controller.signal)
              if (!stopped) setState({ sessionId, pendencias: result.pendencias, todos: result.todos })
            } catch {
              if (!stopped && !controller.signal.aborted) setState(EMPTY)
            } finally {
              running = false
            }
          }
          run()
          const timer = setInterval(() => {
            if (document.visibilityState === 'visible') run()
          }, REFRESH_MS)
          const onVisible = () => {
            if (document.visibilityState === 'visible') run()
          }
          document.addEventListener('visibilitychange', onVisible)
          window.addEventListener('focus', onVisible)
          return () => {
            stopped = true
            controller.abort()
            clearInterval(timer)
            document.removeEventListener('visibilitychange', onVisible)
            window.removeEventListener('focus', onVisible)
          }
        }, [ctx, sessionId])

        const openFirst = useCallback((item) => {
          if (sessionId === undefined || item === undefined) return
          try {
            ctx.sidebarRight.openResource(fileAddressOf(sessionId, item.file), {
              destination: 'sidebar',
              params: { line: item.line },
            })
          } catch {
            // A sessão pode ter saído de cena entre o render e o clique.
          }
        }, [sessionId])

        if (sessionId === undefined || state.sessionId !== sessionId) return null
        const pend = state.pendencias.length
        const todos = state.todos.length
        if (pend === 0 && todos === 0) return null
        const label = (count) => (count > 99 ? '99+' : String(count))
        return h('div', { className: 'dhp-req-badges' },
          pend > 0 ? h('button', {
            type: 'button',
            className: 'dhp-req-badge dhp-req-badge--pend',
            title: t('pend', { n: pend }),
            'aria-label': t('pendLabel', { n: pend }),
            'data-dhp-req-badge': 'pendencias',
            onClick: () => openFirst(state.pendencias[0]),
          }, label(pend)) : null,
          todos > 0 ? h('button', {
            type: 'button',
            className: 'dhp-req-badge dhp-req-badge--todo',
            title: t('todos', { n: todos }),
            'aria-label': t('todosLabel', { n: todos }),
            'data-dhp-req-badge': 'todos',
            onClick: () => openFirst(state.todos[0]),
          }, label(todos)) : null,
        )
      }
    }

    /** Instala a folha de estilo; devolve o remover. */
    function installStyles() {
      const tagId = '@teintinu/dhp-01-gather/client.css'
      const existing = document.querySelector(`style[data-plugin-css="${tagId}"]`)
      if (existing !== null) return () => {}
      const tag = document.createElement('style')
      tag.dataset.plugin = '@teintinu/dhp-01-gather'
      tag.dataset.pluginCss = tagId
      tag.textContent = CSS
      document.head.append(tag)
      return () => { tag.remove() }
    }

    return {
      inject: ['slots', 'locale', 'sidebarRight', 'remote', 'remote.workspaceFiles'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, { en, pt }), 'gather: dictionaries')
        ctx.effect(installStyles, 'gather: styles')
        const Badges = createBadges(ctx)
        ctx.slots.inject('shell.overlay', () => ctx.slots.register({
          name: 'shell.overlay',
          id: 'gather',
          order: 80,
          locale: NS,
        }, Badges))
      },
    }
  },
})
