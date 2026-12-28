/**
 * @teintinu/dhp-skill-03-prototype
 * Fase 03-prototype: mantém o app único Vite + TypeScript + Bun em `03-prototype/`,
 * com simulador BPM em memória, dados fake, variantes de UI/relatórios e testes Gherkin + bun:test.
 * Lê `01-gather/` e `02-architect/` apenas em modo leitura; grava somente em `03-prototype/` e `tmp/03-prototype/`.
 * Nunca executa git add, git commit, git push ou git tag.
 */
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { mkdir, readdir, readFile, rename, unlink, writeFile } from 'node:fs/promises'
import path from 'node:path'

export const name = 'dhp-03-prototype'
export const inject = ['tools', 'skills', 'workingDirectory']

const GATHER_DIR = '01-gather'
const ARCH_DIR = '02-architect'
const PROTO_DIR = '03-prototype'
const STATE_PARENT = 'tmp'
const STATE_REL = `${STATE_PARENT}/${PROTO_DIR}`
const REVIEW_FILE = 'revisao.json'
const BASELINE_FILE = 'baseline.json'
const EXPORT_FILE = 'export.json'
const MANIFEST_FILE = 'manifest.json'
const CONFIG_FILE = 'prototyping.config.json'
const GENERATED_AGENTS_MARK = '<!-- gerado por proto_ajuda; não edite à mão -->'

const VALID_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*(?:--[a-z0-9]+(?:-[a-z0-9]+)*)?$/
const PROMPT_MARKERS = ['!!', '@@', '##']

const KINDS = {
  type: { folder: 'types', ext: 'ts', manifestKey: 'types', label: 'tipo de domínio (arktype + parse/format)' },
  schema: { folder: 'schema', ext: 'ts', manifestKey: 'schema', label: 'schema TypeScript (arktype + DDL/DML)' },
  query: { folder: 'queries', ext: 'ts', manifestKey: 'queries', label: 'query TypeScript (input/output + SQL)' },
  statement: { folder: 'statements', ext: 'ts', manifestKey: 'statements', label: 'statement TypeScript (input/output + DML)' },
  role: { folder: 'roles', ext: 'yml', manifestKey: 'roles', label: 'papel' },
  scenario: { folder: 'scenarios', ext: 'yml', manifestKey: 'scenarios', label: 'cenário' },
  process: { folder: 'processes', ext: 'yml', manifestKey: 'processes', label: 'processo BPM' },
  screen: { folder: 'screens', ext: 'tsx', manifestKey: 'screens', label: 'tela' },
  report: { folder: 'reports', ext: 'tsx', manifestKey: 'reports', label: 'relatório' },
  component: { folder: 'components', ext: 'tsx', manifestKey: 'components', label: 'componente' },
  feature: { folder: 'features', ext: 'feature', manifestKey: 'features', label: 'cenário Gherkin' },
  test: { folder: 'tests', ext: 'test.ts', manifestKey: 'tests', label: 'teste bun:test' },
}
const KIND_ALIASES = {
  types: 'type', tipo: 'type', tipos: 'type', dominio: 'type',
  ddl: 'schema', schemas: 'schema', tabela: 'schema', arktype: 'schema',
  queries: 'query', consulta: 'query', consultas: 'query', sql: 'query',
  statements: 'statement', dml: 'statement', comando: 'statement', comandos: 'statement', action: 'statement', acao: 'statement',
  roles: 'role', papel: 'role', papeis: 'role',
  scenarios: 'scenario', cenario: 'scenario', cenarios: 'scenario',
  processes: 'process', processo: 'process', processos: 'process',
  screens: 'screen', tela: 'screen', telas: 'screen',
  reports: 'report', relatorio: 'report', relatorios: 'report',
  components: 'component', componente: 'component', componentes: 'component', widget: 'component',
  features: 'feature', gherkin: 'feature',
  tests: 'test', teste: 'test', testes: 'test',
}
const ARCH_KINDS = ['processes', 'statements', 'events', 'queries', 'entities', 'types', 'roles', 'ui', 'config', 'widgets']

const COMMANDS = [
  { comando: '/status', ferramenta: 'proto_status', quando: 'resumo, contagens, cobertura de 02-architect e erros/avisos' },
  { comando: '/pendentes', ferramenta: 'proto_pendentes', quando: 'lista o que de 02-architect/ ainda falta prototipar em 1 chamada (economiza tokens)' },
  { comando: '/listar', ferramenta: 'proto_list', quando: 'lista artefatos por tipo e estado (aprovado, prototipado, por-fazer)' },
  { comando: '/buscar', ferramenta: 'proto_find', quando: 'procura identificador ou texto em 03-prototype/' },
  { comando: '/abrir', ferramenta: 'proto_get', quando: 'lê um artefato de prototipação' },
  { comando: '/origem', ferramenta: 'proto_origin', quando: 'lê artefato de origem em 02-architect/ ou 01-gather/' },
  { comando: '/validar', ferramenta: 'proto_validate', quando: 'valida vínculos 02/01, contratos TS/arktype + SQL/DML, dados fake, órfãos, clones e cobertura' },
  { comando: '/portao', ferramenta: 'proto_validate {portao:true}', quando: 'falha só se a cobertura de 02-architect piorar' },
  { comando: '/grafo', ferramenta: 'proto_graph', quando: 'grafo de rastreabilidade 03-prototype → 02-architect → 01-gather' },
  { comando: '/referencias', ferramenta: 'proto_references', quando: 'lista quem cita um identificador em 03-prototype/' },
  { comando: '/marcas', ferramenta: 'proto_marca', quando: 'lista marcas inline !! @@ ##' },
  { comando: '/concluir-marca', ferramenta: 'proto_marca {acao:"concluir"}', quando: 'remove marcador e comentário preservando texto anterior' },
  { comando: '/todo', ferramenta: 'proto_todo', quando: 'lista o TODO.md livre e opcional' },
  { comando: '/limpar-todo', ferramenta: 'proto_todo {acao:"limpar"}', quando: 'remove duplicatas e referências mortas' },
  { comando: '/diff', ferramenta: 'proto_diff', quando: 'confere alterações em 03-prototype/ por git (leitura)' },
  { comando: '/revisar', ferramenta: 'proto_review {acao:"diagnostico"}', quando: 'diagnóstico paginado com cursor' },
  { comando: '/revisar-arquivo', ferramenta: 'proto_review {acao:"arquivo"}', quando: 'lê faixa de linhas de um arquivo' },
  { comando: '/revisar-diff', ferramenta: 'proto_review {acao:"diff"}', quando: 'revisa só arquivos alterados' },
  { comando: '/registrar', ferramenta: 'proto_review {acao:"registrar"}', quando: 'anexa achado normalizado no TODO.md' },
  { comando: '/revisar-tudo', ferramenta: 'proto_revisao {acao:"iniciar"}', quando: 'grava journal por hash em tmp/03-prototype/revisao.json' },
  { comando: '/diff-revisao', ferramenta: 'proto_revisao {acao:"diff"}', quando: 'mostra só arquivos alterados desde a última revisão' },
  { comando: '/concluir-revisao', ferramenta: 'proto_revisao {acao:"concluir"}', quando: 'atualiza journal e lista alterados por diff real' },
  { comando: '/semear', ferramenta: 'proto_scaffold', quando: 'cria o app único Vite + TypeScript + Bun em 03-prototype/' },
  { comando: '/escrever', ferramenta: 'proto_write', quando: 'grava type (arktype+parse/format), schema, query (TS+SQL), statement (TS+DML), role, scenario, process, screen, report, component, feature ou test' },
  { comando: '/escrever-lote', ferramenta: 'proto_write_lote', quando: 'grava vários artefatos e valida uma vez' },
  { comando: '/patch', ferramenta: 'proto_patch', quando: 'edita trecho exato em um arquivo de 03-prototype/' },
  { comando: '/refs', ferramenta: 'proto_refs', quando: 'lista referências de saída para 02-architect/ e 01-gather/' },
  { comando: '/meta', ferramenta: 'proto_meta', quando: 'mostra prioridade derivada e normaliza blocos legados' },
  { comando: '/aprovar', ferramenta: 'proto_approve', quando: 'aprova ou desaprova protótipo, variante ou caso' },
  { comando: '/config', ferramenta: 'proto_config', quando: 'altera viewport, tela/variante, role, cenário e testcase' },
  { comando: '/exportar', ferramenta: 'proto_export', quando: 'gera snapshot reproduzível em tmp/03-prototype/export.json' },
  { comando: '/ajuda', ferramenta: 'proto_ajuda', quando: 'imprime gramática e catálogo de comandos' },
  { comando: '/gravar-agents', ferramenta: 'proto_ajuda {gravar:true}', quando: 'gera 03-prototype/AGENTS.md curto' },
]

const HELP_RULES = [
  GENERATED_AGENTS_MARK,
  '# 03-prototype',
  '',
  '> protótipo único Vite + TypeScript + Bun com SQLite :memory:, arktype, simulador BPM e Gherkin + bun:test.',
  '- Leia 01-gather/ e 02-architect/ só para consultar; escreva apenas em 03-prototype/ e tmp/03-prototype/.',
  '- Todo artefato de 02-architect/ deve ser coberto em 03-prototype/ com rastreabilidade explícita.',
  '- Sem arquivos `.sql`: `types/*.ts` usa `arktype` + `parse`/`format`/`convert`; `schema/*.ts` usa `arktype` + DDL/DML; `queries/*.ts` e `statements/*.ts` declaram `input`/`output` + SQL em template string (`sql\`...\``).',
  '- Sem migrations aqui nem na fase 02 (migrations só em `05-code/`); cenários (`scenarios/*.yml`) recarregam o SQLite `:memory:` do zero.',
  '- Cliques na UI acionam processos BPM simulados (`src/lib/bpm.ts`) que executam statements DML e expõem variáveis no Inspetor BPM.',
  '- Testes `.feature` (Gherkin) + `bun:test` validam regras, critérios, permissões e processos (nunca software de produção).',
  '- `!!`, `@@` e `##` são marcas inline após texto na mesma linha; cumpra e conclua com /concluir-marca.',
  '- Estado operacional em `tmp/03-prototype/`; revisão incremental por hash sem tocar documentos.',
  '- Prioridade é derivada de 01-gather/; não escreva bloco Importância/Prioridade.',
  '- Leitura: /status /listar /buscar /abrir /origem /validar /portao /grafo /referencias /marcas /todo /diff.',
  '- Revisão/escrita: /revisar /revisar-tudo /diff-revisao /concluir-revisao /semear /escrever /patch /aprovar /config /exportar /ajuda.',
  '- Nunca execute git add, git commit, git push ou git tag sem autorização explícita.',
]

