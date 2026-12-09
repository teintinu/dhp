/**
 * @teintinu/dhp-02-architect
 * Fase 02-architect: lê o levantamento em `01-gather/` e mantém os artefatos
 * conceituais da solução em `02-architect/`, um módulo por pasta.
 *
 * Tudo é markdown: não há build, dependência, schema externo nem código gerado.
 * O índice de módulos (`02-architect/README.md`) é o único derivado que fica
 * versionado, porque é a porta de entrada da fase.
 */
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { tmpdir } from 'node:os'
import { readFile, writeFile, readdir, mkdir, rename, rm, unlink } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import path from 'node:path'

export const name = 'dhp-02-architect'
export const inject = ['tools', 'skills', 'workingDirectory']

const ARCH_DIR = '02-architect'
const GATHER_DIR = '01-gather'
const BASE_FILES = ['README.md', 'AGENTS.md', 'TODO.md']
const INDEX_FILE = 'README.md'
const LEGACY_INDEX = 'MODULES.md'
const ID_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
const TABLE_NAME_RE = /^[a-z][a-z0-9_]*(?:\.[a-z][a-z0-9_]*)?$/
const DASHES = new Set(['', '—', '–', '-', '--'])
const CORE_TYPES = new Set([
  'texto', 'texto-longo', 'booleano', 'data', 'data-hora', 'url', 'email',
  'inteiro', 'decimal', 'percentual', 'moeda', 'distancia', 'duracao',
  'peso', 'volume', 'potencia', 'energia', 'velocidade', 'temperatura', 'quantidade',
])
const TYPE_BASES = new Set(['texto', 'inteiro', 'decimal', 'booleano', 'data', 'data-hora', 'enum', 'composto'])
const PROMPT_MARKERS = new Set(['!!', '@@', '##'])

const KINDS = {
  processes: {
    pt: 'processo',
    pl: 'processos',
    fields: ['módulo', 'inicia com', 'instâncias', 'duração', 'progresso', 'papéis', 'features'],
    required: ['inicia com', 'instâncias', 'duração', 'progresso'],
    sections: ['variáveis', 'passos'],
    requiredSections: ['variáveis', 'passos'],
    tables: {
      'variáveis': ['variável', 'tipo', 'o que guarda', 'validação', 'quem preenche', 'evento ao mudar'],
      'passos': ['passo', 'o que acontece', 'usa', 'muda'],
    },
    minimum: { 'variáveis': 1, 'passos': 1 },
  },
  statements: {
    pt: 'statement',
    pl: 'statements',
    fields: ['módulo', 'papéis', 'recebe', 'devolve', 'lê de', 'escreve em', 'dispara', 'features'],
    required: ['recebe', 'devolve', 'escreve em'],
    sections: ['entradas', 'efeito'],
    requiredSections: ['entradas', 'efeito'],
    tables: { 'entradas': ['nome', 'tipo', 'obrigatório', 'o que é', 'validação'] },
    minimum: { 'entradas': 0 },
  },
  events: {
    pt: 'evento',
    pl: 'eventos',
    fields: ['módulo', 'disparado por', 'quem reage', 'features'],
    required: ['disparado por'],
    sections: ['dados', 'quando acontece'],
    requiredSections: ['dados', 'quando acontece'],
    tables: { 'dados': ['campo', 'tipo', 'o que é', 'validação'] },
    minimum: { 'dados': 1 },
  },
  queries: {
    pt: 'query',
    pl: 'queries',
    fields: ['módulo', 'papéis', 'lê de', 'recebe', 'devolve', 'features'],
    required: ['lê de', 'devolve'],
    sections: ['filtros'],
    requiredSections: [],
    tables: { 'filtros': ['filtro', 'tipo', 'o que faz', 'validação'] },
    minimum: {},
  },
  entities: {
    pt: 'entidade',
    pl: 'entidades',
    fields: ['módulo', 'tabela', 'features'],
    required: ['tabela'],
    sections: ['campos', 'índices'],
    requiredSections: ['campos'],
    tables: { 'campos': ['campo', 'tipo', 'obrigatório', 'o que guarda', 'validação'] },
    minimum: { 'campos': 1 },
  },
  types: {
    pt: 'tipo',
    pl: 'tipos',
    fields: ['módulo', 'base', 'unidade padrão', 'unidades', 'conversão', 'features'],
    required: ['base'],
    sections: ['opções', 'regras'],
    requiredSections: [],
    tables: { 'opções': ['id', 'descrição', 'ícone sugerido'] },
    minimum: {},
  },
  roles: {
    pt: 'papel',
    pl: 'papéis',
    fields: ['módulo', 'herda de', 'features'],
    required: [],
    sections: ['pode'],
    requiredSections: ['pode'],
    tables: { 'pode': ['ação', 'alvo', 'onde'] },
    minimum: { 'pode': 1 },
  },
  ui: {
    pt: 'ui',
    pl: 'ui',
    fields: ['módulo', 'papéis', 'widgets', 'features'],
    required: [],
    sections: ['ações', 'mostra', 'edita'],
    requiredSections: ['ações', 'mostra'],
    tables: {
      'ações': ['ação', 'tipo', 'alvo', 'papel'],
      'mostra': ['bloco', 'de onde vem', 'como aparece'],
      'edita': ['campo', 'widget', 'regra'],
    },
    minimum: { 'ações': 1, 'mostra': 1 },
  },
  config: {
    pt: 'configuração',
    pl: 'configurações',
    fields: ['módulo', 'tipo', 'padrão', 'efeito', 'features'],
    required: ['tipo', 'padrão'],
    sections: ['vale para'],
    requiredSections: [],
    tables: {},
    minimum: {},
  },
  widgets: {
    pt: 'widget',
    pl: 'widgets',
    fields: ['módulo', 'precisa saber', 'mostra', 'permite', 'features'],
    required: ['precisa saber'],
    sections: ['dados', 'por que existe'],
    requiredSections: ['dados', 'por que existe'],
    tables: { 'dados': ['dado', 'tipo', 'de onde vem', 'validação'] },
    minimum: { 'dados': 1 },
  },
}

const KIND_NAMES = Object.keys(KINDS)
const ANY_KIND = KIND_NAMES
const ACTION_KINDS = { processo: 'processes', statement: 'statements', query: 'queries' }
const UI_WHERE = new Set(['processo', 'statement', 'query', 'ui', 'config', 'widget', 'entidade', 'campo'])
const ROLE_ACTIONS = new Set(['iniciar', 'executar', 'consultar', 'ver', 'editar', 'configurar', 'receber'])
const DURATIONS = ['memoria', 'segundos', 'minutos', 'horas', 'dias', 'meses']
const OBLIGATORY = new Set(['sim', 'nao', 'opcional'])

const ok = (value) => JSON.stringify(value, null, 2)
const clean = (text) => String(text ?? '').replace(/\s+/g, ' ').trim()
const accentless = (text) => clean(text).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
const isDash = (value) => DASHES.has(clean(value))
function tokensOf(text) {
  const out = []
  let fence = false
  for (const line of String(text ?? '').split('\n')) {
    if (/^\s*```/.test(line)) { fence = !fence; continue }
    if (fence) continue
    for (const match of line.matchAll(/`([^`]+)`/g)) out.push(match[1].trim())
  }
  return out.filter((token) => !DASHES.has(token))
}

function relative(root, file) {
  return path.relative(root, file) || file
}

async function walk(dir, out) {
  let entries
  try { entries = await readdir(dir, { withFileTypes: true }) } catch { return }
  for (const entry of entries) {
    if (entry.name.startsWith('.')) continue
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) await walk(full, out)
    else if (entry.name.endsWith('.md')) out.push(full)
  }
}

/** Divide um texto em linhas preservando o conteúdo original. */
function linesOf(text) {
  return String(text ?? '').replace(/\r\n/g, '\n').split('\n')
}

/** Diff mínimo por prefixo e sufixo comuns. */
function diffLines(before, after) {
  const a = linesOf(before)
  const b = linesOf(after)
  const changed = a.join('\n') !== b.join('\n')
  if (!changed) return { mudou: false, inicio: 0, antes: 0, depois: 0 }
  let start = 0
  while (start < a.length && start < b.length && a[start] === b[start]) start++
  let endA = a.length
  let endB = b.length
  while (endA > start && endB > start && a[endA - 1] === b[endB - 1]) { endA--; endB-- }
  return { mudou: true, inicio: start + 1, antes: endA - start, depois: endB - start }
}

const FIELD_RE = /^\*\*([^*]+?)\.\*\*\s*(.*)$/
const HEAD_RE = /^##\s+(.+?)\s*$/

/**
 * Lê um artefato: título `# \`id\``, resumo `> ...`, campos `**campo.** valor`
 * e seções `## ...`.
 */
function topInsertIndex(lines) {
  let i = 0
  while (i < lines.length && !lines[i].trim()) i++
  let j = i + 1
  while (j < lines.length && !lines[j].trim()) j++
  return /^>\s?/.test(lines[j] ?? '') ? j + 1 : i + 1
}

/** Bloco de revisão: ``` / Importância: N / Prioridade : N / ``` */
function findMetaBlock(lines) {
  for (let i = 0; i < lines.length; i++) {
    if (/^##\s/.test(lines[i])) break
    if (!/^\s*```\s*$/.test(lines[i])) continue
    let end = i + 1
    while (end < lines.length && !/^\s*```\s*$/.test(lines[end])) end++
    if (end >= lines.length) break
    let importancia = null
    let prioridade = null
    let contentLine = null
    let antigo = false
    for (let k = i + 1; k < end; k++) {
      const imp = /import[aâ]ncia\s*:\s*([\d.,]+)/i.exec(lines[k])
      const pri = /prioridade\s*:\s*([\d.,]+)/i.exec(lines[k])
      if (imp) { importancia = toNumber(imp[1]); if (contentLine === null) contentLine = k }
      if (pri) { prioridade = toNumber(pri[1]); if (contentLine === null) contentLine = k }
      if (imp && pri) antigo = true
    }
    if (importancia !== null && prioridade !== null) {
      return { start: i, end, contentLine, prioridade, importancia, layout: antigo ? 'antigo' : 'novo' }
    }
    i = end
  }
  return null
}

function toNumber(raw) {
  const value = Number(String(raw).replace(',', '.'))
  return Number.isFinite(value) ? value : null
}

function writeMetaBlock(text, prioridade, importancia) {
  const lines = linesOf(text)
  const block = findMetaBlock(lines)
  let insert
  if (block) {
    lines.splice(block.start, block.end - block.start + 1)
    insert = block.start
  } else {
    insert = topInsertIndex(lines)
  }
  const rendered = ['```', `Importância: ${importancia}`, `Prioridade : ${prioridade}`, '```', '']
  const before = insert > 0 && lines[insert - 1]?.trim() ? [''] : []
  lines.splice(insert, 0, ...before, ...rendered)
  return lines.join('\n').replace(/\n{3,}/g, '\n\n').replace(/\s+$/, '') + '\n'
}

function gatherFeatureMap(data) {
  return new Map(data.gather.features.map((feature) => [feature.id, feature]))
}

/** Identificadores que o artefato cita (artefatos e features), sem ele mesmo. */
function outgoingIds(data, art) {
  const ids = new Set()
  for (const token of tokensOf(art.text)) {
    if (token === art.id) continue
    if (data.byId.has(token) || data.gather.ids.has(token)) ids.add(token)
  }
  return [...ids].sort()
}

/** Maior importância e maior prioridade entre as features citadas; null quando não há feature conhecida. */
function inheritedMeta(data, art) {
  const known = tokensOf(fieldOf(art, 'features'))
    .map((id) => data.gather.features.find((feature) => feature.id === id))
    .filter(Boolean)
  if (!known.length) return null
  return {
    prioridade: Math.max(...known.map((feature) => feature.prioridade)),
    importancia: Math.max(...known.map((feature) => feature.importancia)),
  }
}

/** Aplica o maior valor das features citadas em **features.**; sem features conhecidas, garante o bloco padrão. */
function applyMeta(text, featureMap) {
  const draft = parseArtifact('<inline>', text, '', '')
  const known = tokensOf(fieldOf(draft, 'features')).map((id) => featureMap.get(id)).filter(Boolean)
  if (!known.length) {
    if (draft.meta?.layout === 'novo') return text
    return writeMetaBlock(text, draft.meta?.prioridade ?? 1, draft.meta?.importancia ?? 1)
  }
  const prioridade = Math.max(...known.map((feature) => feature.prioridade))
  const importancia = Math.max(...known.map((feature) => feature.importancia))
  return writeMetaBlock(text, prioridade, importancia)
}

function parseArtifact(file, text, modulo, tipo) {
  const lines = linesOf(text)
  let index = 0
  while (index < lines.length && !lines[index].trim()) index++
  const head = index < lines.length ? /^#\s+`([^`]+)`\s*$/.exec(lines[index]) : null
  const art = {
    file,
    modulo,
    tipo,
    id: head ? head[1] : path.basename(file, '.md'),
    titleOk: Boolean(head),
    titleLine: index,
    summary: '',
    summaryOk: false,
    meta: null,
    fields: [],
    sections: [],
    lines,
    text: lines.join('\n'),
  }
  let cursor = index + 1
  while (cursor < lines.length && !lines[cursor].trim()) cursor++
  art.meta = findMetaBlock(lines)
  if (cursor < lines.length && /^>\s?/.test(lines[cursor])) {
    art.summary = clean(lines[cursor].replace(/^>\s?/, ''))
    art.summaryOk = Boolean(art.summary)
    cursor++
  }
  let section = null
  for (; cursor < lines.length; cursor++) {
    const line = lines[cursor]
    const heading = HEAD_RE.exec(line)
    if (heading) {
      section = { name: heading[1].trim(), key: accentless(heading[1]), line: cursor + 1, body: [] }
      art.sections.push(section)
      continue
    }
    const field = section ? null : FIELD_RE.exec(line)
    if (field) {
      art.fields.push({ label: field[1].trim(), key: accentless(field[1]), value: field[2].trim(), line: cursor + 1 })
      continue
    }
    if (section) section.body.push(line)
  }
  for (const item of art.sections) item.text = item.body.join('\n').trim()
  return art
}

function fieldOf(art, label) {
  const key = accentless(label)
  const found = art.fields.find((f) => f.key === key)
  return found ? found.value : ''
}

function sectionOf(art, name) {
  const key = accentless(name)
  return art.sections.find((s) => s.key === key) ?? null
}

/** Lê a primeira tabela de um bloco de texto. */
function tableOf(text) {
  const rows = []
  let header = null
  for (const raw of linesOf(text)) {
    const line = raw.trim()
    if (!line.startsWith('|')) continue
    const cells = line.replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim())
    if (!header) { header = cells.map(accentless); continue }
    if (cells.every((c) => /^:?-{2,}:?$/.test(c))) continue
    rows.push(cells)
  }
  return { header, rows }
}

