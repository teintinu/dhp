/**
 * @teintinu/dhp-02-architect
 * Fase 02-architect: lê o levantamento em `01-gather/` e mantém os artefatos
 * conceituais da solução em `02-architect/`, um módulo por pasta.
 *
 * Tudo é markdown: não há build, dependência, schema externo nem código gerado.
 * O índice de módulos (`02-architect/README.md`) é o único derivado que fica
 * versionado, porque é a porta de entrada da fase.
 */
import { readFileSync, existsSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { readFile, writeFile, readdir, mkdir, rename, rm, unlink } from 'node:fs/promises'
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
const STATE_PARENT = 'tmp'
const STATE_NAME = ARCH_DIR
const STATE_REL = `${STATE_PARENT}/${STATE_NAME}`
const REVIEW_STATE_FILE = 'revisao.json'
const BASELINE_FILE = 'baseline.json'
const GENERATED_AGENTS_MARK = '<!-- gerado por arch_ajuda; não edite à mão -->'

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
    sections: ['opções', 'regras', 'formatação', 'parse'],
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

const KIND_ORDER = [
  'processes',
  'ui',
  'statements',
  'queries',
  'events',
  'entities',
  'types',
  'roles',
  'widgets',
  'config',
]
const KIND_PREFIX = new Map(KIND_ORDER.map((kind, idx) => [kind, String(idx + 1).padStart(2, '0')]))
const kindDirName = (kind) => (KIND_PREFIX.has(kind) ? `${KIND_PREFIX.get(kind)}-${kind}` : kind)
const KIND_NAMES = [...KIND_ORDER]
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
const stripOrdinal = (value) => String(value).replace(/^\d+[-_.]/, '')
const normGatherRel = (value) => String(value).split('/').map(stripOrdinal).join('/')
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

function repoRel(data, file) {
  return relative(data.main, file).split(path.sep).join('/')
}

function inputArchPath(data, value) {
  const raw = clean(value).replace(/^\.?\//, '')
  if (raw === ARCH_DIR || raw.startsWith(`${ARCH_DIR}/`)) return path.join(data.main, raw)
  return path.join(data.arch, raw)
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

/** Remove bloco manual Importância/Prioridade e campos legados de peso. */
function removeMetaBlocks(text) {
  let lines = linesOf(text)
  let removed = 0
  for (let i = 0; i < lines.length; i++) {
    if (/^##\s/.test(lines[i])) break
    if (!/^\s*```\s*$/.test(lines[i])) continue
    let end = i + 1
    while (end < lines.length && !/^\s*```\s*$/.test(lines[end])) end++
    if (end >= lines.length) break
    const block = lines.slice(i, end + 1).join('\n')
    if (/import[aâ]ncia\s*:/i.test(block) && /prioridade\s*:/i.test(block)) {
      lines.splice(i, end - i + 1)
      removed++
      while (i < lines.length && !lines[i].trim() && (i === 0 || !lines[i - 1]?.trim())) lines.splice(i, 1)
      i = Math.max(-1, i - 1)
      continue
    }
    i = end
  }
  const filtered = lines.filter((line) => {
    if (/^\*\*(prioridade|importância|importancia)\.\*\*/i.test(line.trim())) { removed++; return false }
    return true
  })
  return { text: filtered.join('\n').replace(/\n{3,}/g, '\n\n').replace(/\s+$/, '') + (filtered.length ? '\n' : ''), removed }
}

function applyMeta(text) {
  return text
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

/** Ordem/prioridade derivada das features citadas em **features.** (sempre do prefixo ordinal de 01-gather/); nunca escrita no artefato. */
function derivedMeta(data, art) {
  const ids = tokensOf(fieldOf(art, 'features'))
  const known = ids
    .map((id) => data.gather.features.find((feature) => feature.id === id))
    .filter(Boolean)
  known.sort((a, b) => (a.posicao ?? 999999) - (b.posicao ?? 999999))
  const top = known[0] || null
  const posicao = top ? top.posicao : null
  const ordem = top ? top.ordem : null
  const peso = top ? top.peso : 0
  return {
    ordem,
    posicao,
    prioridade: posicao,
    peso,
    derivado: true,
    editavel: false,
    origem: known.map((feature) => feature.id),
  }
}

const FILE_PREFIX_RE = /^(\d+)-(.+)$/

/** Separa `<PREFIXO_NUMERICO>-<IDENTIFICADOR>` de uma pasta (o prefixo numérico é só ordem de leitura e não faz parte do id). */
function splitNamePrefix(name) {
  const raw = path.basename(String(name ?? ''))
  const match = FILE_PREFIX_RE.exec(raw)
  return match ? { prefixo: match[1], numero: Number(match[1]), id: match[2], raw } : { prefixo: null, numero: null, id: raw, raw }
}

/** Separa `<PREFIXO_NUMERICO>-<IDENTIFICADOR>` do nome do arquivo (o prefixo numérico é ordem/prioridade e não faz parte do id). */
function splitFilePrefix(fileOrBase) {
  const base = path.basename(String(fileOrBase), '.md')
  const match = FILE_PREFIX_RE.exec(base)
  return match ? { prefixo: match[1], numero: Number(match[1]), id: match[2], base } : { prefixo: null, numero: null, id: base, base }
}

function moduleGatherRank(data, modId) {
  let best = Number.MAX_SAFE_INTEGER
  for (const art of data.artifacts) {
    if (art.modulo !== modId) continue
    const meta = derivedMeta(data, art)
    if (Number.isFinite(meta.posicao) && meta.posicao < best) best = meta.posicao
  }
  return best
}

/**
 * Ordem canônica dos módulos:
 * 1) preserva integralmente a ordem das linhas em `README.md`;
 * 2) módulos presentes em disco fora do `README.md` vêm depois, desempatando
 *    primeiro pela ordem numérica já existente em disco e depois pela prioridade herdada de `01-gather/`.
 */
function computeModuleOrder(data, modulesOverride = null) {
  const listed = (modulesOverride ?? data.modules ?? []).map((mod) => mod.id).filter(Boolean)
  const listedSet = new Set(listed)
  const extras = [...(data.moduleFolders ?? [])].filter((id) => !listedSet.has(id))
  extras.sort((a, b) => {
    const numA = splitNamePrefix(data.moduleFolderMap?.get(a) ?? a).numero
    const numB = splitNamePrefix(data.moduleFolderMap?.get(b) ?? b).numero
    if (numA !== null && numB !== null && numA !== numB) return numA - numB
    if (numA !== null && numB === null) return -1
    if (numA === null && numB !== null) return 1
    const rankA = moduleGatherRank(data, a)
    const rankB = moduleGatherRank(data, b)
    if (rankA !== rankB) return rankA - rankB
    return a.localeCompare(b)
  })
  const ordered = [...listed, ...extras]
  const width = Math.max(2, String(ordered.length || 1).length)
  return ordered.map((id, idx) => ({
    id,
    posicao: idx + 1,
    noReadme: listedSet.has(id),
    prefixoEsperado: String(idx + 1).padStart(width, '0'),
    pastaEsperada: `${String(idx + 1).padStart(width, '0')}-${id}`,
  }))
}

function resolveModuleFolderName(data, modId, modulesOverride = null) {
  if (!modulesOverride && data.moduleFolderMap?.has(modId)) return data.moduleFolderMap.get(modId)
  if (modulesOverride && data.moduleFolderMap?.has(modId)) return data.moduleFolderMap.get(modId)
  const entry = computeModuleOrder(data, modulesOverride).find((item) => item.id === modId)
  return entry ? entry.pastaEsperada : modId
}

function resolveKindFolderName(data, modId, kind) {
  const existing = data.kindFolderMap?.get(`${modId}/${kind}`)
  if (existing) return existing
  return kindDirName(kind)
}

/** Calcula o plano de prefixos numéricos sequenciais (`<NN>-<modulo>/`) para as pastas de módulos em disco. */
function computeModulePlan(data) {
  const order = computeModuleOrder(data)
  const plan = []
  for (const item of order) {
    const actualName = data.moduleFolderMap?.get(item.id)
    if (!actualName) continue
    const parsed = splitNamePrefix(actualName)
    plan.push({
      nivel: 'modulo',
      id: item.id,
      modulo: item.id,
      posicao: item.posicao,
      noReadme: item.noReadme,
      prefixoAtual: parsed.prefixo,
      prefixoEsperado: item.prefixoEsperado,
      de: `${ARCH_DIR}/${actualName}`,
      para: `${ARCH_DIR}/${item.pastaEsperada}`,
      fromFull: path.join(data.arch, actualName),
      toFull: path.join(data.arch, item.pastaEsperada),
      mudou: actualName !== item.pastaEsperada,
    })
  }
  return plan
}

/** Calcula o plano de prefixos numéricos fixos (`01-processes/` .. `10-config/`) para subpastas de tipo em disco. */
function computeKindPlan(data) {
  const moduleOrder = new Map(computeModuleOrder(data).map((item) => [item.id, item]))
  const plan = []
  const entries = [...(data.kindFolderMap?.entries() ?? [])].sort(([keyA], [keyB]) => {
    const [modA, kindA] = keyA.split('/')
    const [modB, kindB] = keyB.split('/')
    const posA = moduleOrder.get(modA)?.posicao ?? Number.MAX_SAFE_INTEGER
    const posB = moduleOrder.get(modB)?.posicao ?? Number.MAX_SAFE_INTEGER
    if (posA !== posB) return posA - posB
    return KIND_ORDER.indexOf(kindA) - KIND_ORDER.indexOf(kindB)
  })
  for (const [key, actualKindName] of entries) {
    const [modId, kindId] = key.split('/')
    const actualModName = data.moduleFolderMap?.get(modId) ?? modId
    const expectedModName = moduleOrder.get(modId)?.pastaEsperada ?? actualModName
    const expectedKindName = kindDirName(kindId)
    const parsed = splitNamePrefix(actualKindName)
    plan.push({
      nivel: 'tipo',
      id: kindId,
      modulo: modId,
      tipo: kindId,
      prefixoAtual: parsed.prefixo,
      prefixoEsperado: KIND_PREFIX.get(kindId) ?? null,
      de: `${ARCH_DIR}/${actualModName}/${actualKindName}`,
      para: `${ARCH_DIR}/${actualModName}/${expectedKindName}`,
      paraFinal: `${ARCH_DIR}/${expectedModName}/${expectedKindName}`,
      fromFull: path.join(data.arch, actualModName, actualKindName),
      toFull: path.join(data.arch, actualModName, expectedKindName),
      mudou: actualKindName !== expectedKindName,
    })
  }
  return plan
}

/** Calcula o plano sequencial de prefixos numéricos (`<NN>-<id>.md`) por pasta `<modulo>/<tipo>/`, herdando prioridade de `01-gather/` e preservando ordem existente em empates. */
function computePrefixPlan(data) {
  const moduleOrder = new Map(computeModuleOrder(data).map((item) => [item.id, item]))
  const byDir = new Map()
  for (const art of data.artifacts) {
    const dir = path.dirname(art.file)
    if (!byDir.has(dir)) byDir.set(dir, [])
    byDir.get(dir).push(art)
  }
  const plan = []
  for (const [dir, arts] of [...byDir.entries()].sort(([a], [b]) => a.localeCompare(b))) {
    const decorated = arts.map((art) => {
      const meta = derivedMeta(data, art)
      const hasFeature = Number.isFinite(meta.posicao)
      const currentParsed = splitFilePrefix(art.file)
      return {
        art,
        meta,
        hasFeature,
        rank: hasFeature ? meta.posicao : Number.MAX_SAFE_INTEGER,
        existingNum: currentParsed.numero,
      }
    })
    decorated.sort((a, b) => {
      if (a.rank !== b.rank) return a.rank - b.rank
      if (a.existingNum !== null && b.existingNum !== null && a.existingNum !== b.existingNum) return a.existingNum - b.existingNum
      if (a.existingNum !== null && b.existingNum === null) return -1
      if (a.existingNum === null && b.existingNum !== null) return 1
      return a.art.id.localeCompare(b.art.id)
    })
    const width = Math.max(2, String(decorated.length || 1).length)
    let seq = 0
    for (const item of decorated) {
      const expectedPrefix = String(++seq).padStart(width, '0')
      const expectedName = `${expectedPrefix}-${item.art.id}.md`
      const currentName = path.basename(item.art.file)
      const expectedFile = path.join(dir, expectedName)
      const expectedModName = moduleOrder.get(item.art.modulo)?.pastaEsperada ?? item.art.modulo
      const expectedKindName = kindDirName(item.art.tipo)
      plan.push({
        nivel: 'arquivo',
        id: item.art.id,
        tipo: item.art.tipo,
        modulo: item.art.modulo,
        origem: item.meta.origem,
        ordemGather: item.meta.ordem,
        prefixoAtual: splitFilePrefix(currentName).prefixo,
        prefixoEsperado: expectedPrefix,
        de: repoRel(data, item.art.file),
        para: repoRel(data, expectedFile),
        paraFinal: `${ARCH_DIR}/${expectedModName}/${expectedKindName}/${expectedName}`,
        fromFull: item.art.file,
        toFull: expectedFile,
        mudou: currentName !== expectedName,
      })
    }
  }
  return plan
}

function parseArtifact(file, text, modulo, tipo) {
  const lines = linesOf(text)
  let index = 0
  while (index < lines.length && !lines[index].trim()) index++
  const head = index < lines.length ? /^#\s+`([^`]+)`\s*$/.exec(lines[index]) : null
  const parsedFile = splitFilePrefix(file)
  const art = {
    file,
    modulo,
    tipo,
    prefixo: parsedFile.prefixo,
    id: head ? head[1] : parsedFile.id,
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
  let fence = false
  for (; cursor < lines.length; cursor++) {
    const line = lines[cursor]
    if (/^\s*```/.test(line)) {
      fence = !fence
      if (section) section.body.push(line)
      continue
    }
    if (fence) {
      if (section) section.body.push(line)
      continue
    }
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
  let fence = false
  for (const raw of linesOf(text)) {
    if (/^\s*```/.test(raw)) { fence = !fence; continue }
    if (fence) continue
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
  const out = []
  let fence = false
  for (const line of linesOf(text)) {
    if (/^\s*```/.test(line)) { fence = !fence; continue }
    if (fence) continue
    const match = /^\s*[-*]\s+(.+)$/.exec(line)
    if (match) out.push(match[1].trim())
  }
  return out
}

// ---------------------------------------------------------------------------
// Índice de módulos (README.md)
// ---------------------------------------------------------------------------

function parseModules(text) {
  const modules = []
  const externos = []
  const lines = linesOf(text)
  let section = ''
  let fence = false
  for (const raw of lines) {
    if (/^\s*```/.test(raw)) { fence = !fence; continue }
    if (fence) continue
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

/** `item-de-pedido` → `ItemDePedido`. */
function pascal(id) {
  return String(id).split('-').filter(Boolean).map((word) => word[0].toUpperCase() + word.slice(1)).join('')
}

/** Tipo implícito de identificador de uma entidade: `pedido` → `PedidoId`. */
function entityType(id) {
  return `${pascal(id)}Id`
}

/**
 * Marca de revisão inline: `!!`, `@@` ou `##` depois de texto na mesma linha.
 * O texto antes é conteúdo; o texto depois é o comentário. Nunca reconhece no início.
 */
function marcaMarker(line) {
  const raw = String(line)
  const trimmedStart = raw.length - raw.trimStart().length
  let best = null
  for (const marker of PROMPT_MARKERS) {
    let from = 0
    while (true) {
      const at = raw.indexOf(marker, from)
      if (at < 0) break
      from = at + marker.length
      if (at <= trimmedStart) continue
      if (!raw.slice(0, at).trim()) continue
      if (marker === '##') {
        const rest = raw.slice(at + 2)
        if (!rest || rest.startsWith('#')) continue
      }
      const text = raw.slice(at + marker.length).trim()
      if (!text) continue
      if (!best || at < best.index) best = { marker, text, index: at, prefix: raw.slice(0, at) }
    }
  }
  return best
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
  try {
    const entries = readdirSync(main, { withFileTypes: true })
    if (entries.some((entry) => entry.isDirectory() && ['product', 'features', 'domain'].includes(stripOrdinal(entry.name)))) return main
  } catch {}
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
  const heads = []
  let fenced = false
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    if (/^\s*```/.test(line)) { fenced = !fenced; continue }
    if (fenced) continue
    const match = /^(#{1,2})\s+`([^`]+)`/.exec(line)
    if (match) heads.push({ line: i, level: match[1].length, id: match[2] })
  }
  const blocks = []
  for (let h = 0; h < heads.length; h++) {
    const head = heads[h]
    let end = lines.length
    for (let j = h + 1; j < heads.length; j++) {
      if (heads[j].level <= head.level) { end = heads[j].line; break }
    }
    blocks.push({ id: head.id, file, line: head.line + 1, body: lines.slice(head.line, end).join('\n') })
  }
  return blocks
}

/** Extrai chave ordinal numérica dos prefixos do caminho relativo em 01-gather/ (ex.: 02-features/01-core/03-x.md -> [2, 1, 3]). */
function ordinalParts(rel) {
  return String(rel || '').split('/').map((seg) => {
    const m = /^(\d+)-/.exec(seg)
    return m ? Number(m[1]) : Number.MAX_SAFE_INTEGER
  })
}

function compareOrdinalPath(a, b) {
  const pa = ordinalParts(a)
  const pb = ordinalParts(b)
  const len = Math.max(pa.length, pb.length)
  for (let i = 0; i < len; i++) {
    const va = pa[i] ?? Number.MAX_SAFE_INTEGER
    const vb = pb[i] ?? Number.MAX_SAFE_INTEGER
    if (va !== vb) return va - vb
  }
  return String(a).localeCompare(String(b))
}

function ordinalLabel(rel) {
  const nums = String(rel || '').split('/').map((seg) => /^(\d+)-/.exec(seg)?.[1]).filter(Boolean)
  return nums.length ? nums.join('.') : null
}

async function scanGather(gather) {
  const ids = new Set()
  const features = []
  const criteria = []
  const rules = []
  const scenarios = []
  const files = []
  await walk(gather, files)
  files.sort((a, b) => compareOrdinalPath(relative(gather, a), relative(gather, b)))
  for (const file of files) {
    const rel = relative(gather, file).split(path.sep).join('/')
    if (path.basename(file) === 'AGENTS.md' || path.basename(file) === 'TODO.md') continue
    const norm = normGatherRel(rel)
    if (!/^(product|features|domain|criteria|rules)\//.test(norm)) continue
    const text = await readFile(file, 'utf8')
    for (const block of gatherBlocks(file, text)) {
      if (ids.has(block.id)) continue
      ids.add(block.id)
      const entry = { id: block.id, arquivo: rel, linha: block.line, ordem: ordinalLabel(rel) }
      if (norm.startsWith('features/') && !norm.startsWith('features/integrations/') && !norm.startsWith('features/integracoes/')) {
        features.push(entry)
      } else if (norm.startsWith('criteria/')) {
        criteria.push(entry)
      } else if (norm.startsWith('rules/')) {
        rules.push(entry)
      } else if (norm.startsWith('domain/scenarios/') || norm.startsWith('domain/cenarios/')) {
        scenarios.push(entry)
      }
    }
  }
  const total = features.length
  features.forEach((f, idx) => {
    f.posicao = idx + 1
    f.prioridade = idx + 1
    f.peso = Math.max(1, total - idx)
  })
  criteria.forEach((c, idx) => { c.posicao = idx + 1 })
  rules.forEach((r, idx) => { r.posicao = idx + 1 })
  scenarios.forEach((s, idx) => { s.posicao = idx + 1 })
  return { ids, features, criteria, rules, scenarios }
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
    moduleFolderMap: new Map(),
    kindFolderMap: new Map(),
    duplicateModuleFolders: [],
    duplicateKindFolders: [],
    unknownDirs: [],
    todo: '',
    baseTexts: new Map(),
    strayReadmes: [],
    marcas: [],
    escopo: null,
    gather: { dir: gatherBase(main), ids: new Set(), features: [], criteria: [], rules: [], scenarios: [] },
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
    const modEntries = (await readdir(arch, { withFileTypes: true })).sort((a, b) => a.name.localeCompare(b.name))
    for (const entry of modEntries) {
      if (!entry.isDirectory() || entry.name.startsWith('.') || entry.name.startsWith('_')) continue
      const parsedMod = splitNamePrefix(entry.name)
      const modId = parsedMod.id
      if (data.moduleFolderMap.has(modId)) {
        data.duplicateModuleFolders.push({ id: modId, primeiro: data.moduleFolderMap.get(modId), segundo: entry.name })
        continue
      }
      data.moduleFolders.add(modId)
      data.moduleFolderMap.set(modId, entry.name)
      const moduleDir = path.join(arch, entry.name)
      const kindEntries = (await readdir(moduleDir, { withFileTypes: true })).sort((a, b) => a.name.localeCompare(b.name))
      for (const kindEntry of kindEntries) {
        if (!kindEntry.isDirectory()) continue
        const parsedKind = splitNamePrefix(kindEntry.name)
        const kindId = parsedKind.id
        if (!KINDS[kindId]) { data.unknownDirs.push(`${entry.name}/${kindEntry.name}`); continue }
        const kindKey = `${modId}/${kindId}`
        if (data.kindFolderMap.has(kindKey)) {
          data.duplicateKindFolders.push({ modulo: modId, tipo: kindId, primeiro: data.kindFolderMap.get(kindKey), segundo: kindEntry.name })
          continue
        }
        data.kindFolderMap.set(kindKey, kindEntry.name)
        const dir = path.join(moduleDir, kindEntry.name)
        for (const file of (await readdir(dir)).filter((f) => f.endsWith('.md') && f !== 'README.md').sort()) {
          const full = path.join(dir, file)
          const art = parseArtifact(full, await readFile(full, 'utf8'), modId, kindId)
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
  if (existsSync(arch)) {
    const all = []
    await walk(arch, all)
    for (const file of all) {
      if (path.basename(file) === INDEX_FILE && path.resolve(file) !== path.resolve(indexFile)) data.strayReadmes.push(file)
    }
  }
  for (const art of data.artifacts) collectMarcas(data.marcas, art.file, art.text)
  for (const [file, text] of data.baseTexts) {
    if (path.basename(file) === 'AGENTS.md') continue
    collectMarcas(data.marcas, file, text)
  }
  if (existsSync(data.gather.dir)) Object.assign(data.gather, await scanGather(data.gather.dir))
  const scopeFile = path.join(main, STATE_REL, 'escopo.json')
  if (existsSync(scopeFile)) {
    try { data.escopo = JSON.parse(await readFile(scopeFile, 'utf8')) } catch { data.escopo = null }
  }
  return data
}

function collectMarcas(out, file, text) {
  let fence = false
  linesOf(text).forEach((line, index) => {
    if (/^\s*```/.test(line)) { fence = !fence; return }
    if (fence) return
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
  const missing = new Map()

  const has = (kind, id) => data.idsByKind.get(kind)?.has(id) ?? false
  const kindList = (kinds) => (typeof kinds === 'string' ? [kinds] : kinds)
  const labelOf = (kinds) => kinds === 'any' ? 'nenhum artefato' : kinds === 'features' ? '01-gather' : kindList(kinds).join('/')
  const check = (text, kinds, where, level = 'error') => {
    for (const token of tokensOf(text)) {
      if (!ID_RE.test(token)) continue
      let found
      if (kinds === 'any') found = data.byId.has(token)
      else if (kinds === 'features') found = data.gather.ids.has(token)
      else found = kindList(kinds).some((kind) => has(kind, token))
      if (found) continue
      const key = `${level}\u0000${token}`
      if (!missing.has(key)) missing.set(key, { token, labels: new Set(), level, where: [] })
      missing.get(key).labels.add(labelOf(kinds))
      missing.get(key).where.push(where)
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
    if (name !== 'AGENTS.md' && name !== 'TODO.md' && !/^>\s?/.test(String(next ?? '').trim())) {
      warn(`${repoRel(data, file)}: o resumo "> ..." precisa ser a segunda linha não vazia do arquivo`)
    }
    if (name !== INDEX_FILE && name !== 'AGENTS.md') {
      if (findMetaBlock(lines) || lines.some((line) => /^\s*\*\*(import[aâ]ncia|prioridade)\.\*\*/i.test(line))) {
        warn(`${repoRel(data, file)}: prioridade escrita no markdown; ela pertence à fase 01 e em 02 só pode aparecer em nomes de arquivos/pastas; use arch_meta normalizar`)
      }
    }
  }
  for (const file of data.strayReadmes ?? []) {
    warn(`${repoRel(data, file)}: README.md de pasta não é permitido; o único índice é ${ARCH_DIR}/README.md`)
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
  for (const dupe of data.duplicateModuleFolders ?? []) {
    error(`${INDEX_FILE}: módulo \`${dupe.id}\` tem pastas duplicadas (${dupe.primeiro}/ e ${dupe.segundo}/); mantenha só uma`)
  }
  for (const dupe of data.duplicateKindFolders ?? []) {
    error(`${ARCH_DIR}/${dupe.modulo}: tipo \`${dupe.tipo}\` tem pastas duplicadas (${dupe.primeiro}/ e ${dupe.segundo}/); mantenha só uma`)
  }
  for (const folder of data.moduleFolders) {
    if (!moduleIds.has(folder)) error(`${INDEX_FILE}: a pasta ${folder}/ não tem linha no índice`)
  }
  for (const id of moduleIds) {
    if (!data.moduleFolders.has(id)) warn(`${INDEX_FILE}: módulo \`${id}\` ainda sem pasta; ela nasce no primeiro artefato`)
  }
  for (const dir of data.unknownDirs) warn(`${ARCH_DIR}/${dir}/ não é uma pasta de tipo conhecida`)
  for (const item of computeModulePlan(data)) {
    if (item.prefixoAtual !== null && item.mudou) {
      warn(`${item.de}/: prefixo numérico \`${item.prefixoAtual}-\` difere da ordem em ${INDEX_FILE} (${item.prefixoEsperado}-); use arch_ordenar {acao:"aplicar"}`)
    }
  }
  for (const item of computeKindPlan(data)) {
    if (item.prefixoAtual !== null && item.mudou) {
      warn(`${item.de}/: prefixo numérico \`${item.prefixoAtual}-\` difere da ordem canônica de tipos (${item.prefixoEsperado}-${item.tipo}); use arch_ordenar {acao:"aplicar"}`)
    }
  }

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

  const locOf = (art) => `${repoRel(data, art.file)}:${art.titleLine + 1}`
  for (const dupe of data.dupes) {
    error(`identificador \`${dupe.second.id}\` duplicado em ${dupe.second.tipo}: ${locOf(dupe.first)} e ${locOf(dupe.second)}`)
  }

  const prefixPlanByFile = new Map(computePrefixPlan(data).map((item) => [item.fromFull, item]))

  for (const art of data.artifacts) {
    const spec = KINDS[art.tipo]
    const where = `${art.tipo}/${art.modulo}/${art.id}`
    if (!art.titleOk) error(`${where}: a primeira linha precisa ser "# \`${art.id}\`"`)
    if (!ID_RE.test(art.id)) error(`${where}: identificador inválido (minúsculas, números e hífen)`)
    const parsedName = splitFilePrefix(art.file)
    if (parsedName.id !== art.id) {
      error(`${where}: identificador do arquivo (\`${parsedName.id}\`) difere do título (\`${art.id}\`); o prefixo numérico opcional não faz parte do identificador`)
    }
    const planItem = prefixPlanByFile.get(art.file)
    if (parsedName.prefixo !== null && planItem && planItem.mudou) {
      const esperado = planItem.prefixoEsperado ? `${planItem.prefixoEsperado}-` : 'sem prefixo'
      warn(`${where}: prefixo numérico \`${parsedName.prefixo}-\` difere da ordem/prioridade esperada (${esperado}); use arch_ordenar {acao:"aplicar"}`)
    }
    if (!art.summaryOk) error(`${where}: falta o resumo "> ..." depois do título`)
    if (findMetaBlock(art.lines) || art.lines.some((line) => /^\s*\*\*(import[aâ]ncia|prioridade)\.\*\*/i.test(line))) {
      warn(`${where}: prioridade escrita no markdown; ela pertence à fase 01 e em 02 só pode aparecer em nomes de arquivos/pastas; use arch_meta normalizar`)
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

  // Clones: mesmo tipo, mesmo resumo e mesma ordem/prioridade derivada, com identificadores diferentes.
  const cloneGroups = new Map()
  for (const art of data.artifacts) {
    if (!art.summaryOk) continue
    const meta = derivedMeta(data, art)
    const key = `${art.tipo}\u0000${accentless(art.summary)}\u0000${meta.prioridade ?? 0}`
    if (!cloneGroups.has(key)) cloneGroups.set(key, [])
    cloneGroups.get(key).push(art)
  }
  for (const group of cloneGroups.values()) {
    for (let i = 0; i < group.length; i++) {
      for (let j = i + 1; j < group.length; j++) {
        const a = group[i]
        const b = group[j]
        if (a.id === b.id) continue
        error(`${locOf(a)}: possível clone de \`${b.id}\` (${a.tipo}) em ${locOf(b)}; mesmo resumo e mesma prioridade derivada — confirme se é duplicata ou artefato distinto`)
      }
    }
  }

  // Linguagem de solução, com filtros para regra, NFR negativa, pergunta aberta e allowlist @@.
  const SOLUTION_RE = /\b(react|vue|angular|svelte|next\.js|node\.js|typescript|javascript|python|java|golang|rust|postgres(?:ql)?|mysql|mongodb|redis|sqlite|sql|ddl|dml|arktype|migrations?|docker|kubernetes|kafka|rabbitmq|graphql|rest|http|endpoint|framework|biblioteca|banco de dados|microservi[cç]o|deploy|ci\/cd)\b/i
  const scanSolution = (file, text) => {
    let fence = false
    const lines = linesOf(text)
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i]
      if (/^\s*```/.test(line)) { fence = !fence; continue }
      if (fence) continue
      if (!SOLUTION_RE.test(line)) continue
      if (HEAD_RE.test(line)) continue
      if (/(^|\s)(não|nunca|nada|sem|proibido|jamais|evite|evitar)\b/i.test(line)) continue
      if (/pergunta aberta/i.test(line) || /\?\s*$/.test(line)) continue
      const marker = marcaMarker(line)
      if (marker?.marker === '@@' || /(^|\s)@@/.test(line)) continue
      warn(`${repoRel(data, file)}:${i + 1}: possível linguagem de solução "${clean(line).slice(0, 100)}"; descreva o conceito ou use @@ para allowlist`)
    }
  }
  for (const art of data.artifacts) scanSolution(art.file, art.text)
  if (data.todo) scanSolution(path.join(data.arch, 'TODO.md'), data.todo)

  // Cobertura agrupada por família/módulo, em porcentagem (respeitando escopo seletivo quando ativo).
  const cov = coverage(data)
  const byFamily = coverageByFamily(data)
  for (const [family, entry] of Object.entries(byFamily)) {
    if (entry.descobertas === 0) continue
    const percentual = entry.total ? Math.round((entry.cobertas / entry.total) * 100) : 100
    const missingIds = entry.faltam.slice(0, 12).map((id) => `\`${id}\``).join(', ')
    const rest = entry.faltam.length > 12 ? ` e mais ${entry.faltam.length - 12}` : ''
    warn(`cobertura: família \`${family}\` ${entry.cobertas}/${entry.total} features cobertas (${percentual}%); faltam: ${missingIds}${rest}`)
  }
  if (cov.criterios.descobertas.length) {
    const ids = cov.criterios.descobertas.slice(0, 12).map((item) => `\`${item.id}\``).join(', ')
    const rest = cov.criterios.descobertas.length > 12 ? ` e mais ${cov.criterios.descobertas.length - 12}` : ''
    warn(`cobertura: critérios ${cov.criterios.cobertas}/${cov.criterios.total} cobertos (${cov.criterios.percentual}%); faltam: ${ids}${rest}`)
  }
  if (cov.regras.descobertas.length) {
    const ids = cov.regras.descobertas.slice(0, 12).map((item) => `\`${item.id}\``).join(', ')
    const rest = cov.regras.descobertas.length > 12 ? ` e mais ${cov.regras.descobertas.length - 12}` : ''
    warn(`cobertura: regras ${cov.regras.cobertas}/${cov.regras.total} cobertas (${cov.regras.percentual}%); faltam: ${ids}${rest}`)
  }

  for (const item of missing.values()) {
    const where = [...new Set(item.where)]
    const shown = where.slice(0, 8).join('; ')
    const suffix = where.length > 8 ? `; e mais ${where.length - 8} ponto(s)` : ''
    const message = `\`${item.token}\` não existe (${[...item.labels].join(' / ')}); citado em: ${shown}${suffix}`
    if (item.level === 'warn') warn(message)
    else error(message)
  }

  return { errors, warnings, coverage: { ...cov, ...covSummary(byFamily) } }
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
    check(fieldOf(art, 'inicia com'), 'any', `${where} **inicia com.**`)
    for (const row of variables) {
      const name = nameOfCell(row['variavel'])
      checkType(row['tipo'], `${where} ## variáveis \`${name}\``)
      if (!ruleOf(row)) error(`${where} ## variáveis: \`${name}\` sem validação`)
      check(row['evento ao mudar'], ['events'], `${where} ## variáveis`)
      if (!clean(row['o que guarda'])) warn(`${where} ## variáveis: \`${name}\` sem o que guarda`)
    }
    for (const row of rowsOf(art, 'passos')) {
      check(row['usa'], ['statements', 'queries', 'events'], `${where} ## passos`)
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
    check(fieldOf(art, 'quem reage'), ['processes', 'ui', 'statements'], `${where} **quem reage.**`)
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
    const whereKinds = { processo: ['processes'], statement: ['statements'], query: ['queries'], ui: ['ui'], config: ['config'], widget: ['widgets'], entidade: ['entities'] }
    for (const row of rows) {
      const action = accentless(row['acao'])
      if (!ROLE_ACTIONS.has(action)) warn(`${where} ## pode: ação "${action}" fora do vocabulário`)
      const on = accentless(row['onde'])
      if (on && !UI_WHERE.has(on)) warn(`${where} ## pode: onde "${on}" fora do vocabulário`)
      const kinds = whereKinds[on] ?? 'any'
      check(row['alvo'], kinds, `${where} ## pode`)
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
    for (const row of rowsOf(art, 'mostra')) check(row['de onde vem'], ['queries', 'entities', 'processes', 'events', 'widgets', 'statements'], `${where} ## mostra`)
    for (const row of rowsOf(art, 'edita')) check(row['widget'], ['widgets'], `${where} ## edita`)
  },

  config({ art, error, check, checkType, where }) {
    checkType(fieldOf(art, 'tipo'), `${where} **tipo.**`)
    if (isDash(fieldOf(art, 'padrão'))) error(`${where}: **padrão.** precisa de um valor`)
    check(fieldOf(art, 'efeito'), ['processes', 'statements', 'queries', 'ui'], `${where} **efeito.**`)
  },

  widgets({ art, error, check, checkType, ruleOf, where }) {
    if (!clean(sectionOf(art, 'por que existe')?.text)) error(`${where}: ## por que existe precisa justificar o widget`)
    for (const row of rowsOf(art, 'dados')) {
      const name = clean(row['dado']) || '—'
      checkType(row['tipo'], `${where} ## dados \`${name}\``)
      if (!ruleOf(row)) error(`${where} ## dados: \`${name}\` sem validação`)
      check(row['de onde vem'], ['queries', 'entities', 'processes', 'events', 'statements', 'widgets'], `${where} ## dados`)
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

function scopeActive(escopo) {
  if (!escopo) return false
  return Boolean((escopo.features && escopo.features.length) || (escopo.familias && escopo.familias.length) || (escopo.cenarios && escopo.cenarios.length))
}

function inScopeFeature(feature, escopo) {
  if (!scopeActive(escopo)) return true
  const featSet = new Set(escopo.features ?? [])
  const famSet = new Set(escopo.familias ?? [])
  if (featSet.has(feature.id)) return true
  if (famSet.has(featureFamily(feature))) return true
  return false
}

function citedSet(data, list) {
  const used = new Set()
  for (const art of data.artifacts) {
    for (const item of list) {
      if (art.text.includes(`\`${item.id}\``)) used.add(item.id)
    }
  }
  return used
}

function coverageForList(data, list) {
  const used = citedSet(data, list)
  const total = list.length
  return {
    total,
    cobertas: used.size,
    percentual: total ? Math.round((used.size / total) * 100) : 100,
    descobertas: list.filter((item) => !used.has(item.id)),
  }
}

function coverage(data) {
  const active = scopeActive(data.escopo)
  const scopedFeatures = active ? data.gather.features.filter((f) => inScopeFeature(f, data.escopo)) : data.gather.features
  const backlogFeatures = active ? data.gather.features.filter((f) => !inScopeFeature(f, data.escopo)) : []
  const featCov = coverageForList(data, scopedFeatures)
  const critCov = coverageForList(data, data.gather.criteria ?? [])
  const ruleCov = coverageForList(data, data.gather.rules ?? [])
  const scenCov = coverageForList(data, data.gather.scenarios ?? [])
  return {
    ...featCov,
    escopoAtivo: active,
    backlogGather: backlogFeatures,
    criterios: critCov,
    regras: ruleCov,
    cenarios: scenCov,
  }
}

function featureFamily(feature) {
  const norm = normGatherRel(String(feature.arquivo ?? ''))
  const dir = path.posix.dirname(norm)
  if (dir === '.' || dir === '' || dir === 'features') return 'raiz'
  if (dir.startsWith('features/')) return dir.slice('features/'.length) || 'raiz'
  return dir
}

function coverageByFamily(data) {
  const active = scopeActive(data.escopo)
  const list = active ? data.gather.features.filter((f) => inScopeFeature(f, data.escopo)) : data.gather.features
  const used = citedSet(data, list)
  const by = {}
  for (const feature of list) {
    const family = featureFamily(feature)
    if (!by[family]) by[family] = { total: 0, cobertas: 0, percentual: 100, faltam: [] }
    by[family].total++
    if (used.has(feature.id)) by[family].cobertas++
    else by[family].faltam.push(feature.id)
  }
  for (const entry of Object.values(by)) {
    entry.descobertas = entry.faltam.length
    entry.percentual = entry.total ? Math.round((entry.cobertas / entry.total) * 100) : 100
  }
  return by
}

function covSummary(byFamily) {
  return { porFamilia: Object.fromEntries(Object.entries(byFamily).map(([name, entry]) => [name, { total: entry.total, cobertas: entry.cobertas, percentual: entry.percentual, descobertas: entry.descobertas }])) }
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
// Estado operacional em tmp/02-architect/ e revisão incremental por hash.
// Nenhum documento é alterado pela revisão: o journal guarda hashes.
// ---------------------------------------------------------------------------

function hashOf(text) {
  return createHash('sha256').update(text).digest('hex')
}

function commitOf(root) {
  try { return execFileSync('git', ['-C', root, 'rev-parse', '--short', 'HEAD'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim() } catch { return null }
}

function corpusStamp(root, data) {
  const digest = createHash('sha256')
  const texts = [...data.baseTexts.entries(), ...data.artifacts.map((art) => [art.file, art.text])]
  for (const [file, text] of texts.sort(([a], [b]) => a.localeCompare(b))) {
    digest.update(relative(root, file).split(path.sep).join('/'))
    digest.update('\0')
    digest.update(text ?? '')
    digest.update('\0')
  }
  return { commit: commitOf(root), corpusHash: digest.digest('hex').slice(0, 16) }
}

async function ensureTmpIgnore(root) {
  const tmp = path.join(root, STATE_PARENT)
  await mkdir(tmp, { recursive: true })
  const ignore = path.join(tmp, '.gitignore')
  const current = existsSync(ignore) ? await readFile(ignore, 'utf8') : ''
  const wanted = ['01-gather/', '02-architect/', '.req-backup/'].filter((line) => !current.split('\n').includes(line))
  if (wanted.length) await writeFile(ignore, `${current.replace(/\s*$/, '')}${current ? '\n' : ''}${wanted.join('\n')}\n`, 'utf8')
}

async function statePath(root, name) {
  const dir = path.join(root, STATE_PARENT, STATE_NAME)
  await mkdir(dir, { recursive: true })
  await ensureTmpIgnore(root)
  return path.join(dir, name)
}

async function loadJsonState(root, name) {
  try { return JSON.parse(await readFile(path.join(root, STATE_PARENT, STATE_NAME, name), 'utf8')) } catch { return null }
}

async function saveJsonState(root, name, state) {
  await writeAtomic(await statePath(root, name), JSON.stringify(state, null, 2) + '\n')
}

async function corpusSnapshot(root) {
  const files = []
  await walk(path.join(root, ARCH_DIR), files)
  const arquivos = {}
  for (const file of files.sort()) {
    const rel = relative(root, file).split(path.sep).join('/')
    if (rel === `${ARCH_DIR}/AGENTS.md` || rel === `${ARCH_DIR}/TODO.md`) continue
    arquivos[rel] = hashOf(await readFile(file, 'utf8'))
  }
  return arquivos
}

async function loadReview(root) { return loadJsonState(root, REVIEW_STATE_FILE) }
async function saveReview(root, state) { return saveJsonState(root, REVIEW_STATE_FILE, state) }

async function reviewDiff(root, state) {
  const current = await corpusSnapshot(root)
  const before = state?.arquivos ?? {}
  const alterados = []
  for (const [rel, hash] of Object.entries(current)) {
    if (!before[rel]) alterados.push({ arquivo: rel, status: 'novo' })
    else if (before[rel] !== hash) alterados.push({ arquivo: rel, status: 'alterado' })
  }
  for (const rel of Object.keys(before)) if (!current[rel]) alterados.push({ arquivo: rel, status: 'removido' })
  alterados.sort((a, b) => a.arquivo.localeCompare(b.arquivo))
  const semAlteracao = Object.keys(current).filter((rel) => before[rel] === current[rel]).sort()
  const ausentes = Object.keys(before).filter((rel) => !current[rel]).sort()
  return { alterados, semAlteracao, ausentes, atual: current }
}

function cursorIndex(units, cursor) {
  if (cursor === undefined || cursor === null || cursor === '') return 0
  if (typeof cursor === 'number') return Math.max(0, Math.min(units.length, Math.floor(cursor)))
  const match = /^(.+):(\d+)$/.exec(String(cursor).trim())
  if (!match) return 0
  const file = match[1].replace(/^\.?\//, '')
  const line = Number(match[2])
  let index = units.findIndex((unit) => unit.arquivo === file && unit.inicio >= line)
  if (index >= 0) return index
  const files = [...new Set(units.map((unit) => unit.arquivo))].sort()
  const next = files.find((name) => name > file)
  if (next) return units.findIndex((unit) => unit.arquivo === next)
  return units.length
}

function unitCursor(unit) {
  return `${unit.arquivo}:${unit.inicio}`
}

function pagedList(items, limit, label) {
  const shown = items.slice(0, limit)
  const result = {
    total: items.length,
    exibidos: shown.length,
    itens: shown,
    omitidos: Math.max(0, items.length - limit),
  }
  if (items.length > limit) {
    result.cursor = limit
    result.aviso = `mostrando ${limit} de ${items.length} em ${label}; use o cursor ${limit} ou refine a consulta`
  } else {
    result.cursor = null
    result.aviso = null
  }
  return result
}

// ---------------------------------------------------------------------------
// Ferramentas
// ---------------------------------------------------------------------------


// Catálogo explícito de comandos `/` cobrindo todas as ferramentas arch_*.
const COMMANDS = [
  { comando: '/status', ferramenta: 'arch_status', quando: 'resumo, contagens, cobertura e peso derivado' },
  { comando: '/buscar', ferramenta: 'arch_find', quando: 'procura identificador ou texto' },
  { comando: '/abrir', ferramenta: 'arch_get', quando: 'lê um artefato pelo identificador' },
  { comando: '/listar', ferramenta: 'arch_list', quando: 'lista artefatos por módulo ou tipo' },
  { comando: '/validar', ferramenta: 'arch_validate', quando: 'erros de vínculo, avisos de cobertura e portão' },
  { comando: '/portao', ferramenta: 'arch_validate {portao:true}', quando: 'falha só se a cobertura piorar' },
  { comando: '/grafo', ferramenta: 'arch_graph', quando: 'dependências entre módulos' },
  { comando: '/referencias', ferramenta: 'arch_references', quando: 'lista quem cita um identificador' },
  { comando: '/requisitos', ferramenta: 'arch_requirements', quando: 'lê 01-gather/ e a cobertura' },
  { comando: '/pendentes', ferramenta: 'arch_pendentes', quando: 'mostra o que já está e o que ainda não está feito em 02, e gerencia escopo seletivo' },
  { comando: '/marcas', ferramenta: 'arch_marca', quando: 'lista marcas inline !! @@ ##' },
  { comando: '/concluir-marca', ferramenta: 'arch_marca {acao:"concluir"}', quando: 'remove a marca cumprida preservando o texto' },
  { comando: '/todo', ferramenta: 'arch_todo', quando: 'lista o TODO livre e opcional' },
  { comando: '/limpar-todo', ferramenta: 'arch_todo {acao:"limpar"}', quando: 'remove duplicata e referência morta' },
  { comando: '/diff', ferramenta: 'arch_diff', quando: 'confere o workspace por git' },
  { comando: '/revisar', ferramenta: 'arch_review {acao:"diagnostico"}', quando: 'diagnóstico paginado e cursor' },
  { comando: '/revisar-arquivo', ferramenta: 'arch_review {acao:"arquivo"}', quando: 'lê um arquivo por faixa de linhas' },
  { comando: '/registrar', ferramenta: 'arch_review {acao:"registrar"}', quando: 'anexa achado normalizado ao TODO.md' },
  { comando: '/revisar-tudo', ferramenta: 'arch_revisao {acao:"iniciar"}', quando: 'grava hash por arquivo em tmp/02-architect/revisao.json' },
  { comando: '/diff-revisao', ferramenta: 'arch_revisao {acao:"diff"}', quando: 'mostra só o que mudou desde a última revisão' },
  { comando: '/concluir-revisao', ferramenta: 'arch_revisao {acao:"concluir"}', quando: 'atualiza o journal e lista alterados por diff real' },
  { comando: '/revisar-diff', ferramenta: 'arch_review {acao:"diff"}', quando: 'revisa só os arquivos alterados' },
  { comando: '/semear', ferramenta: 'arch_scaffold', quando: 'cria README, AGENTS e TODO iniciais' },
  { comando: '/modulos', ferramenta: 'arch_modules', quando: 'lê ou edita o índice de módulos no README' },
  { comando: '/escrever', ferramenta: 'arch_write', quando: 'cria ou substitui um artefato' },
  { comando: '/escrever-lote', ferramenta: 'arch_write_lote', quando: 'grava vários artefatos e valida uma vez' },
  { comando: '/patch', ferramenta: 'arch_patch', quando: 'edita campo, seção ou trecho exato' },
  { comando: '/refs', ferramenta: 'arch_refs {acao:"listar"|"gerar"}', quando: 'lista referências ou gera ## referências (acao obrigatória)' },
  { comando: '/ordenar', ferramenta: 'arch_ordenar', quando: 'lista ou aplica prefixos numéricos nos 3 níveis (<NN>-<modulo>/, 01-processes..10-config/ e <NN>-<id>.md)' },
  { comando: '/meta', ferramenta: 'arch_meta', quando: 'mostra prioridade herdada de 01-gather/ e normaliza blocos manuais' },
  { comando: '/ajuda', ferramenta: 'arch_ajuda', quando: 'imprime gramática e catálogo de comandos' },
  { comando: '/gravar-agents', ferramenta: 'arch_ajuda {gravar:true}', quando: 'gera 02-architect/AGENTS.md curto' },
]

const HELP_RULES = [
  GENERATED_AGENTS_MARK,
  '# 02-architect',
  '',
  '> regras de escrita da forma conceitual; sem tecnologia, framework, banco, fila, deploy ou código.',
  '- Leia 01-gather/ só para consultar; nunca edite 01-gather/ nesta fase.',
  '- Cada módulo nasce em 02-architect/README.md (ordem das linhas = ordem das pastas <NN>-<modulo>/); tipos seguem 01-processes..10-config/ e arquivos <NN>-<id>.md (prefixo numérico é só ordem de leitura, nunca parte do id).',
  '- Todo artefato tem título com `# `<id>``, resumo `>` e termina com `## referências`.',
  '- A prioridade pertence à fase 01; em 02 nunca se escreve Importância/Prioridade no markdown (renumere quando precisar via /ordenar).',
  '- Só statement escreve entidade; query só lê; evento é fato; todo campo tem tipo e validação.',
  '- `!!`, `@@` e `##` são marcas inline depois de texto na mesma linha; cumpra e remova com /concluir-marca.',
  '- Relações são citações em crase; nada é citado sem existir. O validador agrega referência quebrada por causa.',
  '- `TODO.md` é texto livre e opcional; o que não fecha vira /registrar e depois /limpar-todo.',
  '- Estado operacional em `tmp/02-architect/`; revisão incremental por hash sem tocar documentos.',
  '- Comandos de leitura: /status /buscar /abrir /listar /validar /portao /grafo /referencias /requisitos /pendentes /marcas /concluir-marca /todo /diff.',
  '- Comandos de revisão: /revisar /revisar-arquivo /registrar /revisar-tudo /diff-revisao /concluir-revisao.',
  '- Comandos de escrita: /semear /modulos /escrever /escrever-lote /patch /refs /ordenar /meta /limpar-todo /gravar-agents.',
  '- Use /ajuda para gramática e catálogo; corrija com /patch ou /escrever, um arquivo por vez.',
  '- git add, git commit e git push só sob pedido explícito da pessoa.',
]

const TYPE_GRAMMAR = {
  processes: 'Processo: **inicia com.**, **instâncias.**, **duração.**, **progresso.**; seções ## variáveis e ## passos.',
  statements: 'Comando: **recebe.**, **devolve.**, **escreve em.**; seções ## entradas e ## efeito.',
  events: 'Evento: **disparado por.**, **quem reage.**; seções ## dados e ## quando acontece.',
  queries: 'Consulta: **lê de.**, **devolve.**; seção opcional ## filtros; nunca escreve.',
  entities: 'Entidade: **tabela.**; seção ## campos com id tipado, atributos qualificados e ref-para-*; ## índices opcional.',
  types: 'Tipo: **base.**; ## opções para enum com id, descrição e ícone sugerido; unidades, conversão e seções opcionais ## regras, ## formatação e ## parse.',
  roles: 'Papel: **herda de.**; ## pode com ação | alvo | onde.',
  ui: 'Superfície: **papéis.**, **widgets.**; seções ## ações, ## mostra e ## edita.',
  config: 'Configuração: **tipo.**, **padrão.**, **efeito.**; ## vale para opcional.',
  widgets: 'Widget: **precisa saber.**, **mostra.**, **permite.**; seções ## dados e ## por que existe.',
}

export function apply(ctx, config = {}) {
  const rootOf = (args, exec) => {
    const session = exec?.agent?.session
    let base = process.cwd()
    if (args.raiz) base = path.resolve(String(args.raiz))
    else if (session) { try { base = ctx.workingDirectory.get(session) } catch {} }
    return projectRootOf(path.resolve(base))
  }
  const skillFile = config?.skillFile ? new URL(config.skillFile, import.meta.url) : new URL('../SKILL.md', import.meta.url)
  const templateDir = new URL('./templates/', skillFile)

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
    ...(result.errors.length > 12 || result.warnings.length > 8 ? {
      avisoTruncamento: `mostrando até 12 erros e 8 avisos de ${result.errors.length} erro(s) e ${result.warnings.length} aviso(s); use arch_validate ou arch_review para paginar`,
    } : {}),
  })

  tool('arch_status', 'Resumo da arquitetura: módulos, artefatos por tipo, erros, avisos e cobertura do levantamento. Use antes de varrer arquivos.', {
    raiz: { type: 'string', description: 'Raiz do projeto; 02-architect é localizado dentro.' },
  }, async (args, exec) => {
    const data = await load(rootOf(args, exec))
    const result = validate(data)
    const byKind = {}
    for (const kind of KIND_NAMES) byKind[kind] = data.artifacts.filter((art) => art.tipo === kind).length
    const cov = coverage(data)
    const byFamily = coverageByFamily(data)
    const prioridades = data.artifacts
      .map((art) => ({ arquivo: repoRel(data, art.file), tipo: art.tipo, id: art.id, ...derivedMeta(data, art) }))
      .sort((a, b) => b.peso - a.peso || a.arquivo.localeCompare(b.arquivo))
    return ok({
      ...corpusStamp(data.main, data),
      raiz: data.main,
      existe: data.exists,
      modulos: data.modules.length,
      dependenciasExternas: data.externos.length,
      porTipo: byKind,
      total: data.artifacts.length,
      erros: result.errors.length,
      avisos: result.warnings.length,
      primeirosErros: result.errors.slice(0, 8),
      primeirosAvisos: result.warnings.slice(0, 8),
      ...(result.errors.length > 8 || result.warnings.length > 8 ? {
        truncamento: { erros: { total: result.errors.length, exibidos: Math.min(8, result.errors.length), cursor: 8 }, avisos: { total: result.warnings.length, exibidos: Math.min(8, result.warnings.length), cursor: 8 } },
        avisoTruncamento: 'listas curtas; use arch_validate ou arch_review para ver os demais itens',
      } : {}),
      requisitos: {
        features: cov.total,
        cobertas: cov.cobertas,
        descobertas: cov.descobertas.length,
        percentual: cov.percentual,
        escopoAtivo: cov.escopoAtivo,
        backlogGather: cov.backlogGather.length,
        criterios: { total: cov.criterios.total, cobertas: cov.criterios.cobertas, descobertas: cov.criterios.descobertas.length, percentual: cov.criterios.percentual },
        regras: { total: cov.regras.total, cobertas: cov.regras.cobertas, descobertas: cov.regras.descobertas.length, percentual: cov.regras.percentual },
        porFamilia: covSummary(byFamily).porFamilia,
      },
      derivacao: { regra: 'ordem/prioridade derivada dos prefixos ordinais de 01-gather/ das features citadas em **features.**; não editável', editavel: false, prioridades },
      revisar: todoItems(data.todo).filter((item) => !item.done && item.section === 'revisar').length,
      marcas: data.marcas.length,
    })
  })

  tool('arch_scaffold', 'Cria README.md (índice de módulos), AGENTS.md (gerado por arch_ajuda) e TODO.md em 02-architect/ a partir dos templates. Não toca em módulos. Aceita dry_run.', {
    forcar: { type: 'boolean', description: 'Sobrescreve os arquivos existentes.' },
    dry_run: { type: 'boolean', description: 'Mostra o diff sem gravar.' },
    raiz: { type: 'string', description: 'Raiz do projeto.' },
  }, async (args, exec) => {
    const data = await load(rootOf(args, exec))
    const written = []
    const skipped = []
    const diffs = []
    for (const file of BASE_FILES) {
      const target = path.join(data.arch, file)
      if (existsSync(target) && !args.forcar) { skipped.push(file); continue }
      const before = existsSync(target) ? await readFile(target, 'utf8') : ''
      let content
      if (file === 'AGENTS.md') content = `${HELP_RULES.join('\n')}\n`
      else content = readFileSync(new URL(file, templateDir), 'utf8')
      if (content === before) { skipped.push(file); continue }
      const diff = diffLines(before, content)
      diffs.push({ arquivo: `${ARCH_DIR}/${file}`, diff })
      if (args.dry_run !== true) await writeAtomic(target, content)
      written.push(file)
    }
    const result = { destino: ARCH_DIR, criados: written, mantidos: skipped, seco: args.dry_run === true, mudou: written.length > 0, diffs }
    if (args.dry_run !== true) Object.assign(result, validationSummary(validate(await load(data.main))))
    return ok(result)
  })

  tool('arch_modules', 'Lê ou edita o índice de módulos em README.md: módulos (ordem das linhas define os prefixos <NN>-<modulo>/), dependências internas e dependências externas (API ou SDK).', {
    acao: { type: 'string', description: 'listar (padrão), definir, ordenar, remover, externo, externo-remover ou migrar.' },
    modulo: { type: 'string', description: 'Identificador do módulo.' },
    o_que_e: { type: 'string', description: 'O que o módulo representa, em uma frase.' },
    depende_de: { type: 'array', items: { type: 'string' }, description: 'Módulos dos quais depende.' },
    depende_de_fora: { type: 'array', items: { type: 'string' }, description: 'Dependências externas usadas pelo módulo.' },
    posicao: { type: 'number', description: 'Na ação definir: posição 1-based desejada na tabela de módulos do README.md.' },
    antes: { type: 'string', description: 'Na ação definir: posiciona este módulo imediatamente antes do módulo indicado.' },
    depois: { type: 'string', description: 'Na ação definir: posiciona este módulo imediatamente depois do módulo indicado.' },
    ordem: { type: 'array', items: { type: 'string' }, description: 'Na ação ordenar: lista de módulos na ordem desejada (ex.: núcleo primeiro, plugins/config no final).' },
    incluir_faltantes: { type: 'boolean', description: 'Na ação ordenar: inclui pastas em disco ausentes do README.md (padrão true quando ordem não é informada).' },
    dependencia: { type: 'string', description: 'Identificador da dependência externa.' },
    tipo: { type: 'string', description: 'Na ação externo: API ou SDK.' },
    fornece: { type: 'string', description: 'Na ação externo: o que a dependência fornece.' },
    quem_usa: { type: 'array', items: { type: 'string' }, description: 'Na ação externo: módulos que usam a dependência.' },
    dry_run: { type: 'boolean', description: 'Mostra o diff e a validação sem gravar.' },
    raiz: { type: 'string', description: 'Raiz do projeto.' },
  }, async (args, exec) => {
    const data = await load(rootOf(args, exec))
    const action = accentless(args.acao || 'listar')
    const save = async (modules, externos) => {
      const file = path.join(data.arch, INDEX_FILE)
      const before = existsSync(file) ? await readFile(file, 'utf8') : ''
      const content = renderIndex(modules, externos)
      const diff = diffLines(before, content)
      const mudou = before !== content
      if (mudou && args.dry_run !== true) await writeAtomic(file, content)
      const summary = args.dry_run !== true
        ? validationSummary(validate(await load(data.main)))
        : validationSummary(validate(data))
      return { arquivo: `${ARCH_DIR}/${INDEX_FILE}`, diff, mudou, seco: args.dry_run === true, ...summary }
    }

    if (action === 'migrar') {
      if (!data.modules.length && !data.externos.length) throw new Error('nada para migrar')
      const saved = await save(data.modules, data.externos)
      const legacy = path.join(data.arch, LEGACY_INDEX)
      if (existsSync(legacy) && args.dry_run !== true) await rm(legacy, { force: true })
      return ok({ ...saved, destino: `${ARCH_DIR}/${INDEX_FILE}`, modulos: data.modules.length, externos: data.externos.length })
    }

    if (action === 'listar') {
      const graph = moduleGraph(data)
      const orderMap = new Map(computeModuleOrder(data).map((item) => [item.id, item]))
      return ok({
        modulos: data.modules.map((mod, idx) => ({
          posicao: idx + 1,
          modulo: mod.id,
          pasta: data.moduleFolderMap.get(mod.id) ?? null,
          pastaEsperada: orderMap.get(mod.id)?.pastaEsperada ?? null,
          oQueE: mod.what,
          dependeDe: mod.deps,
          dependeDeFora: mod.externos,
          usadoPor: graph.dependents.get(mod.id) ?? [],
          artefatos: data.artifacts.filter((art) => art.modulo === mod.id).length,
        })),
        externos: data.externos,
        ordem: graph.order,
        ordemLeitura: data.modules.map((mod) => mod.id),
        ciclos: graph.cycles,
      })
    }

    if (action === 'ordenar') {
      const byId = new Map(data.modules.map((mod) => [mod.id, mod]))
      const requested = Array.isArray(args.ordem) ? args.ordem.map(clean).filter(Boolean) : []
      const unknown = requested.filter((id) => !byId.has(id) && !data.moduleFolders.has(id))
      if (unknown.length) throw new Error(`módulo(s) não encontrado(s) para ordenar: ${unknown.join(', ')}`)
      const seen = new Set()
      const next = []
      const pushMod = (id) => {
        if (seen.has(id)) return
        seen.add(id)
        const existing = byId.get(id)
        next.push(existing ?? { id, what: '', deps: [], externos: [] })
      }
      for (const id of requested) pushMod(id)
      for (const mod of data.modules) pushMod(mod.id)
      const includeMissing = args.incluir_faltantes === true || (args.incluir_faltantes !== false && requested.length === 0)
      if (includeMissing) {
        for (const item of computeModuleOrder(data)) {
          if (!item.noReadme) pushMod(item.id)
        }
      }
      const saved = await save(next, data.externos)
      return ok({
        ...saved,
        ordemLeitura: next.map((mod) => mod.id),
        dica: 'execute arch_ordenar {acao:"aplicar"} para sincronizar os prefixos numéricos <NN>-<modulo>/ em disco',
      })
    }

    if (action === 'definir') {
      const id = clean(args.modulo)
      if (!ID_RE.test(id)) throw new Error(`módulo inválido: ${id}`)
      const existingIndex = data.modules.findIndex((mod) => mod.id === id)
      const existing = existingIndex >= 0 ? data.modules[existingIndex] : null
      const what = args.o_que_e !== undefined ? clean(args.o_que_e) : existing?.what ?? ''
      const deps = (args.depende_de ?? existing?.deps ?? []).map(clean).filter(Boolean)
      const externos = (args.depende_de_fora ?? existing?.externos ?? []).map(clean).filter(Boolean)
      if (deps.includes(id)) throw new Error('módulo não pode depender de si mesmo')
      const missing = deps.filter((dep) => dep !== id && !data.modules.some((mod) => mod.id === dep))
      const entry = { id, what, deps: [...new Set(deps)], externos: [...new Set(externos)] }
      const next = data.modules.filter((mod) => mod.id !== id)
      let targetIndex = existingIndex >= 0 ? existingIndex : next.length
      if (clean(args.antes)) {
        const idx = next.findIndex((mod) => mod.id === clean(args.antes))
        if (idx < 0) throw new Error(`módulo de referência \`${clean(args.antes)}\` não encontrado em ${INDEX_FILE}`)
        targetIndex = idx
      } else if (clean(args.depois)) {
        const idx = next.findIndex((mod) => mod.id === clean(args.depois))
        if (idx < 0) throw new Error(`módulo de referência \`${clean(args.depois)}\` não encontrado em ${INDEX_FILE}`)
        targetIndex = idx + 1
      } else if (Number.isInteger(args.posicao) && args.posicao >= 1) {
        targetIndex = Math.min(args.posicao - 1, next.length)
      }
      next.splice(targetIndex, 0, entry)
      const folderName = resolveModuleFolderName(data, id, next)
      if (args.dry_run !== true) await mkdir(path.join(data.arch, folderName), { recursive: true })
      const saved = await save(next, data.externos)
      return ok({ ...saved, modulo: id, pasta: `${ARCH_DIR}/${folderName}`, posicao: targetIndex + 1, criado: !existing, dependeDe: [...new Set(deps)], dependeDeFora: [...new Set(externos)], modulosAusentes: missing })
    }

    if (action === 'remover') {
      const id = clean(args.modulo)
      const dependents = data.modules.filter((mod) => mod.deps.includes(id)).map((mod) => mod.id)
      if (dependents.length) throw new Error(`outros módulos dependem de \`${id}\`: ${dependents.join(', ')}`)
      const folderName = data.moduleFolderMap.get(id) ?? id
      const folder = path.join(data.arch, folderName)
      if (existsSync(folder)) {
        const files = []
        await walk(folder, files)
        if (files.length) throw new Error(`módulo \`${id}\` ainda tem ${files.length} artefato(s); remova antes`)
        if (args.dry_run !== true) await rm(folder, { recursive: true, force: true })
      }
      const externos = data.externos.map((dep) => ({ ...dep, quemUsa: dep.quemUsa.filter((user) => user !== id) }))
      const saved = await save(data.modules.filter((mod) => mod.id !== id), externos)
      return ok({ ...saved, removido: id })
    }

    if (action === 'externo' || action === 'externo-remover') {
      const id = clean(args.dependencia)
      if (!ID_RE.test(id)) throw new Error(`dependência externa inválida: ${id}`)
      if (action === 'externo-remover') {
        const externos = data.externos.filter((dep) => dep.id !== id)
        const modules = data.modules.map((mod) => ({ ...mod, externos: mod.externos.filter((dep) => dep !== id) }))
        const saved = await save(modules, externos)
        return ok({ ...saved, removido: id })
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
      const saved = await save(modules, next)
      return ok({ ...saved, dependencia: id, quemUsa: [...new Set(users)], modulosAusentes: unknown })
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
    const ordered = rows.map((art) => ({ art, peso: derivedMeta(data, art).peso }))
      .sort((a, b) => b.peso - a.peso || a.art.tipo.localeCompare(b.art.tipo) || a.art.modulo.localeCompare(b.art.modulo) || a.art.id.localeCompare(b.art.id))
    const page = pagedList(ordered, limit, 'arch_list')
    return ok({
      total: page.total,
      itens: page.itens.map(({ art, peso }) => ({ tipo: art.tipo, modulo: art.modulo, id: art.id, resumo: art.summary, peso, derivado: true })),
      exibidos: page.exibidos,
      omitidos: page.omitidos,
      cursor: page.cursor,
      aviso: page.aviso,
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
    const page = pagedList(hits, limit, 'arch_find')
    return ok({ total: page.total, itens: page.itens, exibidos: page.exibidos, omitidos: page.omitidos, cursor: page.cursor, aviso: page.aviso })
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
      arquivo: repoRel(data, art.file),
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
    const existing = data.artifacts.find((art) => art.modulo === args.modulo && art.tipo === args.tipo && art.id === args.id)
    const modFolder = resolveModuleFolderName(data, args.modulo)
    const kindFolder = resolveKindFolderName(data, args.modulo, args.tipo)
    const file = existing ? existing.file : path.join(data.arch, modFolder, kindFolder, `${args.id}.md`)
    const before = existsSync(file) ? await readFile(file, 'utf8') : ''
    const content = String(args.conteudo).replace(/\s+$/, '') + '\n'
    const diff = diffLines(before, content)
    const mudou = before !== content
    const result = { acao: before ? 'atualizado' : 'criado', arquivo: repoRel(data, file), diff, mudou }
    if (!mudou) return ok({ ...result, semAlteracao: true, seco: args.dry_run === true, ...validationSummary(validate(data)) })
    if (args.dry_run) return ok({ ...result, seco: true, ...validationSummary(validate(await withContent(data, file, content))) })
    await writeAtomic(file, content)
    return ok({ ...result, ...validationSummary(validate(await load(data.main))) })
  })

  tool('arch_write_lote', 'Grava vários artefatos em uma chamada, com resultado por item, diff e uma única validação no fim. Aceita dry_run.', {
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
    dry_run: { type: 'boolean', description: 'Mostra os diffs e a validação sem gravar.' },
    raiz: { type: 'string', description: 'Raiz do projeto.' },
  }, async (args, exec) => {
    let data = await load(rootOf(args, exec))
    let dryData = data
    const results = []
    for (const item of args.itens ?? []) {
      try {
        if (!KINDS[item.tipo]) throw new Error(`tipo inválido: ${item.tipo}`)
        if (!ID_RE.test(item.id)) throw new Error(`identificador inválido: ${item.id}`)
        if (!data.modules.some((mod) => mod.id === item.modulo)) throw new Error(`módulo \`${item.modulo}\` fora de ${INDEX_FILE}`)
        const existing = data.artifacts.find((art) => art.modulo === item.modulo && art.tipo === item.tipo && art.id === item.id)
        const modFolder = resolveModuleFolderName(data, item.modulo)
        const kindFolder = resolveKindFolderName(data, item.modulo, item.tipo)
        const file = existing ? existing.file : path.join(data.arch, modFolder, kindFolder, `${item.id}.md`)
        const before = existsSync(file) ? await readFile(file, 'utf8') : ''
        const content = String(item.conteudo).replace(/\s+$/, '') + '\n'
        const exists = Boolean(before)
        const diff = diffLines(before, content)
        if (args.dry_run === true) dryData = await withContent(dryData, file, content)
        else if (before !== content) await writeAtomic(file, content)
        results.push({ id: item.id, tipo: item.tipo, arquivo: repoRel(data, file), acao: exists ? 'atualizado' : 'criado', mudou: before !== content, diff })
      } catch (error) {
        results.push({ id: item.id, tipo: item.tipo, erro: error.message })
      }
    }
    if (args.dry_run !== true) data = await load(data.main)
    const validated = validate(args.dry_run === true ? dryData : data)
    return ok({
      itens: results,
      seco: args.dry_run === true,
      erros: validated.errors.length,
      avisos: validated.warnings.length,
      primeirosErros: validated.errors.slice(0, 12),
      primeirosAvisos: validated.warnings.slice(0, 8),
      ...(validated.errors.length > 12 || validated.warnings.length > 8 ? { avisoTruncamento: 'use arch_validate ou arch_review para paginar' } : {}),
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

    const diff = diffLines(before, after)
    const mudou = before !== after
    const base = { id: art.id, arquivo: repoRel(data, art.file), diff, mudou }
    if (!mudou) return ok({ ...base, semAlteracao: true, seco: args.dry_run === true, ...validationSummary(validate(data)) })
    if (args.dry_run) {
      return ok({ ...base, seco: true, ...validationSummary(validate(await withContent(data, art.file, after))) })
    }
    await writeAtomic(art.file, after)
    const validated = validate(await load(data.main))
    return ok({ ...base, ...validationSummary(validated) })
  })

  tool('arch_validate', 'Valida em três camadas: erro de vínculo quebrado, aviso de cobertura agrupado por família e portão. Com portao compara a cobertura com tmp/02-architect/baseline.json e só falha se ela piorar.', {
    detalhe: { type: 'string', description: 'curto (padrão) ou completo.' },
    portao: { type: 'boolean', description: 'Compara com tmp/02-architect/baseline.json e falha só se a cobertura piorar.' },
    atualizar_baseline: { type: 'boolean', description: 'Grava a cobertura atual em tmp/02-architect/baseline.json.' },
    raiz: { type: 'string', description: 'Raiz do projeto.' },
  }, async (args, exec) => {
    const data = await load(rootOf(args, exec))
    const result = validate(data)
    const stamp = corpusStamp(data.main, data)
    const limit = accentless(args.detalhe) === 'completo' ? 400 : 80
    const errosPage = pagedList(result.errors, limit, 'arch_validate erros')
    const avisosPage = pagedList(result.warnings, limit, 'arch_validate avisos')
    const base = {
      ...stamp,
      erros: errosPage.itens,
      avisos: avisosPage.itens,
      totalErros: errosPage.total,
      totalAvisos: avisosPage.total,
      exibidosErros: errosPage.exibidos,
      exibidosAvisos: avisosPage.exibidos,
      cobertura: result.coverage,
      camadas: {
        vinculos: { totalErros: errosPage.total, erros: errosPage.itens },
        cobertura: { totalAvisos: avisosPage.total, avisos: avisosPage.itens, percentual: result.coverage.percentual, porFamilia: result.coverage.porFamilia },
      },
      truncamento: {
        erros: errosPage.aviso ? { total: errosPage.total, exibidos: errosPage.exibidos, cursor: errosPage.cursor, aviso: errosPage.aviso } : null,
        avisos: avisosPage.aviso ? { total: avisosPage.total, exibidos: avisosPage.exibidos, cursor: avisosPage.cursor, aviso: avisosPage.aviso } : null,
      },
      ...(errosPage.aviso ? { cursorErros: errosPage.cursor, avisoErros: errosPage.aviso } : {}),
      ...(avisosPage.aviso ? { cursorAvisos: avisosPage.cursor, avisoAvisos: avisosPage.aviso } : {}),
    }
    const baselineLabel = `${STATE_REL}/${BASELINE_FILE}`
    if (args.atualizar_baseline === true) {
      await saveJsonState(data.main, BASELINE_FILE, { versao: 1, ...stamp, cobertura: result.coverage })
      return ok({ ...base, baseline: baselineLabel, baselineAtualizado: true })
    }
    if (args.portao === true) {
      const previous = await loadJsonState(data.main, BASELINE_FILE)
      if (!previous?.cobertura) {
        await saveJsonState(data.main, BASELINE_FILE, { versao: 1, ...stamp, cobertura: result.coverage })
        return ok({ ...base, portao: { passou: true, baseline: baselineLabel, criado: true, regressoes: [] } })
      }
      const regressoes = []
      const old = previous.cobertura
      if (Number.isFinite(old.percentual) && result.coverage.percentual < old.percentual) {
        regressoes.push(`cobertura geral: ${old.percentual}% → ${result.coverage.percentual}%`)
      }
      for (const [family, now] of Object.entries(result.coverage.porFamilia ?? {})) {
        const before = old.porFamilia?.[family]
        if (!before) continue
        if (now.percentual < before.percentual) regressoes.push(`família ${family}: ${before.percentual}% → ${now.percentual}%`)
      }
      const portao = { passou: regressoes.length === 0, baseline: baselineLabel, regressoes, coberturaAnterior: old }
      const output = { ...base, portao }
      if (regressoes.length) throw new Error(`portão de cobertura falhou: ${regressoes.join('; ')}\n${ok(output)}`)
      return ok(output)
    }
    return ok(base)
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
      refs.push({ tipo: art.tipo, modulo: art.modulo, id: art.id, arquivo: repoRel(data, art.file), linha: line + 1 })
    }
    if (data.todo.includes(needle)) refs.push({ tipo: 'todo', arquivo: `${ARCH_DIR}/TODO.md` })
    const page = pagedList(refs, 80, 'arch_references')
    return ok({ id: args.id, total: page.total, referencias: page.itens, exibidos: page.exibidos, omitidos: page.omitidos, cursor: page.cursor, aviso: page.aviso })
  })

  tool('arch_refs', 'Referências de saída: lista o que um artefato cita (acao="listar") ou gera a seção ## referências ao final dos artefatos que ainda não têm (acao="gerar"). Sempre informe acao.', {
    acao: { type: 'string', required: true, description: 'Obrigatória: "listar" (somente leitura) ou "gerar" (escrita de ## referências).' },
    id: { type: 'string', description: 'Na ação listar: identificador do artefato; na gerar, limita a um artefato.' },
    tipo: { type: 'string', description: 'Na ação listar/gerar: desempata o tipo.' },
    dry_run: { type: 'boolean', description: 'Na ação gerar: mostra os diffs sem gravar.' },
    raiz: { type: 'string', description: 'Raiz do projeto.' },
  }, async (args, exec) => {
    const data = await load(rootOf(args, exec))
    if (!clean(args.acao)) throw new Error('informe acao obrigatória: "listar" ou "gerar"')
    const action = accentless(args.acao)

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
      const pool = clean(args.id) ? [find(data, args.id, args.tipo)] : data.artifacts
      const changed = []
      const diffs = []
      for (const art of pool) {
        if (clean(sectionOf(art, 'referências')?.text ?? '')) continue
        const ids = outgoingIds(data, art)
        if (!ids.length) continue
        const lines = ids.map((id) => {
          const isFeature = data.gather.ids.has(id) && !data.byId.has(id)
          return `- \`${id}\` — ${isFeature ? 'feature do levantamento atendida' : 'referência usada por este artefato'}`
        })
        const after = appendToSection(art.text, 'referências', lines.join('\n'))
        diffs.push({ arquivo: repoRel(data, art.file), diff: diffLines(art.text, after) })
        if (args.dry_run !== true) await writeAtomic(art.file, after)
        changed.push(repoRel(data, art.file))
      }
      const result = { gerados: changed.length, arquivos: changed, diffs, mudou: changed.length > 0, seco: args.dry_run === true }
      if (changed.length === 0) Object.assign(result, { semAlteracao: true })
      Object.assign(result, validationSummary(validate(args.dry_run === true ? data : await load(data.main))))
      return ok(result)
    }

    throw new Error(`ação inválida: ${args.acao}; use "listar" ou "gerar"`)
  })

  tool('arch_ordenar', 'Aplica prefixos numéricos sequenciais nos 3 níveis de 02-architect/: pastas de módulos (<NN>-<modulo>/ pela ordem em README.md), pastas de tipo (01-processes..10-config/) e arquivos (<NN>-<id>.md pela prioridade herdada de 01-gather/), sem alterar identificadores nem conteúdo. Aceita dry_run.', {
    acao: { type: 'string', description: 'listar (padrão, somente leitura) ou aplicar (renomeia pastas e arquivos).' },
    nivel: { type: 'string', description: 'Opcional: todos (padrão), modulos, tipos ou arquivos.' },
    modulo: { type: 'string', description: 'Opcional: limita a um módulo.' },
    tipo: { type: 'string', description: 'Opcional: limita a um tipo de pasta.' },
    dry_run: { type: 'boolean', description: 'Na ação aplicar: mostra as renomeações sem tocar no disco.' },
    raiz: { type: 'string', description: 'Raiz do projeto.' },
  }, async (args, exec) => {
    const data = await load(rootOf(args, exec))
    const action = accentless(args.acao || 'listar')
    const rawLevel = accentless(args.nivel || 'todos')
    if (!['todos', 'modulos', 'tipos', 'arquivos'].includes(rawLevel)) {
      throw new Error(`nível inválido: ${args.nivel}; use "todos", "modulos", "tipos" ou "arquivos"`)
    }
    const filterMod = clean(args.modulo)
    const filterTipo = clean(args.tipo)
    const includeModulos = rawLevel === 'modulos' || (rawLevel === 'todos' && !filterTipo)
    const includeTipos = rawLevel === 'tipos' || rawLevel === 'todos'
    const includeArquivos = rawLevel === 'arquivos' || rawLevel === 'todos'

    let modPlan = includeModulos ? computeModulePlan(data) : []
    let kindPlan = includeTipos ? computeKindPlan(data) : []
    let filePlan = includeArquivos ? computePrefixPlan(data) : []

    if (filterMod) {
      modPlan = modPlan.filter((item) => item.modulo === filterMod)
      kindPlan = kindPlan.filter((item) => item.modulo === filterMod)
      filePlan = filePlan.filter((item) => item.modulo === filterMod)
    }
    if (filterTipo) {
      kindPlan = kindPlan.filter((item) => item.tipo === filterTipo)
      filePlan = filePlan.filter((item) => item.tipo === filterTipo)
    }

    const modChanges = modPlan.filter((item) => item.mudou)
    const kindChanges = kindPlan.filter((item) => item.mudou)
    const fileChanges = filePlan.filter((item) => item.mudou)
    const allChanges = [...fileChanges, ...kindChanges, ...modChanges]
    const stripInternal = ({ fromFull, toFull, ...rest }) => rest

    if (action === 'listar') {
      const publicFiles = filePlan.map(stripInternal)
      const publicTipos = kindPlan.map(stripInternal)
      const publicModulos = modPlan.map(stripInternal)
      const combined = [...publicModulos, ...publicTipos, ...publicFiles]
      return ok({
        regra: 'prefixo numérico (<NN>-) é apenas ordem de leitura (módulos pela ordem em README.md; tipos fixos 01-processes..10-config; arquivos pela prioridade herdada de 01-gather/) e não faz parte do identificador',
        ordemTipos: KIND_ORDER.map((kind) => kindDirName(kind)),
        total: combined.length,
        pendentes: allChanges.length,
        pendentesPorNivel: { modulos: modChanges.length, tipos: kindChanges.length, arquivos: fileChanges.length },
        modulos: publicModulos,
        tipos: publicTipos,
        arquivos: publicFiles,
        itens: combined,
      })
    }

    if (action === 'aplicar') {
      if (!allChanges.length) {
        return ok({
          renomeados: 0,
          renomeadosPorNivel: { modulos: 0, tipos: 0, arquivos: 0 },
          plano: [],
          mudou: false,
          semAlteracao: true,
          seco: args.dry_run === true,
          ...validationSummary(validate(data)),
        })
      }
      const applyBatchRenames = async (items, tag) => {
        const temps = []
        for (let i = 0; i < items.length; i++) {
          const item = items[i]
          const tmpTarget = path.join(path.dirname(item.fromFull), `.fred-rename-${tag}-${process.pid}-${i}-${path.basename(item.toFull)}`)
          await rename(item.fromFull, tmpTarget)
          temps.push({ tmpTarget, toFull: item.toFull })
        }
        for (const item of temps) await rename(item.tmpTarget, item.toFull)
      }
      if (args.dry_run !== true) {
        // Renomeação bottom-up: arquivos → pastas de tipo → pastas de módulo (evita invalidar caminhos pais).
        await applyBatchRenames(fileChanges, 'file')
        await applyBatchRenames(kindChanges, 'kind')
        await applyBatchRenames(modChanges, 'mod')
      }
      const nextData = args.dry_run === true ? data : await load(data.main)
      return ok({
        renomeados: allChanges.length,
        renomeadosPorNivel: { modulos: modChanges.length, tipos: kindChanges.length, arquivos: fileChanges.length },
        plano: allChanges.map(({ nivel, id, de, para, paraFinal, prefixoAtual, prefixoEsperado }) => ({
          nivel,
          id,
          de,
          para: paraFinal ?? para,
          prefixoAtual,
          prefixoEsperado,
        })),
        mudou: true,
        seco: args.dry_run === true,
        ...validationSummary(validate(nextData)),
      })
    }

    throw new Error(`ação inválida: ${args.acao}; use "listar" ou "aplicar"`)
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
      const items = ordered.map((feature) => ({
        id: feature.id,
        coberta: used.has(feature.id),
        ordem: feature.ordem,
        prioridade: feature.prioridade,
        peso: feature.peso,
        arquivo: `${GATHER_DIR}/${feature.arquivo}`,
      }))
      const percentual = data.gather.features.length ? Math.round((used.size / data.gather.features.length) * 100) : 100
      return ok({
        total: data.gather.features.length,
        cobertas: used.size,
        descobertas: data.gather.features.length - used.size,
        percentual,
        porFamilia: covSummary(coverageByFamily(data)).porFamilia,
        itens: items.slice(0, limit),
        exibidos: Math.min(limit, items.length),
        omitidos: Math.max(0, items.length - limit),
        cursor: items.length > limit ? limit : null,
        aviso: items.length > limit ? `mostrando ${limit} de ${items.length} features; use limite maior ou refine por módulo` : null,
      })
    }
    if (!args.id) throw new Error('informe id ou lista: true')
    const files = []
    await walk(data.gather.dir, files)
    for (const file of files) {
      if (path.basename(file) === 'AGENTS.md' || path.basename(file) === 'TODO.md') continue
      const rel = relative(data.gather.dir, file).split(path.sep).join('/')
      const norm = normGatherRel(rel)
      if (!/^(product|features|domain|criteria|rules)\//.test(norm)) continue
      const text = await readFile(file, 'utf8')
      for (const block of gatherBlocks(file, text)) {
        if (block.id !== args.id) continue
        return ok({ id: block.id, arquivo: `${GATHER_DIR}/${rel}`, linha: block.line, corpo: block.body.slice(0, 8000), truncado: block.body.length > 8000 })
      }
    }
    throw new Error(`bloco não encontrado em ${GATHER_DIR}: ${args.id}`)
  })

  tool('arch_pendentes', 'Mostra rapidamente o que de 01-gather/ (features, cenários, critérios e regras) já está feito e o que ainda não está feito em 02-architect/, e gerencia o escopo seletivo da onda atual.', {
    acao: { type: 'string', description: 'listar (padrão), definir-escopo ou limpar-escopo.' },
    tipo: { type: 'string', description: 'Filtra listagem: todos (padrão), features, criterios, regras ou cenarios.' },
    familia: { type: 'string', description: 'Filtra features por família.' },
    features: { type: 'array', items: { type: 'string' }, description: 'Na ação definir-escopo: ids de features selecionadas para a onda atual.' },
    cenarios: { type: 'array', items: { type: 'string' }, description: 'Na ação definir-escopo: ids de cenários selecionados.' },
    familias: { type: 'array', items: { type: 'string' }, description: 'Na ação definir-escopo: nomes de famílias selecionadas.' },
    dry_run: { type: 'boolean', description: 'Na alteração de escopo: relata sem gravar.' },
    raiz: { type: 'string', description: 'Raiz do projeto.' },
  }, async (args, exec) => {
    const data = await load(rootOf(args, exec))
    const action = accentless(args.acao || 'listar')
    const scopeFile = path.join(data.main, STATE_REL, 'escopo.json')
    const scopeRel = `${STATE_REL}/escopo.json`

    if (action === 'definir-escopo') {
      const next = {
        atualizadoEm: new Date().toISOString(),
        features: Array.isArray(args.features) ? [...new Set(args.features.map(clean).filter(Boolean))] : [],
        cenarios: Array.isArray(args.cenarios) ? [...new Set(args.cenarios.map(clean).filter(Boolean))] : [],
        familias: Array.isArray(args.familias) ? [...new Set(args.familias.map(clean).filter(Boolean))] : [],
      }
      if (!scopeActive(next)) throw new Error('informe ao menos uma feature, cenário ou família em definir-escopo')
      const desconhecidos = next.features.filter((id) => !data.gather.ids.has(id))
      if (desconhecidos.length) throw new Error(`identificadores não encontrados em ${GATHER_DIR}/: ${desconhecidos.join(', ')}`)
      if (args.dry_run !== true) {
        await ensureTmpIgnore(data.main)
        await writeAtomic(scopeFile, `${JSON.stringify(next, null, 2)}\n`)
      }
      return ok({ acao: 'definir-escopo', arquivo: scopeRel, escopo: next, seco: args.dry_run === true, mudou: true })
    }

    if (action === 'limpar-escopo') {
      const existed = existsSync(scopeFile)
      if (existed && args.dry_run !== true) {
        await writeAtomic(scopeFile, `${JSON.stringify({ atualizadoEm: new Date().toISOString(), features: [], cenarios: [], familias: [] }, null, 2)}\n`)
      }
      return ok({ acao: 'limpar-escopo', arquivo: scopeRel, escopoAtivo: false, seco: args.dry_run === true, mudou: existed })
    }

    if (action !== 'listar') throw new Error(`ação inválida: ${args.acao}`)
    const cov = coverage(data)
    const filtroTipo = accentless(args.tipo || 'todos')
    const filtroFam = args.familia ? accentless(args.familia) : null

    const mapGroup = (list, cited, extraFn) => {
      const feitos = []
      const pendentes = []
      for (const item of list) {
        const row = { id: item.id, ordem: item.ordem, posicao: item.posicao, arquivo: `${GATHER_DIR}/${item.arquivo}`, ...(extraFn ? extraFn(item) : {}) }
        if (cited.has(item.id)) feitos.push(row)
        else pendentes.push(row)
      }
      return { total: list.length, feitos: feitos.length, pendentes: pendentes.length, percentual: list.length ? Math.round((feitos.length / list.length) * 100) : 100, listaFeitos: feitos, listaPendentes: pendentes }
    }

    const active = scopeActive(data.escopo)
    const scopedFeatures = (active ? data.gather.features.filter((f) => inScopeFeature(f, data.escopo)) : data.gather.features)
      .filter((f) => !filtroFam || accentless(featureFamily(f)) === filtroFam)
    const backlogFeatures = (active ? data.gather.features.filter((f) => !inScopeFeature(f, data.escopo)) : [])
      .filter((f) => !filtroFam || accentless(featureFamily(f)) === filtroFam)

    const out = {
      ...corpusStamp(data.main, data),
      escopoAtivo: active,
      escopo: data.escopo,
      resumo: {
        features: { total: cov.total, feitos: cov.cobertas, pendentes: cov.descobertas.length, percentual: cov.percentual, backlogForaDoEscopo: cov.backlogGather.length },
        criterios: { total: cov.criterios.total, feitos: cov.criterios.cobertas, pendentes: cov.criterios.descobertas.length, percentual: cov.criterios.percentual },
        regras: { total: cov.regras.total, feitos: cov.regras.cobertas, pendentes: cov.regras.descobertas.length, percentual: cov.regras.percentual },
        cenarios: { total: cov.cenarios.total, feitos: cov.cenarios.cobertas, pendentes: cov.cenarios.descobertas.length, percentual: cov.cenarios.percentual },
      },
    }
    if (filtroTipo === 'todos' || filtroTipo === 'features') {
      out.features = mapGroup(scopedFeatures, citedSet(data, scopedFeatures), (f) => ({ familia: featureFamily(f) }))
      out.backlogGather = backlogFeatures.map((f) => ({ id: f.id, ordem: f.ordem, posicao: f.posicao, familia: featureFamily(f), arquivo: `${GATHER_DIR}/${f.arquivo}` }))
    }
    if (filtroTipo === 'todos' || filtroTipo === 'criterios') {
      out.criterios = mapGroup(data.gather.criteria ?? [], citedSet(data, data.gather.criteria ?? []))
    }
    if (filtroTipo === 'todos' || filtroTipo === 'regras') {
      out.regras = mapGroup(data.gather.rules ?? [], citedSet(data, data.gather.rules ?? []))
    }
    if (filtroTipo === 'todos' || filtroTipo === 'cenarios') {
      out.cenarios = mapGroup(data.gather.scenarios ?? [], citedSet(data, data.gather.scenarios ?? []))
    }
    return ok(out)
  })

  tool('arch_review', 'Revisão geral de 02-architect/: diagnóstico paginado com total/cursor/aviso, lote com cursor estável arquivo:linha, diff só dos alterados, leitura por faixa e registro normalizado no TODO.md.', {
    acao: { type: 'string', description: 'diagnostico (padrão), lote, arquivo, diff ou registrar.' },
    cursor: { type: 'string', description: 'Cursor estável "arquivo:linha" devolvido no lote; aceita número antigo.' },
    limite: { type: 'number', description: 'Caracteres por lote (padrão 14000; entre 2000 e 60000).' },
    arquivo: { type: 'string', description: 'Arquivo relativo à raiz ou a 02-architect, para a ação arquivo.' },
    linha: { type: 'number', description: 'Primeira linha da ação arquivo (padrão 1).' },
    limite_linhas: { type: 'number', description: 'Linhas na ação arquivo (padrão 300, máximo 800).' },
    achados: { type: 'string', description: 'Na ação registrar: um achado por linha.' },
    impacto: { type: 'string', description: 'alto, médio ou baixo.' },
    dry_run: { type: 'boolean', description: 'Na ação registrar: mostra o diff sem gravar.' },
    raiz: { type: 'string', description: 'Raiz do projeto.' },
  }, async (args, exec) => {
    const data = await load(rootOf(args, exec))
    const action = accentless(args.acao || 'diagnostico')

    if (action === 'diagnostico') {
      const result = validate(data)
      const graph = moduleGraph(data)
      const cov = coverage(data)
      const byFamily = coverageByFamily(data)
      const byModule = data.modules.map((mod) => {
        const arts = data.artifacts.filter((art) => art.modulo === mod.id)
        const kinds = new Set(arts.map((art) => art.tipo))
        return { modulo: mod.id, artefatos: arts.length, faltam: KIND_NAMES.filter((kind) => !kinds.has(kind)) }
      })
      const errorsPage = pagedList(result.errors, 15, 'diagnostico erros')
      const warningsPage = pagedList(result.warnings, 10, 'diagnostico avisos')
      const descobertas = pagedList(cov.descobertas.map((feature) => feature.id), 40, 'diagnostico cobertura')
      const truncamento = {}
      if (errorsPage.aviso) truncamento.erros = { total: errorsPage.total, exibidos: errorsPage.exibidos, cursor: errorsPage.cursor, aviso: errorsPage.aviso }
      if (warningsPage.aviso) truncamento.avisos = { total: warningsPage.total, exibidos: warningsPage.exibidos, cursor: warningsPage.cursor, aviso: warningsPage.aviso }
      if (descobertas.aviso) truncamento.cobertura = { total: descobertas.total, exibidos: descobertas.exibidos, cursor: descobertas.cursor, aviso: descobertas.aviso }
      return ok({
        ...corpusStamp(data.main, data),
        modulos: data.modules.length,
        artefatos: data.artifacts.length,
        erros: result.errors.length,
        avisos: result.warnings.length,
        primeirosErros: errorsPage.itens,
        primeirosAvisos: warningsPage.itens,
        modulosSemProcesso: byModule.filter((item) => !data.artifacts.some((art) => art.modulo === item.modulo && art.tipo === 'processes')).map((item) => item.modulo),
        modulosSemUi: byModule.filter((item) => !data.artifacts.some((art) => art.modulo === item.modulo && art.tipo === 'ui')).map((item) => item.modulo),
        modulosSemEntidade: byModule.filter((item) => !data.artifacts.some((art) => art.modulo === item.modulo && art.tipo === 'entities')).map((item) => item.modulo),
        cobertura: { features: cov.total, cobertas: cov.cobertas, percentual: cov.percentual, descobertas: descobertas.itens, porFamilia: covSummary(byFamily).porFamilia },
        ciclos: graph.cycles,
        revisar: todoItems(data.todo).filter((item) => !item.done && item.section === 'revisar').length,
        marcas: data.marcas.length,
        truncado: Object.keys(truncamento).length > 0,
        truncamento,
        avisoTruncamento: Object.keys(truncamento).length ? `saída truncada em ${Object.keys(truncamento).length} lista(s); veja truncamento para total, exibidos, cursor e aviso.` : null,
        proximo: 'lote',
      })
    }

    if (action === 'lote') {
      const units = reviewUnits(data)
      if (!units.length) return ok({ unidades: [], total: 0, exibidos: 0, proximo: null, proximoCursor: null, fim: true, aviso: 'nenhum documento para revisar' })
      const limit = Math.min(Math.max(Number(args.limite) || 14000, 2000), 60000)
      let index = cursorIndex(units, args.cursor)
      if (index >= units.length) return ok({ unidades: [], total: units.length, exibidos: 0, proximo: null, proximoCursor: null, fim: true, aviso: `fim: não há unidade a partir de ${args.cursor}` })
      const out = []
      let size = 0
      while (index < units.length && (size === 0 || size + units[index].texto.length <= limit)) {
        out.push(units[index])
        size += units[index].texto.length
        index++
      }
      const proximoCursor = index < units.length ? unitCursor(units[index]) : null
      return ok({
        unidades: out,
        total: units.length,
        exibidos: out.length,
        cursor: out.length ? unitCursor(out[0]) : null,
        proximo: proximoCursor,
        proximoCursor,
        fim: proximoCursor === null,
        truncado: proximoCursor !== null,
        aviso: proximoCursor !== null ? `mostrando ${out.length} de ${units.length} unidades; continue com o cursor ${proximoCursor}` : null,
      })
    }

    if (action === 'diff') {
      const state = await loadReview(data.main)
      if (!state) throw new Error('nenhuma revisão em andamento; rode arch_revisao ação iniciar')
      const diff = await reviewDiff(data.main, state)
      const changed = new Set(diff.alterados.map((item) => item.arquivo))
      const units = reviewUnits(data).filter((unit) => changed.has(unit.arquivo))
      const page = pagedList(units, 100, 'arch_review diff')
      return ok({
        ...corpusStamp(data.main, data),
        alterados: diff.alterados,
        ausentes: diff.ausentes,
        totalUnidades: page.total,
        unidades: page.itens,
        exibidos: page.exibidos,
        omitidos: page.omitidos,
        proximoCursor: units.length > 100 ? unitCursor(units[100]) : null,
        truncado: page.total > 100,
        aviso: page.aviso,
      })
    }

    if (action === 'arquivo') {
      const file = inputArchPath(data, args.arquivo)
      if (!existsSync(file)) throw new Error(`arquivo não encontrado: ${clean(args.arquivo)}`)
      const lines = linesOf(await readFile(file, 'utf8'))
      const start = Math.max(Number(args.linha) || 1, 1)
      const size = Math.min(Number(args.limite_linhas) || 300, 800)
      return ok({ arquivo: repoRel(data, file), linhas: [start, Math.min(start + size - 1, lines.length)], totalLinhas: lines.length, texto: lines.slice(start - 1, start - 1 + size).join('\n') })
    }

    if (action === 'registrar') {
      const findings = String(args.achados ?? '').split(/\r?\n/).map(normalizeFinding).filter(Boolean)
      if (!findings.length) throw new Error('informe achados, um por linha')
      const impact = accentless(args.impacto || 'medio') || 'medio'
      const known = new Set(todoItems(data.todo).map((item) => accentless(item.text)))
      for (const line of linesOf(data.todo)) {
        const bullet = /^\s*-\s+(.+)$/.exec(line)
        if (bullet) known.add(accentless(normalizeFinding(bullet[1])))
      }
      const added = []
      const ignored = []
      let todo = data.todo || '# TODO\n\n## revisar\n\n## feito\n'
      for (const finding of findings) {
        if (known.has(accentless(finding))) { ignored.push(finding); continue }
        todo = appendToSection(todo, 'revisar', `- [ ] **${impact}** — ${finding}`)
        known.add(accentless(finding))
        added.push(finding)
      }
      const before = data.todo || ''
      const after = added.length ? todo : before
      const diff = diffLines(before, after)
      const mudou = before !== after
      const result = { arquivo: `${ARCH_DIR}/TODO.md`, registrados: added.length, totalRegistrados: added.length, ignorados: ignored.length, totalIgnorados: ignored.length, achadosRegistrados: added, achadosIgnorados: ignored, revisar: todoItems(after).filter((item) => !item.done && item.section === 'revisar').length, diff, mudou, seco: args.dry_run === true }
      if (!mudou) Object.assign(result, { semAlteracao: true })
      if (mudou && args.dry_run !== true) {
        await writeAtomic(path.join(data.arch, 'TODO.md'), after)
        Object.assign(result, validationSummary(validate(await load(data.main))))
      } else if (mudou) {
        Object.assign(result, validationSummary(validate(data)))
      }
      return ok(result)
    }

    throw new Error(`ação inválida: ${args.acao}`)
  })

  tool('arch_marca', 'Lista as marcas inline (`!!`, `@@` ou `##` depois de texto na mesma linha) e conclui removendo só o marcador e o comentário, preservando o texto anterior. Aceita dry_run.', {
    acao: { type: 'string', description: 'listar (padrão) ou concluir.' },
    arquivo: { type: 'string', description: 'Na ação concluir: arquivo relativo à raiz ou a 02-architect.' },
    linha: { type: 'number', description: 'Na ação concluir: linha do marcador.' },
    texto: { type: 'string', description: 'Na ação concluir: trecho único da marca, quando não houver arquivo e linha.' },
    limite: { type: 'number', description: 'Máximo de itens na listagem (padrão 50).' },
    dry_run: { type: 'boolean', description: 'Na ação concluir: mostra o diff sem gravar.' },
    raiz: { type: 'string', description: 'Raiz do projeto.' },
  }, async (args, exec) => {
    const data = await load(rootOf(args, exec))
    const action = accentless(args.acao || 'listar')
    if (action === 'listar') {
      const limit = Math.min(Number(args.limite) || 50, 200)
      const page = pagedList(data.marcas, limit, 'arch_marca')
      return ok({
        total: page.total,
        itens: page.itens.map((item) => ({
          arquivo: repoRel(data, item.file),
          linha: item.line,
          marcador: item.marker,
          marca: item.text,
        })),
        exibidos: page.exibidos,
        omitidos: page.omitidos,
        cursor: page.cursor,
        aviso: page.aviso,
      })
    }
    if (action === 'concluir') {
      let target = null
      if (args.arquivo) {
        const file = inputArchPath(data, args.arquivo)
        const line = Number(args.linha) || 0
        target = data.marcas.find((item) => item.file === file && (!line || item.line === line))
      } else if (clean(args.texto)) {
        const needle = accentless(args.texto)
        const hits = data.marcas.filter((item) => accentless(item.text).includes(needle))
        if (hits.length > 1) throw new Error(`texto aparece em ${hits.length} marcas; informe arquivo e linha`)
        target = hits[0]
      }
      if (!target) throw new Error('marca não encontrada')
      const before = await readFile(target.file, 'utf8')
      const lines = linesOf(before)
      const index = target.line - 1
      const found = marcaMarker(lines[index] ?? '')
      if (!found) throw new Error('a linha não é mais uma marca')
      const prefix = found.prefix.replace(/\s+$/, '')
      if (prefix.trim()) lines[index] = prefix
      else lines.splice(index, 1)
      const text = lines.join('\n').replace(/\n{3,}/g, '\n\n')
      const after = text.endsWith('\n') ? text : `${text}\n`
      const diff = diffLines(before, after)
      const result = { cumprida: target.text, arquivo: repoRel(data, target.file), linha: target.line, diff, mudou: after !== before, seco: args.dry_run === true }
      if (args.dry_run !== true) {
        await writeAtomic(target.file, after)
        Object.assign(result, validationSummary(validate(await load(data.main))))
      } else {
        Object.assign(result, validationSummary(validate(data)))
      }
      return ok(result)
    }
    throw new Error(`ação inválida: ${args.acao}`)
  })

  tool('arch_revisao', 'Revisão incremental sem tocar documentos: journal de hash por arquivo em tmp/02-architect/revisao.json. iniciar/estado/diff/concluir; diff mostra só o que mudou desde a última revisão.', {
    acao: { type: 'string', description: 'iniciar (padrão), reiniciar, estado, diff ou concluir.' },
    dry_run: { type: 'boolean', description: 'Não grava o journal; só relata.' },
    raiz: { type: 'string', description: 'Raiz do projeto.' },
  }, async (args, exec) => {
    const data = await load(rootOf(args, exec))
    const action = accentless(args.acao || 'iniciar')
    const state = await loadReview(data.main)
    const journal = `${STATE_REL}/${REVIEW_STATE_FILE}`

    if (action === 'iniciar' || action === 'reiniciar') {
      if (state && action !== 'reiniciar') {
        const diff = await reviewDiff(data.main, state)
        return ok({
          ...corpusStamp(data.main, data),
          jaIniciada: true,
          total: Object.keys(state.arquivos ?? {}).length,
          alteradosDesde: diff.alterados,
          journal,
          semMutacao: 'nenhum documento foi alterado',
          proximo: 'acao "diff" para revisar só o que mudou',
        })
      }
      const arquivos = await corpusSnapshot(data.main)
      const next = { versao: 1, root: data.main, iniciadaEm: new Date().toISOString(), arquivos }
      if (args.dry_run !== true) await saveReview(data.main, next)
      const keys = Object.keys(arquivos).sort()
      const page = pagedList(keys, 60, 'arch_revisao arquivos')
      return ok({
        ...corpusStamp(data.main, data),
        iniciada: true,
        seco: args.dry_run === true,
        total: page.total,
        arquivos: page.itens,
        exibidos: page.exibidos,
        omitidos: page.omitidos,
        cursor: page.cursor,
        aviso: page.aviso,
        journal,
        semMutacao: 'nenhum documento foi alterado',
        proximo: 'edite normalmente e use acao "diff"',
      })
    }

    if (!state) throw new Error('nenhuma revisão em andamento; rode a ação iniciar')
    const diff = await reviewDiff(data.main, state)

    if (action === 'estado') {
      return ok({
        ...corpusStamp(data.main, data),
        emAndamento: true,
        total: Object.keys(state.arquivos ?? {}).length,
        iniciadaEm: state.iniciadaEm,
        alterados: diff.alterados,
        semAlteracao: diff.semAlteracao,
        ausentes: diff.ausentes,
        journal,
      })
    }

    if (action === 'diff') {
      return ok({
        ...corpusStamp(data.main, data),
        alterados: diff.alterados,
        semAlteracao: diff.semAlteracao,
        ausentes: diff.ausentes,
        journal,
      })
    }

    if (action === 'concluir') {
      const next = { ...state, concluidaEm: new Date().toISOString(), arquivos: diff.atual }
      if (args.dry_run !== true) await saveReview(data.main, next)
      let diffs = null
      try {
        const files = diff.alterados.map((item) => item.arquivo).filter((rel) => existsSync(path.join(data.main, rel)))
        if (files.length) diffs = execFileSync('git', ['-C', data.main, 'diff', '--no-color', '--', ...files], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).slice(0, 20000)
      } catch {}
      return ok({
        ...corpusStamp(data.main, data),
        concluida: true,
        seco: args.dry_run === true,
        total: Object.keys(next.arquivos).length,
        alterados: diff.alterados,
        semAlteracao: diff.semAlteracao,
        ausentes: diff.ausentes,
        diffs,
        journal,
      })
    }

    throw new Error(`ação inválida: ${args.acao}`)
  })

  tool('arch_meta', 'Mostra a ordem/prioridade herdada das features citadas em **features.** (não editável) e normaliza removendo blocos legados de prioridade dos artefatos e do TODO.md. Aceita dry_run com relatório por arquivo.', {
    acao: { type: 'string', description: 'listar (padrão), normalizar ou herdar (sinônimo de normalizar).' },
    arquivo: { type: 'string', description: 'Mantido por compatibilidade; definir peso não é permitido.' },
    prioridade: { type: 'number', description: 'Não editável: o peso é derivado das features.' },
    importancia: { type: 'number', description: 'Não editável: o peso é derivado das features.' },
    dry_run: { type: 'boolean', description: 'Na normalização, relata sem gravar.' },
    raiz: { type: 'string', description: 'Raiz do projeto.' },
  }, async (args, exec) => {
    const data = await load(rootOf(args, exec))
    const action = accentless(args.acao || 'listar')
    const baseFiles = [...data.baseTexts.entries()].filter(([file]) => {
      const name = path.basename(file)
      return name !== INDEX_FILE && name !== 'AGENTS.md'
    })

    if (action === 'listar') {
      const rows = data.artifacts.map((art) => ({
        arquivo: repoRel(data, art.file),
        tipo: art.tipo,
        id: art.id,
        ...derivedMeta(data, art),
        blocoManual: Boolean(findMetaBlock(art.lines)),
      })).sort((a, b) => b.peso - a.peso || a.arquivo.localeCompare(b.arquivo))
      for (const [file, text] of baseFiles) {
        rows.push({
          arquivo: repoRel(data, file), tipo: 'base', id: path.basename(file, '.md'),
          prioridade: null, peso: null,
          derivado: false, editavel: false, origem: [], blocoManual: Boolean(findMetaBlock(linesOf(text))),
        })
      }
      return ok({
        regra: 'prioridade pertence à fase 01 e é herdada pela ordem dos prefixos das features citadas em **features.**; em 02 nunca é escrita no markdown (quando refletida, apenas em nomes de arquivos/pastas); derivada e não editável',
        editavel: false,
        total: rows.length,
        itens: rows,
      })
    }

    if (action === 'normalizar' || action === 'herdar') {
      const targets = new Map()
      for (const art of data.artifacts) targets.set(art.file, art.text)
      for (const [file, text] of baseFiles) targets.set(file, text)
      const relatorio = []
      for (const [file, original] of targets) {
        const { text, removed } = removeMetaBlocks(original)
        if (text === original) continue
        relatorio.push({ arquivo: repoRel(data, file), removidos: removed, diff: diffLines(original, text), alterado: true })
        if (args.dry_run !== true) await writeAtomic(file, text)
      }
      const result = {
        acao: action,
        dry_run: args.dry_run === true,
        seco: args.dry_run === true,
        [action === 'herdar' ? 'herdados' : 'normalizados']: relatorio.length,
        arquivos: relatorio.length,
        removidos: relatorio.reduce((total, item) => total + item.removidos, 0),
        relatorio,
        mudou: relatorio.length > 0,
      }
      if (!relatorio.length) Object.assign(result, { semAlteracao: true })
      if (relatorio.length) {
        Object.assign(result, validationSummary(validate(args.dry_run === true ? data : await load(data.main))))
      }
      return ok(result)
    }

    if (action === 'definir') {
      throw new Error('a prioridade pertence à fase 01 e é herdada das features citadas em **features.**; prioridade/peso não editáveis — edite a ordem em 01-gather/ ou as features do artefato')
    }

    throw new Error(`ação inválida: ${args.acao}`)
  })

  tool('arch_todo', 'Lê e edita o TODO.md como texto livre e opcional: lista, adiciona, resolve ou limpa duplicata exata e referência arquivo:linha morta. Aceita dry_run.', {
    acao: { type: 'string', description: 'listar (padrão), adicionar, resolver ou limpar.' },
    texto: { type: 'string', description: 'Texto da pendência ou trecho que identifica a pendência.' },
    impacto: { type: 'string', description: 'alto, médio ou baixo.' },
    dry_run: { type: 'boolean', description: 'Mostra o diff sem gravar.' },
    raiz: { type: 'string', description: 'Raiz do projeto.' },
  }, async (args, exec) => {
    const data = await load(rootOf(args, exec))
    const action = accentless(args.acao || 'listar')
    const todoFile = path.join(data.arch, 'TODO.md')
    if (action === 'listar') {
      const items = todoItems(data.todo)
      return ok({
        existe: existsSync(todoFile),
        arquivo: `${ARCH_DIR}/TODO.md`,
        revisar: items.filter((item) => !item.done && item.section === 'revisar').map((item) => item.text),
        feito: items.filter((item) => item.done).length,
      })
    }

    const writeResult = (before, after, extra) => {
      const diff = diffLines(before, after)
      const mudou = before !== after
      const result = { arquivo: `${ARCH_DIR}/TODO.md`, diff, mudou, seco: args.dry_run === true, ...extra }
      if (!mudou) Object.assign(result, { semAlteracao: true })
      return result
    }
    if (action === 'adicionar') {
      const text = clean(args.texto)
      if (!text) throw new Error('informe texto')
      let todo = data.todo || '# TODO\n\n## revisar\n\n## feito\n'
      if (todoItems(todo).some((item) => !item.done && accentless(item.text) === accentless(text))) {
        return ok({ arquivo: `${ARCH_DIR}/TODO.md`, jaExistia: true, texto: text, semAlteracao: true })
      }
      const after = appendToSection(todo, 'revisar', `- [ ] **${accentless(args.impacto || 'medio')}** — ${text}`)
      const result = writeResult(data.todo || '', after, { adicionado: text })
      if (result.mudou && args.dry_run !== true) {
        await writeAtomic(todoFile, after)
        Object.assign(result, validationSummary(validate(await load(data.main))))
      } else if (result.mudou) Object.assign(result, validationSummary(validate(data)))
      return ok(result)
    }

    if (action === 'resolver') {
      const text = clean(args.texto)
      if (!text) throw new Error('informe texto')
      if (!existsSync(todoFile)) throw new Error('TODO.md não existe')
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
      const result = writeResult(data.todo, todo, { resolvido: item })
      if (args.dry_run !== true) {
        await writeAtomic(todoFile, todo)
        Object.assign(result, validationSummary(validate(await load(data.main))))
      } else Object.assign(result, validationSummary(validate(data)))
      return ok(result)
    }

    if (action === 'limpar') {
      if (!existsSync(todoFile)) return ok({ existe: false, arquivo: `${ARCH_DIR}/TODO.md`, removidos: [], totalRemovidos: 0, semAlteracao: true })
      const lines = linesOf(data.todo)
      const seen = new Set()
      const removidos = []
      const out = []
      for (const line of lines) {
        if (/^\s*-\s+\S/.test(line)) {
          const key = accentless(clean(line.replace(/^\s*-\s*/, '')))
          if (seen.has(key)) {
            removidos.push({ motivo: 'duplicata exata', linha: line.trim() })
            continue
          }
          const ref = /([^\s:()]+\.md):(\d+)/.exec(line)
          if (ref) {
            let target = path.join(data.main, ref[1])
            if (!existsSync(target) && !ref[1].startsWith(`${ARCH_DIR}/`)) target = path.join(data.arch, ref[1])
            if (!existsSync(target)) {
              removidos.push({ motivo: `${ref[1]}:${ref[2]} não existe`, linha: line.trim() })
              continue
            }
            const count = linesOf(await readFile(target, 'utf8')).length
            const number = Number(ref[2])
            if (!Number.isFinite(number) || number < 1 || number > count) {
              removidos.push({ motivo: `${ref[1]}:${ref[2]} passou do fim do arquivo`, linha: line.trim() })
              continue
            }
          }
          seen.add(key)
        }
        out.push(line)
      }
      const after = out.join('\n').replace(/\n{3,}/g, '\n\n').replace(/\s+$/, '') + '\n'
      const result = writeResult(data.todo, after, { removidos, totalRemovidos: removidos.length, existe: true })
      if (args.dry_run !== true) {
        await writeAtomic(todoFile, after)
        Object.assign(result, validationSummary(validate(await load(data.main))))
      } else Object.assign(result, validationSummary(validate(data)))
      return ok(result)
    }

    throw new Error(`ação inválida: ${args.acao}`)
  })

  tool('arch_diff', 'Mostra o que mudou no workspace em relação ao HEAD, sem alterar nada, com escopo em 02-architect/ e tmp/02-architect/.', {
    arquivo: { type: 'string', description: 'Arquivo ou pasta relativa à raiz ou a 02-architect.' },
    raiz: { type: 'string', description: 'Raiz do projeto.' },
  }, async (args, exec) => {
    const root = rootOf(args, exec)
    const scope = clean(args.arquivo)
      ? [relative(root, inputArchPath({ main: root, arch: path.join(root, ARCH_DIR) }, args.arquivo)).split(path.sep).join('/')]
      : [ARCH_DIR, `${STATE_REL}${path.sep}`]
    try {
      const status = execFileSync('git', ['-C', root, 'status', '--short', '--', ...scope], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })
      const patch = execFileSync('git', ['-C', root, 'diff', '--no-color', '--', ...scope], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })
      const stat = execFileSync('git', ['-C', root, 'diff', '--stat', '--', ...scope], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })
      const linesOut = patch.split('\n')
      const diff = linesOut.length > 600 ? `${linesOut.slice(0, 600).join('\n')}\n… ${linesOut.length - 600} linha(s) omitida(s); refine com arquivo` : patch
      return ok({
        escopo: scope,
        status: status.trim().split('\n').filter(Boolean).slice(0, 40),
        diffstat: stat.trim().split('\n').slice(0, 40),
        diff,
        truncado: linesOut.length > 600,
        aviso: linesOut.length > 600 ? `diff truncado em 600 de ${linesOut.length} linhas; refine com arquivo` : null,
      })
    } catch (error) {
      return ok({ erro: 'git indisponível ou repositório sem HEAD', detalhe: String(error.message) })
    }
  })

  tool('arch_ajuda', 'Imprime a gramática dos tipos e o catálogo completo de comandos /. Com gravar, gera 02-architect/AGENTS.md curto (no máximo ~20 linhas), só regras e comandos, sem índice de pastas. Aceita dry_run.', {
    tipo: { type: 'string', description: 'Tipo do artefato; omitido imprime regras e catálogo.' },
    gravar: { type: 'boolean', description: 'Gera 02-architect/AGENTS.md a partir da mesma fonte da validação.' },
    acao: { type: 'string', description: 'Opcional: "gravar" equivale a gravar:true.' },
    dry_run: { type: 'boolean', description: 'Com gravar, mostra o diff sem gravar.' },
    raiz: { type: 'string', description: 'Raiz do projeto.' },
  }, async (args, exec) => {
    const root = rootOf(args, exec)
    const data = await load(root)
    const tipo = accentless(args.tipo || '').replace(/\s+/g, '-')
    let text
    if (tipo) {
      if (!TYPE_GRAMMAR[tipo]) throw new Error(`tipo inválido: ${args.tipo}; use ${Object.keys(TYPE_GRAMMAR).join(', ')}`)
      text = TYPE_GRAMMAR[tipo]
    } else {
      text = [...HELP_RULES, '', '## Comandos', '', ...COMMANDS.map((item) => `- \`${item.comando}\` — ${item.quando}; usa \`${item.ferramenta}\`.`)].join('\n')
    }
    let arquivo = null
    let extra = {}
    if (args.gravar === true || accentless(args.acao || '').replace(/^--/, '') === 'gravar') {
      if (HELP_RULES.length > 20) throw new Error('AGENTS.md gerado passaria de 20 linhas; ajuste HELP_RULES')
      const file = path.join(data.arch, 'AGENTS.md')
      const before = existsSync(file) ? await readFile(file, 'utf8') : ''
      const after = `${HELP_RULES.join('\n')}\n`
      const diff = diffLines(before, after)
      const mudou = before !== after
      if (mudou && args.dry_run !== true) {
        await mkdir(data.arch, { recursive: true })
        await writeAtomic(file, after)
      }
      arquivo = `${ARCH_DIR}/AGENTS.md`
      extra = { arquivo, diff, mudou, seco: args.dry_run === true, ...(mudou ? {} : { semAlteracao: true }) }
      if (mudou) Object.assign(extra, validationSummary(validate(args.dry_run === true ? data : await load(data.main))))
    }
    return ok({ tipo: tipo || null, texto: text, comandos: COMMANDS, linhas: text.split('\n').length, arquivo, ...extra })
  })

  try {
    const body = readFileSync(skillFile, 'utf8').replace(/^---[\s\S]*?---\s*/, '')
    ctx.skills.register({
      name: '02-architect',
      description: 'Gramática da fase 02-architect: módulos, processos, statements, eventos, queries, entidades, papéis, ui, config e widgets em markdown.',
      source: body,
      content: body,
    })
  } catch (error) {
    ctx.logger?.warn?.(`dhp-02-architect: skill não registrado: ${error.message}`)
  }
}

function normalizeFinding(value) {
  let text = clean(value)
  text = text.replace(/^-\s*\[[ xX]\]\s*/, '')
  text = text.replace(/^-\s+/, '')
  text = text.replace(/^\*\*([^*]+)\*\*\s*[—–-]\s*/, '')
  return clean(text)
}

function reviewUnits(data) {
  const files = []
  const readme = path.join(data.arch, INDEX_FILE)
  if (existsSync(readme)) files.push({ file: readme, lines: linesOf(readFileSync(readme, 'utf8')), id: 'README', tipo: 'indice', peso: null })
  const artifacts = [...data.artifacts].sort((a, b) => {
    const wa = derivedMeta(data, a).peso
    const wb = derivedMeta(data, b).peso
    return wb - wa || repoRel(data, a.file).localeCompare(repoRel(data, b.file))
  })
  for (const art of artifacts) {
    files.push({ file: art.file, lines: art.lines, id: art.id, tipo: art.tipo, peso: derivedMeta(data, art).peso })
  }
  const units = []
  for (const entry of files) {
    const size = 60
    for (let i = 0; i < entry.lines.length; i += size) {
      const inicio = i + 1
      const fim = Math.min(i + size, entry.lines.length)
      const arquivo = repoRel(data, entry.file)
      units.push({
        arquivo,
        inicio,
        fim,
        cursor: `${arquivo}:${inicio}`,
        linhas: [inicio, fim],
        texto: entry.lines.slice(i, i + size).join('\n'),
        id: entry.id,
        tipo: entry.tipo,
        peso: entry.peso,
        derivado: entry.peso !== null,
      })
    }
  }
  return units
}

/** Aplica conteúdo em memória para validar antes de gravar. */
async function withContent(data, file, content) {
  const existing = data.artifacts.find((art) => art.file === file)
  const pathParts = relative(data.arch, file).split(path.sep)
  const modId = existing?.modulo ?? splitNamePrefix(pathParts[0]).id
  const kindId = existing?.tipo ?? splitNamePrefix(pathParts[1]).id
  const parsed = parseArtifact(file, content, modId, kindId)
  const artifacts = existing
    ? data.artifacts.map((art) => (art.file === file ? parsed : art))
    : [...data.artifacts, parsed]
  const clone = { ...data, artifacts, byId: new Map(), idsByKind: new Map(), keys: new Map(), dupes: [] }
  rebuildIndex(clone)
  return clone
}