function ok(v) { return JSON.stringify(v, null, 2) }
function clean(t) { return String(t ?? '').replace(/\s+/g, ' ').trim() }
function accentless(t) { return clean(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase() }
function linesOf(t) { return String(t ?? '').replace(/\r\n/g, '\n').split('\n') }
function sha256(t) { return createHash('sha256').update(String(t)).digest('hex') }
function relPath(root, file) { return path.relative(root, file).split(path.sep).join('/') }
function normalizeKind(raw) {
  const k = accentless(raw)
  return KINDS[k] ? k : (KIND_ALIASES[k] ?? null)
}

function projectRootOf(dir) {
  const resolved = path.resolve(dir)
  const base = path.basename(resolved)
  if ([GATHER_DIR, ARCH_DIR, PROTO_DIR].includes(base)) return path.dirname(resolved)
  return resolved
}

function assertInside(root, target) {
  const resolvedRoot = path.resolve(root)
  const resolvedTarget = path.resolve(target)
  const allowed = [path.join(resolvedRoot, PROTO_DIR), path.join(resolvedRoot, STATE_REL)]
  if (!allowed.some((dir) => resolvedTarget === dir || resolvedTarget.startsWith(dir + path.sep))) {
    throw new Error(`escrita fora de ${PROTO_DIR}/ e ${STATE_REL}/ bloqueada: ${relPath(resolvedRoot, resolvedTarget)}`)
  }
}

async function writeAtomic(target, content) {
  await mkdir(path.dirname(target), { recursive: true })
  const tmp = `${target}.tmp-${process.pid}-${Date.now()}-${Math.random().toString(16).slice(2)}`
  await writeFile(tmp, content, 'utf8')
  await rename(tmp, target)
}

async function ensureTmpIgnore(root) {
  const tmpDir = path.join(root, STATE_PARENT)
  await mkdir(tmpDir, { recursive: true })
  const gi = path.join(tmpDir, '.gitignore')
  const current = existsSync(gi) ? await readFile(gi, 'utf8') : ''
  const lines = current ? linesOf(current).filter((l, i, arr) => i < arr.length - 1 || l !== '') : []
  const wanted = ['01-gather/', '02-architect/', '03-prototype/', '04-infrastructure/', '05-code/', 'pipeline/', '.req-backup/']
  let changed = false
  for (const w of wanted) {
    if (!lines.includes(w)) { lines.push(w); changed = true }
  }
  if (changed || !existsSync(gi)) await writeAtomic(gi, `${lines.join('\n')}\n`)
}

function diffLines(before, after) {
  const a = linesOf(before)
  const b = linesOf(after)
  if (a.join('\n') === b.join('\n')) return { mudou: false, inicio: 0, antes: 0, depois: 0 }
  let start = 0
  while (start < a.length && start < b.length && a[start] === b[start]) start++
  let endA = a.length
  let endB = b.length
  while (endA > start && endB > start && a[endA - 1] === b[endB - 1]) { endA--; endB-- }
  return { mudou: true, inicio: start + 1, antes: endA - start, depois: endB - start }
}

function pagedList(items, limit, label) {
  const total = items.length
  const shown = items.slice(0, limit)
  const omitted = Math.max(0, total - shown.length)
  return {
    total,
    itens: shown,
    exibidos: shown.length,
    omitidos: omitted,
    cursor: omitted > 0 ? shown.length : null,
    aviso: omitted > 0 ? `${label}: mostrando ${shown.length} de ${total} itens; avance com cursor=${shown.length} ou aumente limite` : null,
  }
}

function marcaMarker(line) {
  const raw = String(line)
  const trimmedStart = raw.length - raw.trimStart().length
  const commentLead = /^\s*(?:\/\/|#)\s*/.exec(raw)?.[0].length ?? trimmedStart
  let best = null
  for (const marker of PROMPT_MARKERS) {
    let from = 0
    while (true) {
      const at = raw.indexOf(marker, from)
      if (at < 0) break
      from = at + marker.length
      if (at <= trimmedStart) continue
      if (at === commentLead) continue
      if (raw[at - 1] === '`' || raw[at + marker.length] === '`') continue
      const before = raw.slice(0, at).replace(/^\s*(?:\/\/|#)\s*/, '').trim()
      if (!before) continue
      if (marker === '##' && raw.slice(at + 2).startsWith('#')) continue
      if (marker === '!!' && /[a-zA-Z0-9_$)]/.test(raw[at - 1] || '') && /[a-zA-Z0-9_$(]/.test(raw[at + 2] || '')) continue
      const text = raw.slice(at + marker.length).trim()
      if (!text) continue
      if (!best || at < best.index) best = { marker, text, index: at, prefix: raw.slice(0, at) }
    }
  }
  return best
}

function findManualWeight(text) {
  const lines = linesOf(text)
  for (let i = 0; i < lines.length; i++) {
    if (/^\s*```/.test(lines[i])) {
      let j = i + 1
      while (j < lines.length && !/^\s*```/.test(lines[j])) j++
      const block = lines.slice(i + 1, j).join('\n')
      if (/import[aâ]ncia\s*:/i.test(block) && /prioridade\s*:/i.test(block)) return { start: i, end: j }
      i = j
    }
    if (/^\s*\*\*(prioridade|import[aâ]ncia)\.\*\*/i.test(lines[i])) return { start: i, end: i }
  }
  return null
}

function stripManualWeight(text) {
  const lines = linesOf(text)
  const out = []
  let removed = 0
  for (let i = 0; i < lines.length; i++) {
    if (/^\s*```/.test(lines[i])) {
      let j = i + 1
      while (j < lines.length && !/^\s*```/.test(lines[j])) j++
      const block = lines.slice(i + 1, j).join('\n')
      if (j < lines.length && /import[aâ]ncia\s*:/i.test(block) && /prioridade\s*:/i.test(block)) {
        removed++
        i = j
        continue
      }
    }
    if (/^\s*\*\*(prioridade|import[aâ]ncia)\.\*\*/i.test(lines[i])) { removed++; continue }
    out.push(lines[i])
  }
  return { text: out.join('\n').replace(/\n{3,}/g, '\n\n'), removed }
}

function gitCommit(root) {
  try {
    return execFileSync('git', ['-C', root, 'rev-parse', '--short', 'HEAD'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim()
  } catch {
    return null
  }
}

async function walkFiles(dir, out = [], ignore = new Set(['node_modules', 'dist', '.vite', '.git'])) {
  let entries
  try { entries = await readdir(dir, { withFileTypes: true }) } catch { return out }
  for (const entry of entries) {
    if (ignore.has(entry.name) || entry.name.startsWith('.')) continue
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) await walkFiles(full, out, ignore)
    else out.push(full)
  }
  return out
}

function stripOrdinal(seg) { return seg.replace(/^\d+-/, '') }
function normGatherRel(rel) { return rel.split('/').map(stripOrdinal).join('/') }
function ordinalParts(rel) { return rel.split('/').map((s) => (/^(\d+)-/.exec(s) ? Number(/^(\d+)-/.exec(s)[1]) : Number.MAX_SAFE_INTEGER)) }
function compareOrdinal(a, b) {
  const pa = ordinalParts(a)
  const pb = ordinalParts(b)
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? Number.MAX_SAFE_INTEGER) - (pb[i] ?? Number.MAX_SAFE_INTEGER)
    if (d !== 0) return d
  }
  return a.localeCompare(b)
}

async function scanGather(root) {
  const dir = path.join(root, GATHER_DIR)
  const out = { exists: existsSync(dir), ids: new Set(), features: [], rules: [], criteria: [], scenarios: [], blocks: new Map() }
  if (!out.exists) return out
  const files = (await walkFiles(dir)).filter((f) => f.endsWith('.md'))
  files.sort((a, b) => compareOrdinal(relPath(dir, a), relPath(dir, b)))
  for (const file of files) {
    const rel = relPath(dir, file)
    if (['AGENTS.md', 'TODO.md'].includes(path.basename(file))) continue
    const norm = normGatherRel(rel)
    if (!/^(product|features|domain|criteria|rules)\//.test(norm)) continue
    const text = await readFile(file, 'utf8')
    const lines = linesOf(text)
    let fenced = false
    for (let i = 0; i < lines.length; i++) {
      if (/^\s*```/.test(lines[i])) { fenced = !fenced; continue }
      if (fenced) continue
      const m = /^(#{1,2})\s+`([^`]+)`/.exec(lines[i])
      if (!m) continue
      const id = m[2]
      if (out.ids.has(id)) continue
      out.ids.add(id)
      const entry = { id, arquivo: `${GATHER_DIR}/${rel}`, linha: i + 1, corpo: text }
      out.blocks.set(id, entry)
      if (norm.startsWith('features/') && !norm.startsWith('features/integrations/')) out.features.push(entry)
      else if (norm.startsWith('rules/')) out.rules.push(entry)
      else if (norm.startsWith('criteria/')) out.criteria.push(entry)
      else if (norm.startsWith('domain/scenarios/') || norm.startsWith('domain/cenarios/')) out.scenarios.push(entry)
    }
  }
  out.features.forEach((f, idx) => { f.posicao = idx + 1; f.peso = Math.max(1, out.features.length - idx) })
  return out
}

function parseEntityFields(text) {
  const fields = new Set()
  const lines = linesOf(text)
  let inFields = false
  for (const line of lines) {
    if (/^##\s+campos/i.test(line)) { inFields = true; continue }
    if (inFields && /^##\s+/.test(line)) break
    if (!inFields) continue
    const m = /^\|\s*`([^`]+)`\s*\|/.exec(line)
    if (m) fields.add(m[1])
  }
  return fields
}

async function scanArch(root) {
  const dir = path.join(root, ARCH_DIR)
  const out = { exists: existsSync(dir), ids: new Set(), byId: new Map(), byKind: new Map(ARCH_KINDS.map((k) => [k, []])), entityFields: new Map(), artifacts: [] }
  if (!out.exists) return out
  for (const mod of await readdir(dir, { withFileTypes: true })) {
    if (!mod.isDirectory() || mod.name.startsWith('.')) continue
    const modId = mod.name.replace(/^\d+-/, '')
    for (const kindEntry of await readdir(path.join(dir, mod.name), { withFileTypes: true })) {
      if (!kindEntry.isDirectory()) continue
      const kindId = kindEntry.name.replace(/^\d+-/, '')
      if (!out.byKind.has(kindId)) continue
      const kindDir = path.join(dir, mod.name, kindEntry.name)
      for (const file of (await readdir(kindDir)).filter((f) => f.endsWith('.md') && f !== 'README.md').sort()) {
        const full = path.join(kindDir, file)
        const text = await readFile(full, 'utf8')
        const m = /^#\s+`([^`]+)`/m.exec(text)
        const id = m ? m[1] : path.basename(file, '.md').replace(/^\d+-/, '')
        const featMatch = /\*\*features\.\*\*\s*(.+)$/im.exec(text)
        const features = featMatch ? [...featMatch[1].matchAll(/`([^`]+)`/g)].map((x) => x[1]) : []
        const entry = { id, modulo: modId, tipo: kindId, arquivo: `${ARCH_DIR}/${mod.name}/${kindEntry.name}/${file}`, corpo: text, features }
        out.ids.add(id)
        out.byId.set(id, entry)
        out.byKind.get(kindId).push(entry)
        out.artifacts.push(entry)
        if (kindId === 'entities') out.entityFields.set(id, parseEntityFields(text))
      }
    }
  }
  return out
}

function extractYamlList(text, key) {
  const out = []
  const lines = linesOf(text)
  const re = new RegExp(`^${key}\\s*:\\s*(.*)$`, 'i')
  for (let i = 0; i < lines.length; i++) {
    const m = re.exec(lines[i].trim())
    if (!m) continue
    const inline = clean(m[1]).replace(/^\[|\]$/g, '')
    if (inline) {
      for (const part of inline.split(/[\s,]+/).map((s) => s.replace(/^['"`]|['"`]$/g, '')).filter(Boolean)) out.push(part)
    } else {
      for (let j = i + 1; j < lines.length; j++) {
        const sub = /^\s+-\s+(.+)$/.exec(lines[j])
        if (!sub) break
        out.push(clean(sub[1]).replace(/^['"`]|['"`]$/g, ''))
      }
    }
  }
  return [...new Set(out)]
}

function extractScenarioFields(text) {
  const fields = []
  const lines = linesOf(text)
  let inDados = false
  let dadosIndent = -1
  for (const line of lines) {
    const m = /^(\s*)dados\s*:\s*$/.exec(line)
    if (m) { inDados = true; dadosIndent = m[1].length; continue }
    if (!inDados) continue
    if (!line.trim() || line.trim().startsWith('#')) continue
    const indent = line.length - line.trimStart().length
    if (indent <= dadosIndent) break
    if (indent === dadosIndent + 2) {
      const k = /^\s*([a-zA-Z0-9_-]+)\s*:/.exec(line)
      if (k) fields.push(k[1])
    }
  }
  return fields
}

function extractRefs(kind, text) {
  const archRefs = []
  const gatherRefs = []
  const roleRefs = []
  const addIds = (arr, raw) => {
    for (const tok of String(raw || '').split(/[\s,]+/).map((s) => s.replace(/^['"`@]|['"`]$/g, '')).filter(Boolean)) {
      if (/^[a-z0-9][a-z0-9-]*$/.test(tok)) arr.push(tok)
    }
  }
  const lines = linesOf(text)
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    const archCmt = /@arch\s+(.+)$/i.exec(line)
    if (archCmt) addIds(archRefs, archCmt[1])
    const gatherCmt = /@gather\s+(.+)$/i.exec(line)
    if (gatherCmt) addIds(gatherRefs, gatherCmt[1])
    const rolesCmt = /@roles?\s+(.+)$/i.exec(line)
    if (rolesCmt) addIds(roleRefs, rolesCmt[1])
    for (const m of line.matchAll(/@arch:([a-z0-9][a-z0-9-]*)/gi)) archRefs.push(m[1])
    for (const m of line.matchAll(/@gather:([a-z0-9][a-z0-9-]*)/gi)) gatherRefs.push(m[1])
    for (const m of line.matchAll(/@role:([a-z0-9][a-z0-9-]*)/gi)) roleRefs.push(m[1])
  }
  if (['role', 'scenario', 'process'].includes(kind)) {
    for (const id of extractYamlList(text, 'origem02')) archRefs.push(id)
    for (const id of extractYamlList(text, 'entidade')) archRefs.push(id)
    for (const id of extractYamlList(text, 'statement')) archRefs.push(id)
    for (const id of extractYamlList(text, 'query')) archRefs.push(id)
    for (const id of extractYamlList(text, 'evento')) archRefs.push(id)
    for (const id of extractYamlList(text, 'esperaEvento')) archRefs.push(id)
    for (const id of extractYamlList(text, 'origem01')) gatherRefs.push(id)
    for (const id of extractYamlList(text, 'features')) gatherRefs.push(id)
    for (const id of extractYamlList(text, 'papeis')) roleRefs.push(id)
    for (const id of extractYamlList(text, 'role')) roleRefs.push(id)
  }
  return {
    arch: [...new Set(archRefs)],
    gather: [...new Set(gatherRefs)],
    roles: [...new Set(roleRefs)],
  }
}

function summarizeArtifact(kind, text) {
  const lines = linesOf(text)
  for (const line of lines) {
    const t = line.trim()
    if (!t) continue
    if (t.startsWith('//') && !/^\/\/\s*@(arch|gather|roles?)/i.test(t)) return clean(t.replace(/^\/\/\s*/, ''))
    if (t.startsWith('--') && !/^--\s*@(arch|gather|roles?)/i.test(t)) return clean(t.replace(/^--\s*/, ''))
    if (/^(titulo|nome|resumo)\s*:\s*(.+)$/i.test(t)) return clean(t.replace(/^[^:]+:\s*/, ''))
    if (/^Feature\s*:\s*(.+)$/i.test(t)) return clean(t.replace(/^Feature\s*:\s*/i, ''))
    if (/describe\(['"`]([^'"`]+)['"`]/.test(t)) return clean(/describe\(['"`]([^'"`]+)['"`]/.exec(t)[1])
  }
  return ''
}

function readProtoConfig(protoDir) {
  const file = path.join(protoDir, CONFIG_FILE)
  const fallback = {
    project: path.basename(path.dirname(protoDir)),
    size: 'desktop',
    sizes: { mobile: { width: 390, height: 844 }, tablet: { width: 834, height: 1024 }, desktop: { width: 1280, height: 820 } },
    prototype: 'inicial',
    variant: 'padrao',
    role: null,
    scenario: null,
    testCase: null,
    approved: {},
  }
  if (!existsSync(file)) return fallback
  try { return { ...fallback, ...JSON.parse(readFileSync(file, 'utf8')) } } catch { return fallback }
}

async function load(root) {
  const main = projectRootOf(root)
  const proto = path.join(main, PROTO_DIR)
  const gather = await scanGather(main)
  const arch = await scanArch(main)
  const config = readProtoConfig(proto)
  const artifacts = []
  const marcas = []
  const rawSqlFiles = []
  const migrationFiles = []
  const todoFile = path.join(proto, 'TODO.md')
  const todo = existsSync(todoFile) ? await readFile(todoFile, 'utf8') : ''

  if (existsSync(proto)) {
    const dataDir = path.join(proto, 'src', 'data')
    for (const [kind, spec] of Object.entries(KINDS)) {
      const dir = path.join(dataDir, spec.folder)
      if (!existsSync(dir)) continue
      for (const file of (await readdir(dir)).sort()) {
        if (!file.endsWith(`.${spec.ext}`)) continue
        if (spec.ext === 'ts' && file.endsWith('.test.ts')) continue
        const full = path.join(dir, file)
        const id = file.slice(0, -(spec.ext.length + 1))
        const text = await readFile(full, 'utf8')
        const refs = extractRefs(kind, text)
        const summary = summarizeArtifact(kind, text)
        artifacts.push({ kind, id, baseId: id.split('--')[0], variant: id.includes('--') ? id.split('--')[1] : 'padrao', file: full, rel: relPath(main, full), text, lines: linesOf(text), refs, summary })
      }
    }
    const allFiles = await walkFiles(proto)
    for (const full of allFiles) {
      const rel = relPath(main, full)
      if (full.endsWith('.sql')) rawSqlFiles.push(rel)
      if (/(^|\/)migrations?(\/|$)/i.test(rel)) migrationFiles.push(rel)
      if (path.basename(full) === 'AGENTS.md') continue
      if (!/\.(md|ya?ml|tsx?|feature)$/.test(full)) continue
      const text = await readFile(full, 'utf8')
      linesOf(text).forEach((line, idx) => {
        const found = marcaMarker(line)
        if (found) marcas.push({ file: full, rel, line: idx + 1, marker: found.marker, text: found.text })
      })
    }
  }
  return { main, proto, exists: existsSync(proto), gather, arch, config, artifacts, marcas, rawSqlFiles, migrationFiles, todo }
}

function corpusStamp(data) {
  const h = createHash('sha256')
  const files = [...data.artifacts.map((a) => [a.rel, a.text])].sort(([a], [b]) => a.localeCompare(b))
  if (data.todo) files.push([`${PROTO_DIR}/TODO.md`, data.todo])
  for (const [rel, text] of files) h.update(`${rel}\0${text}\0`)
  return { commit: gitCommit(data.main), corpusHash: h.digest('hex').slice(0, 16) }
}

function derivedPriority(data, art) {
  const featureIds = new Set(art.refs.gather)
  for (const archId of art.refs.arch) {
    const a = data.arch.byId.get(archId)
    if (a) for (const f of a.features) featureIds.add(f)
  }
  const known = [...featureIds]
    .map((id) => data.gather.features.find((f) => f.id === id))
    .filter(Boolean)
    .sort((a, b) => a.posicao - b.posicao)
  const top = known[0] || null
  return {
    prioridade: top ? top.posicao : null,
    peso: top ? top.peso : 0,
    derivado: true,
    editavel: false,
    origem: known.map((f) => f.id),
  }
}

function archCoverage(data) {
  const cited = new Set()
  for (const art of data.artifacts) {
    for (const id of art.refs.arch) cited.add(id)
    for (const id of art.refs.roles) cited.add(id)
    for (const a of data.arch.artifacts) {
      if (art.text.includes(a.id)) cited.add(a.id)
    }
  }
  const byModule = {}
  const missing = []
  for (const a of data.arch.artifacts) {
    if (!byModule[a.modulo]) byModule[a.modulo] = { total: 0, cobertos: 0, percentual: 100, faltam: [] }
    byModule[a.modulo].total++
    if (cited.has(a.id)) byModule[a.modulo].cobertos++
    else { byModule[a.modulo].faltam.push(`${a.tipo}/${a.id}`); missing.push(a) }
  }
  for (const entry of Object.values(byModule)) {
    entry.descobertos = entry.faltam.length
    entry.percentual = entry.total ? Math.round((entry.cobertos / entry.total) * 100) : 100
  }
  const total = data.arch.artifacts.length
  const cobertos = total - missing.length
  const percentual = total ? Math.round((cobertos / total) * 100) : 100
  return { total, cobertos, descobertos: missing.length, percentual, faltam: missing.map((a) => `${a.modulo}/${a.tipo}/${a.id}`), porModulo: byModule }
}

const PROD_INFRA_RE = /\b(prisma|mongoose|sequelize|knex|pg\.Pool|mysql2|createConnection|https?:\/\/(?!localhost|127\.0\.0\.1))\b|new\s+Database\(\s*['"`](?!:memory:)[^'"`]+['"`]\s*\)/i
const INLINE_SQL_RE = /\b(SELECT\s+.+\s+FROM|INSERT\s+INTO|UPDATE\s+\w+\s+SET|DELETE\s+FROM)\b/i
const SQL_SELECT_RE = /\bSELECT\b/i
const SQL_WRITE_RE = /\b(INSERT\s+INTO|UPDATE\s+\w+\s+SET|DELETE\s+FROM|REPLACE\s+INTO)\b/i
const SQL_MUTATION_OR_DDL_RE = /\b(INSERT|UPDATE|DELETE|REPLACE|DROP|ALTER|CREATE|ATTACH)\b/i
const SQL_SCHEMA_DDL_RE = /\b(CREATE\s+TABLE|CREATE\s+INDEX|INSERT\s+INTO)\b/i
const SQL_MIGRATION_RE = /\b(ALTER\s+TABLE|DROP\s+TABLE|PRAGMA\s+user_version)\b/i

function extractTemplateLiterals(text) {
  const out = []
  const re = /`([\s\S]*?)`/g
  let m
  while ((m = re.exec(text))) out.push(m[1])
  return out
}

function hasExplicitInputOutput(text) {
  const hasInput = /\binput\s*[:=]|\b(?:type|interface)\s+\w*Input\b/.test(text)
  const hasOutput = /\boutput\s*[:=]|\b(?:type|interface)\s+\w*Output\b/.test(text)
  return { hasInput, hasOutput }
}

function validate(data) {
  const errors = []
  const warnings = []
  const broken = new Map()
  const addBroken = (token, sourceLabel, where) => {
    const key = `${sourceLabel}:${token}`
    if (!broken.has(key)) broken.set(key, { token, sourceLabel, where: [] })
    broken.get(key).where.push(where)
  }

  for (const rel of data.rawSqlFiles ?? []) {
    errors.push(`${rel}: não use arquivos .sql em ${PROTO_DIR}/; escreva em TypeScript (.ts) com arktype e SQL em template strings (\`sql\`...\`\`)`)
  }
  for (const rel of data.migrationFiles ?? []) {
    errors.push(`${rel}: migrations não pertencem à fase ${PROTO_DIR} (banco é SQLite :memory: recriado por cenário); migrations só na fase 05-code`)
  }

  const allScreenReportText = data.artifacts.filter((a) => a.kind === 'screen' || a.kind === 'report').map((a) => a.text).join('\n')
  const roleIds = new Set([...data.artifacts.filter((a) => a.kind === 'role').map((a) => a.id), ...(data.arch.byKind.get('roles') ?? []).map((r) => r.id)])

  for (const art of data.artifacts) {
    // 1. Referências quebradas a 02-architect e 01-gather (agregadas por causa raiz)
    if (data.arch.exists) {
      for (const id of art.refs.arch) {
        if (!data.arch.ids.has(id)) addBroken(id, ARCH_DIR, art.rel)
      }
      for (const r of art.refs.roles) {
        if (!roleIds.has(r) && !data.arch.ids.has(r)) addBroken(r, `${ARCH_DIR}/roles`, art.rel)
      }
    }
    if (data.gather.exists) {
      for (const id of art.refs.gather) {
        if (!data.gather.ids.has(id)) addBroken(id, GATHER_DIR, art.rel)
      }
    }

    // 2. Órfãos e regras de contrato TS + arktype + SQL/DML em template strings
    if ((art.kind === 'screen' || art.kind === 'report') && art.refs.roles.length === 0) {
      errors.push(`${art.rel}: ${KINDS[art.kind].label} sem papel declarado (adicione // @roles <papel>)`)
    }
    if (art.kind === 'process' && !/^\s*gatilho\s*:\s*\S+/m.test(art.text)) {
      errors.push(`${art.rel}: processo BPM sem campo obrigatório \`gatilho:\``)
    }
    if (art.kind === 'component' && !allScreenReportText.includes(art.id)) {
      warnings.push(`${art.rel}: componente \`${art.id}\` ainda não é usado por nenhuma tela ou relatório`)
    }
    if (art.kind === 'type') {
      if (!/['"]arktype['"]|\btype\s*\(/.test(art.text)) {
        errors.push(`${art.rel}: tipo de domínio em ${PROTO_DIR}/ deve declarar validação com \`arktype\` (\`import { type } from 'arktype'\`)`)
      }
      if (!/\bschema\s*[:=]|\bdefineDomainType\s*\(/.test(art.text)) {
        errors.push(`${art.rel}: tipo de domínio deve exportar contrato com \`defineDomainType\` ou \`schema\``)
      }
    }
    if (art.kind === 'schema') {
      const templates = extractTemplateLiterals(art.text).join('\n')
      if (!/['"]arktype['"]|\btype\s*\(/.test(art.text)) {
        errors.push(`${art.rel}: schema em ${PROTO_DIR}/ deve declarar tipos com \`arktype\` (\`import { type } from 'arktype'\`)`)
      }
      if (!SQL_SCHEMA_DDL_RE.test(templates)) {
        errors.push(`${art.rel}: schema precisa conter DDL/DML em template string (\`sql\`CREATE TABLE ...\`\`)`)
      }
      if (SQL_MIGRATION_RE.test(templates)) {
        errors.push(`${art.rel}: migrations (ALTER/DROP TABLE) não pertencem a ${PROTO_DIR}/; migrations só na fase 05-code`)
      }
    }
    if (art.kind === 'query') {
      const templates = extractTemplateLiterals(art.text).join('\n')
      const io = hasExplicitInputOutput(art.text)
      if (!io.hasInput || !io.hasOutput) {
        errors.push(`${art.rel}: query TypeScript deve declarar explicitamente \`input\` e \`output\` (com arktype)`)
      }
      if (!SQL_SELECT_RE.test(templates)) {
        errors.push(`${art.rel}: query TypeScript deve conter consulta SELECT em template string (\`sql\`SELECT ...\`\`)`)
      }
      if (SQL_MUTATION_OR_DDL_RE.test(templates)) {
        errors.push(`${art.rel}: query só lê (SELECT); escrita DML pertence a statements/*.ts`)
      }
    }
    if (art.kind === 'statement') {
      const templates = extractTemplateLiterals(art.text).join('\n')
      const io = hasExplicitInputOutput(art.text)
      if (!io.hasInput || !io.hasOutput) {
        errors.push(`${art.rel}: statement TypeScript deve declarar explicitamente \`input\` e \`output\` (com arktype)`)
      }
      if (SQL_MIGRATION_RE.test(templates) || /\bCREATE\s+TABLE\b/i.test(templates)) {
        errors.push(`${art.rel}: DDL fica em schema/*.ts e migrations só na fase 05-code`)
      }
      if (!SQL_WRITE_RE.test(templates)) {
        errors.push(`${art.rel}: statement DML precisa conter INSERT, UPDATE ou DELETE em template string (para leitura use queries/*.ts)`)
      }
    }

    // 3. Dados fake vs entidade de 02-architect
    if (art.kind === 'scenario' && !/^\s*simulacao\s*:\s*true/m.test(art.text)) {
      const entidades = extractYamlList(art.text, 'entidade')
      for (const ent of entidades) {
        const knownFields = data.arch.entityFields.get(ent)
        if (!knownFields || knownFields.size === 0) continue
        for (const f of extractScenarioFields(art.text)) {
          if (!knownFields.has(f)) {
            errors.push(`${art.rel}: campo fake \`${f}\` não existe na entidade \`${ent}\` de ${ARCH_DIR}/ (corrija ou declare simulacao: true)`)
          }
        }
      }
    }

    // 4. Vazamento de banco/infra de produção ou SQL inline na UI (TSX), com allowlist @@
    art.lines.forEach((line, idx) => {
      if (/(^|\s)(não|nunca|sem|proibido|evite)\b/i.test(line)) return
      if (/\?\s*$/.test(line)) return
      const m = marcaMarker(line)
      if (m?.marker === '@@' || /(^|\s)@@/.test(line)) return
      if (PROD_INFRA_RE.test(line)) {
        errors.push(`${art.rel}:${idx + 1}: código de produção/banco persistido/rede real não permitido em ${PROTO_DIR}/ (use SQLite :memory: ou @@ para allowlist)`)
      } else if (['screen', 'report', 'component'].includes(art.kind) && INLINE_SQL_RE.test(line)) {
        errors.push(`${art.rel}:${idx + 1}: SQL inline em ${KINDS[art.kind].label} não permitido; coloque SELECT em queries/*.ts e DML em statements/*.ts`)
      }
    })

    // 5. Bloco manual legado de prioridade
    if (findManualWeight(art.text)) {
      warnings.push(`${art.rel}: bloco manual de Importância/Prioridade; prioridade é derivada de 01-gather/ — use proto_meta normalizar`)
    }
  }

  // 6. Clones/duplicatas no mesmo tipo
  const groups = new Map()
  for (const art of data.artifacts) {
    if (!art.summary) continue
    const key = `${art.kind}\0${accentless(art.summary)}`
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key).push(art)
  }
  for (const grp of groups.values()) {
    for (let i = 0; i < grp.length; i++) {
      for (let j = i + 1; j < grp.length; j++) {
        const a = grp[i]
        const b = grp[j]
        if (a.baseId === b.baseId) continue // variantes do mesmo protótipo são permitidas!
        errors.push(`${a.rel}:1: possível clone de \`${b.id}\` (${a.kind}) em ${b.rel}:1; mesmo resumo — confirme se é duplicata ou variante (\`${a.baseId}--variante\`)`)
      }
    }
  }

  // 7. Agregação de referências quebradas por causa raiz
  for (const item of broken.values()) {
    const uniq = [...new Set(item.where)]
    errors.push(`\`${item.token}\` não existe em ${item.sourceLabel}; citado em: ${uniq.slice(0, 8).join('; ')}${uniq.length > 8 ? ` e mais ${uniq.length - 8}` : ''}`)
  }

  // 8. Cobertura de 02-architect/ agrupada por módulo
  const cov = archCoverage(data)
  for (const [mod, entry] of Object.entries(cov.porModulo)) {
    if (entry.descobertos === 0) continue
    warnings.push(`cobertura: módulo \`${mod}\` ${entry.cobertos}/${entry.total} artefatos de 02 cobertos (${entry.percentual}%); faltam: ${entry.faltam.slice(0, 10).map((x) => `\`${x}\``).join(', ')}`)
  }

  return { errors, warnings, coverage: cov }
}

async function copyAppTemplate(srcDir, destDir, project, force, dryRun, report) {
  const entries = await readdir(srcDir, { withFileTypes: true })
  for (const entry of entries) {
    if (['node_modules', 'dist', '.vite', '.git'].includes(entry.name)) continue
    const from = path.join(srcDir, entry.name)
    const to = path.join(destDir, entry.name)
    if (entry.isDirectory()) {
      await copyAppTemplate(from, to, project, force, dryRun, report)
      continue
    }
    if (existsSync(to) && !force) { report.mantidos.push(entry.name); continue }
    const content = readFileSync(from, 'utf8').replace(/__PROJECT__/g, project)
    const before = existsSync(to) ? await readFile(to, 'utf8') : ''
    if (before === content) { report.mantidos.push(entry.name); continue }
    if (!dryRun) await writeAtomic(to, content)
    report.criados.push(relPath(path.dirname(destDir), to))
  }
}

async function syncManifest(data, dryRun) {
  const file = path.join(data.main, STATE_REL, MANIFEST_FILE)
  const next = { project: data.config.project || path.basename(data.main) }
  for (const spec of Object.values(KINDS)) next[spec.manifestKey] = []
  for (const art of data.artifacts) {
    const key = KINDS[art.kind].manifestKey
    next[key].push({ id: art.id, variant: art.variant, arquivo: art.rel, aprovado: Boolean(data.config.approved?.[art.id]) })
  }
  const content = `${JSON.stringify(next, null, 2)}\n`
  if (!dryRun) {
    await ensureTmpIgnore(data.main)
    await writeAtomic(file, content)
  }
  return next
}

async function snapshotProto(main) {
  const proto = path.join(main, PROTO_DIR)
  const out = {}
  if (!existsSync(proto)) return out
  const files = (await walkFiles(proto)).filter((f) => /\.(md|ya?ml|tsx?|feature|json|sql)$/.test(f))
  for (const full of files.sort()) {
    out[relPath(main, full)] = sha256(await readFile(full, 'utf8'))
  }
  return out
}

function normalizeFinding(raw) {
  return clean(String(raw ?? '').replace(/^-\s*\[[ xX]\]\s*/, '').replace(/^-\s+/, '').replace(/^\*\*([^*]+)\*\*\s*[—–-]\s*/, ''))
}

export function apply(ctx, config = {}) {
  const skillFile = config.skillFile ? new URL(config.skillFile, import.meta.url) : new URL('../SKILL.md', import.meta.url)
  const templateAppDir = new URL('./templates/app/', skillFile)
  const templateTodoFile = new URL('./templates/TODO.md', skillFile)

  const rootOf = (args, exec) => {
    if (args?.raiz) return projectRootOf(args.raiz)
    const session = exec?.agent?.session
    if (session) { try { return projectRootOf(ctx.workingDirectory.get(session)) } catch {} }
    return projectRootOf(process.cwd())
  }

  const compileParams = (spec = {}) => {
    const properties = {}
    const required = []
    for (const [k, v] of Object.entries(spec)) {
      const { required: req, ...rest } = v
      properties[k] = rest
      if (req) required.push(k)
    }
    return { type: 'object', properties, ...(required.length ? { required } : {}), additionalProperties: false }
  }

  const tool = (tname, description, parameters, execute) => ctx.tools.register({
    name: tname,
    description,
    parameters: compileParams(parameters),
    output: { schema: { type: 'string' }, render: (_a, value) => [{ type: 'text', text: String(value) }] },
    execute,
  })

  tool('proto_status', 'Resumo da prototipação: contagens por tipo, aprovações, cobertura de 02-architect/, marcas, erros e avisos.', {
    raiz: { type: 'string', description: 'Raiz do projeto.' },
  }, async (args, exec) => {
    const data = await load(rootOf(args, exec))
    const val = validate(data)
    const porTipo = {}
    for (const k of Object.keys(KINDS)) {
      const items = data.artifacts.filter((a) => a.kind === k)
      porTipo[k] = { total: items.length, aprovados: items.filter((a) => Boolean(data.config.approved?.[a.id])).length }
    }
    return ok({
      ...corpusStamp(data),
      raiz: data.main,
      existe: data.exists,
      total: data.artifacts.length,
      porTipo,
      erros: val.errors.length,
      avisos: val.warnings.length,
      primeirosErros: val.errors.slice(0, 8),
      primeirosAvisos: val.warnings.slice(0, 8),
      cobertura02: val.coverage,
      marcas: data.marcas.length,
    })
  })

  tool('proto_pendentes', 'Lista rapidamente o que de 02-architect/ ainda falta prototipar em 03-prototype/ (economiza tokens sem abrir todos os arquivos).', {
    modulo: { type: 'string', description: 'Filtra por módulo de 02-architect/.' },
    tipo: { type: 'string', description: 'Filtra por tipo de 02-architect/ (ui, processes, statements, queries, entities, types, roles, widgets, events, config).' },
    limite: { type: 'number', description: 'Máximo de pendências (padrão 60).' },
    raiz: { type: 'string', description: 'Raiz do projeto.' },
  }, async (args, exec) => {
    const data = await load(rootOf(args, exec))
    const cov = archCoverage(data)
    let faltam = cov.faltam
    if (args.modulo) faltam = faltam.filter((x) => x.startsWith(`${args.modulo}/`))
    if (args.tipo) faltam = faltam.filter((x) => x.includes(`/${args.tipo}/`))
    return ok({
      ...corpusStamp(data),
      cobertura02: { cobertos: cov.cobertos, total: cov.total, percentual: cov.percentual },
      porModulo: cov.porModulo,
      faltam: pagedList(faltam, Math.min(Number(args.limite) || 60, 200), 'faltam'),
    })
  })

  tool('proto_list', 'Lista artefatos de 03-prototype/ por tipo e estado (aprovado, prototipado).', {
    tipo: { type: 'string', description: 'role, scenario, process, screen, report, component, feature ou test.' },
    estado: { type: 'string', description: 'aprovado ou prototipado.' },
    limite: { type: 'number', description: 'Máximo de itens (padrão 100).' },
    raiz: { type: 'string', description: 'Raiz do projeto.' },
  }, async (args, exec) => {
    const data = await load(rootOf(args, exec))
    const kind = args.tipo ? normalizeKind(args.tipo) : null
    if (args.tipo && !kind) throw new Error(`tipo inválido: ${args.tipo}`)
    let rows = data.artifacts
      .filter((a) => !kind || a.kind === kind)
      .map((a) => ({
        tipo: a.kind,
        id: a.id,
        variante: a.variant,
        arquivo: a.rel,
        estado: data.config.approved?.[a.id] ? 'aprovado' : 'prototipado',
        resumo: a.summary,
        ...derivedPriority(data, a),
      }))
    if (args.estado) rows = rows.filter((r) => r.estado === accentless(args.estado))
    return ok({ ...corpusStamp(data), ...pagedList(rows, Math.min(Number(args.limite) || 100, 300), 'proto_list') })
  })

  tool('proto_find', 'Busca identificador ou texto em 03-prototype/.', {
    termo: { type: 'string', required: true, description: 'Texto ou identificador.' },
    limite: { type: 'number', description: 'Máximo de resultados (padrão 50).' },
    raiz: { type: 'string', description: 'Raiz do projeto.' },
  }, async (args, exec) => {
    const data = await load(rootOf(args, exec))
    const q = accentless(args.termo)
    const hits = []
    for (const art of data.artifacts) {
      art.lines.forEach((line, idx) => {
        if (accentless(line).includes(q)) hits.push({ arquivo: art.rel, linha: idx + 1, tipo: art.kind, id: art.id, trecho: clean(line).slice(0, 140) })
      })
    }
    return ok({ termo: args.termo, ...pagedList(hits, Math.min(Number(args.limite) || 50, 200), 'proto_find') })
  })

  tool('proto_get', 'Lê um artefato de 03-prototype/ pelo tipo e id, ou caminho relativo.', {
    tipo: { type: 'string', description: 'role, scenario, process, screen, report, component, feature ou test.' },
    id: { type: 'string', description: 'Identificador do artefato.' },
    arquivo: { type: 'string', description: 'Caminho relativo à raiz ou a 03-prototype/.' },
    raiz: { type: 'string', description: 'Raiz do projeto.' },
  }, async (args, exec) => {
    const data = await load(rootOf(args, exec))
    let art = null
    if (args.arquivo) {
      const target = path.resolve(data.main, args.arquivo.startsWith(`${PROTO_DIR}/`) ? args.arquivo : path.join(PROTO_DIR, args.arquivo))
      art = data.artifacts.find((a) => a.file === target)
      if (!art && existsSync(target)) {
        return ok({ arquivo: relPath(data.main, target), conteudo: await readFile(target, 'utf8') })
      }
    } else if (args.id) {
      const kind = args.tipo ? normalizeKind(args.tipo) : null
      art = data.artifacts.find((a) => a.id === args.id && (!kind || a.kind === kind))
    }
    if (!art) throw new Error(`artefato não encontrado em ${PROTO_DIR}/`)
    return ok({ tipo: art.kind, id: art.id, arquivo: art.rel, aprovado: Boolean(data.config.approved?.[art.id]), refs: art.refs, conteudo: art.text })
  })

  tool('proto_origin', 'Lê um artefato de origem em 02-architect/ ou 01-gather/ (somente leitura).', {
    id: { type: 'string', required: true, description: 'Identificador em 02-architect/ ou 01-gather/.' },
    raiz: { type: 'string', description: 'Raiz do projeto.' },
  }, async (args, exec) => {
    const data = await load(rootOf(args, exec))
    const a = data.arch.byId.get(args.id)
    if (a) return ok({ fase: ARCH_DIR, id: a.id, modulo: a.modulo, tipo: a.tipo, arquivo: a.arquivo, corpo: a.corpo.slice(0, 8000) })
    const g = data.gather.blocks.get(args.id)
    if (g) return ok({ fase: GATHER_DIR, id: g.id, arquivo: g.arquivo, corpo: g.corpo.slice(0, 8000) })
    throw new Error(`origem não encontrada em ${ARCH_DIR}/ ou ${GATHER_DIR}/: ${args.id}`)
  })

  tool('proto_validate', 'Valida 03-prototype/ (erros de vínculo/órfão/clone/dados fake, avisos de cobertura de 02-architect/ e portão contra tmp/03-prototype/baseline.json).', {
    portao: { type: 'boolean', description: 'Compara cobertura com baseline e falha se piorar.' },
    atualizar_baseline: { type: 'boolean', description: 'Grava a cobertura atual em tmp/03-prototype/baseline.json.' },
    raiz: { type: 'string', description: 'Raiz do projeto.' },
  }, async (args, exec) => {
    const data = await load(rootOf(args, exec))
    const val = validate(data)
    const baseFile = path.join(data.main, STATE_REL, BASELINE_FILE)
    let portaoOk = true
    let baseline = null
    if (existsSync(baseFile)) {
      try { baseline = JSON.parse(await readFile(baseFile, 'utf8')) } catch {}
    }
    if (args.atualizar_baseline === true) {
      await ensureTmpIgnore(data.main)
      baseline = { atualizadoEm: new Date().toISOString(), percentual: val.coverage.percentual, cobertos: val.coverage.cobertos, total: val.coverage.total }
      await writeAtomic(baseFile, `${JSON.stringify(baseline, null, 2)}\n`)
    }
    if (args.portao === true) {
      if (!baseline) {
        await ensureTmpIgnore(data.main)
        baseline = { atualizadoEm: new Date().toISOString(), percentual: val.coverage.percentual, cobertos: val.coverage.cobertos, total: val.coverage.total }
        await writeAtomic(baseFile, `${JSON.stringify(baseline, null, 2)}\n`)
      } else if (val.coverage.percentual < baseline.percentual) {
        portaoOk = false
        val.errors.push(`portão: cobertura de 02-architect caiu de ${baseline.percentual}% para ${val.coverage.percentual}%`)
      }
      if (val.errors.length > 0) portaoOk = false
    }
    return ok({
      ...corpusStamp(data),
      valido: val.errors.length === 0 && portaoOk,
      portao: args.portao === true ? { ok: portaoOk, baseline: `${STATE_REL}/${BASELINE_FILE}`, anterior: baseline?.percentual ?? null, atual: val.coverage.percentual } : null,
      erros: val.errors,
      avisos: val.warnings,
      cobertura: val.coverage,
    })
  })

  tool('proto_graph', 'Grafo de rastreabilidade 03-prototype → 02-architect → 01-gather.', {
    raiz: { type: 'string', description: 'Raiz do projeto.' },
  }, async (args, exec) => {
    const data = await load(rootOf(args, exec))
    const arestas = data.artifacts.map((a) => ({
      origem: `${a.kind}/${a.id}`,
      arquivo: a.rel,
      arch: a.refs.arch,
      gather: a.refs.gather,
      roles: a.refs.roles,
    }))
    return ok({ ...corpusStamp(data), nos: arestas.length, arestas })
  })

  tool('proto_references', 'Lista artefatos de 03-prototype/ que citam um identificador.', {
    id: { type: 'string', required: true, description: 'Identificador procurado.' },
    raiz: { type: 'string', description: 'Raiz do projeto.' },
  }, async (args, exec) => {
    const data = await load(rootOf(args, exec))
    const hits = data.artifacts
      .filter((a) => a.text.includes(args.id) || a.refs.arch.includes(args.id) || a.refs.gather.includes(args.id) || a.refs.roles.includes(args.id))
      .map((a) => ({ tipo: a.kind, id: a.id, arquivo: a.rel }))
    return ok({ id: args.id, total: hits.length, citacoes: hits })
  })

  tool('proto_refs', 'Lista referências de saída (02-architect e 01-gather) de um artefato de 03-prototype/.', {
    id: { type: 'string', required: true, description: 'Identificador do artefato.' },
    raiz: { type: 'string', description: 'Raiz do projeto.' },
  }, async (args, exec) => {
    const data = await load(rootOf(args, exec))
    const art = data.artifacts.find((a) => a.id === args.id)
    if (!art) throw new Error(`artefato não encontrado: ${args.id}`)
    return ok({ id: art.id, arquivo: art.rel, refs: art.refs })
  })

  tool('proto_marca', 'Lista marcas inline (`!!`, `@@`, `##` depois de texto na mesma linha) e conclui preservando o texto anterior.', {
    acao: { type: 'string', description: 'listar (padrão) ou concluir.' },
    arquivo: { type: 'string', description: 'Na ação concluir: caminho relativo.' },
    linha: { type: 'number', description: 'Na ação concluir: número da linha.' },
    dry_run: { type: 'boolean', description: 'Não grava; devolve diff.' },
    raiz: { type: 'string', description: 'Raiz do projeto.' },
  }, async (args, exec) => {
    const data = await load(rootOf(args, exec))
    const action = accentless(args.acao || 'listar')
    if (action === 'listar') {
      return ok({ total: data.marcas.length, itens: data.marcas.map(({ rel, line, marker, text }) => ({ arquivo: rel, linha: line, marcador: marker, marca: text })) })
    }
    if (action !== 'concluir') throw new Error(`ação inválida: ${args.acao}`)
    const target = data.marcas.find((m) => (!args.arquivo || m.rel === args.arquivo || m.rel === `${PROTO_DIR}/${args.arquivo}`) && (!args.linha || m.line === Number(args.linha)))
    if (!target) throw new Error('marca não encontrada')
    assertInside(data.main, target.file)
    const before = await readFile(target.file, 'utf8')
    const lines = linesOf(before)
    const found = marcaMarker(lines[target.line - 1] ?? '')
    if (!found) throw new Error('linha não contém mais marca')
    const prefix = found.prefix.replace(/\s+$/, '')
    if (prefix.trim()) lines[target.line - 1] = prefix
    else lines.splice(target.line - 1, 1)
    const after = `${lines.join('\n').replace(/\n{3,}/g, '\n\n').replace(/\s+$/, '')}\n`
    const diff = diffLines(before, after)
    if (args.dry_run !== true && diff.mudou) await writeAtomic(target.file, after)
    return ok({ arquivo: target.rel, linha: target.line, cumprida: target.text, diff, mudou: diff.mudou, seco: args.dry_run === true })
  })

  tool('proto_todo', 'Lê ou limpa duplicatas e referências arquivo:linha mortas em 03-prototype/TODO.md.', {
    acao: { type: 'string', description: 'listar (padrão) ou limpar.' },
    dry_run: { type: 'boolean', description: 'Não grava; devolve diff.' },
    raiz: { type: 'string', description: 'Raiz do projeto.' },
  }, async (args, exec) => {
    const data = await load(rootOf(args, exec))
    const todoFile = path.join(data.proto, 'TODO.md')
    const action = accentless(args.acao || 'listar')
    if (action === 'listar') return ok({ arquivo: `${PROTO_DIR}/TODO.md`, existe: existsSync(todoFile), conteudo: data.todo })
    if (action !== 'limpar') throw new Error(`ação inválida: ${args.acao}`)
    if (!existsSync(todoFile)) return ok({ arquivo: `${PROTO_DIR}/TODO.md`, removidas: 0, mudou: false, semAlteracao: true })
    const before = data.todo
    const seen = new Set()
    const out = []
    let removed = 0
    for (const line of linesOf(before)) {
      const m = /^\s*-\s*\[[ xX]\]\s*(.+)$/.exec(line)
      if (!m) { out.push(line); continue }
      const norm = accentless(normalizeFinding(m[1]))
      const ref = /`([^`]+):(\d+)`/.exec(line)
      if (ref && !existsSync(path.join(data.main, ref[1]))) { removed++; continue }
      if (seen.has(norm)) { removed++; continue }
      seen.add(norm)
      out.push(line)
    }
    const after = `${out.join('\n').replace(/\n{3,}/g, '\n\n').replace(/\s+$/, '')}\n`
    const diff = diffLines(before, after)
    if (args.dry_run !== true && diff.mudou) { assertInside(data.main, todoFile); await writeAtomic(todoFile, after) }
    return ok({ arquivo: `${PROTO_DIR}/TODO.md`, removidas: removed, diff, mudou: diff.mudou, seco: args.dry_run === true })
  })

  tool('proto_diff', 'Confere alterações em 03-prototype/ via git (somente leitura).', {
    arquivo: { type: 'string', description: 'Arquivo opcional.' },
    raiz: { type: 'string', description: 'Raiz do projeto.' },
  }, async (args, exec) => {
    const root = rootOf(args, exec)
    const target = args.arquivo ? (args.arquivo.startsWith(`${PROTO_DIR}/`) ? args.arquivo : `${PROTO_DIR}/${args.arquivo}`) : PROTO_DIR
    try {
      const status = execFileSync('git', ['-C', root, 'status', '--short', '--', target], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })
      const diff = execFileSync('git', ['-C', root, 'diff', '--no-color', '--', target], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).slice(0, 20000)
      return ok({ alvo: target, status: status.trim(), diff })
    } catch {
      return ok({ alvo: target, status: '', diff: '', aviso: 'repositório git não inicializado' })
    }
  })

  tool('proto_review', 'Revisão de 03-prototype/: diagnostico paginado, lote com cursor arquivo:linha, arquivo por faixa, diff ou registrar no TODO.md.', {
    acao: { type: 'string', description: 'diagnostico (padrão), lote, arquivo, diff ou registrar.' },
    cursor: { type: 'string', description: 'Cursor estável arquivo:linha no lote.' },
    limite: { type: 'number', description: 'Limite de itens/caracteres.' },
    arquivo: { type: 'string', description: 'Arquivo na ação arquivo.' },
    linha: { type: 'number', description: 'Linha inicial na ação arquivo.' },
    limite_linhas: { type: 'number', description: 'Quantidade de linhas (padrão 200).' },
    achados: { type: 'string', description: 'Na ação registrar: um achado por linha.' },
    impacto: { type: 'string', description: 'alto, médio ou baixo.' },
    dry_run: { type: 'boolean', description: 'Na ação registrar: não grava.' },
    raiz: { type: 'string', description: 'Raiz do projeto.' },
  }, async (args, exec) => {
    const data = await load(rootOf(args, exec))
    const action = accentless(args.acao || 'diagnostico')
    if (action === 'diagnostico') {
      const val = validate(data)
      const lim = Math.min(Number(args.limite) || 15, 200)
      const errP = pagedList(val.errors, lim, 'diagnostico erros')
      const warnP = pagedList(val.warnings, lim, 'diagnostico avisos')
      return ok({
        ...corpusStamp(data),
        total: data.artifacts.length,
        erros: errP,
        avisos: warnP,
        cobertura: val.coverage,
        marcas: data.marcas.length,
        truncado: Boolean(errP.aviso || warnP.aviso),
      })
    }
    if (action === 'arquivo') {
      if (!args.arquivo) throw new Error('informe arquivo')
      const full = path.resolve(data.main, args.arquivo.startsWith(`${PROTO_DIR}/`) ? args.arquivo : path.join(PROTO_DIR, args.arquivo))
      if (!existsSync(full)) throw new Error(`arquivo não encontrado: ${args.arquivo}`)
      const lines = linesOf(await readFile(full, 'utf8'))
      const start = Math.max(1, Number(args.linha) || 1)
      const count = Math.min(800, Math.max(1, Number(args.limite_linhas) || 200))
      const slice = lines.slice(start - 1, start - 1 + count)
      return ok({ arquivo: relPath(data.main, full), inicio: start, fim: start + slice.length - 1, totalLinhas: lines.length, texto: slice.join('\n') })
    }
    if (action === 'lote' || action === 'diff') {
      let pool = data.artifacts
      if (action === 'diff') {
        const revPath = path.join(data.main, STATE_REL, REVIEW_FILE)
        const state = existsSync(revPath) ? JSON.parse(await readFile(revPath, 'utf8')) : { arquivos: {} }
        const cur = await snapshotProto(data.main)
        const changed = new Set(Object.keys(cur).filter((k) => state.arquivos?.[k] !== cur[k]))
        pool = pool.filter((a) => changed.has(a.rel))
      }
      const units = []
      for (const art of pool) {
        for (let i = 0; i < art.lines.length; i += 60) {
          const inicio = i + 1
          units.push({ cursor: `${art.rel}:${inicio}`, arquivo: art.rel, inicio, fim: Math.min(i + 60, art.lines.length), texto: art.lines.slice(i, i + 60).join('\n') })
        }
      }
      let startIdx = 0
      if (args.cursor) {
        const idx = units.findIndex((u) => u.cursor === args.cursor)
        if (idx >= 0) startIdx = idx
        else {
          const [cf, cl] = String(args.cursor).split(':')
          const after = units.findIndex((u) => u.arquivo > cf || (u.arquivo === cf && u.inicio >= Number(cl || 1)))
          startIdx = after >= 0 ? after : units.length
        }
      }
      const budget = Math.max(500, Number(args.limite) || 12000)
      const picked = []
      let used = 0
      for (let i = startIdx; i < units.length; i++) {
        if (picked.length && used + units[i].texto.length > budget) break
        picked.push(units[i])
        used += units[i].texto.length
      }
      const nextIdx = startIdx + picked.length
      return ok({
        ...corpusStamp(data),
        totalUnidades: units.length,
        exibidos: picked.length,
        proximoCursor: nextIdx < units.length ? units[nextIdx].cursor : null,
        unidades: picked,
      })
    }
    if (action === 'registrar') {
      const items = String(args.achados ?? '').split(/\r?\n/).map(normalizeFinding).filter(Boolean)
      if (!items.length) throw new Error('informe achados, um por linha')
      const impact = accentless(args.impacto || 'medio') || 'medio'
      const todoFile = path.join(data.proto, 'TODO.md')
      assertInside(data.main, todoFile)
      const before = data.todo || '# TODO\n\n## revisar\n\n## feito\n'
      const known = new Set(linesOf(before).map((l) => accentless(normalizeFinding(l))))
      let after = before
      const added = []
      for (const item of items) {
        if (known.has(accentless(item))) continue
        const line = `- [ ] **${impact}** — ${item}`
        after = after.replace(/(##\s+revisar\s*\n)/i, `$1\n${line}\n`)
        if (after === before && !after.includes(line)) after = `${after.trimEnd()}\n${line}\n`
        known.add(accentless(item))
        added.push(item)
      }
      const diff = diffLines(before, after)
      if (args.dry_run !== true && diff.mudou) await writeAtomic(todoFile, after)
      return ok({ arquivo: `${PROTO_DIR}/TODO.md`, registrados: added.length, diff, mudou: diff.mudou, seco: args.dry_run === true })
    }
    throw new Error(`ação inválida: ${args.acao}`)
  })

  tool('proto_revisao', 'Revisão incremental por hash em tmp/03-prototype/revisao.json sem tocar documentos.', {
    acao: { type: 'string', description: 'iniciar (padrão), reiniciar, estado, diff ou concluir.' },
    dry_run: { type: 'boolean', description: 'Não grava journal.' },
    raiz: { type: 'string', description: 'Raiz do projeto.' },
  }, async (args, exec) => {
    const data = await load(rootOf(args, exec))
    const action = accentless(args.acao || 'iniciar')
    const revFile = path.join(data.main, STATE_REL, REVIEW_FILE)
    const journal = `${STATE_REL}/${REVIEW_FILE}`
    const state = existsSync(revFile) ? JSON.parse(await readFile(revFile, 'utf8')) : null
    const atual = await snapshotProto(data.main)

    if (action === 'iniciar' || action === 'reiniciar') {
      if (state && action !== 'reiniciar') {
        const alterados = Object.keys(atual).filter((k) => state.arquivos?.[k] !== atual[k])
        return ok({ ...corpusStamp(data), jaIniciada: true, journal, alterados, semMutacao: true })
      }
      const next = { versao: 1, iniciadaEm: new Date().toISOString(), arquivos: atual }
      if (args.dry_run !== true) { await ensureTmpIgnore(data.main); await writeAtomic(revFile, `${JSON.stringify(next, null, 2)}\n`) }
      return ok({ ...corpusStamp(data), iniciada: true, seco: args.dry_run === true, total: Object.keys(atual).length, journal, semMutacao: true })
    }
    if (!state) throw new Error('nenhuma revisão em andamento; rode iniciar')
    const alterados = Object.keys(atual).filter((k) => state.arquivos?.[k] !== atual[k])
    const ausentes = Object.keys(state.arquivos ?? {}).filter((k) => !(k in atual))
    if (action === 'estado' || action === 'diff') {
      return ok({ ...corpusStamp(data), journal, total: Object.keys(atual).length, alterados, ausentes })
    }
    if (action === 'concluir') {
      const next = { ...state, concluidaEm: new Date().toISOString(), arquivos: atual }
      if (args.dry_run !== true) await writeAtomic(revFile, `${JSON.stringify(next, null, 2)}\n`)
      return ok({ ...corpusStamp(data), concluida: true, seco: args.dry_run === true, journal, alterados, ausentes })
    }
    throw new Error(`ação inválida: ${args.acao}`)
  })

  tool('proto_scaffold', 'Cria o app único Vite + TypeScript + Bun com simulador BPM em 03-prototype/. Aceita dry_run.', {
    projeto: { type: 'string', description: 'Nome curto do projeto (padrão: nome da pasta raiz).' },
    forcar: { type: 'boolean', description: 'Sobrescreve arquivos existentes.' },
    dry_run: { type: 'boolean', description: 'Mostra o plano sem gravar.' },
    raiz: { type: 'string', description: 'Raiz do projeto.' },
  }, async (args, exec) => {
    const main = rootOf(args, exec)
    const proto = path.join(main, PROTO_DIR)
    const projeto = accentless(args.projeto || path.basename(main)).replace(/[^a-z0-9-]+/g, '-').replace(/^-|-$/g, '') || 'app'
    const report = { destino: PROTO_DIR, projeto, criados: [], mantidos: [], seco: args.dry_run === true }
    await copyAppTemplate(templateAppDir.pathname, proto, projeto, args.forcar === true, args.dry_run === true, report)
    const agentsFile = path.join(proto, 'AGENTS.md')
    if (!existsSync(agentsFile) || args.forcar) {
      if (args.dry_run !== true) await writeAtomic(agentsFile, `${HELP_RULES.join('\n')}\n`)
      report.criados.push(`${PROTO_DIR}/AGENTS.md`)
    }
    const todoFile = path.join(proto, 'TODO.md')
    if (!existsSync(todoFile) || args.forcar) {
      if (args.dry_run !== true) await writeAtomic(todoFile, readFileSync(templateTodoFile, 'utf8'))
      report.criados.push(`${PROTO_DIR}/TODO.md`)
    }
    report.mudou = report.criados.length > 0
    return ok(report)
  })

  tool('proto_write', 'Grava um artefato de prototipação em 03-prototype/src/data/ com escrita atômica, diff e validação. Aceita dry_run.', {
    tipo: { type: 'string', required: true, description: 'type, schema, query, statement, role, scenario, process, screen, report, component, feature ou test.' },
    id: { type: 'string', required: true, description: 'Identificador kebab-case (ou id--variante para tela/relatório).' },
    conteudo: { type: 'string', required: true, description: 'Conteúdo completo do artefato.' },
    dry_run: { type: 'boolean', description: 'Mostra diff sem gravar.' },
    raiz: { type: 'string', description: 'Raiz do projeto.' },
  }, async (args, exec) => {
    const kind = normalizeKind(args.tipo)
    if (!kind) throw new Error(`tipo inválido: ${args.tipo}`)
    if (!VALID_ID.test(args.id)) throw new Error(`identificador inválido: ${args.id}`)
    const data = await load(rootOf(args, exec))
    const spec = KINDS[kind]
    const target = path.join(data.proto, 'src', 'data', spec.folder, `${args.id}.${spec.ext}`)
    assertInside(data.main, target)
    const before = existsSync(target) ? await readFile(target, 'utf8') : ''
    const after = `${String(args.conteudo).replace(/\r\n/g, '\n').trimEnd()}\n`
    const diff = diffLines(before, after)
    if (args.dry_run !== true && diff.mudou) {
      await writeAtomic(target, after)
      await syncManifest(await load(data.main), false)
    }
    const afterData = args.dry_run === true ? data : await load(data.main)
    const val = validate(afterData)
    return ok({
      arquivo: relPath(data.main, target),
      tipo: kind,
      id: args.id,
      diff,
      mudou: diff.mudou,
      seco: args.dry_run === true,
      ...(diff.mudou ? {} : { semAlteracao: true }),
      erros: val.errors.length,
      avisos: val.warnings.length,
      primeirosErros: val.errors.slice(0, 5),
    })
  })

  tool('proto_write_lote', 'Grava vários artefatos de prototipação e valida uma vez. Aceita dry_run.', {
    itens: {
      type: 'array',
      required: true,
      items: {
        type: 'object',
        properties: { tipo: { type: 'string' }, id: { type: 'string' }, conteudo: { type: 'string' } },
        required: ['tipo', 'id', 'conteudo'],
      },
      description: 'Lista de artefatos a gravar.',
    },
    dry_run: { type: 'boolean', description: 'Simula sem gravar.' },
    raiz: { type: 'string', description: 'Raiz do projeto.' },
  }, async (args, exec) => {
    const main = rootOf(args, exec)
    const gravados = []
    for (const item of args.itens ?? []) {
      const kind = normalizeKind(item.tipo)
      if (!kind) throw new Error(`tipo inválido: ${item.tipo}`)
      if (!VALID_ID.test(item.id)) throw new Error(`identificador inválido: ${item.id}`)
      const spec = KINDS[kind]
      const target = path.join(main, PROTO_DIR, 'src', 'data', spec.folder, `${item.id}.${spec.ext}`)
      assertInside(main, target)
      const before = existsSync(target) ? await readFile(target, 'utf8') : ''
      const after = `${String(item.conteudo).replace(/\r\n/g, '\n').trimEnd()}\n`
      const diff = diffLines(before, after)
      if (args.dry_run !== true && diff.mudou) await writeAtomic(target, after)
      gravados.push({ arquivo: relPath(main, target), tipo: kind, id: item.id, diff, mudou: diff.mudou })
    }
    const afterData = await load(main)
    if (args.dry_run !== true) await syncManifest(afterData, false)
    const val = validate(afterData)
    return ok({ seco: args.dry_run === true, total: gravados.length, gravados, erros: val.errors.length, avisos: val.warnings.length, primeirosErros: val.errors.slice(0, 8) })
  })

  tool('proto_patch', 'Substitui trecho exato em um único arquivo de 03-prototype/. Aceita dry_run.', {
    arquivo: { type: 'string', required: true, description: 'Caminho relativo em 03-prototype/.' },
    de: { type: 'string', required: true, description: 'Trecho exato atual.' },
    para: { type: 'string', required: true, description: 'Novo trecho.' },
    dry_run: { type: 'boolean', description: 'Mostra diff sem gravar.' },
    raiz: { type: 'string', description: 'Raiz do projeto.' },
  }, async (args, exec) => {
    const main = rootOf(args, exec)
    const rel = args.arquivo.startsWith(`${PROTO_DIR}/`) ? args.arquivo : `${PROTO_DIR}/${args.arquivo}`
    const target = path.resolve(main, rel)
    assertInside(main, target)
    if (!existsSync(target)) throw new Error(`arquivo não encontrado: ${rel}`)
    const before = await readFile(target, 'utf8')
    if (!before.includes(args.de)) throw new Error(`trecho não encontrado em ${rel}`)
    const after = before.replace(args.de, args.para)
    const diff = diffLines(before, after)
    if (args.dry_run !== true && diff.mudou) await writeAtomic(target, after)
    const val = validate(await load(main))
    return ok({ arquivo: rel, diff, mudou: diff.mudou, seco: args.dry_run === true, erros: val.errors.length, avisos: val.warnings.length })
  })

  tool('proto_meta', 'Mostra prioridade derivada de 01-gather/ (não editável) e remove blocos manuais de Importância/Prioridade com normalizar.', {
    acao: { type: 'string', description: 'listar (padrão) ou normalizar.' },
    dry_run: { type: 'boolean', description: 'Na normalização: relata sem gravar.' },
    raiz: { type: 'string', description: 'Raiz do projeto.' },
  }, async (args, exec) => {
    const data = await load(rootOf(args, exec))
    const action = accentless(args.acao || 'listar')
    if (action === 'definir') throw new Error('prioridades em 03-prototype são derivadas de 01-gather/ e não editáveis')
    if (action === 'listar') {
      const itens = data.artifacts.map((a) => ({ arquivo: a.rel, tipo: a.kind, id: a.id, ...derivedPriority(data, a), blocoManual: Boolean(findManualWeight(a.text)) }))
      return ok({ editavel: false, total: itens.length, itens })
    }
    if (action !== 'normalizar') throw new Error(`ação inválida: ${args.acao}`)
    const relatorio = []
    const targets = [...data.artifacts.map((a) => [a.file, a.rel, a.text])]
    const todoFile = path.join(data.proto, 'TODO.md')
    if (existsSync(todoFile)) targets.push([todoFile, `${PROTO_DIR}/TODO.md`, data.todo])
    for (const [file, rel, original] of targets) {
      const { text, removed } = stripManualWeight(original)
      if (!removed) continue
      assertInside(data.main, file)
      if (args.dry_run !== true) await writeAtomic(file, text)
      relatorio.push({ arquivo: rel, removidos: removed, diff: diffLines(original, text) })
    }
    return ok({ acao: 'normalizar', dry_run: args.dry_run === true, arquivos: relatorio.length, removidos: relatorio.reduce((s, r) => s + r.removidos, 0), relatorio, mudou: relatorio.length > 0 })
  })

  tool('proto_approve', 'Marca ou desmarca aprovação de tela, relatório, variante ou caso em prototyping.config.json.', {
    id: { type: 'string', required: true, description: 'Identificador (ex.: inicial ou checkout--v2).' },
    aprovado: { type: 'boolean', description: 'true (padrão) aprova; false desaprova.' },
    dry_run: { type: 'boolean', description: 'Não grava.' },
    raiz: { type: 'string', description: 'Raiz do projeto.' },
  }, async (args, exec) => {
    const data = await load(rootOf(args, exec))
    const cfgFile = path.join(data.proto, CONFIG_FILE)
    assertInside(data.main, cfgFile)
    const next = { ...data.config, approved: { ...(data.config.approved ?? {}) } }
    if (args.aprovado === false) delete next.approved[args.id]
    else next.approved[args.id] = true
    const before = existsSync(cfgFile) ? await readFile(cfgFile, 'utf8') : ''
    const after = `${JSON.stringify(next, null, 2)}\n`
    const diff = diffLines(before, after)
    if (args.dry_run !== true && diff.mudou) {
      await writeAtomic(cfgFile, after)
      await syncManifest(await load(data.main), false)
    }
    return ok({ id: args.id, aprovado: args.aprovado !== false, diff, mudou: diff.mudou, seco: args.dry_run === true })
  })

  tool('proto_config', 'Lê ou altera viewport, protótipo, variante, role, cenário e testcase em prototyping.config.json.', {
    size: { type: 'string', description: 'mobile, tablet ou desktop.' },
    prototype: { type: 'string', description: 'Protótipo ativo.' },
    variant: { type: 'string', description: 'Variante ativa.' },
    role: { type: 'string', description: 'Papel ativo.' },
    scenario: { type: 'string', description: 'Cenário ativo.' },
    caso: { type: 'string', description: 'TestCase ativo.' },
    dry_run: { type: 'boolean', description: 'Não grava.' },
    raiz: { type: 'string', description: 'Raiz do projeto.' },
  }, async (args, exec) => {
    const data = await load(rootOf(args, exec))
    const cfgFile = path.join(data.proto, CONFIG_FILE)
    assertInside(data.main, cfgFile)
    const next = { ...data.config }
    if (args.size !== undefined) next.size = args.size
    if (args.prototype !== undefined) next.prototype = args.prototype
    if (args.variant !== undefined) next.variant = args.variant
    if (args.role !== undefined) next.role = args.role || null
    if (args.scenario !== undefined) next.scenario = args.scenario || null
    if (args.caso !== undefined) next.testCase = args.caso || null
    const before = existsSync(cfgFile) ? await readFile(cfgFile, 'utf8') : ''
    const after = `${JSON.stringify(next, null, 2)}\n`
    const diff = diffLines(before, after)
    if (args.dry_run !== true && diff.mudou) await writeAtomic(cfgFile, after)
    return ok({ arquivo: `${PROTO_DIR}/${CONFIG_FILE}`, config: next, diff, mudou: diff.mudou, seco: args.dry_run === true })
  })

  tool('proto_export', 'Exporta snapshot reproduzível do protótipo e aprovações em tmp/03-prototype/export.json para a fase 05-code. Aceita dry_run.', {
    dry_run: { type: 'boolean', description: 'Relata sem gravar.' },
    raiz: { type: 'string', description: 'Raiz do projeto.' },
  }, async (args, exec) => {
    const data = await load(rootOf(args, exec))
    const val = validate(data)
    const manifest = await syncManifest(data, args.dry_run === true)
    const payload = {
      geradoEm: new Date().toISOString(),
      ...corpusStamp(data),
      valido: val.errors.length === 0,
      cobertura02: val.coverage,
      config: data.config,
      manifest,
      artefatos: data.artifacts.map((a) => ({ tipo: a.kind, id: a.id, variante: a.variant, arquivo: a.rel, refs: a.refs, aprovado: Boolean(data.config.approved?.[a.id]) })),
    }
    const outFile = path.join(data.main, STATE_REL, EXPORT_FILE)
    assertInside(data.main, outFile)
    if (args.dry_run !== true) {
      await ensureTmpIgnore(data.main)
      await writeAtomic(outFile, `${JSON.stringify(payload, null, 2)}\n`)
    }
    return ok({ arquivo: `${STATE_REL}/${EXPORT_FILE}`, seco: args.dry_run === true, totalArtefatos: data.artifacts.length, valido: payload.valido, cobertura02: val.coverage.percentual })
  })

  tool('proto_ajuda', 'Imprime catálogo de comandos e regras da fase 03-prototype; gravar=true gera 03-prototype/AGENTS.md curto.', {
    gravar: { type: 'boolean', description: 'Gera 03-prototype/AGENTS.md curto (<=20 linhas).' },
    dry_run: { type: 'boolean', description: 'Mostra diff sem gravar.' },
    raiz: { type: 'string', description: 'Raiz do projeto.' },
  }, async (args, exec) => {
    const text = `${HELP_RULES.join('\n')}\n`
    let extra = {}
    if (args.gravar === true) {
      const main = rootOf(args, exec)
      const file = path.join(main, PROTO_DIR, 'AGENTS.md')
      assertInside(main, file)
      const before = existsSync(file) ? await readFile(file, 'utf8') : ''
      const diff = diffLines(before, text)
      if (args.dry_run !== true && diff.mudou) await writeAtomic(file, text)
      extra = { arquivo: `${PROTO_DIR}/AGENTS.md`, diff, mudou: diff.mudou, seco: args.dry_run === true }
    }
    return ok({ texto: text, linhas: HELP_RULES.length, comandos: COMMANDS, ...extra })
  })

  try {
    const body = readFileSync(skillFile, 'utf8').replace(/^---[\s\S]*?---\s*/, '')
    ctx.skills.register({
      name: '03-prototype',
      description: 'Fase 03-prototype: protótipo navegável Vite + TypeScript + Bun com simulador BPM e testes Gherkin + bun:test.',
      source: body,
      content: body,
    })
  } catch (error) {
    ctx.logger?.warn?.(`dhp-03-prototype: skill não registrado: ${error.message}`)
  }
}