function rowObjects(table) {
  if (!table.header) return []
  return table.rows.map((cells) => {
    const row = {}
    table.header.forEach((key, i) => { row[key] = cells[i] ?? '' })
    return row
  })
}

/** Itens de lista (`- ...`) de uma seção. */
function bulletsOf(text) {
  return linesOf(text).map((line) => /^\s*[-*]\s+(.+)$/.exec(line)).filter(Boolean).map((m) => m[1].trim())
}

// ---------------------------------------------------------------------------
// Índice de módulos (README.md)
// ---------------------------------------------------------------------------

function parseModules(text) {
  const modules = []
  const externos = []
  const lines = linesOf(text)
  let section = ''
  for (const raw of lines) {
    const heading = HEAD_RE.exec(raw)
    if (heading) { section = accentless(heading[1]); continue }
    const line = raw.trim()
    if (!line.startsWith('|')) continue
    const cells = line.replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim())
    if (cells.every((c) => /^:?-{2,}:?$/.test(c))) continue
    if (cells.every((c) => DASHES.has(c))) continue
    if (section === 'modulos' || section === 'modules') {
      if (accentless(cells[0]) === 'modulo') continue
      modules.push({ id: tokensOf(cells[0])[0] ?? '', what: cells[1] ?? '', deps: tokensOf(cells[2]), externos: tokensOf(cells[3]) })
    } else if (section === 'dependencias externas') {
      if (accentless(cells[0]) === 'dependencia') continue
      externos.push({ id: tokensOf(cells[0])[0] ?? '', tipo: cells[1] ?? '', fornece: cells[2] ?? '', quemUsa: tokensOf(cells[3]) })
    }
  }
  return { modules, externos }
}

function listCells(items) {
  return items.length ? items.map((item) => `\`${item}\``).join(', ') : '—'
}

function renderIndex(modules, externos) {
  const out = [
    '# 02-architect',
    '',
    '> arquitetura conceitual da solução derivada de `01-gather/`: módulos, dependências, dependências externas e artefatos por módulo.',
    '',
    '## Módulos',
    '',
    '| módulo | o que é | depende de | depende de fora |',
    '|---|---|---|---|',
  ]
  for (const mod of modules) out.push(`| \`${mod.id}\` | ${mod.what || '—'} | ${listCells(mod.deps)} | ${listCells(mod.externos)} |`)
  if (!modules.length) out.push('| — | — | — | — |')
  out.push('', '## Dependências externas', '', '| dependência | tipo | o que fornece | quem usa |', '|---|---|---|---|')
  for (const dep of externos) out.push(`| \`${dep.id}\` | ${dep.tipo || '—'} | ${dep.fornece || '—'} | ${listCells(dep.quemUsa)} |`)
  if (!externos.length) out.push('| — | — | — | — |')
  out.push('')
  return out.join('\n')
}

/** `sessao-de-recarga` → `SessaoDeRecarga`. */
function pascal(id) {
  return String(id).split('-').filter(Boolean).map((word) => word[0].toUpperCase() + word.slice(1)).join('')
}

/** Tipo implícito de identificador de uma entidade: `posto` → `PostoId`. */
function entityType(id) {
  return `${pascal(id)}Id`
}

/** Marca de revisão: `!!texto`, `@@ texto` ou `##texto` sem espaço (para não confundir com título). */
function marcaMarker(line) {
  const trimmed = String(line).trimStart()
  const marker = trimmed.slice(0, 2)
  if (!PROMPT_MARKERS.has(marker)) return null
  const rest = trimmed.slice(2)
  if (marker === '##' && (!rest || /^\s/.test(rest) || rest.startsWith('#'))) return null
  const text = rest.trim()
  return text ? { marker, text } : null
}
// ---------------------------------------------------------------------------
// Leitura do repositório
// ---------------------------------------------------------------------------

function archBase(main) {
  if (path.basename(main) === ARCH_DIR) return main
  return path.join(main, ARCH_DIR)
}

function gatherBase(main) {
  const nested = path.join(main, GATHER_DIR)
  if (existsSync(nested)) return nested
  if (['product', 'features', 'domain'].some((dir) => existsSync(path.join(main, dir)))) return main
  return nested
}

/** Aceita a raiz do projeto, a pasta 01-gather ou a pasta 02-architect. */
function projectRootOf(main) {
  const base = path.basename(main)
  return base === ARCH_DIR || base === GATHER_DIR ? path.dirname(main) : main
}

/** Blocos `# \`id\`` e `## \`id\`` do levantamento, fora de cerca de código. */
function gatherBlocks(file, text) {
  const lines = linesOf(text)
  const visible = []
  let fenced = false
  for (const line of lines) {
    if (/^\s*```/.test(line)) { fenced = !fenced; continue }
    if (!fenced) visible.push(line)
  }
  const heads = []
  for (let i = 0; i < visible.length; i++) {
    const match = /^(#{1,2})\s+`([^`]+)`/.exec(visible[i])
    if (match) heads.push({ line: i, level: match[1].length, id: match[2] })
  }
  const blocks = []
  for (let h = 0; h < heads.length; h++) {
    const head = heads[h]
    let end = visible.length
    for (let j = h + 1; j < heads.length; j++) {
      if (heads[j].level <= head.level) { end = heads[j].line; break }
    }
    blocks.push({ id: head.id, file, line: head.line + 1, body: visible.slice(head.line, end).join('\n') })
  }
  return blocks
}

/** Descrição e prioridade declaradas nas linhas `>` logo abaixo do identificador. */
function gatherCardMeta(body) {
  const lines = linesOf(body)
  let description = null
  let prioridade = null
  let importancia = null
  let i = 1
  while (i < lines.length && (!lines[i].trim() || /^\s*>/.test(lines[i]))) {
    if (!lines[i].trim()) { i++; continue }
    const text = lines[i].trim().replace(/^>\s?/, '')
    const imp = /import[aâ]ncia\s*:\s*([\d.,]+)/i.exec(text)
    const pri = /prioridade\s*:\s*([\d.,]+)/i.exec(text)
    if (imp) importancia = Number(imp[1].replace(',', '.'))
    if (pri) prioridade = Number(pri[1].replace(',', '.'))
    if (!imp && !pri && description === null) description = clean(text)
    i++
  }
  return { description, prioridade, importancia }
}

async function scanGather(gather) {
  const ids = new Set()
  const features = []
  const files = []
  for (const sub of ['features', 'domain', 'product']) await walk(path.join(gather, sub), files)
  for (const file of files) {
    const text = await readFile(file, 'utf8')
    const meta = gatherMeta(text)
    for (const block of gatherBlocks(file, text)) {
      if (ids.has(block.id)) continue
      ids.add(block.id)
      if (file.includes(`${path.sep}features${path.sep}`)) {
        const card = gatherCardMeta(block.body)
        const prioridade = card.prioridade ?? meta.prioridade
        const importancia = card.importancia ?? meta.importancia
        features.push({
          id: block.id,
          arquivo: relative(gather, file),
          linha: block.line,
          prioridade,
          importancia,
          peso: prioridade * importancia,
        })
      }
    }
  }
  return { ids, features }
}

/** Prioridade e importância do topo de um arquivo de 01-gather/: bloco ``` Importância/Prioridade ``` ou formato antigo. */
function gatherMeta(text) {
  const lines = linesOf(text)
  let fence = false
  let block = null
  let current = { prioridade: null, importancia: null }
  for (const line of lines) {
    if (/^\s*```\s*$/.test(line)) {
      if (fence) {
        if (current.prioridade !== null && current.importancia !== null) { block = current; break }
        current = { prioridade: null, importancia: null }
      }
      fence = !fence
      continue
    }
    if (!fence) continue
    const imp = /import[aâ]ncia\s*:\s*([\d.,]+)/i.exec(line)
    const pri = /prioridade\s*:\s*([\d.,]+)/i.exec(line)
    if (imp) {
      const value = Number(imp[1].replace(',', '.'))
      if (Number.isFinite(value)) current.importancia = value
    }
    if (pri) {
      const value = Number(pri[1].replace(',', '.'))
      if (Number.isFinite(value)) current.prioridade = value
    }
  }
  if (block) {
    return { prioridade: block.prioridade, importancia: block.importancia, peso: block.prioridade * block.importancia }
  }

  let prioridade = 1
  let importancia = 1
  for (const line of lines) {
    const legacy = /^\*\*(prioridade|importância|importancia)\.\*\*\s*(.+)$/i.exec(line.trim())
    if (!legacy) continue
    const value = Number(legacy[2].replace(',', '.'))
    if (!Number.isFinite(value)) continue
    if (accentless(legacy[1]) === 'prioridade') prioridade = value
    else importancia = value
  }
  return { prioridade, importancia, peso: prioridade * importancia }
}

/** Reconstrói os índices em memória a partir dos artefatos. */
function rebuildIndex(data) {
  data.byId = new Map()
  data.idsByKind = new Map(KIND_NAMES.map((kind) => [kind, new Set()]))
  data.keys = new Map()
  data.dupes = []
  for (const art of data.artifacts) {
    data.idsByKind.get(art.tipo)?.add(art.id)
    const list = data.byId.get(art.id) ?? []
    list.push(art)
    data.byId.set(art.id, list)
    const key = `${art.tipo}:${art.id}`
    if (data.keys.has(key)) data.dupes.push({ first: data.keys.get(key), second: art })
    else data.keys.set(key, art)
  }
}

async function load(main) {
  const arch = archBase(main)
  const data = {
    main,
    arch,
    exists: existsSync(arch),
    modules: [],
    externos: [],
    artifacts: [],
    byId: new Map(),
    idsByKind: new Map(),
    keys: new Map(),
    dupes: [],
    moduleFolders: new Set(),
    unknownDirs: [],
    todo: '',
    baseTexts: new Map(),
    marcas: [],
    gather: { dir: gatherBase(main), ids: new Set(), features: [] },
  }

  const indexFile = path.join(arch, INDEX_FILE)
  const legacyFile = path.join(arch, LEGACY_INDEX)
  const readIndex = existsSync(indexFile) ? await readFile(indexFile, 'utf8') : ''
  const source = /^##\s+m[oó]dulos/im.test(readIndex)
    ? readIndex
    : existsSync(legacyFile) ? await readFile(legacyFile, 'utf8') : readIndex
  if (source) {
    const parsed = parseModules(source)
    data.modules = parsed.modules
    data.externos = parsed.externos
  }

  if (existsSync(arch)) {
    for (const entry of await readdir(arch, { withFileTypes: true })) {
      if (!entry.isDirectory() || entry.name.startsWith('.') || entry.name.startsWith('_')) continue
      data.moduleFolders.add(entry.name)
      const moduleDir = path.join(arch, entry.name)
      for (const kindEntry of await readdir(moduleDir, { withFileTypes: true })) {
        if (!kindEntry.isDirectory()) continue
        if (!KINDS[kindEntry.name]) { data.unknownDirs.push(`${entry.name}/${kindEntry.name}`); continue }
        const dir = path.join(moduleDir, kindEntry.name)
        for (const file of (await readdir(dir)).filter((f) => f.endsWith('.md') && f !== 'README.md').sort()) {
          const full = path.join(dir, file)
          const art = parseArtifact(full, await readFile(full, 'utf8'), entry.name, kindEntry.name)
          data.artifacts.push(art)
        }
      }
    }
  }

  data.artifacts.sort((a, b) => a.tipo.localeCompare(b.tipo) || a.modulo.localeCompare(b.modulo) || a.id.localeCompare(b.id))
  rebuildIndex(data)
  const todoFile = path.join(arch, 'TODO.md')
  if (existsSync(todoFile)) data.todo = await readFile(todoFile, 'utf8')
  if (existsSync(arch)) {
    for (const entry of await readdir(arch, { withFileTypes: true })) {
      if (!entry.isFile() || !entry.name.endsWith('.md')) continue
      const file = path.join(arch, entry.name)
      data.baseTexts.set(file, await readFile(file, 'utf8'))
    }
  }
  for (const art of data.artifacts) collectMarcas(data.marcas, art.file, art.text)
  for (const [file, text] of data.baseTexts) collectMarcas(data.marcas, file, text)
  if (existsSync(data.gather.dir)) Object.assign(data.gather, await scanGather(data.gather.dir))
  return data
}

function collectMarcas(out, file, text) {
  linesOf(text).forEach((line, index) => {
    const found = marcaMarker(line)
    if (found) out.push({ file, line: index + 1, marker: found.marker, text: found.text })
  })
}

function rowsOf(art, sectionName) {
  const section = sectionOf(art, sectionName)
  return section ? rowObjects(tableOf(section.text)) : []
}

function nameOfCell(cell) {
  const tokens = tokensOf(cell)
  return tokens[0] ?? clean(cell)
}

// ---------------------------------------------------------------------------
// Validação
// ---------------------------------------------------------------------------

function validate(data) {
  const errors = []
  const warnings = []
  const error = (message) => errors.push(message)
  const warn = (message) => warnings.push(message)

  const has = (kind, id) => data.idsByKind.get(kind)?.has(id) ?? false
  const check = (text, kinds, where, level = 'error') => {
    for (const token of tokensOf(text)) {
      if (!ID_RE.test(token)) continue
      let found
      if (kinds === 'any') found = data.byId.has(token)
      else if (kinds === 'features') found = data.gather.ids.has(token)
      else found = kinds.some((kind) => has(kind, token))
      if (found) continue
      const label = kinds === 'any' ? 'nenhum artefato' : kinds === 'features' ? '01-gather' : kinds.join('/')
      ;(level === 'warn' ? warn : error)(`${where}: \`${token}\` não existe (${label})`)
    }
  }

  const typeIds = data.idsByKind.get('types') ?? new Set()
  const entityIds = data.idsByKind.get('entities') ?? new Set()
  const entityTypes = new Map([...entityIds].map((id) => [entityType(id), id]))
  const checkType = (value, where) => {
    const type = tokensOf(value)[0] ?? clean(value)
    if (!type) { error(`${where}: tipo vazio`); return }
    if (CORE_TYPES.has(type) || typeIds.has(type) || entityTypes.has(type)) return
    error(`${where}: tipo \`${type}\` não existe; defina em types/ ou use um tipo do núcleo (${[...CORE_TYPES].join(', ')})`)
  }
  const ruleOf = (row) => {
    const value = clean(row['validacao'] ?? '')
    return isDash(value) ? '' : value
  }

  for (const [file, text] of data.baseTexts) {
    const lines = linesOf(text)
    const first = lines.findIndex((line) => line.trim())
    const next = lines.slice(first + 1).find((line) => line.trim())
    const name = path.basename(file)
    if (!/^>\s?/.test(String(next ?? '').trim())) {
      warn(`${relative(data.arch, file)}: o resumo "> ..." precisa ser a segunda linha não vazia do arquivo`)
    }
    if (name !== INDEX_FILE && name !== 'AGENTS.md') {
      const block = findMetaBlock(lines)
      if (!block) warn(`${relative(data.arch, file)}: falta o bloco com Importância e Prioridade; use arch_meta`)
      else if (block.layout === 'antigo') warn(`${relative(data.arch, file)}: bloco de prioridade no formato antigo; use arch_meta para converter`)
    }
  }

  const moduleIds = new Set(data.modules.map((mod) => mod.id))
  for (const mod of data.modules) {
    if (!ID_RE.test(mod.id)) error(`${INDEX_FILE}: módulo \`${mod.id}\` inválido`)
    if (!clean(mod.what)) warn(`${INDEX_FILE}: módulo \`${mod.id}\` sem "o que é"`)
    for (const dep of mod.deps) {
      if (dep === mod.id) error(`${INDEX_FILE}: módulo \`${mod.id}\` depende de si mesmo`)
      else if (!moduleIds.has(dep)) error(`${INDEX_FILE}: módulo \`${mod.id}\` depende de \`${dep}\`, que não existe`)
    }
  }
  const seen = new Set()
  for (const mod of data.modules) {
    if (seen.has(mod.id)) error(`${INDEX_FILE}: módulo \`${mod.id}\` duplicado`)
    seen.add(mod.id)
  }
  for (const folder of data.moduleFolders) {
    if (!moduleIds.has(folder)) error(`${INDEX_FILE}: a pasta ${folder}/ não tem linha no índice`)
  }
  for (const id of moduleIds) {
    if (!data.moduleFolders.has(id)) warn(`${INDEX_FILE}: módulo \`${id}\` ainda sem pasta; ela nasce no primeiro artefato`)
  }
  for (const dir of data.unknownDirs) warn(`${ARCH_DIR}/${dir}/ não é uma pasta de tipo conhecida`)

  const externalIds = new Set(data.externos.map((dep) => dep.id))
  for (const mod of data.modules) {
    for (const dep of mod.externos) {
      if (!externalIds.has(dep)) error(`${INDEX_FILE}: módulo \`${mod.id}\` usa a dependência externa \`${dep}\`, que não está na tabela`)
    }
  }
  for (const dep of data.externos) {
    if (!ID_RE.test(dep.id)) error(`${INDEX_FILE}: dependência externa \`${dep.id}\` inválida`)
    if (!clean(dep.tipo)) warn(`${INDEX_FILE}: dependência externa \`${dep.id}\` sem tipo (API ou SDK)`)
    if (!dep.quemUsa.length) warn(`${INDEX_FILE}: dependência externa \`${dep.id}\` sem quem usa`)
    for (const user of dep.quemUsa) {
      if (!moduleIds.has(user)) error(`${INDEX_FILE}: dependência externa \`${dep.id}\` cita \`${user}\`, que não é módulo`)
      else if (!data.modules.find((mod) => mod.id === user)?.externos.includes(dep.id)) {
        warn(`${INDEX_FILE}: \`${user}\` não declara a dependência externa \`${dep.id}\` na própria linha`)
      }
    }
  }

  const graph = moduleGraph(data)
  for (const cycle of graph.cycles) error(`${INDEX_FILE}: ciclo de dependência entre módulos: ${cycle.join(' → ')}`)

  for (const dupe of data.dupes) {
    error(`identificador \`${dupe.second.id}\` duplicado em ${dupe.second.tipo}: ${relative(data.arch, dupe.first.file)} e ${relative(data.arch, dupe.second.file)}`)
  }

  for (const art of data.artifacts) {
    const spec = KINDS[art.tipo]
    const where = `${art.tipo}/${art.modulo}/${art.id}`
    if (!art.titleOk) error(`${where}: a primeira linha precisa ser "# \`${art.id}\`"`)
    if (!ID_RE.test(art.id)) error(`${where}: identificador inválido (minúsculas, números e hífen)`)
    if (path.basename(art.file, '.md') !== art.id) error(`${where}: nome do arquivo difere do identificador`)
    if (!art.summaryOk) error(`${where}: falta o resumo "> ..." depois do título`)
    if (!art.meta) error(`${where}: falta o bloco com Importância e Prioridade; use arch_meta`)
    else {
      if (art.meta.layout === 'antigo') warn(`${where}: bloco de prioridade no formato antigo; use arch_meta para converter`)
      if (!(art.meta.prioridade >= 0)) error(`${where}: Prioridade precisa ser número maior ou igual a zero`)
      if (!(art.meta.importancia >= 0)) error(`${where}: Importância precisa ser número maior ou igual a zero`)
      const inherited = inheritedMeta(data, art)
      if (inherited && (inherited.prioridade !== art.meta.prioridade || inherited.importancia !== art.meta.importancia)) {
        warn(`${where}: prioridade desatualizada em relação ao levantamento; rode arch_meta herdar`)
      }
    }
    const referencias = sectionOf(art, 'referências')?.text ?? ''
    if (!clean(referencias)) {
      if (outgoingIds(data, art).length) warn(`${where}: falta a seção ## referências com identificadores e o porquê`)
    } else {
      for (const token of tokensOf(referencias)) {
        if (!data.byId.has(token) && !data.gather.ids.has(token)) {
          warn(`${where} ## referências: \`${token}\` não existe`)
        }
      }
    }
    const declared = fieldOf(art, 'módulo')
    if (declared && clean(declared) !== art.modulo) error(`${where}: **módulo.** diz \`${clean(declared)}\`, mas a pasta é \`${art.modulo}\``)
    for (const label of spec.required) {
      if (!clean(fieldOf(art, label))) error(`${where}: falta o campo **${label}.**`)
    }
    for (const name of spec.requiredSections) {
      if (!sectionOf(art, name)) error(`${where}: falta a seção ## ${name}`)
    }
    const seenFields = new Set()
    for (const field of art.fields) {
      if (seenFields.has(field.key)) warn(`${where}: campo **${field.label}.** repetido`)
      seenFields.add(field.key)
    }
    for (const [name, header] of Object.entries(spec.tables)) {
      const section = sectionOf(art, name)
      if (!section) continue
      const table = tableOf(section.text)
      const wanted = header.map(accentless).join('|')
      if (!table.header) {
        if ((spec.minimum[name] ?? 0) > 0) error(`${where}: ## ${name} sem tabela`)
        continue
      }
      if (table.header.join('|') !== wanted) error(`${where}: colunas de ## ${name} devem ser ${header.join(' | ')}`)
      const minimum = spec.minimum[name] ?? 0
      if (table.rows.length < minimum) error(`${where}: ## ${name} precisa de pelo menos ${minimum} linha(s)`)
    }
    const features = fieldOf(art, 'features')
    if (features && data.gather.ids.size) check(features, 'features', `${where} **features.**`, 'warn')

    const rules = KIND_RULES[art.tipo]
    if (rules) rules({ art, data, error, warn, check, checkType, ruleOf, where })
  }

  return { errors, warnings }
}

const KIND_RULES = {
  processes({ art, error, warn, check, checkType, ruleOf, where }) {
    const instances = accentless(fieldOf(art, 'instâncias'))
    if (instances !== 'unica' && !instances.startsWith('uma por ')) {
      error(`${where}: **instâncias.** use "única" ou "uma por <chave>"`)
    }
    const duration = accentless(fieldOf(art, 'duração'))
    if (!DURATIONS.some((item) => duration === item || duration.startsWith(`${item} `))) {
      warn(`${where}: **duração.** fora do vocabulário (${DURATIONS.join(', ')})`)
    }
    const variables = rowsOf(art, 'variáveis')
    const names = new Set(variables.map((row) => nameOfCell(row['variavel'])).filter(Boolean))
    const progress = fieldOf(art, 'progresso')
    if (/^status\s*:/i.test(progress)) {
      if (!names.has('status')) error(`${where}: **progresso.** por status exige a variável \`status\` em ## variáveis`)
      if (tokensOf(progress).length < 2) warn(`${where}: **progresso.** liste os status entre crases`)
    } else if (/^percentual\s*:/i.test(progress)) {
      const name = tokensOf(progress)[0]
      if (!name || !names.has(name)) error(`${where}: **progresso.** percentual cita variável ausente de ## variáveis`)
    } else {
      error(`${where}: **progresso.** use "status: \`a\` | \`b\`" ou "percentual: \`variável\`"`)
    }
    check(fieldOf(art, 'papéis'), ['roles'], `${where} **papéis.**`)
    for (const row of variables) {
      const name = nameOfCell(row['variavel'])
      checkType(row['tipo'], `${where} ## variáveis \`${name}\``)
      if (!ruleOf(row)) error(`${where} ## variáveis: \`${name}\` sem validação`)
      check(row['evento ao mudar'], ['events'], `${where} ## variáveis`)
      if (!clean(row['o que guarda'])) warn(`${where} ## variáveis: \`${name}\` sem o que guarda`)
    }
    for (const row of rowsOf(art, 'passos')) {
      check(row['usa'], 'any', `${where} ## passos`)
      for (const token of tokensOf(row['muda'])) {
        if (!names.has(token)) error(`${where} ## passos: variável \`${token}\` não está em ## variáveis`)
      }
    }
  },

  statements({ art, error, check, checkType, ruleOf, where }) {
    check(fieldOf(art, 'papéis'), ['roles'], `${where} **papéis.**`)
    check(fieldOf(art, 'lê de'), ['entities'], `${where} **lê de.**`)
    check(fieldOf(art, 'escreve em'), ['entities'], `${where} **escreve em.**`)
    if (!tokensOf(fieldOf(art, 'escreve em')).length) error(`${where}: **escreve em.** precisa citar ao menos uma entidade`)
    check(fieldOf(art, 'dispara'), ['events'], `${where} **dispara.**`)
    if (!clean(fieldOf(art, 'devolve'))) error(`${where}: falta o campo **devolve.**`)
    for (const row of rowsOf(art, 'entradas')) {
      const name = clean(row['nome']) || '—'
      checkType(row['tipo'], `${where} ## entradas \`${name}\``)
      if (!ruleOf(row)) error(`${where} ## entradas: \`${name}\` sem validação`)
    }
    if (!clean(sectionOf(art, 'efeito')?.text)) error(`${where}: ## efeito precisa explicar o que muda`)
  },

  events({ art, error, warn, check, checkType, ruleOf, where }) {
    check(fieldOf(art, 'disparado por'), ['statements', 'processes'], `${where} **disparado por.**`)
    if (!tokensOf(fieldOf(art, 'disparado por')).length) warn(`${where}: **disparado por.** vazio`)
    check(fieldOf(art, 'quem reage'), 'any', `${where} **quem reage.**`)
    for (const row of rowsOf(art, 'dados')) {
      const name = clean(row['campo']) || '—'
      checkType(row['tipo'], `${where} ## dados \`${name}\``)
      if (!ruleOf(row)) error(`${where} ## dados: \`${name}\` sem validação`)
    }
    if (!clean(sectionOf(art, 'quando acontece')?.text)) error(`${where}: ## quando acontece precisa explicar o fato`)
  },

  queries({ art, error, check, checkType, ruleOf, where }) {
    if (clean(fieldOf(art, 'escreve em'))) error(`${where}: query não escreve; remova **escreve em.**`)
    check(fieldOf(art, 'lê de'), ['entities'], `${where} **lê de.**`)
    if (!tokensOf(fieldOf(art, 'lê de')).length) error(`${where}: **lê de.** precisa citar ao menos uma entidade`)
    check(fieldOf(art, 'papéis'), ['roles'], `${where} **papéis.**`)
    for (const row of rowsOf(art, 'filtros')) {
      const name = clean(row['filtro']) || '—'
      checkType(row['tipo'], `${where} ## filtros \`${name}\``)
      if (!ruleOf(row)) error(`${where} ## filtros: \`${name}\` sem validação`)
    }
  },

  entities({ art, data, error, warn, checkType, ruleOf, where }) {
    const table = clean(fieldOf(art, 'tabela'))
    if (!TABLE_NAME_RE.test(table)) error(`${where}: **tabela.** use minúsculas, sem espaço (ex.: pedidos.pedido)`)
    const rows = rowsOf(art, 'campos')
    const fields = new Set(rows.map((row) => nameOfCell(row['campo'])).filter(Boolean))
    const self = art.id
    const selfType = entityType(self)
    const entityIds = data.idsByKind.get('entities') ?? new Set()
    const idField = rows.find((row) => nameOfCell(row['campo']).startsWith('id-'))
    if (!idField) error(`${where}: falta o campo de identificador (\`id-do-${self}\`) do tipo \`${selfType}\``)
    else {
      const idType = tokensOf(idField['tipo'])[0] ?? clean(idField['tipo'])
      if (idType !== selfType) error(`${where}: o identificador da entidade deve ser do tipo \`${selfType}\``)
    }
    for (const row of rows) {
      const name = nameOfCell(row['campo'])
      const type = tokensOf(row['tipo'])[0] ?? clean(row['tipo'])
      const obligatory = accentless(row['obrigatorio'])
      if (!name) continue
      checkType(row['tipo'], `${where} ## campos \`${name}\``)
      if (!ruleOf(row)) error(`${where} ## campos: \`${name}\` sem validação`)
      if (obligatory && !OBLIGATORY.has(obligatory)) warn(`${where} ## campos: \`${name}\` com obrigatório "${obligatory}"`)
      if (name.startsWith('ref-para-')) {
        const target = name.slice('ref-para-'.length)
        if (!entityIds.has(target)) error(`${where} ## campos: \`${name}\` aponta para entidade \`${target}\`, que não existe`)
        else if (type !== entityType(target)) error(`${where} ## campos: \`${name}\` deve ser do tipo \`${entityType(target)}\``)
      } else if (!accentless(name).includes(accentless(self))) {
        error(`${where} ## campos: \`${name}\` precisa carregar a entidade \`${self}\` no nome`)
      }
    }
    for (const item of bulletsOf(sectionOf(art, 'índices')?.text ?? '')) {
      const columns = /\(([^)]*)\)/.exec(item)
      if (!columns) { warn(`${where} ## índices: "${item}" sem colunas`); continue }
      for (const token of tokensOf(columns[1])) {
        if (!fields.has(token)) error(`${where} ## índices: coluna \`${token}\` não existe em ## campos`)
      }
    }
  },

  types({ art, error, warn, where }) {
    const base = accentless(fieldOf(art, 'base'))
    if (!TYPE_BASES.has(base)) error(`${where}: **base.** deve ser ${[...TYPE_BASES].join(', ')}`)
    const options = rowsOf(art, 'opções')
    if (base === 'enum') {
      if (!options.length) error(`${where}: tipo enum precisa de ## opções`)
      const seen = new Set()
      for (const row of options) {
        const id = nameOfCell(row['id'])
        if (!ID_RE.test(id)) error(`${where} ## opções: identificador inválido \`${id}\``)
        if (seen.has(id)) error(`${where} ## opções: opção \`${id}\` repetida`)
        seen.add(id)
        if (!clean(row['descricao'])) error(`${where} ## opções: \`${id}\` sem descrição`)
        if (!clean(row['icone sugerido'])) error(`${where} ## opções: \`${id}\` sem ícone sugerido`)
      }
    } else if (options.length) {
      warn(`${where}: ## opções só vale para **base.** enum`)
    }
    const units = tokensOf(fieldOf(art, 'unidades'))
    const standard = tokensOf(fieldOf(art, 'unidade padrão'))[0] ?? clean(fieldOf(art, 'unidade padrão'))
    if (units.length && standard && !units.includes(standard)) {
      error(`${where}: **unidade padrão.** \`${standard}\` não está em **unidades.**`)
    }
    if (['decimal', 'inteiro'].includes(base) && !units.length) {
      warn(`${where}: número sem unidade; se for medida, defina **unidades.**`)
    }
  },

  roles({ art, error, warn, check, where }) {
    check(fieldOf(art, 'herda de'), ['roles'], `${where} **herda de.**`)
    const rows = rowsOf(art, 'pode')
    if (!rows.length) error(`${where}: ## pode precisa de pelo menos uma linha`)
    for (const row of rows) {
      const action = accentless(row['acao'])
      if (!ROLE_ACTIONS.has(action)) warn(`${where} ## pode: ação "${action}" fora do vocabulário`)
      check(row['alvo'], 'any', `${where} ## pode`)
      const on = accentless(row['onde'])
      if (on && !UI_WHERE.has(on)) warn(`${where} ## pode: onde "${on}" fora do vocabulário`)
    }
  },

  ui({ art, error, check, where }) {
    check(fieldOf(art, 'papéis'), ['roles'], `${where} **papéis.**`)
    check(fieldOf(art, 'widgets'), ['widgets'], `${where} **widgets.**`)
    for (const row of rowsOf(art, 'ações')) {
      const kind = ACTION_KINDS[accentless(row['tipo'])]
      if (!kind) { error(`${where} ## ações: tipo deve ser processo, statement ou query`); continue }
      check(row['alvo'], [kind], `${where} ## ações`)
      check(row['papel'], ['roles'], `${where} ## ações`)
    }
    for (const row of rowsOf(art, 'mostra')) check(row['de onde vem'], 'any', `${where} ## mostra`)
    for (const row of rowsOf(art, 'edita')) check(row['widget'], ['widgets'], `${where} ## edita`)
  },

  config({ art, error, check, checkType, where }) {
    checkType(fieldOf(art, 'tipo'), `${where} **tipo.**`)
    if (isDash(fieldOf(art, 'padrão'))) error(`${where}: **padrão.** precisa de um valor`)
    check(fieldOf(art, 'efeito'), 'any', `${where} **efeito.**`)
  },

  widgets({ art, error, check, checkType, ruleOf, where }) {
    if (!clean(sectionOf(art, 'por que existe')?.text)) error(`${where}: ## por que existe precisa justificar o widget`)
    for (const row of rowsOf(art, 'dados')) {
      const name = clean(row['dado']) || '—'
      checkType(row['tipo'], `${where} ## dados \`${name}\``)
      if (!ruleOf(row)) error(`${where} ## dados: \`${name}\` sem validação`)
      check(row['de onde vem'], 'any', `${where} ## dados`)
    }
  },
}

// ---------------------------------------------------------------------------
// Grafo, cobertura e TODO
// ---------------------------------------------------------------------------

function moduleGraph(data) {
  const byId = new Map(data.modules.map((mod) => [mod.id, mod]))
  const state = new Map()
  const order = []
  const cycles = []
  const stack = []
  const visit = (id) => {
    const current = state.get(id)
    if (current === 'done') return
    if (current === 'open') {
      const start = stack.indexOf(id)
      if (start >= 0) cycles.push([...stack.slice(start), id])
      return
    }
    state.set(id, 'open')
    stack.push(id)
    for (const dep of byId.get(id)?.deps ?? []) if (byId.has(dep)) visit(dep)
    stack.pop()
    state.set(id, 'done')
    order.push(id)
  }
  for (const mod of data.modules) visit(mod.id)
  const dependents = new Map()
  for (const mod of data.modules) {
    for (const dep of mod.deps) {
      if (!dependents.has(dep)) dependents.set(dep, [])
      dependents.get(dep).push(mod.id)
    }
  }
  return { order, cycles, dependents }
}

function coverage(data) {
  const used = new Set()
  for (const art of data.artifacts) {
    for (const feature of data.gather.features) {
      if (art.text.includes(`\`${feature.id}\``)) used.add(feature.id)
    }
  }
  return {
    total: data.gather.features.length,
    cobertas: used.size,
    descobertas: data.gather.features.filter((feature) => !used.has(feature.id)),
  }
}

function todoItems(text) {
  const items = []
  let section = ''
  for (const line of linesOf(text)) {
    const heading = HEAD_RE.exec(line)
    if (heading) { section = accentless(heading[1]); continue }
    const match = /^\s*-\s*\[( |x|X)\]\s*(.+)$/.exec(line)
    if (!match) continue
    let body = match[2].trim()
    let impact = ''
    const marked = /^\*\*([^*]+)\*\*\s*—\s*(.+)$/.exec(body)
    if (marked) { impact = marked[1].trim(); body = marked[2].trim() }
    items.push({ section, done: match[1].toLowerCase() === 'x', impact, text: body })
  }
  return items
}

function appendToSection(text, name, content) {
  const lines = linesOf(text)
  const key = accentless(name)
  const start = lines.findIndex((line) => {
    const heading = HEAD_RE.exec(line)
    return heading && accentless(heading[1]) === key
  })
  if (start === -1) {
    const base = String(text ?? '').replace(/\s+$/, '')
    return `${base}${base ? '\n\n' : ''}## ${name}\n\n${String(content).trim()}\n`
  }
  let end = lines.length
  for (let i = start + 1; i < lines.length; i++) {
    if (HEAD_RE.test(lines[i])) { end = i; break }
  }
  let insert = end
  while (insert > start + 1 && !lines[insert - 1].trim()) insert--
  const head = lines.slice(0, insert)
  const tail = lines.slice(insert)
  const block = String(content).trim().split('\n')
  const out = [...head, '', ...block, '', ...tail]
  return out.join('\n').replace(/\n{3,}/g, '\n\n').replace(/\s+$/, '') + '\n'
}

function setField(text, label, value) {
  const lines = linesOf(text)
  const key = accentless(label)
  const index = lines.findIndex((line) => {
    const field = FIELD_RE.exec(line)
    return field && accentless(field[1]) === key
  })
  const rendered = `**${label}.** ${String(value).trim()}`.trimEnd()
  if (index >= 0) {
    lines[index] = rendered
    return lines.join('\n')
  }
  let lastField = -1
  for (let i = 0; i < lines.length; i++) {
    if (HEAD_RE.test(lines[i])) break
    if (FIELD_RE.test(lines[i])) lastField = i
  }
  let insert
  if (lastField >= 0) insert = lastField + 1
  else {
    let i = 0
    while (i < lines.length && !lines[i].trim()) i++
    i++
    while (i < lines.length && !lines[i].trim()) i++
    if (/^\s*>/.test(lines[i] ?? '')) i++
    insert = i
  }
  lines.splice(insert, 0, rendered)
  return lines.join('\n')
}

async function writeAtomic(file, content) {
  await mkdir(path.dirname(file), { recursive: true })
  const temporary = `${file}.tmp-${process.pid}-${Date.now()}`
  await writeFile(temporary, content, 'utf8')
  await rename(temporary, file)
}

// ---------------------------------------------------------------------------
// Revisão em lote: marca todo arquivo com uma linha em branco e descarta no fim
// as marcas que não viraram alteração real.
// ---------------------------------------------------------------------------

const REVIEW_DIR = path.join(tmpdir(), 'dhp-revisao')

function hashOf(text) {
  return createHash('sha256').update(text).digest('hex')
}

function trailingNewlines(text) {
  const match = /\n*$/.exec(text)
  return match ? match[0].length : 0
}

function markText(text) {
  return text.endsWith('\n') ? `${text}\n` : `${text}\n\n`
}

function reviewFile(scope) {
  return path.join(REVIEW_DIR, `${createHash('sha256').update(scope).digest('hex').slice(0, 16)}.json`)
}

async function loadReview(scope) {
  try {
    const state = JSON.parse(await readFile(reviewFile(scope), 'utf8'))
    return state?.root === scope ? state : null
  } catch {
    return null
  }
}

async function saveReview(scope, state) {
  await mkdir(REVIEW_DIR, { recursive: true })
  await writeFile(reviewFile(scope), JSON.stringify(state, null, 2), 'utf8')
}

async function clearReview(scope) {
  try { await unlink(reviewFile(scope)) } catch {}
}
// ---------------------------------------------------------------------------
// Ferramentas
// ---------------------------------------------------------------------------

export function apply(ctx) {
  const rootOf = (args, exec) => {
    const session = exec?.agent?.session
    let base = process.cwd()
    if (args.raiz) base = path.resolve(String(args.raiz))
    else if (session) { try { base = ctx.workingDirectory.get(session) } catch {} }
    return projectRootOf(path.resolve(base))
  }

  const compileParams = (spec = {}) => {
    const properties = {}
    const required = []
    for (const [key, value] of Object.entries(spec)) {
      const { required: isRequired, ...rest } = value
      properties[key] = rest
      if (isRequired) required.push(key)
    }
    return { type: 'object', properties, ...(required.length ? { required } : {}), additionalProperties: false }
  }

  const tool = (name, description, parameters, execute) => ctx.tools.register({
    name,
    description,
    parameters: compileParams(parameters),
    output: { schema: { type: 'string' }, render: (_args, value) => [{ type: 'text', text: String(value) }] },
    execute,
  })

  const find = (data, id, tipo) => {
    const hits = data.artifacts.filter((art) => art.id === String(id) && (!tipo || art.tipo === tipo))
    if (!hits.length) throw new Error(tipo ? `\`${id}\` não existe em ${tipo}` : `identificador não encontrado em ${ARCH_DIR}/: ${id}`)
    if (hits.length > 1) throw new Error(`identificador \`${id}\` existe em ${hits.map((art) => art.tipo).join(', ')}; informe tipo`)
    return hits[0]
  }

  const validationSummary = (result) => ({
    erros: result.errors.length,
    avisos: result.warnings.length,
    primeirosErros: result.errors.slice(0, 12),
    primeirosAvisos: result.warnings.slice(0, 8),
  })

  tool('arch_status', 'Resumo da arquitetura: módulos, artefatos por tipo, erros, avisos e cobertura do levantamento. Use antes de varrer arquivos.', {
    raiz: { type: 'string', description: 'Raiz do projeto; 02-architect é localizado dentro.' },
  }, async (args, exec) => {
    const data = await load(rootOf(args, exec))
    const result = validate(data)
    const byKind = {}
    for (const kind of KIND_NAMES) byKind[kind] = data.artifacts.filter((art) => art.tipo === kind).length
    const cov = coverage(data)
    return ok({
      raiz: data.arch,
      existe: data.exists,
      modulos: data.modules.length,
      dependenciasExternas: data.externos.length,
      porTipo: byKind,
      total: data.artifacts.length,
      erros: result.errors.length,
      avisos: result.warnings.length,
      primeirosErros: result.errors.slice(0, 8),
      primeirosAvisos: result.warnings.slice(0, 8),
      requisitos: { features: cov.total, cobertas: cov.cobertas, descobertas: cov.descobertas.length },
      revisar: todoItems(data.todo).filter((item) => !item.done && item.section === 'revisar').length,
      marcas: data.marcas.length,
    })
  })

  tool('arch_scaffold', 'Cria README.md (com o índice de módulos), AGENTS.md e TODO.md em 02-architect/ a partir dos templates do plugin. Não toca em módulos.', {
    forcar: { type: 'boolean', description: 'Sobrescreve os arquivos existentes.' },
    raiz: { type: 'string', description: 'Raiz do projeto.' },
  }, async (args, exec) => {
    const data = await load(rootOf(args, exec))
    const templateDir = new URL('./templates/', import.meta.url)
    const written = []
    const skipped = []
    for (const file of BASE_FILES) {
      const target = path.join(data.arch, file)
      if (existsSync(target) && !args.forcar) { skipped.push(file); continue }
      const source = new URL(file, templateDir)
      await writeAtomic(target, readFileSync(source, 'utf8'))
      written.push(file)
    }
    return ok({ destino: data.arch, criados: written, mantidos: skipped })
  })

  tool('arch_modules', 'Lê ou edita o índice de módulos em README.md: módulos, dependências internas e dependências externas (API ou SDK).', {
    acao: { type: 'string', description: 'listar (padrão), definir, remover, externo, externo-remover ou migrar.' },
    modulo: { type: 'string', description: 'Identificador do módulo.' },
    o_que_e: { type: 'string', description: 'O que o módulo representa, em uma frase.' },
    depende_de: { type: 'array', items: { type: 'string' }, description: 'Módulos dos quais depende.' },
    depende_de_fora: { type: 'array', items: { type: 'string' }, description: 'Dependências externas usadas pelo módulo.' },
    dependencia: { type: 'string', description: 'Identificador da dependência externa.' },
    tipo: { type: 'string', description: 'Na ação externo: API ou SDK.' },
    fornece: { type: 'string', description: 'Na ação externo: o que a dependência fornece.' },
    quem_usa: { type: 'array', items: { type: 'string' }, description: 'Na ação externo: módulos que usam a dependência.' },
    raiz: { type: 'string', description: 'Raiz do projeto.' },
  }, async (args, exec) => {
    const data = await load(rootOf(args, exec))
    const action = accentless(args.acao || 'listar')
    const save = async (modules, externos) => {
      await writeAtomic(path.join(data.arch, INDEX_FILE), renderIndex(modules, externos))
    }

    if (action === 'migrar') {
      if (!data.modules.length && !data.externos.length) throw new Error('nada para migrar')
      await save(data.modules, data.externos)
      const legacy = path.join(data.arch, LEGACY_INDEX)
      if (existsSync(legacy)) await rm(legacy, { force: true })
      return ok({ destino: INDEX_FILE, modulos: data.modules.length, externos: data.externos.length })
    }

    if (action === 'listar') {
      const graph = moduleGraph(data)
      return ok({
        modulos: data.modules.map((mod) => ({
          modulo: mod.id,
          oQueE: mod.what,
          dependeDe: mod.deps,
          dependeDeFora: mod.externos,
          usadoPor: graph.dependents.get(mod.id) ?? [],
          artefatos: data.artifacts.filter((art) => art.modulo === mod.id).length,
        })),
        externos: data.externos,
        ordem: graph.order,
        ciclos: graph.cycles,
      })
    }

    if (action === 'definir') {
      const id = clean(args.modulo)
      if (!ID_RE.test(id)) throw new Error(`módulo inválido: ${id}`)
      const existing = data.modules.find((mod) => mod.id === id)
      const what = args.o_que_e !== undefined ? clean(args.o_que_e) : existing?.what ?? ''
      const deps = (args.depende_de ?? existing?.deps ?? []).map(clean).filter(Boolean)
      const externos = (args.depende_de_fora ?? existing?.externos ?? []).map(clean).filter(Boolean)
      if (deps.includes(id)) throw new Error('módulo não pode depender de si mesmo')
      const missing = deps.filter((dep) => dep !== id && !data.modules.some((mod) => mod.id === dep))
      const next = data.modules.filter((mod) => mod.id !== id)
      next.push({ id, what, deps: [...new Set(deps)], externos: [...new Set(externos)] })
      await mkdir(path.join(data.arch, id), { recursive: true })
      await save(next, data.externos)
      return ok({ modulo: id, criado: !existing, dependeDe: [...new Set(deps)], dependeDeFora: [...new Set(externos)], modulosAusentes: missing })
    }

    if (action === 'remover') {
      const id = clean(args.modulo)
      const dependents = data.modules.filter((mod) => mod.deps.includes(id)).map((mod) => mod.id)
      if (dependents.length) throw new Error(`outros módulos dependem de \`${id}\`: ${dependents.join(', ')}`)
      const folder = path.join(data.arch, id)
      if (existsSync(folder)) {
        const files = []
        await walk(folder, files)
        if (files.length) throw new Error(`módulo \`${id}\` ainda tem ${files.length} artefato(s); remova antes`)
        await rm(folder, { recursive: true, force: true })
      }
      const externos = data.externos.map((dep) => ({ ...dep, quemUsa: dep.quemUsa.filter((user) => user !== id) }))
      await save(data.modules.filter((mod) => mod.id !== id), externos)
      return ok({ removido: id })
    }

    if (action === 'externo' || action === 'externo-remover') {
      const id = clean(args.dependencia)
      if (!ID_RE.test(id)) throw new Error(`dependência externa inválida: ${id}`)
      if (action === 'externo-remover') {
        const externos = data.externos.filter((dep) => dep.id !== id)
        const modules = data.modules.map((mod) => ({ ...mod, externos: mod.externos.filter((dep) => dep !== id) }))
        await save(modules, externos)
        return ok({ removido: id })
      }
      const existing = data.externos.find((dep) => dep.id === id)
      const users = (args.quem_usa ?? existing?.quemUsa ?? []).map(clean).filter(Boolean)
      const unknown = users.filter((user) => !data.modules.some((mod) => mod.id === user))
      const next = data.externos.filter((dep) => dep.id !== id)
      next.push({ id, tipo: clean(args.tipo ?? existing?.tipo ?? ''), fornece: clean(args.fornece ?? existing?.fornece ?? ''), quemUsa: [...new Set(users)] })
      const modules = data.modules.map((mod) => ({
        ...mod,
        externos: users.includes(mod.id)
          ? [...new Set([...mod.externos, id])]
          : mod.externos.filter((dep) => dep !== id),
      }))
      await save(modules, next)
      return ok({ dependencia: id, quemUsa: [...new Set(users)], modulosAusentes: unknown })
    }

    throw new Error(`ação inválida: ${args.acao}`)
  })

  tool('arch_list', 'Lista artefatos por módulo ou tipo, com resumo. Devolve só o necessário para escolher o que abrir.', {
    modulo: { type: 'string', description: 'Filtra por módulo.' },
    tipo: { type: 'string', description: `Filtra por tipo (${KIND_NAMES.join(', ')}).` },
    texto: { type: 'string', description: 'Filtra por texto no identificador, resumo ou corpo.' },
    limite: { type: 'number', description: 'Máximo de itens (padrão 100).' },
    raiz: { type: 'string', description: 'Raiz do projeto.' },
  }, async (args, exec) => {
    const data = await load(rootOf(args, exec))
    const needle = accentless(args.texto ?? '')
    const rows = data.artifacts.filter((art) =>
      (!args.modulo || art.modulo === args.modulo) &&
      (!args.tipo || art.tipo === args.tipo) &&
      (!needle || accentless(`${art.id} ${art.summary} ${art.text}`).includes(needle)))
    const limit = Math.min(Number(args.limite) || 100, 300)
    return ok({
      total: rows.length,
      itens: rows.slice(0, limit).map((art) => ({ tipo: art.tipo, modulo: art.modulo, id: art.id, resumo: art.summary })),
      omitidos: Math.max(0, rows.length - limit),
    })
  })

  tool('arch_find', 'Procura identificador ou texto nos artefatos e no índice, com poucos resultados e a linha do primeiro acerto.', {
    texto: { type: 'string', required: true, description: 'Texto ou identificador procurado.' },
    tipo: { type: 'string', description: 'Restringe a um tipo.' },
    modulo: { type: 'string', description: 'Restringe a um módulo.' },
    limite: { type: 'number', description: 'Máximo de resultados (padrão 15).' },
    raiz: { type: 'string', description: 'Raiz do projeto.' },
  }, async (args, exec) => {
    const data = await load(rootOf(args, exec))
    const needle = accentless(args.texto)
    const limit = Math.min(Number(args.limite) || 15, 60)
    const hits = []
    for (const art of data.artifacts) {
      if (args.tipo && art.tipo !== args.tipo) continue
      if (args.modulo && art.modulo !== args.modulo) continue
      if (!accentless(`${art.id} ${art.summary} ${art.text}`).includes(needle)) continue
      const line = art.lines.findIndex((text) => accentless(text).includes(needle))
      hits.push({ tipo: art.tipo, modulo: art.modulo, id: art.id, resumo: art.summary, linha: line >= 0 ? line + 1 : 1 })
    }
    for (const mod of data.modules) {
      if (accentless(`${mod.id} ${mod.what}`).includes(needle)) hits.push({ tipo: 'módulo', modulo: mod.id, id: mod.id, resumo: mod.what })
    }
    return ok({ total: hits.length, itens: hits.slice(0, limit) })
  })

  tool('arch_get', 'Lê um artefato pelo identificador, inteiro ou por seção, com arquivo e linhas.', {
    id: { type: 'string', required: true, description: 'Identificador.' },
    tipo: { type: 'string', description: 'Desempata quando o identificador existe em mais de um tipo.' },
    secao: { type: 'string', description: 'Devolve só esta seção.' },
    limite: { type: 'number', description: 'Caracteres do corpo (padrão 6000).' },
    raiz: { type: 'string', description: 'Raiz do projeto.' },
  }, async (args, exec) => {
    const data = await load(rootOf(args, exec))
    const art = find(data, args.id, args.tipo)
    let body = art.text
    if (args.secao) {
      const section = sectionOf(art, args.secao)
      if (!section) throw new Error(`seção não encontrada em \`${art.id}\`: ${args.secao}`)
      body = section.text
    }
    const limit = Math.min(Number(args.limite) || 6000, 20000)
    return ok({
      tipo: art.tipo,
      modulo: art.modulo,
      id: art.id,
      arquivo: relative(data.arch, art.file),
      linhas: [1, art.lines.length],
      corpo: body.slice(0, limit),
      truncado: body.length > limit,
    })
  })

  tool('arch_write', 'Cria ou substitui um artefato inteiro, valida o repositório e devolve o diff. Com dry_run não grava.', {
    tipo: { type: 'string', required: true, description: `Pasta do artefato (${KIND_NAMES.join(', ')}).` },
    modulo: { type: 'string', required: true, description: 'Módulo dono do artefato.' },
    id: { type: 'string', required: true, description: 'Identificador kebab-case.' },
    conteudo: { type: 'string', required: true, description: 'Markdown completo do artefato.' },
    dry_run: { type: 'boolean', description: 'Só mostra o diff e a validação.' },
    raiz: { type: 'string', description: 'Raiz do projeto.' },
  }, async (args, exec) => {
    const data = await load(rootOf(args, exec))
    if (!KINDS[args.tipo]) throw new Error(`tipo inválido: ${args.tipo}`)
    if (!ID_RE.test(args.id)) throw new Error(`identificador inválido: ${args.id}`)
    if (!data.modules.some((mod) => mod.id === args.modulo)) {
      throw new Error(`módulo \`${args.modulo}\` não está em ${INDEX_FILE}; use arch_modules antes`)
    }
    const file = path.join(data.arch, args.modulo, args.tipo, `${args.id}.md`)
    const before = existsSync(file) ? await readFile(file, 'utf8') : ''
    const featureMap = gatherFeatureMap(data)
    const content = applyMeta(String(args.conteudo).replace(/\s+$/, '') + '\n', featureMap)
    const diff = diffLines(before, content)
    const result = { acao: before ? 'atualizado' : 'criado', arquivo: relative(data.arch, file), diff }
    if (args.dry_run) return ok({ ...result, seco: true, ...validationSummary(validate(await withContent(data, file, content))) })
    await writeAtomic(file, content)
    return ok({ ...result, ...validationSummary(validate(await load(data.main))) })
  })

  tool('arch_write_lote', 'Grava vários artefatos em uma chamada, com resultado por item e uma única validação no fim.', {
    itens: {
      type: 'array',
      required: true,
      description: 'Itens {tipo, modulo, id, conteudo}.',
      items: {
        type: 'object',
        properties: {
          tipo: { type: 'string' },
          modulo: { type: 'string' },
          id: { type: 'string' },
          conteudo: { type: 'string' },
        },
        required: ['tipo', 'modulo', 'id', 'conteudo'],
      },
    },
    raiz: { type: 'string', description: 'Raiz do projeto.' },
  }, async (args, exec) => {
    let data = await load(rootOf(args, exec))
    const featureMap = gatherFeatureMap(data)
    const results = []
    for (const item of args.itens ?? []) {
      try {
        if (!KINDS[item.tipo]) throw new Error(`tipo inválido: ${item.tipo}`)
        if (!ID_RE.test(item.id)) throw new Error(`identificador inválido: ${item.id}`)
        if (!data.modules.some((mod) => mod.id === item.modulo)) throw new Error(`módulo \`${item.modulo}\` fora de ${INDEX_FILE}`)
        const file = path.join(data.arch, item.modulo, item.tipo, `${item.id}.md`)
        const exists = existsSync(file)
        await writeAtomic(file, applyMeta(String(item.conteudo).replace(/\s+$/, '') + '\n', featureMap))
        results.push({ id: item.id, tipo: item.tipo, acao: exists ? 'atualizado' : 'criado' })
      } catch (error) {
        results.push({ id: item.id, tipo: item.tipo, erro: error.message })
      }
    }
    data = await load(data.main)
    const validated = validate(data)
    return ok({
      itens: results,
      erros: validated.errors.length,
      avisos: validated.warnings.length,
      primeirosErros: validated.errors.slice(0, 12),
    })
  })

  tool('arch_patch', 'Edita um artefato sem reescrever o arquivo: campo, append em seção, replace de trecho exato ou delete.', {
    id: { type: 'string', required: true, description: 'Identificador.' },
    tipo: { type: 'string', description: 'Desempata o tipo.' },
    acao: { type: 'string', description: 'campo (padrão), append, replace ou delete.' },
    campo: { type: 'string', description: 'Rótulo do campo, sem os asteriscos.' },
    valor: { type: 'string', description: 'Novo valor, ou texto do append/replace.' },
    secao: { type: 'string', description: 'Seção alvo do append ou do delete.' },
    trecho: { type: 'string', description: 'Trecho exato do replace ou do delete; precisa ser único.' },
    dry_run: { type: 'boolean', description: 'Só mostra o diff e a validação.' },
    raiz: { type: 'string', description: 'Raiz do projeto.' },
  }, async (args, exec) => {
    const data = await load(rootOf(args, exec))
    const art = find(data, args.id, args.tipo)
    const action = accentless(args.acao || 'campo')
    const before = art.text
    let after
    if (action === 'campo') {
      if (!clean(args.campo)) throw new Error('informe o campo')
      after = setField(before, clean(args.campo), args.valor ?? '')
    } else if (action === 'append') {
      if (!clean(args.secao)) throw new Error('informe a seção')
      if (!clean(args.valor)) throw new Error('informe o valor')
      after = appendToSection(before, clean(args.secao), args.valor)
    } else if (action === 'replace') {
      const snippet = String(args.trecho ?? '')
      if (!snippet) throw new Error('informe o trecho')
      const count = before.split(snippet).length - 1
      if (count === 0) throw new Error('trecho não encontrado')
      if (count > 1) throw new Error(`trecho aparece ${count} vezes; use um trecho único`)
      after = before.replace(snippet, String(args.valor ?? ''))
    } else if (action === 'delete') {
      const snippet = String(args.trecho ?? '').trim()
      if (snippet) {
        const count = before.split(snippet).length - 1
        if (count !== 1) throw new Error(count ? `trecho aparece ${count} vezes` : 'trecho não encontrado')
        after = before.replace(snippet, '').replace(/\n{3,}/g, '\n\n')
      } else if (clean(args.secao)) {
        const lines = linesOf(before)
        const key = accentless(args.secao)
        const start = lines.findIndex((line) => {
          const heading = HEAD_RE.exec(line)
          return heading && accentless(heading[1]) === key
        })
        if (start === -1) throw new Error(`seção não encontrada: ${args.secao}`)
        let end = lines.length
        for (let i = start + 1; i < lines.length; i++) if (HEAD_RE.test(lines[i])) { end = i; break }
        lines.splice(start, end - start)
        after = lines.join('\n').replace(/\n{3,}/g, '\n\n').replace(/\s+$/, '') + '\n'
      } else throw new Error('informe trecho ou seção')
    } else throw new Error(`ação inválida: ${args.acao}`)

    after = applyMeta(after, gatherFeatureMap(data))
    const diff = diffLines(before, after)
    if (args.dry_run) {
      return ok({ id: art.id, arquivo: relative(data.arch, art.file), diff, seco: true, ...validationSummary(validate(await withContent(data, art.file, after))) })
    }
    await writeAtomic(art.file, after)
    const validated = validate(await load(data.main))
    return ok({ id: art.id, arquivo: relative(data.arch, art.file), diff, ...validationSummary(validated) })
  })

  tool('arch_validate', 'Confere a gramática, o índice de módulos, as referências entre artefatos e a cobertura do levantamento.', {
    detalhe: { type: 'string', description: 'curto (padrão) ou completo.' },
    raiz: { type: 'string', description: 'Raiz do projeto.' },
  }, async (args, exec) => {
    const data = await load(rootOf(args, exec))
    const result = validate(data)
    const limit = accentless(args.detalhe) === 'completo' ? 400 : 80
    return ok({
      erros: result.errors.slice(0, limit),
      avisos: result.warnings.slice(0, limit),
      totalErros: result.errors.length,
      totalAvisos: result.warnings.length,
    })
  })

  tool('arch_graph', 'Mostra o grafo de módulos: ordem de dependência, quem usa quem, ciclos e artefatos por módulo.', {
    modulo: { type: 'string', description: 'Foca em um módulo: dependências, dependentes e artefatos.' },
    raiz: { type: 'string', description: 'Raiz do projeto.' },
  }, async (args, exec) => {
    const data = await load(rootOf(args, exec))
    const graph = moduleGraph(data)
    if (args.modulo) {
      const mod = data.modules.find((item) => item.id === args.modulo)
      if (!mod) throw new Error(`módulo não encontrado: ${args.modulo}`)
      return ok({
        modulo: mod.id,
        oQueE: mod.what,
        dependeDe: mod.deps,
        usadoPor: graph.dependents.get(mod.id) ?? [],
        externos: mod.externos,
        artefatos: data.artifacts.filter((art) => art.modulo === mod.id).map((art) => ({ tipo: art.tipo, id: art.id })),
      })
    }
    return ok({
      ordem: graph.order,
      ciclos: graph.cycles,
      modulos: data.modules.map((mod) => ({
        modulo: mod.id,
        dependeDe: mod.deps,
        usadoPor: graph.dependents.get(mod.id) ?? [],
        externos: mod.externos,
        artefatos: data.artifacts.filter((art) => art.modulo === mod.id).length,
      })),
      externos: data.externos,
    })
  })

  tool('arch_references', 'Lista quem cita um identificador em 02-architect/, inclusive o índice de módulos.', {
    id: { type: 'string', required: true, description: 'Identificador citado.' },
    raiz: { type: 'string', description: 'Raiz do projeto.' },
  }, async (args, exec) => {
    const data = await load(rootOf(args, exec))
    const needle = `\`${args.id}\``
    const refs = []
    for (const art of data.artifacts) {
      if (art.id === args.id) continue
      if (!art.text.includes(needle)) continue
      const line = art.lines.findIndex((text) => text.includes(needle))
      refs.push({ tipo: art.tipo, modulo: art.modulo, id: art.id, arquivo: relative(data.arch, art.file), linha: line + 1 })
    }
    if (data.todo.includes(needle)) refs.push({ tipo: 'todo', arquivo: 'TODO.md' })
    return ok({ id: args.id, total: refs.length, referencias: refs.slice(0, 80) })
  })

  tool('arch_refs', 'Referências de saída: lista o que um artefato cita e gera a seção ## referências ao final dos artefatos que ainda não têm.', {
    acao: { type: 'string', description: 'listar (padrão) ou gerar.' },
    id: { type: 'string', description: 'Na ação listar: identificador do artefato.' },
    tipo: { type: 'string', description: 'Na ação listar: desempata o tipo.' },
    raiz: { type: 'string', description: 'Raiz do projeto.' },
  }, async (args, exec) => {
    const data = await load(rootOf(args, exec))
    const action = accentless(args.acao || 'listar')

    if (action === 'listar') {
      const art = find(data, args.id, args.tipo)
      const ids = outgoingIds(data, art)
      return ok({
        id: art.id,
        total: ids.length,
        referencias: ids.map((id) => {
          const hit = data.artifacts.filter((item) => item.id === id)
          return { id, tipo: hit.length ? hit[0].tipo : data.gather.ids.has(id) ? 'feature' : 'desconhecido' }
        }),
      })
    }

    if (action === 'gerar') {
      const changed = []
      for (const art of data.artifacts) {
        if (clean(sectionOf(art, 'referências')?.text ?? '')) continue
        const ids = outgoingIds(data, art)
        if (!ids.length) continue
        const lines = ids.map((id) => {
          const isFeature = data.gather.ids.has(id) && !data.byId.has(id)
          return `- \`${id}\` — ${isFeature ? 'feature do levantamento atendida' : 'referência usada por este artefato'}`
        })
        await writeAtomic(art.file, appendToSection(art.text, 'referências', lines.join('\n')))
        changed.push(relative(data.arch, art.file))
      }
      return ok({ gerados: changed.length, arquivos: changed })
    }

    throw new Error(`ação inválida: ${args.acao}`)
  })

  tool('arch_requirements', 'Lê o levantamento em 01-gather/ sem varrer arquivos: um bloco pelo identificador ou a lista de features com cobertura.', {
    id: { type: 'string', description: 'Identificador do bloco no levantamento.' },
    lista: { type: 'boolean', description: 'Devolve as features do levantamento e se já são citadas.' },
    modulo: { type: 'string', description: 'Na lista, restringe a cobertura a um módulo.' },
    limite: { type: 'number', description: 'Máximo de itens na lista (padrão 200).' },
    raiz: { type: 'string', description: 'Raiz do projeto.' },
  }, async (args, exec) => {
    const data = await load(rootOf(args, exec))
    if (!data.gather.ids.size && !data.gather.features.length) throw new Error(`${GATHER_DIR}/ não encontrado`)
    if (args.lista) {
      const used = new Set()
      const pool = args.modulo ? data.artifacts.filter((art) => art.modulo === args.modulo) : data.artifacts
      for (const art of pool) for (const feature of data.gather.features) if (art.text.includes(`\`${feature.id}\``)) used.add(feature.id)
      const limit = Math.min(Number(args.limite) || 200, 500)
      const ordered = [...data.gather.features].sort((a, b) => b.peso - a.peso || a.id.localeCompare(b.id))
      return ok({
        total: data.gather.features.length,
        cobertas: used.size,
        itens: ordered.slice(0, limit).map((feature) => ({
          id: feature.id,
          coberta: used.has(feature.id),
          prioridade: feature.prioridade,
          importancia: feature.importancia,
          peso: feature.peso,
          arquivo: `${GATHER_DIR}/${feature.arquivo}`,
        })),
      })
    }
    if (!args.id) throw new Error('informe id ou lista: true')
    const files = []
    for (const sub of ['features', 'domain', 'product']) await walk(path.join(data.gather.dir, sub), files)
    for (const file of files) {
      const text = await readFile(file, 'utf8')
      for (const block of gatherBlocks(file, text)) {
        if (block.id !== args.id) continue
        return ok({ id: block.id, arquivo: `${GATHER_DIR}/${relative(data.gather.dir, file)}`, linha: block.line, corpo: block.body.slice(0, 8000), truncado: block.body.length > 8000 })
      }
    }
    throw new Error(`bloco não encontrado em ${GATHER_DIR}: ${args.id}`)
  })

  tool('arch_review', 'Revisão geral de 02-architect/: diagnóstico, leitura em lotes e registro dos achados no TODO.md.', {
    acao: { type: 'string', description: 'diagnostico (padrão), lote, arquivo ou registrar.' },
    cursor: { type: 'number', description: 'Unidade inicial do lote; use o valor de PROXIMO.' },
    limite: { type: 'number', description: 'Caracteres por lote (padrão 14000; entre 2000 e 60000).' },
    arquivo: { type: 'string', description: 'Arquivo relativo a 02-architect, para a ação arquivo.' },
    linha: { type: 'number', description: 'Primeira linha da ação arquivo (padrão 1).' },
    limite_linhas: { type: 'number', description: 'Linhas na ação arquivo (padrão 300, máximo 800).' },
    achados: { type: 'string', description: 'Na ação registrar: um achado por linha.' },
    impacto: { type: 'string', description: 'alto, médio ou baixo.' },
    raiz: { type: 'string', description: 'Raiz do projeto.' },
  }, async (args, exec) => {
    const data = await load(rootOf(args, exec))
    const action = accentless(args.acao || 'diagnostico')

    if (action === 'diagnostico') {
      const result = validate(data)
      const graph = moduleGraph(data)
      const cov = coverage(data)
      const byModule = data.modules.map((mod) => {
        const arts = data.artifacts.filter((art) => art.modulo === mod.id)
        const kinds = new Set(arts.map((art) => art.tipo))
        return { modulo: mod.id, artefatos: arts.length, faltam: KIND_NAMES.filter((kind) => !kinds.has(kind)) }
      })
      return ok({
        modulos: data.modules.length,
        artefatos: data.artifacts.length,
        erros: result.errors.length,
        avisos: result.warnings.length,
        primeirosErros: result.errors.slice(0, 15),
        primeirosAvisos: result.warnings.slice(0, 10),
        modulosSemProcesso: byModule.filter((item) => !data.artifacts.some((art) => art.modulo === item.modulo && art.tipo === 'processes')).map((item) => item.modulo),
        modulosSemUi: byModule.filter((item) => !data.artifacts.some((art) => art.modulo === item.modulo && art.tipo === 'ui')).map((item) => item.modulo),
        modulosSemEntidade: byModule.filter((item) => !data.artifacts.some((art) => art.modulo === item.modulo && art.tipo === 'entities')).map((item) => item.modulo),
        cobertura: { features: cov.total, cobertas: cov.cobertas, descobertas: cov.descobertas.slice(0, 40).map((feature) => feature.id) },
        ciclos: graph.cycles,
        revisar: todoItems(data.todo).filter((item) => !item.done && item.section === 'revisar').length,
        marcas: data.marcas.length,
        proximo: 'lote',
      })
    }

    if (action === 'lote') {
      const units = reviewUnits(data)
      const limit = Math.min(Math.max(Number(args.limite) || 14000, 2000), 60000)
      let cursor = Math.max(Number(args.cursor) || 0, 0)
      const out = []
      let size = 0
      while (cursor < units.length && (size === 0 || size + units[cursor].texto.length <= limit)) {
        out.push(units[cursor])
        size += units[cursor].texto.length
        cursor++
      }
      return ok({ unidades: out, total: units.length, cursor, proximo: cursor < units.length ? cursor : null })
    }

    if (action === 'arquivo') {
      const rel = clean(args.arquivo).replace(/^\.?\//, '')
      const file = path.join(data.arch, rel)
      if (!existsSync(file)) throw new Error(`arquivo não encontrado: ${rel}`)
      const lines = linesOf(await readFile(file, 'utf8'))
      const start = Math.max(Number(args.linha) || 1, 1)
      const size = Math.min(Number(args.limite_linhas) || 300, 800)
      return ok({ arquivo: rel, linhas: [start, Math.min(start + size - 1, lines.length)], totalLinhas: lines.length, texto: lines.slice(start - 1, start - 1 + size).join('\n') })
    }

    if (action === 'registrar') {
      const findings = String(args.achados ?? '').split('\n').map(clean).filter(Boolean)
      if (!findings.length) throw new Error('informe achados, um por linha')
      const impact = accentless(args.impacto || 'medio') || 'medio'
      const known = new Set(todoItems(data.todo).map((item) => accentless(item.text)))
      const added = []
      let todo = data.todo || '# TODO\n\n## revisar\n\n## feito\n'
      for (const finding of findings) {
        if (known.has(accentless(finding))) continue
        todo = appendToSection(todo, 'revisar', `- [ ] **${impact}** — ${finding}`)
        known.add(accentless(finding))
        added.push(finding)
      }
      if (added.length) await writeAtomic(path.join(data.arch, 'TODO.md'), todo)
      return ok({ registrados: added.length, ignorados: findings.length - added.length, revisar: todoItems(todo).filter((item) => !item.done && item.section === 'revisar').length })
    }

    throw new Error(`ação inválida: ${args.acao}`)
  })

  tool('arch_marca', 'Lista as marcas de revisão (`!!texto`, `@@texto` ou `##texto`) e remove a marca depois de cumprida.', {
    acao: { type: 'string', description: 'listar (padrão) ou concluir.' },
    arquivo: { type: 'string', description: 'Na ação concluir: arquivo relativo a 02-architect.' },
    linha: { type: 'number', description: 'Na ação concluir: linha do marcador.' },
    texto: { type: 'string', description: 'Na ação concluir: trecho único da marca, quando não houver arquivo e linha.' },
    limite: { type: 'number', description: 'Máximo de itens na listagem (padrão 50).' },
    raiz: { type: 'string', description: 'Raiz do projeto.' },
  }, async (args, exec) => {
    const data = await load(rootOf(args, exec))
    const action = accentless(args.acao || 'listar')
    if (action === 'listar') {
      const limit = Math.min(Number(args.limite) || 50, 200)
      return ok({
        total: data.marcas.length,
        itens: data.marcas.slice(0, limit).map((item) => ({
          arquivo: relative(data.arch, item.file),
          linha: item.line,
          marcador: item.marker,
          marca: item.text,
        })),
        omitidos: Math.max(0, data.marcas.length - limit),
      })
    }
    if (action === 'concluir') {
      let target = null
      if (args.arquivo) {
        const file = path.join(data.arch, clean(args.arquivo).replace(/^\.?\//, ''))
        const line = Number(args.linha) || 0
        target = data.marcas.find((item) => item.file === file && (!line || item.line === line))
      } else if (clean(args.texto)) {
        const needle = accentless(args.texto)
        const hits = data.marcas.filter((item) => accentless(item.text).includes(needle))
        if (hits.length > 1) throw new Error(`texto aparece em ${hits.length} marcas; informe arquivo e linha`)
        target = hits[0]
      }
      if (!target) throw new Error('marca não encontrada')
      const lines = linesOf(await readFile(target.file, 'utf8'))
      const index = target.line - 1
      if (!marcaMarker(lines[index] ?? '')) throw new Error('a linha não é mais uma marca')
      lines.splice(index, 1)
      const text = lines.join('\n').replace(/\n{3,}/g, '\n\n')
      await writeAtomic(target.file, text.endsWith('\n') ? text : `${text}\n`)
      return ok({ cumprida: target.text, arquivo: relative(data.arch, target.file), linha: target.line })
    }
    throw new Error(`ação inválida: ${args.acao}`)
  })

  tool('arch_revisao', 'Revisão em lote: marca cada arquivo de 02-architect/ com uma linha em branco no fim para aparecer no git status e, ao concluir, restaura as marcas sem alteração real e lista o que mudou. Use quando a pessoa disser "revisar tudo".', {
    acao: { type: 'string', description: 'iniciar (padrão), estado ou concluir.' },
    raiz: { type: 'string', description: 'Raiz do projeto.' },
  }, async (args, exec) => {
    const data = await load(rootOf(args, exec))
    const scope = data.arch
    const action = accentless(args.acao || 'iniciar')
    const state = await loadReview(scope)

    if (action === 'iniciar') {
      if (state) {
        return ok({
          jaIniciada: true,
          total: state.files.length,
          arquivos: state.files.slice(0, 60).map((entry) => entry.path),
          omitidos: Math.max(0, state.files.length - 60),
        })
      }
      const files = []
      await walk(scope, files)
      const entries = []
      for (const file of files) {
        const before = await readFile(file, 'utf8')
        const marked = markText(before)
        await writeAtomic(file, marked)
        entries.push({
          path: relative(scope, file),
          hash: hashOf(before),
          added: marked.length - before.length,
          trailing: trailingNewlines(before),
        })
      }
      await saveReview(scope, { root: scope, at: Date.now(), files: entries })
      return ok({
        iniciada: true,
        total: entries.length,
        arquivos: entries.slice(0, 60).map((entry) => entry.path),
        omitidos: Math.max(0, entries.length - 60),
        proximo: 'git status --short',
      })
    }

    if (!state) throw new Error('nenhuma revisão em andamento; rode a ação iniciar')

    if (action === 'estado' || action === 'concluir') {
      const alterados = []
      const semAlteracao = []
      const ausentes = []
      const marcasRemovidas = []
      for (const entry of state.files) {
        const file = path.join(scope, entry.path)
        if (!existsSync(file)) { ausentes.push(entry.path); continue }
        const current = await readFile(file, 'utf8')
        if (hashOf(current) === entry.hash) { semAlteracao.push(entry.path); continue }
        const restored = current.slice(0, Math.max(0, current.length - entry.added))
        if (hashOf(restored) === entry.hash) {
          if (action === 'concluir') {
            await writeAtomic(file, restored)
            marcasRemovidas.push(entry.path)
          }
          semAlteracao.push(entry.path)
          continue
        }
        alterados.push(entry.path)
        if (action === 'concluir' && trailingNewlines(current) === entry.trailing + entry.added) {
          await writeAtomic(file, restored)
          marcasRemovidas.push(entry.path)
        }
      }
      if (action === 'concluir') await clearReview(scope)
      return ok({
        ...(action === 'concluir' ? { concluida: true } : { emAndamento: true }),
        total: state.files.length,
        alterados,
        semAlteracao,
        ausentes,
        ...(action === 'concluir' ? { marcasRemovidas } : {}),
      })
    }

    throw new Error(`ação inválida: ${args.acao}`)
  })

  tool('arch_meta', 'Lê e escreve importância/prioridade dos arquivos de 02-architect/ (exceto README.md e AGENTS.md) e herda o maior valor das features citadas em **features.**.', {
    acao: { type: 'string', description: 'listar (padrão), normalizar, herdar ou definir.' },
    arquivo: { type: 'string', description: 'Na ação definir: arquivo relativo a 02-architect.' },
    prioridade: { type: 'number', description: 'Na ação definir: prioridade; 0 significa sem prioridade.' },
    importancia: { type: 'number', description: 'Na ação definir: importância; multiplica a prioridade.' },
    raiz: { type: 'string', description: 'Raiz do projeto.' },
  }, async (args, exec) => {
    const data = await load(rootOf(args, exec))
    const action = accentless(args.acao || 'listar')
    const featureMap = gatherFeatureMap(data)
    const baseFiles = [...data.baseTexts.entries()].filter(([file]) => {
      const name = path.basename(file)
      return name !== INDEX_FILE && name !== 'AGENTS.md'
    })

    if (action === 'listar') {
      const rows = data.artifacts.map((art) => ({
        arquivo: relative(data.arch, art.file),
        tipo: art.tipo,
        prioridade: art.meta?.prioridade ?? null,
        importancia: art.meta?.importancia ?? null,
      }))
      for (const [file, text] of baseFiles) {
        const meta = findMetaBlock(linesOf(text))
        rows.push({ arquivo: relative(data.arch, file), tipo: 'base', prioridade: meta?.prioridade ?? null, importancia: meta?.importancia ?? null })
      }
      return ok({ total: rows.length, itens: rows })
    }

    if (action === 'normalizar' || action === 'herdar') {
      const changed = []
      for (const art of data.artifacts) {
        const next = action === 'herdar' || !art.meta || art.meta.layout === 'antigo'
          ? applyMeta(art.text, featureMap)
          : art.text
        if (next !== art.text) {
          await writeAtomic(art.file, next)
          changed.push(relative(data.arch, art.file))
        }
      }
      for (const [file, text] of baseFiles) {
        if (findMetaBlock(linesOf(text))?.layout === 'novo') continue
        await writeAtomic(file, writeMetaBlock(text, 1, 1))
        changed.push(relative(data.arch, file))
      }
      return ok({ [action === 'herdar' ? 'herdados' : 'normalizados']: changed.length, arquivos: changed })
    }

    if (action === 'definir') {
      const rel = clean(args.arquivo).replace(/^\.?\//, '')
      if (rel === INDEX_FILE || rel === 'AGENTS.md') throw new Error('README.md e AGENTS.md não levam bloco de prioridade')
      const file = path.join(data.arch, rel)
      if (!existsSync(file)) throw new Error(`arquivo não encontrado: ${rel}`)
      const text = await readFile(file, 'utf8')
      const meta = findMetaBlock(linesOf(text))
      const prioridade = args.prioridade !== undefined ? Number(args.prioridade) : meta?.prioridade ?? 1
      const importancia = args.importancia !== undefined ? Number(args.importancia) : meta?.importancia ?? 1
      if (!(prioridade >= 0) || !(importancia >= 0)) throw new Error('prioridade e importância precisam ser números maiores ou iguais a zero')
      await writeAtomic(file, writeMetaBlock(text, prioridade, importancia))
      return ok({ arquivo: rel, prioridade, importancia })
    }

    throw new Error(`ação inválida: ${args.acao}`)
  })

  tool('arch_todo', 'Lê e edita o TODO.md: lista, adiciona pendência de revisão ou resolve uma existente.', {
    acao: { type: 'string', description: 'listar (padrão), adicionar ou resolver.' },
    texto: { type: 'string', description: 'Texto da pendência ou trecho que identifica a pendência.' },
    impacto: { type: 'string', description: 'alto, médio ou baixo.' },
    raiz: { type: 'string', description: 'Raiz do projeto.' },
  }, async (args, exec) => {
    const data = await load(rootOf(args, exec))
    const action = accentless(args.acao || 'listar')
    if (action === 'listar') {
      const items = todoItems(data.todo)
      return ok({ revisar: items.filter((item) => !item.done && item.section === 'revisar').map((item) => item.text), feito: items.filter((item) => item.done).length })
    }
    const text = clean(args.texto)
    if (!text) throw new Error('informe texto')
    if (action === 'adicionar') {
      let todo = data.todo || '# TODO\n\n## revisar\n\n## feito\n'
      if (todoItems(todo).some((item) => !item.done && accentless(item.text) === accentless(text))) return ok({ jaExistia: true, texto: text })
      todo = appendToSection(todo, 'revisar', `- [ ] **${accentless(args.impacto || 'medio')}** — ${text}`)
      await writeAtomic(path.join(data.arch, 'TODO.md'), todo)
      return ok({ adicionado: text })
    }
    if (action === 'resolver') {
      const lines = linesOf(data.todo)
      const index = lines.findIndex((line) => {
        const item = /^\s*-\s*\[ \]\s*(.+)$/.exec(line)
        return item && accentless(item[1]).includes(accentless(text))
      })
      if (index === -1) throw new Error(`pendência não encontrada: ${text}`)
      const item = /^\s*-\s*\[ \]\s*(.+)$/.exec(lines[index])[1]
      lines.splice(index, 1)
      let todo = lines.join('\n')
      todo = appendToSection(todo, 'feito', `- [x] ${item}`)
      await writeAtomic(path.join(data.arch, 'TODO.md'), todo)
      return ok({ resolvido: item })
    }
    throw new Error(`ação inválida: ${args.acao}`)
  })

  try {
    const skillFile = new URL('./skills/02-architect/SKILL.md', import.meta.url)
    const body = readFileSync(skillFile, 'utf8').replace(/^---[\s\S]*?---\s*/, '')
    ctx.skills.register({
      name: '02-architect',
      description: 'Gramática da fase 02-architect: módulos, processos, statements, eventos, queries, entidades, papéis, ui, config e widgets em markdown.',
      content: body,
    })
  } catch (error) {
    ctx.logger?.warn?.(`dhp-02-architect: skill não registrado: ${error.message}`)
  }
}

function reviewUnits(data) {
  const units = []
  for (const art of data.artifacts) {
    const size = 60
    for (let i = 0; i < art.lines.length; i += size) {
      units.push({
        arquivo: relative(data.arch, art.file),
        linhas: [i + 1, Math.min(i + size, art.lines.length)],
        texto: art.lines.slice(i, i + size).join('\n'),
      })
    }
  }
  return units
}

/** Aplica conteúdo em memória para validar antes de gravar. */
async function withContent(data, file, content) {
  const existing = data.artifacts.find((art) => art.file === file)
  const pathParts = relative(data.arch, file).split(path.sep)
  const parsed = parseArtifact(file, content, existing?.modulo ?? pathParts[0], existing?.tipo ?? pathParts[1])
  const artifacts = existing
    ? data.artifacts.map((art) => (art.file === file ? parsed : art))
    : [...data.artifacts, parsed]
  const clone = { ...data, artifacts, byId: new Map(), idsByKind: new Map(), keys: new Map(), dupes: [] }
  rebuildIndex(clone)
  return clone
}


