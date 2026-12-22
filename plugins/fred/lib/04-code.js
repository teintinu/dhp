/**
 * @teintinu/dhp-skill-04-code
 * Fase 04-code: transforma `01-gather/` + `02-architect/` + `03-prototype/` em implementação
 * executável, testada e rastreável em `04-code/`, conduzida por time Scrum de agentes LLM em paralelo,
 * com documento de arquitetura técnica, submodules por subprojeto e workflows alpha/beta/prod + A/B.
 * Lê 01/02/03 apenas em modo leitura; grava somente em `04-code/` e `tmp/04-code/`.
 * As ferramentas code_* nunca executam git add, git commit, git push ou git tag.
 */
import { execFileSync, spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { mkdir, readdir, readFile, rename, writeFile } from 'node:fs/promises'
import path from 'node:path'

export const name = 'dhp-04-code'
export const inject = ['tools', 'skills', 'workingDirectory']

const GATHER_DIR = '01-gather'
const ARCH_DIR = '02-architect'
const PROTO_DIR = '03-prototype'
const CODE_DIR = '04-code'
const STATE_PARENT = 'tmp'
const STATE_REL = `${STATE_PARENT}/${CODE_DIR}`
const REVIEW_FILE = 'revisao.json'
const BASELINE_FILE = 'baseline.json'
const INFRA_FILE = 'infrastructure.md'
const INFRA_STATE_FILE = 'infra.json'
const VERSION_FILE = 'VERSION'
const GENERATED_AGENTS_MARK = '<!-- gerado por code_ajuda; não edite à mão -->'

const PROMPT_MARKERS = ['!!', '@@', '##']
const ARCH_KINDS = ['processes', 'statements', 'events', 'queries', 'entities', 'types', 'roles', 'ui', 'config', 'widgets']
const SCRUM_ROLES = ['po', 'sm', 'tech-lead', 'dev-backend', 'dev-frontend', 'dev-mobile', 'dev-dados', 'dev-infra', 'qa', 'sec-review']

const COMMANDS = [
  { comando: '/status', ferramenta: 'code_status', quando: 'resumo de modo (sprint-0/autonomo), versão, infra, subprojetos, backlog, sprint, cobertura 02/03 e erros/avisos' },
  { comando: '/pendentes', ferramenta: 'code_pendentes', quando: 'lista o que de 02-architect/ e 03-prototype/ ainda falta implementar (economiza tokens)' },
  { comando: '/listar', ferramenta: 'code_list', quando: 'lista arquivos e módulos em 04-code/' },
  { comando: '/buscar', ferramenta: 'code_find', quando: 'procura identificador ou texto em 04-code/' },
  { comando: '/abrir', ferramenta: 'code_get', quando: 'lê um arquivo de 04-code/' },
  { comando: '/origem', ferramenta: 'code_origin', quando: 'lê artefato de origem em 01-gather/, 02-architect/ ou 03-prototype/' },
  { comando: '/validar', ferramenta: 'code_validate', quando: 'valida infrastructure.md, versão unificada, vínculos 01/02/03, CQRS/EDA, clones, ondas e cobertura' },
  { comando: '/portao', ferramenta: 'code_validate {portao:true}', quando: 'falha só se a cobertura de 02/03 piorar' },
  { comando: '/grafo', ferramenta: 'code_graph', quando: 'grafo derivado 04-code → 03-prototype → 02-architect → 01-gather' },
  { comando: '/rastreabilidade', ferramenta: 'code_rastreabilidade', quando: 'matriz derivada de cobertura por módulo e artefato' },
  { comando: '/referencias', ferramenta: 'code_references', quando: 'lista quem cita um identificador em 04-code/' },
  { comando: '/refs', ferramenta: 'code_refs', quando: 'lista referências de saída de um arquivo de 04-code/' },
  { comando: '/marcas', ferramenta: 'code_marca', quando: 'lista marcas inline !! @@ ##' },
  { comando: '/concluir-marca', ferramenta: 'code_marca {acao:"concluir"}', quando: 'remove marcador e comentário preservando texto anterior' },
  { comando: '/todo', ferramenta: 'code_todo', quando: 'lista 04-code/TODO.md' },
  { comando: '/limpar-todo', ferramenta: 'code_todo {acao:"limpar"}', quando: 'remove duplicatas e referências mortas' },
  { comando: '/diff', ferramenta: 'code_diff', quando: 'confere alterações em 04-code/ por git (leitura)' },
  { comando: '/revisar', ferramenta: 'code_review {acao:"diagnostico"}', quando: 'diagnóstico paginado com cursor' },
  { comando: '/revisar-arquivo', ferramenta: 'code_review {acao:"arquivo"}', quando: 'lê faixa de linhas' },
  { comando: '/revisar-diff', ferramenta: 'code_review {acao:"diff"}', quando: 'revisa só arquivos alterados' },
  { comando: '/registrar', ferramenta: 'code_review {acao:"registrar"}', quando: 'anexa achado normalizado no TODO.md' },
  { comando: '/revisar-tudo', ferramenta: 'code_revisao {acao:"iniciar"}', quando: 'grava journal por hash em tmp/04-code/revisao.json' },
  { comando: '/diff-revisao', ferramenta: 'code_revisao {acao:"diff"}', quando: 'lista apenas arquivos alterados' },
  { comando: '/concluir-revisao', ferramenta: 'code_revisao {acao:"concluir"}', quando: 'fecha journal e lista diff real' },
  { comando: '/semear', ferramenta: 'code_scaffold', quando: 'cria VERSION, infrastructure.md, subprojetos.json, README, AGENTS e workflows alpha/beta/prod' },
  { comando: '/infra', ferramenta: 'code_infra', quando: 'mostra status do Sprint 0 (infrastructure.md, NFRs de 01, pendências e aprovação)' },
  { comando: '/aprovar-infra', ferramenta: 'code_infra {acao:"aprovar"}', quando: 'aprova infrastructure.md + subprojetos.json por hash e libera sprints autônomas' },
  { comando: '/versao', ferramenta: 'code_versao', quando: 'gerencia versão única SemVer (04-code/VERSION) e sincroniza todos os projetos/packages' },
  { comando: '/subprojetos', ferramenta: 'code_subprojetos', quando: 'gerencia manifesto de submodules git por subprojeto' },
  { comando: '/backlog', ferramenta: 'code_backlog', quando: 'deriva e lista backlog Scrum a partir de 02/03/01' },
  { comando: '/sprint', ferramenta: 'code_sprint', quando: 'planeja ondas paralelas de agentes sem conflito de arquivos e integra resultados (requer /aprovar-infra)' },
  { comando: '/tarefa', ferramenta: 'code_tarefa', quando: 'cria/atualiza tarefa com papel, arquivos exclusivos, dependências e DoD' },
  { comando: '/escrever', ferramenta: 'code_write', quando: 'grava arquivo em 04-code/ com diff e validação' },
  { comando: '/escrever-lote', ferramenta: 'code_write_lote', quando: 'grava vários arquivos e valida uma vez' },
  { comando: '/patch', ferramenta: 'code_patch', quando: 'edita trecho exato em 04-code/' },
  { comando: '/verificar', ferramenta: 'code_verificar', quando: 'executa build e testes declarados nos subprojetos com saída controlada' },
  { comando: '/meta', ferramenta: 'code_meta', quando: 'mostra prioridade derivada e normaliza blocos legados' },
  { comando: '/ajuda', ferramenta: 'code_ajuda', quando: 'imprime regras e catálogo de comandos' },
  { comando: '/gravar-agents', ferramenta: 'code_ajuda {gravar:true}', quando: 'gera 04-code/AGENTS.md curto' },
]

const HELP_RULES = [
  GENERATED_AGENTS_MARK,
  '# 04-code',
  '',
  '> implementação executável por time Scrum de agentes LLM paralelos, com submodules, versão unificada e alpha/beta/prod + A/B.',
  '- Leia 01-gather/, 02-architect/ e 03-prototype/ só para consultar; escreva apenas em 04-code/ e tmp/04-code/.',
  '- Sprint 0: proponha 2–3 opções a partir dos NFRs de 01, registre em 04-code/infrastructure.md + subprojetos.json e aguarde /aprovar-infra.',
  '- Versão única (lockstep SemVer): 04-code/VERSION é a fonte única e todos os projetos/packages devem ter a mesma versão (/versao).',
  '- Após /aprovar-infra, opere em modo autônomo como time Scrum paralelo (PO, SM, Tech Lead, Devs, QA, Sec-Review) sem conflito de arquivos.',
  '- Migrations de banco existem exclusivamente nesta fase; todo código cita origem (@arch/@gather/@proto); query nunca escreve.',
  '- Apenas estado consolidado (sem histórico/changelog nos arquivos; histórico fica no Git) e sem contadores/índices versionados.',
  '- Definition of Done: código + testes passando (/verificar) + /validar sem erro + /portao verde + revisão de integração.',
  '- `!!`, `@@` e `##` são marcas inline após texto na mesma linha; cumpra com /concluir-marca.',
  '- Estado operacional em `tmp/04-code/`; revisão incremental por hash sem tocar documentos.',
  '- Leitura: /status /pendentes /infra /versao /listar /buscar /abrir /origem /validar /portao /grafo /rastreabilidade /marcas /todo /diff.',
  '- Scrum e escrita: /semear /aprovar-infra /subprojetos /backlog /sprint /tarefa /escrever /patch /verificar /revisar /ajuda.',
  '- Na fase 04 o time/agente opera Git de modo independente (worktrees, branches, add, commit, push, tags), mas SEMPRE cria o PR e aplica/mergea o PR para registrar cada mudança no histórico do GitHub.',
  '- As ferramentas code_* nunca executam git add, git commit, git push ou git tag.',
]

function ok(v) { return JSON.stringify(v, null, 2) }
function clean(t) { return String(t ?? '').replace(/\s+/g, ' ').trim() }
function accentless(t) { return clean(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase() }
function linesOf(t) { return String(t ?? '').replace(/\r\n/g, '\n').split('\n') }
function sha256(t) { return createHash('sha256').update(String(t)).digest('hex') }
function relPath(root, file) { return path.relative(root, file).split(path.sep).join('/') }

function projectRootOf(dir) {
  const resolved = path.resolve(dir)
  const base = path.basename(resolved)
  if ([GATHER_DIR, ARCH_DIR, PROTO_DIR, CODE_DIR].includes(base)) return path.dirname(resolved)
  return resolved
}

function assertInside(root, target) {
  const resolvedRoot = path.resolve(root)
  const resolvedTarget = path.resolve(target)
  const allowed = [path.join(resolvedRoot, CODE_DIR), path.join(resolvedRoot, STATE_REL)]
  if (!allowed.some((dir) => resolvedTarget === dir || resolvedTarget.startsWith(dir + path.sep))) {
    throw new Error(`escrita fora de ${CODE_DIR}/ e ${STATE_REL}/ bloqueada: ${relPath(resolvedRoot, resolvedTarget)}`)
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
  const wanted = ['01-gather/', '02-architect/', '03-prototype/', '04-code/', 'pipeline/', '.req-backup/']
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
    aviso: omitted > 0 ? `${label}: mostrando ${shown.length} de ${total} itens; avance com cursor=${shown.length}` : null,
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
      if (at <= trimmedStart || at === commentLead) continue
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
      if (j < lines.length && /import[aâ]ncia\s*:/i.test(block) && /prioridade\s*:/i.test(block)) { removed++; i = j; continue }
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

async function walkFiles(dir, out = [], ignore = new Set(['node_modules', 'dist', 'build', 'target', '.git', '.vite'])) {
  let entries
  try { entries = await readdir(dir, { withFileTypes: true }) } catch { return out }
  for (const entry of entries) {
    if (ignore.has(entry.name) || (entry.name.startsWith('.') && entry.name !== '.github')) continue
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) await walkFiles(full, out, ignore)
    else out.push(full)
  }
  return out
}

function normGatherRel(rel) { return rel.split('/').map((s) => s.replace(/^\d+-/, '')).join('/') }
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
  const out = { exists: existsSync(dir), ids: new Set(), features: [], rules: [], criteria: [], blocks: new Map() }
  if (!out.exists) return out
  const files = (await walkFiles(dir)).filter((f) => f.endsWith('.md'))
  files.sort((a, b) => compareOrdinal(relPath(dir, a), relPath(dir, b)))
  for (const file of files) {
    const rel = relPath(dir, file)
    if (['AGENTS.md', 'TODO.md'].includes(path.basename(file))) continue
    const norm = normGatherRel(rel)
    if (!/^(product|features|domain|criteria|rules)\//.test(norm)) continue
    const text = await readFile(file, 'utf8')
    for (const line of linesOf(text)) {
      const m = /^(#{1,2})\s+`([^`]+)`/.exec(line)
      if (!m || out.ids.has(m[2])) continue
      out.ids.add(m[2])
      const entry = { id: m[2], arquivo: `${GATHER_DIR}/${rel}`, corpo: text }
      out.blocks.set(m[2], entry)
      if (norm.startsWith('features/') && !norm.startsWith('features/integrations/')) out.features.push(entry)
      else if (norm.startsWith('rules/')) out.rules.push(entry)
      else if (norm.startsWith('criteria/')) out.criteria.push(entry)
    }
  }
  out.features.forEach((f, idx) => { f.posicao = idx + 1; f.peso = Math.max(1, out.features.length - idx) })
  return out
}

async function scanArch(root) {
  const dir = path.join(root, ARCH_DIR)
  const out = { exists: existsSync(dir), ids: new Set(), byId: new Map(), artifacts: [], modules: new Set() }
  if (!out.exists) return out
  for (const mod of await readdir(dir, { withFileTypes: true })) {
    if (!mod.isDirectory() || mod.name.startsWith('.')) continue
    out.modules.add(mod.name)
    for (const kindEntry of await readdir(path.join(dir, mod.name), { withFileTypes: true })) {
      if (!kindEntry.isDirectory() || !ARCH_KINDS.includes(kindEntry.name)) continue
      const kindDir = path.join(dir, mod.name, kindEntry.name)
      for (const file of (await readdir(kindDir)).filter((f) => f.endsWith('.md') && f !== 'README.md').sort()) {
        const text = await readFile(path.join(kindDir, file), 'utf8')
        const m = /^#\s+`([^`]+)`/m.exec(text)
        const id = m ? m[1] : path.basename(file, '.md')
        const featMatch = /\*\*features\.\*\*\s*(.+)$/im.exec(text)
        const features = featMatch ? [...featMatch[1].matchAll(/`([^`]+)`/g)].map((x) => x[1]) : []
        const entry = { id, modulo: mod.name, tipo: kindEntry.name, arquivo: `${ARCH_DIR}/${mod.name}/${kindEntry.name}/${file}`, corpo: text, features }
        out.ids.add(id)
        out.byId.set(id, entry)
        out.artifacts.push(entry)
      }
    }
  }
  return out
}

async function scanProto(root) {
  const dir = path.join(root, PROTO_DIR, 'src', 'data')
  const out = { exists: existsSync(path.join(root, PROTO_DIR)), ids: new Set(), items: [] }
  if (!existsSync(dir)) return out
  const files = await walkFiles(dir)
  for (const full of files.sort()) {
    if (path.basename(full) === 'manifest.json') continue
    const rel = relPath(root, full)
    const id = path.basename(full).replace(/\.(ya?ml|tsx?|feature|test\.ts)$/, '')
    out.ids.add(id)
    out.items.push({ id, arquivo: rel, corpo: await readFile(full, 'utf8') })
  }
  return out
}

function extractCodeRefs(text) {
  const arch = []
  const gather = []
  const proto = []
  const tags = { isQuery: false, isStatement: false }
  const add = (arr, raw) => {
    for (const tok of String(raw || '').split(/[\s,]+/).map((s) => s.replace(/^['"`@]|['"`]$/g, '')).filter(Boolean)) {
      if (/^[a-z0-9][a-z0-9-]*$/.test(tok)) arr.push(tok)
    }
  }
  for (const line of linesOf(text)) {
    const a = /@arch\s+(.+)$/i.exec(line)
    if (a) add(arch, a[1])
    const g = /@gather\s+(.+)$/i.exec(line)
    if (g) add(gather, g[1])
    const p = /@proto\s+(.+)$/i.exec(line)
    if (p) add(proto, p[1])
    if (/@query\b/i.test(line)) tags.isQuery = true
    if (/@statement\b/i.test(line)) tags.isStatement = true
  }
  return { arch: [...new Set(arch)], gather: [...new Set(gather)], proto: [...new Set(proto)], ...tags }
}

function readJsonSafe(file, fallback) {
  if (!existsSync(file)) return fallback
  try { return JSON.parse(readFileSync(file, 'utf8')) } catch { return fallback }
}

async function load(root) {
  const main = projectRootOf(root)
  const codeDir = path.join(main, CODE_DIR)
  const gather = await scanGather(main)
  const arch = await scanArch(main)
  const proto = await scanProto(main)
  const files = []
  const marcas = []
  const todoFile = path.join(codeDir, 'TODO.md')
  const todo = existsSync(todoFile) ? await readFile(todoFile, 'utf8') : ''
  const subprojetos = readJsonSafe(path.join(codeDir, 'subprojetos.json'), { subprojetos: [] })
  const scrumDir = path.join(main, STATE_REL, 'scrum')
  const backlog = readJsonSafe(path.join(scrumDir, 'backlog.json'), { historias: [] })
  const sprints = readJsonSafe(path.join(scrumDir, 'sprints.json'), { sprints: [] })

  if (existsSync(codeDir)) {
    const all = await walkFiles(codeDir)
    for (const full of all.sort()) {
      const baseName = path.basename(full)
      if (baseName !== VERSION_FILE && !MANIFEST_NAMES.has(baseName) && !/\.(md|ya?ml|json|toml|gradle|kts|ts|tsx|js|mjs|rs|swift|kt|go|py|sh|feature|sql)$/.test(full)) continue
      const rel = relPath(main, full)
      const text = await readFile(full, 'utf8')
      const lines = linesOf(text)
      const refs = extractCodeRefs(text)
      files.push({ file: full, rel, text, lines, refs })
      if (path.basename(full) !== 'AGENTS.md') {
        lines.forEach((line, idx) => {
          const found = marcaMarker(line)
          if (found) marcas.push({ file: full, rel, line: idx + 1, marker: found.marker, text: found.text })
        })
      }
    }
  }
  return { main, codeDir, scrumDir, exists: existsSync(codeDir), gather, arch, proto, files, marcas, todo, subprojetos, backlog, sprints }
}

function evaluateInfra(data) {
  const infraRel = `${CODE_DIR}/${INFRA_FILE}`
  const doc = data.files.find((f) => f.rel === infraRel)
  const pendencias = []
  if (!doc) {
    pendencias.push(`${infraRel} ausente (rode /semear)`)
  } else {
    doc.lines.forEach((line, idx) => {
      if (/(?::\s*definir\b|\|\s*definir\b)/i.test(line)) {
        pendencias.push(`${infraRel}:${idx + 1}: decisão ainda marcada como "definir"`)
      }
    })
  }
  const subprojetosList = data.subprojetos?.subprojetos ?? []
  if (subprojetosList.length === 0) {
    pendencias.push(`${CODE_DIR}/subprojetos.json sem subprojetos definidos (use /subprojetos)`)
  }
  const infraHash = sha256(`${doc?.text ?? ''}\0${JSON.stringify(subprojetosList)}`).slice(0, 16)

  // Hash da complexidade atual (NFRs de 01 + módulos/artefatos de 02 + itens de 03) para detectar quando a infra precisa ser reavaliada
  const nfrIds = data.gather.rules.map((r) => r.id).sort()
  const modulos = [...data.arch.modules].sort()
  const archIds = data.arch.artifacts.map((a) => `${a.modulo}/${a.tipo}/${a.id}`).sort()
  const protoIds = data.proto.items.map((p) => p.id).sort()
  const escopoHash = sha256(JSON.stringify({ nfrIds, modulos, archIds, protoIds })).slice(0, 16)

  const stateFile = path.join(data.main, STATE_REL, INFRA_STATE_FILE)
  const saved = readJsonSafe(stateFile, null)
  const desatualizada = Boolean(saved?.aprovada && saved?.infraHash !== infraHash)
  const escopoMudou = Boolean(saved?.aprovada && saved?.escopoHash && saved.escopoHash !== escopoHash)
  const prevNfrs = new Set(saved?.nfrIds ?? [])
  const prevModulos = new Set(saved?.modulos ?? [])
  const novosNfrs = escopoMudou ? nfrIds.filter((id) => !prevNfrs.has(id)) : []
  const novosModulos = escopoMudou ? modulos.filter((m) => !prevModulos.has(m)) : []
  const aprovada = Boolean(saved?.aprovada && !desatualizada && !escopoMudou && pendencias.length === 0)
  return {
    modo: aprovada ? 'autonomo' : 'revisao-infra',
    aprovada,
    desatualizada,
    escopoMudou,
    revisaoInfraRecomendada: desatualizada || escopoMudou || !aprovada,
    infraHash,
    escopoHash,
    aprovadaEm: saved?.aprovadaEm ?? null,
    arquivo: infraRel,
    subprojetos: subprojetosList.length,
    pendencias,
    nfrsDe01: data.gather.rules.map((r) => ({ id: r.id, arquivo: r.arquivo })),
    mudancasDeEscopo: escopoMudou ? { novosNfrs, novosModulos } : null,
  }
}

function corpusStamp(data) {
  const h = createHash('sha256')
  for (const f of data.files) h.update(`${f.rel}\0${f.text}\0`)
  return { commit: gitCommit(data.main), corpusHash: h.digest('hex').slice(0, 16) }
}

function computeCoverage(data) {
  const citedArch = new Set()
  const citedProto = new Set()
  const corpus = data.files.filter((f) => !f.rel.startsWith(`${CODE_DIR}/scrum/`) && path.basename(f.file) !== 'AGENTS.md')
  for (const f of corpus) {
    for (const id of f.refs.arch) citedArch.add(id)
    for (const id of f.refs.proto) citedProto.add(id)
  }
  const byModule = {}
  const missingArch = []
  for (const a of data.arch.artifacts) {
    if (!byModule[a.modulo]) byModule[a.modulo] = { total: 0, cobertos: 0, percentual: 100, faltam: [] }
    byModule[a.modulo].total++
    if (citedArch.has(a.id)) byModule[a.modulo].cobertos++
    else { byModule[a.modulo].faltam.push(`${a.tipo}/${a.id}`); missingArch.push(a) }
  }
  for (const entry of Object.values(byModule)) {
    entry.descobertos = entry.faltam.length
    entry.percentual = entry.total ? Math.round((entry.cobertos / entry.total) * 100) : 100
  }
  const totalArch = data.arch.artifacts.length
  const covArch = totalArch - missingArch.length
  const pctArch = totalArch ? Math.round((covArch / totalArch) * 100) : 100

  const missingProto = data.proto.items.filter((p) => !citedProto.has(p.id) && !corpus.some((f) => f.text.includes(p.id)))
  const totalProto = data.proto.items.length
  const covProto = totalProto - missingProto.length
  const pctProto = totalProto ? Math.round((covProto / totalProto) * 100) : 100

  return {
    arch: { total: totalArch, cobertos: covArch, descobertos: missingArch.length, percentual: pctArch, faltam: missingArch.map((a) => `${a.modulo}/${a.tipo}/${a.id}`), porModulo: byModule },
    proto: { total: totalProto, cobertos: covProto, descobertos: missingProto.length, percentual: pctProto, faltam: missingProto.map((p) => p.id) },
    percentual: pctArch,
  }
}

const SEMVER_RE = /^(\d+)\.(\d+)\.(\d+)(?:-(alpha|beta)\.(\d+))?$/

function bumpSemver(current, kind) {
  const m = SEMVER_RE.exec(String(current || '').trim())
  if (!m) throw new Error(`versão atual inválida em ${CODE_DIR}/${VERSION_FILE}: "${current}"`)
  let [, maj, min, pat, pre, preNum] = m
  const major = Number(maj)
  const minor = Number(min)
  const patch = Number(pat)
  const k = accentless(kind)
  if (k === 'major') return `${major + 1}.0.0`
  if (k === 'minor') return `${major}.${minor + 1}.0`
  if (k === 'patch') return `${major}.${minor}.${patch + 1}`
  if (k === 'prod' || k === 'release') return `${major}.${minor}.${patch}`
  if (k === 'alpha' || k === 'beta') {
    const nextN = pre === k ? Number(preNum) + 1 : 1
    return `${major}.${minor}.${patch}-${k}.${nextN}`
  }
  throw new Error(`tipo de bump inválido: ${kind} (use patch, minor, major, alpha, beta ou prod)`)
}

function readManifestVersion(baseName, text) {
  if (baseName === 'package.json') {
    try {
      const parsed = JSON.parse(text)
      return typeof parsed.version === 'string' ? parsed.version : null
    } catch { return null }
  }
  if (baseName === 'subprojetos.json') {
    try {
      const parsed = JSON.parse(text)
      return typeof parsed.versao === 'string' ? parsed.versao : null
    } catch { return null }
  }
  if (baseName === 'Cargo.toml' || baseName === 'pyproject.toml') {
    const m = /^\s*version\s*=\s*["']([^"']+)["']/m.exec(text)
    return m ? m[1] : null
  }
  if (baseName === 'pubspec.yaml') {
    const m = /^\s*version\s*:\s*([^\s#]+)/m.exec(text)
    return m ? m[1] : null
  }
  if (baseName === 'build.gradle' || baseName === 'build.gradle.kts') {
    const m = /^\s*(?:version|versionName)\s*(?:=|\s)\s*["']([^"']+)["']/m.exec(text)
    return m ? m[1] : null
  }
  return null
}

function rewriteManifestVersion(baseName, text, nextVersion) {
  if (baseName === 'package.json') {
    const parsed = JSON.parse(text)
    parsed.version = nextVersion
    return `${JSON.stringify(parsed, null, 2)}\n`
  }
  if (baseName === 'subprojetos.json') {
    const parsed = JSON.parse(text)
    parsed.versao = nextVersion
    return `${JSON.stringify(parsed, null, 2)}\n`
  }
  if (baseName === 'Cargo.toml' || baseName === 'pyproject.toml') {
    return text.replace(/^(\s*version\s*=\s*["'])([^"']+)(["'])/m, `$1${nextVersion}$3`)
  }
  if (baseName === 'pubspec.yaml') {
    return text.replace(/^(\s*version\s*:\s*)([^\s#]+)/m, `$1${nextVersion}`)
  }
  if (baseName === 'build.gradle' || baseName === 'build.gradle.kts') {
    return text.replace(/^(\s*(?:version|versionName)\s*(?:=|\s)\s*["'])([^"']+)(["'])/m, `$1${nextVersion}$3`)
  }
  return text
}

const MANIFEST_NAMES = new Set(['package.json', 'subprojetos.json', 'Cargo.toml', 'pyproject.toml', 'pubspec.yaml', 'build.gradle', 'build.gradle.kts'])

async function evaluateVersion(data) {
  const versionFile = path.join(data.codeDir, VERSION_FILE)
  const existe = existsSync(versionFile)
  const versao = existe ? readFileSync(versionFile, 'utf8').trim() : null
  const valida = Boolean(versao && SEMVER_RE.test(versao))
  const sincronizados = []
  const divergentes = []
  if (data.exists) {
    const all = await walkFiles(data.codeDir)
    for (const full of all.sort()) {
      const baseName = path.basename(full)
      if (!MANIFEST_NAMES.has(baseName)) continue
      const text = readFileSync(full, 'utf8')
      const found = readManifestVersion(baseName, text)
      if (found === null) continue
      const rel = relPath(data.main, full)
      if (valida && found === versao) sincronizados.push({ arquivo: rel, versao: found })
      else divergentes.push({ arquivo: rel, versao: found, esperado: versao })
    }
  }
  return {
    arquivo: `${CODE_DIR}/${VERSION_FILE}`,
    existe,
    versao,
    valida,
    sincronizada: valida && divergentes.length === 0,
    sincronizados,
    divergentes,
  }
}

function evaluateVersionSync(data) {
  const versionFile = path.join(data.codeDir, VERSION_FILE)
  const existe = existsSync(versionFile)
  const versao = existe ? readFileSync(versionFile, 'utf8').trim() : null
  const valida = Boolean(versao && SEMVER_RE.test(versao))
  const sincronizados = []
  const divergentes = []
  if (data.exists) {
    for (const f of data.files) {
      const baseName = path.basename(f.file)
      if (!MANIFEST_NAMES.has(baseName)) continue
      const found = readManifestVersion(baseName, f.text)
      if (found === null) continue
      if (valida && found === versao) sincronizados.push({ arquivo: f.rel, versao: found })
      else divergentes.push({ arquivo: f.rel, versao: found, esperado: versao })
    }
  }
  return { arquivo: `${CODE_DIR}/${VERSION_FILE}`, existe, versao, valida, sincronizada: valida && divergentes.length === 0, sincronizados, divergentes }
}

const WRITE_OP_RE = /(?:\b(?:INSERT\s+INTO|UPDATE\s+\w+\s+SET|DELETE\s+FROM|writeFile)\b|\.(?:insert|update|delete|save)\()/i

function validate(data) {
  const errors = []
  const warnings = []
  const broken = new Map()
  const addBroken = (token, sourceLabel, where) => {
    const key = `${sourceLabel}:${token}`
    if (!broken.has(key)) broken.set(key, { token, sourceLabel, where: [] })
    broken.get(key).where.push(where)
  }

  // 1. Documento de infraestrutura e versão única SemVer obrigatórios quando 04-code existe
  if (data.exists) {
    const infraDoc = data.files.find((f) => f.rel === `${CODE_DIR}/${INFRA_FILE}`)
    if (!infraDoc) errors.push(`${CODE_DIR}/${INFRA_FILE} ausente: registre linguagens, infraestrutura, migrations, submodules e estratégia A/B (rode /semear)`)
    const ver = evaluateVersionSync(data)
    if (!ver.existe) {
      errors.push(`${CODE_DIR}/${VERSION_FILE} ausente: versão única SemVer obrigatória para todos os subprojetos/packages (rode /semear ou /versao)`)
    } else if (!ver.valida) {
      errors.push(`${CODE_DIR}/${VERSION_FILE} inválido ("${ver.versao}"): use SemVer X.Y.Z ou X.Y.Z-(alpha|beta).N`)
    } else {
      for (const div of ver.divergentes) {
        errors.push(`${div.arquivo}: versão "${div.versao}" diverge de ${CODE_DIR}/${VERSION_FILE} ("${ver.versao}") — todos os projetos/packages devem compartilhar a mesma versão (rode /versao {acao:"sincronizar"})`)
      }
    }
  }

  // 2. Validação por arquivo
  const sigGroups = new Map()
  for (const f of data.files) {
    if (f.rel.startsWith(`${CODE_DIR}/scrum/`) || f.rel.endsWith('.json')) continue
    if (data.arch.exists) {
      for (const id of f.refs.arch) if (!data.arch.ids.has(id)) addBroken(id, ARCH_DIR, f.rel)
    }
    if (data.gather.exists) {
      for (const id of f.refs.gather) if (!data.gather.ids.has(id)) addBroken(id, GATHER_DIR, f.rel)
    }
    if (data.proto.exists) {
      for (const id of f.refs.proto) if (!data.proto.ids.has(id)) addBroken(id, PROTO_DIR, f.rel)
    }

    // CQRS: @query nunca escreve; @statement deve realizar escrita
    if (f.refs.isQuery && WRITE_OP_RE.test(f.text)) {
      errors.push(`${f.rel}: arquivo marcado como @query contém operação de escrita; query só lê`)
    }
    if (f.refs.isStatement && !WRITE_OP_RE.test(f.text)) {
      warnings.push(`${f.rel}: arquivo marcado como @statement sem operação de escrita detectada`)
    }

    // Bloco manual de prioridade
    if (findManualWeight(f.text)) {
      warnings.push(`${f.rel}: bloco manual de Importância/Prioridade; prioridade é derivada de 01-gather/ — use code_meta normalizar`)
    }

    // Detecção de clones em arquivos de código no mesmo diretório
    if (/\.(ts|tsx|js|mjs|rs|swift|kt|go|py)$/.test(f.rel)) {
      const normalizedBody = f.lines
        .filter((l) => !/^\s*(\/\/|#)/.test(l) && l.trim())
        .map(clean)
        .join('\n')
      if (normalizedBody.length >= 24) {
        const key = `${path.dirname(f.rel)}\0${sha256(normalizedBody)}`
        if (!sigGroups.has(key)) sigGroups.set(key, [])
        sigGroups.get(key).push(f)
      }
    }
  }

  for (const grp of sigGroups.values()) {
    for (let i = 0; i < grp.length; i++) {
      for (let j = i + 1; j < grp.length; j++) {
        errors.push(`${grp[i].rel}:1: possível clone de implementação de \`${grp[j].rel}:1\` no mesmo módulo`)
      }
    }
  }

  // 3. Validar ondas paralelas da sprint ativa (nenhum arquivo sobreposto na mesma onda!)
  for (const sp of data.sprints.sprints ?? []) {
    if (sp.status === 'concluida') continue
    const byWave = new Map()
    for (const t of sp.tarefas ?? []) {
      const wave = t.onda ?? 1
      if (!byWave.has(wave)) byWave.set(wave, new Map())
      const seen = byWave.get(wave)
      for (const arq of t.arquivos ?? []) {
        if (seen.has(arq)) {
          errors.push(`sprint ${sp.id} onda ${wave}: conflito de escrita paralela em \`${arq}\` entre tarefas \`${seen.get(arq)}\` e \`${t.id}\``)
        } else {
          seen.set(arq, t.id)
        }
      }
    }
  }

  for (const item of broken.values()) {
    const uniq = [...new Set(item.where)]
    errors.push(`\`${item.token}\` não existe em ${item.sourceLabel}; citado em: ${uniq.slice(0, 8).join('; ')}${uniq.length > 8 ? ` e mais ${uniq.length - 8}` : ''}`)
  }

  const cov = computeCoverage(data)
  for (const [mod, entry] of Object.entries(cov.arch.porModulo)) {
    if (entry.descobertos === 0) continue
    warnings.push(`cobertura: módulo \`${mod}\` ${entry.cobertos}/${entry.total} artefatos de 02 cobertos (${entry.percentual}%); faltam: ${entry.faltam.slice(0, 10).map((x) => `\`${x}\``).join(', ')}`)
  }
  return { errors, warnings, coverage: cov }
}

async function snapshotCode(main) {
  const dir = path.join(main, CODE_DIR)
  const out = {}
  if (!existsSync(dir)) return out
  const files = (await walkFiles(dir)).filter((f) => /\.(md|ya?ml|json|ts|tsx|js|mjs|rs|swift|kt|go|py|sh|feature)$/.test(f))
  for (const full of files.sort()) out[relPath(main, full)] = sha256(await readFile(full, 'utf8'))
  return out
}

function normalizeFinding(raw) {
  return clean(String(raw ?? '').replace(/^-\s*\[[ xX]\]\s*/, '').replace(/^-\s+/, '').replace(/^\*\*([^*]+)\*\*\s*[—–-]\s*/, ''))
}

export function apply(ctx, config = {}) {
  const skillFile = config.skillFile ? new URL(config.skillFile, import.meta.url) : new URL('../SKILL.md', import.meta.url)
  const tplDir = new URL('./templates/', skillFile)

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

  tool('code_status', 'Resumo da fase 04-code: modo (sprint-0/autonomo), infra, subprojetos/submodules, backlog Scrum, sprint ativa, cobertura de 02/03, marcas, erros e avisos.', {
    raiz: { type: 'string', description: 'Raiz do projeto.' },
  }, async (args, exec) => {
    const data = await load(rootOf(args, exec))
    const val = validate(data)
    const infra = evaluateInfra(data)
    const ver = evaluateVersionSync(data)
    const sprints = data.sprints.sprints ?? []
    const ativa = sprints.find((s) => s.status !== 'concluida') ?? null
    return ok({
      ...corpusStamp(data),
      raiz: data.main,
      existe: data.exists,
      modo: infra.modo,
      versao: { atual: ver.versao, sincronizada: ver.sincronizada, divergentes: ver.divergentes.length },
      infraestrutura: {
        aprovada: infra.aprovada,
        desatualizada: infra.desatualizada,
        pendencias: infra.pendencias.length,
        nfrsDe01: infra.nfrsDe01.length,
      },
      arquivos: data.files.length,
      subprojetos: (data.subprojetos.subprojetos ?? []).length,
      backlog: { total: (data.backlog.historias ?? []).length, prontas: (data.backlog.historias ?? []).filter((h) => h.status === 'pronta').length },
      sprintAtiva: ativa ? { id: ativa.id, status: ativa.status, tarefas: (ativa.tarefas ?? []).length } : null,
      erros: val.errors.length,
      avisos: val.warnings.length,
      primeirosErros: val.errors.slice(0, 8),
      primeirosAvisos: val.warnings.slice(0, 8),
      cobertura: val.coverage,
      marcas: data.marcas.length,
    })
  })

  tool('code_pendentes', 'Lista rapidamente o que de 02-architect/ e 03-prototype/ ainda falta implementar em 04-code/ (economiza tokens sem abrir todos os arquivos).', {
    modulo: { type: 'string', description: 'Filtra por módulo de 02-architect/.' },
    limite: { type: 'number', description: 'Máximo de pendências (padrão 60).' },
    raiz: { type: 'string', description: 'Raiz do projeto.' },
  }, async (args, exec) => {
    const data = await load(rootOf(args, exec))
    const cov = computeCoverage(data)
    const lim = Math.min(Number(args.limite) || 60, 200)
    let faltam02 = cov.arch.faltam
    if (args.modulo) faltam02 = faltam02.filter((x) => x.startsWith(`${args.modulo}/`))
    return ok({
      ...corpusStamp(data),
      cobertura02: { cobertos: cov.arch.cobertos, total: cov.arch.total, percentual: cov.arch.percentual },
      cobertura03: { cobertos: cov.proto.cobertos, total: cov.proto.total, percentual: cov.proto.percentual },
      faltam02: pagedList(faltam02, lim, 'faltam02'),
      faltam03: pagedList(cov.proto.faltam, lim, 'faltam03'),
    })
  })

  tool('code_list', 'Lista arquivos de 04-code/ com referências extraídas.', {
    prefixo: { type: 'string', description: 'Filtra por subpasta (ex.: core-api).' },
    limite: { type: 'number', description: 'Máximo de itens (padrão 100).' },
    raiz: { type: 'string', description: 'Raiz do projeto.' },
  }, async (args, exec) => {
    const data = await load(rootOf(args, exec))
    let rows = data.files.map((f) => ({ arquivo: f.rel, arch: f.refs.arch, gather: f.refs.gather, proto: f.refs.proto }))
    if (args.prefixo) rows = rows.filter((r) => r.arquivo.includes(args.prefixo))
    return ok({ ...corpusStamp(data), ...pagedList(rows, Math.min(Number(args.limite) || 100, 300), 'code_list') })
  })

  tool('code_find', 'Busca texto ou identificador em 04-code/.', {
    termo: { type: 'string', required: true, description: 'Texto procurado.' },
    limite: { type: 'number', description: 'Máximo de resultados (padrão 50).' },
    raiz: { type: 'string', description: 'Raiz do projeto.' },
  }, async (args, exec) => {
    const data = await load(rootOf(args, exec))
    const q = accentless(args.termo)
    const hits = []
    for (const f of data.files) {
      f.lines.forEach((line, idx) => {
        if (accentless(line).includes(q)) hits.push({ arquivo: f.rel, linha: idx + 1, trecho: clean(line).slice(0, 140) })
      })
    }
    return ok({ termo: args.termo, ...pagedList(hits, Math.min(Number(args.limite) || 50, 200), 'code_find') })
  })

  tool('code_get', 'Lê um arquivo de 04-code/.', {
    arquivo: { type: 'string', required: true, description: 'Caminho relativo à raiz ou a 04-code/.' },
    raiz: { type: 'string', description: 'Raiz do projeto.' },
  }, async (args, exec) => {
    const main = rootOf(args, exec)
    const rel = args.arquivo.startsWith(`${CODE_DIR}/`) ? args.arquivo : `${CODE_DIR}/${args.arquivo}`
    const full = path.resolve(main, rel)
    if (!existsSync(full)) throw new Error(`arquivo não encontrado: ${rel}`)
    const text = await readFile(full, 'utf8')
    return ok({ arquivo: rel, refs: extractCodeRefs(text), conteudo: text })
  })

  tool('code_origin', 'Lê artefato de origem em 01-gather/, 02-architect/ ou 03-prototype/ (somente leitura).', {
    id: { type: 'string', required: true, description: 'Identificador procurado.' },
    raiz: { type: 'string', description: 'Raiz do projeto.' },
  }, async (args, exec) => {
    const data = await load(rootOf(args, exec))
    const a = data.arch.byId.get(args.id)
    if (a) return ok({ fase: ARCH_DIR, id: a.id, modulo: a.modulo, tipo: a.tipo, arquivo: a.arquivo, corpo: a.corpo.slice(0, 8000) })
    const p = data.proto.items.find((i) => i.id === args.id)
    if (p) return ok({ fase: PROTO_DIR, id: p.id, arquivo: p.arquivo, corpo: p.corpo.slice(0, 8000) })
    const g = data.gather.blocks.get(args.id)
    if (g) return ok({ fase: GATHER_DIR, id: g.id, arquivo: g.arquivo, corpo: g.corpo.slice(0, 8000) })
    throw new Error(`origem não encontrada em 01/02/03: ${args.id}`)
  })

  tool('code_validate', 'Valida 04-code/ (arquitetura técnica, vínculos 01/02/03, CQRS, clones, ondas Scrum paralelas, cobertura e portão).', {
    portao: { type: 'boolean', description: 'Compara cobertura contra tmp/04-code/baseline.json.' },
    atualizar_baseline: { type: 'boolean', description: 'Grava cobertura atual no baseline.' },
    raiz: { type: 'string', description: 'Raiz do projeto.' },
  }, async (args, exec) => {
    const data = await load(rootOf(args, exec))
    const val = validate(data)
    const baseFile = path.join(data.main, STATE_REL, BASELINE_FILE)
    let baseline = readJsonSafe(baseFile, null)
    let portaoOk = true
    if (args.atualizar_baseline === true) {
      await ensureTmpIgnore(data.main)
      baseline = { atualizadoEm: new Date().toISOString(), percentual: val.coverage.percentual }
      await writeAtomic(baseFile, `${JSON.stringify(baseline, null, 2)}\n`)
    }
    if (args.portao === true) {
      if (!baseline) {
        await ensureTmpIgnore(data.main)
        baseline = { atualizadoEm: new Date().toISOString(), percentual: val.coverage.percentual }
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

  tool('code_graph', 'Grafo derivado 04-code → 03-prototype → 02-architect → 01-gather.', {
    raiz: { type: 'string', description: 'Raiz do projeto.' },
  }, async (args, exec) => {
    const data = await load(rootOf(args, exec))
    const arestas = data.files
      .filter((f) => f.refs.arch.length || f.refs.gather.length || f.refs.proto.length)
      .map((f) => ({ arquivo: f.rel, arch: f.refs.arch, proto: f.refs.proto, gather: f.refs.gather }))
    return ok({ ...corpusStamp(data), total: arestas.length, arestas })
  })

  tool('code_rastreabilidade', 'Matriz derivada de rastreabilidade (nunca gravada como tabela manual): artefatos de 02/03 → arquivos de 04-code/.', {
    raiz: { type: 'string', description: 'Raiz do projeto.' },
  }, async (args, exec) => {
    const data = await load(rootOf(args, exec))
    const matriz = data.arch.artifacts.map((a) => ({
      modulo: a.modulo,
      tipo: a.tipo,
      id: a.id,
      features01: a.features,
      implementadoEm: data.files.filter((f) => f.refs.arch.includes(a.id)).map((f) => f.rel),
    }))
    return ok({ ...corpusStamp(data), cobertura: computeCoverage(data), matriz })
  })

  tool('code_references', 'Lista arquivos de 04-code/ que citam um identificador.', {
    id: { type: 'string', required: true, description: 'Identificador procurado.' },
    raiz: { type: 'string', description: 'Raiz do projeto.' },
  }, async (args, exec) => {
    const data = await load(rootOf(args, exec))
    const hits = data.files.filter((f) => f.text.includes(args.id)).map((f) => f.rel)
    return ok({ id: args.id, total: hits.length, arquivos: hits })
  })

  tool('code_refs', 'Lista referências de saída (01/02/03) de um arquivo de 04-code/.', {
    arquivo: { type: 'string', required: true, description: 'Arquivo em 04-code/.' },
    raiz: { type: 'string', description: 'Raiz do projeto.' },
  }, async (args, exec) => {
    const main = rootOf(args, exec)
    const rel = args.arquivo.startsWith(`${CODE_DIR}/`) ? args.arquivo : `${CODE_DIR}/${args.arquivo}`
    const full = path.resolve(main, rel)
    if (!existsSync(full)) throw new Error(`arquivo não encontrado: ${rel}`)
    return ok({ arquivo: rel, refs: extractCodeRefs(await readFile(full, 'utf8')) })
  })

  tool('code_marca', 'Lista marcas inline (`!!`, `@@`, `##` após texto na mesma linha) e conclui preservando texto anterior.', {
    acao: { type: 'string', description: 'listar (padrão) ou concluir.' },
    arquivo: { type: 'string', description: 'Arquivo na ação concluir.' },
    linha: { type: 'number', description: 'Linha na ação concluir.' },
    dry_run: { type: 'boolean', description: 'Não grava.' },
    raiz: { type: 'string', description: 'Raiz do projeto.' },
  }, async (args, exec) => {
    const data = await load(rootOf(args, exec))
    const action = accentless(args.acao || 'listar')
    if (action === 'listar') {
      return ok({ total: data.marcas.length, itens: data.marcas.map(({ rel, line, marker, text }) => ({ arquivo: rel, linha: line, marcador: marker, marca: text })) })
    }
    if (action !== 'concluir') throw new Error(`ação inválida: ${args.acao}`)
    const target = data.marcas.find((m) => (!args.arquivo || m.rel === args.arquivo || m.rel === `${CODE_DIR}/${args.arquivo}`) && (!args.linha || m.line === Number(args.linha)))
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

  tool('code_todo', 'Lê ou limpa duplicatas e referências mortas em 04-code/TODO.md.', {
    acao: { type: 'string', description: 'listar (padrão) ou limpar.' },
    dry_run: { type: 'boolean', description: 'Não grava.' },
    raiz: { type: 'string', description: 'Raiz do projeto.' },
  }, async (args, exec) => {
    const data = await load(rootOf(args, exec))
    const todoFile = path.join(data.codeDir, 'TODO.md')
    const action = accentless(args.acao || 'listar')
    if (action === 'listar') return ok({ arquivo: `${CODE_DIR}/TODO.md`, existe: existsSync(todoFile), conteudo: data.todo })
    if (action !== 'limpar') throw new Error(`ação inválida: ${args.acao}`)
    if (!existsSync(todoFile)) return ok({ arquivo: `${CODE_DIR}/TODO.md`, removidas: 0, mudou: false, semAlteracao: true })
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
    return ok({ arquivo: `${CODE_DIR}/TODO.md`, removidas: removed, diff, mudou: diff.mudou, seco: args.dry_run === true })
  })

  tool('code_diff', 'Confere alterações em 04-code/ via git (somente leitura).', {
    arquivo: { type: 'string', description: 'Arquivo opcional.' },
    raiz: { type: 'string', description: 'Raiz do projeto.' },
  }, async (args, exec) => {
    const root = rootOf(args, exec)
    const target = args.arquivo ? (args.arquivo.startsWith(`${CODE_DIR}/`) ? args.arquivo : `${CODE_DIR}/${args.arquivo}`) : CODE_DIR
    try {
      const status = execFileSync('git', ['-C', root, 'status', '--short', '--', target], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })
      const diff = execFileSync('git', ['-C', root, 'diff', '--no-color', '--', target], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).slice(0, 20000)
      return ok({ alvo: target, status: status.trim(), diff })
    } catch {
      return ok({ alvo: target, status: '', diff: '', aviso: 'repositório git não inicializado' })
    }
  })

  tool('code_review', 'Revisão de 04-code/: diagnostico paginado, lote com cursor arquivo:linha, arquivo por faixa, diff ou registrar no TODO.md.', {
    acao: { type: 'string', description: 'diagnostico (padrão), lote, arquivo, diff ou registrar.' },
    cursor: { type: 'string', description: 'Cursor estável arquivo:linha no lote.' },
    limite: { type: 'number', description: 'Limite de itens/caracteres.' },
    arquivo: { type: 'string', description: 'Arquivo na ação arquivo.' },
    linha: { type: 'number', description: 'Linha inicial.' },
    limite_linhas: { type: 'number', description: 'Linhas (padrão 200).' },
    achados: { type: 'string', description: 'Achados para registrar, um por linha.' },
    impacto: { type: 'string', description: 'alto, médio ou baixo.' },
    dry_run: { type: 'boolean', description: 'Não grava.' },
    raiz: { type: 'string', description: 'Raiz do projeto.' },
  }, async (args, exec) => {
    const data = await load(rootOf(args, exec))
    const action = accentless(args.acao || 'diagnostico')
    if (action === 'diagnostico') {
      const val = validate(data)
      const lim = Math.min(Number(args.limite) || 15, 200)
      const errP = pagedList(val.errors, lim, 'diagnostico erros')
      const warnP = pagedList(val.warnings, lim, 'diagnostico avisos')
      return ok({ ...corpusStamp(data), arquivos: data.files.length, erros: errP, avisos: warnP, cobertura: val.coverage, marcas: data.marcas.length, truncado: Boolean(errP.aviso || warnP.aviso) })
    }
    if (action === 'arquivo') {
      if (!args.arquivo) throw new Error('informe arquivo')
      const rel = args.arquivo.startsWith(`${CODE_DIR}/`) ? args.arquivo : `${CODE_DIR}/${args.arquivo}`
      const full = path.resolve(data.main, rel)
      if (!existsSync(full)) throw new Error(`arquivo não encontrado: ${rel}`)
      const lines = linesOf(await readFile(full, 'utf8'))
      const start = Math.max(1, Number(args.linha) || 1)
      const count = Math.min(800, Math.max(1, Number(args.limite_linhas) || 200))
      const slice = lines.slice(start - 1, start - 1 + count)
      return ok({ arquivo: rel, inicio: start, fim: start + slice.length - 1, totalLinhas: lines.length, texto: slice.join('\n') })
    }
    if (action === 'lote' || action === 'diff') {
      let pool = data.files
      if (action === 'diff') {
        const state = readJsonSafe(path.join(data.main, STATE_REL, REVIEW_FILE), { arquivos: {} })
        const cur = await snapshotCode(data.main)
        const changed = new Set(Object.keys(cur).filter((k) => state.arquivos?.[k] !== cur[k]))
        pool = pool.filter((f) => changed.has(f.rel))
      }
      const units = []
      for (const f of pool) {
        for (let i = 0; i < f.lines.length; i += 60) {
          units.push({ cursor: `${f.rel}:${i + 1}`, arquivo: f.rel, inicio: i + 1, fim: Math.min(i + 60, f.lines.length), texto: f.lines.slice(i, i + 60).join('\n') })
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
      return ok({ ...corpusStamp(data), totalUnidades: units.length, exibidos: picked.length, proximoCursor: nextIdx < units.length ? units[nextIdx].cursor : null, unidades: picked })
    }
    if (action === 'registrar') {
      const items = String(args.achados ?? '').split(/\r?\n/).map(normalizeFinding).filter(Boolean)
      if (!items.length) throw new Error('informe achados, um por linha')
      const impact = accentless(args.impacto || 'medio') || 'medio'
      const todoFile = path.join(data.codeDir, 'TODO.md')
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
      return ok({ arquivo: `${CODE_DIR}/TODO.md`, registrados: added.length, diff, mudou: diff.mudou, seco: args.dry_run === true })
    }
    throw new Error(`ação inválida: ${args.acao}`)
  })

  tool('code_revisao', 'Revisão incremental por hash em tmp/04-code/revisao.json sem tocar documentos.', {
    acao: { type: 'string', description: 'iniciar (padrão), reiniciar, estado, diff ou concluir.' },
    dry_run: { type: 'boolean', description: 'Não grava journal.' },
    raiz: { type: 'string', description: 'Raiz do projeto.' },
  }, async (args, exec) => {
    const data = await load(rootOf(args, exec))
    const action = accentless(args.acao || 'iniciar')
    const revFile = path.join(data.main, STATE_REL, REVIEW_FILE)
    const journal = `${STATE_REL}/${REVIEW_FILE}`
    const state = readJsonSafe(revFile, null)
    const atual = await snapshotCode(data.main)
    if (action === 'iniciar' || action === 'reiniciar') {
      if (state && action !== 'reiniciar') {
        return ok({ ...corpusStamp(data), jaIniciada: true, journal, alterados: Object.keys(atual).filter((k) => state.arquivos?.[k] !== atual[k]), semMutacao: true })
      }
      const next = { versao: 1, iniciadaEm: new Date().toISOString(), arquivos: atual }
      if (args.dry_run !== true) { await ensureTmpIgnore(data.main); await writeAtomic(revFile, `${JSON.stringify(next, null, 2)}\n`) }
      return ok({ ...corpusStamp(data), iniciada: true, seco: args.dry_run === true, total: Object.keys(atual).length, journal, semMutacao: true })
    }
    if (!state) throw new Error('nenhuma revisão em andamento; rode iniciar')
    const alterados = Object.keys(atual).filter((k) => state.arquivos?.[k] !== atual[k])
    const ausentes = Object.keys(state.arquivos ?? {}).filter((k) => !(k in atual))
    if (action === 'estado' || action === 'diff') return ok({ ...corpusStamp(data), journal, total: Object.keys(atual).length, alterados, ausentes })
    if (action === 'concluir') {
      const next = { ...state, concluidaEm: new Date().toISOString(), arquivos: atual }
      if (args.dry_run !== true) await writeAtomic(revFile, `${JSON.stringify(next, null, 2)}\n`)
      return ok({ ...corpusStamp(data), concluida: true, seco: args.dry_run === true, journal, alterados, ausentes })
    }
    throw new Error(`ação inválida: ${args.acao}`)
  })

  tool('code_scaffold', 'Cria estrutura inicial de 04-code/: VERSION, infrastructure.md, subprojetos.json, README.md, AGENTS.md, experimentos.md e workflows alpha/beta/prod (estado Scrum fica em tmp/04-code/scrum/).', {
    projeto: { type: 'string', description: 'Nome curto do projeto.' },
    versao: { type: 'string', description: 'Versão SemVer inicial única para todos os projetos/packages (padrão: 0.1.0).' },
    forcar: { type: 'boolean', description: 'Sobrescreve arquivos existentes.' },
    dry_run: { type: 'boolean', description: 'Relata sem gravar.' },
    raiz: { type: 'string', description: 'Raiz do projeto.' },
  }, async (args, exec) => {
    const main = rootOf(args, exec)
    const projeto = accentless(args.projeto || path.basename(main)).replace(/[^a-z0-9-]+/g, '-').replace(/^-|-$/g, '') || 'app'
    const versao = String(args.versao || '0.1.0').trim()
    if (!SEMVER_RE.test(versao)) throw new Error(`versão inicial inválida: "${versao}" (use SemVer X.Y.Z)`)
    const filesToCreate = [
      [VERSION_FILE, `${versao}\n`],
      [INFRA_FILE, readFileSync(new URL(INFRA_FILE, tplDir), 'utf8').replace(/__PROJECT__/g, projeto)],
      ['README.md', readFileSync(new URL('README.md', tplDir), 'utf8').replace(/__PROJECT__/g, projeto)],
      ['TODO.md', readFileSync(new URL('TODO.md', tplDir), 'utf8')],
      ['AGENTS.md', `${HELP_RULES.join('\n')}\n`],
      ['experimentos.md', readFileSync(new URL('experimentos.md', tplDir), 'utf8').replace(/__PROJECT__/g, projeto)],
      ['subprojetos.json', `${JSON.stringify({ projeto, versao, subprojetos: [] }, null, 2)}\n`],
      ['workflows/deploy-alpha.yml', readFileSync(new URL('workflows/deploy-alpha.yml', tplDir), 'utf8')],
      ['workflows/promote-beta.yml', readFileSync(new URL('workflows/promote-beta.yml', tplDir), 'utf8')],
      ['workflows/promote-prod.yml', readFileSync(new URL('workflows/promote-prod.yml', tplDir), 'utf8')],
      ['workflows/release-tag.yml', readFileSync(new URL('workflows/release-tag.yml', tplDir), 'utf8')],
    ]
    const criados = []
    const mantidos = []
    for (const [rel, content] of filesToCreate) {
      const target = path.join(main, CODE_DIR, rel)
      assertInside(main, target)
      if (existsSync(target) && !args.forcar) { mantidos.push(`${CODE_DIR}/${rel}`); continue }
      if (args.dry_run !== true) await writeAtomic(target, content)
      criados.push(`${CODE_DIR}/${rel}`)
    }
    if (args.dry_run !== true) {
      await ensureTmpIgnore(main)
      const scrumDir = path.join(main, STATE_REL, 'scrum')
      const backlogFile = path.join(scrumDir, 'backlog.json')
      const sprintsFile = path.join(scrumDir, 'sprints.json')
      if (!existsSync(backlogFile) || args.forcar) {
        await writeAtomic(backlogFile, `${JSON.stringify({ projeto, papeis: SCRUM_ROLES, historias: [] }, null, 2)}\n`)
      }
      if (!existsSync(sprintsFile) || args.forcar) {
        await writeAtomic(sprintsFile, `${JSON.stringify({ projeto, sprints: [] }, null, 2)}\n`)
      }
    }
    return ok({ destino: CODE_DIR, projeto, versao, tag: `v${versao}`, criados, mantidos, estadoScrum: `${STATE_REL}/scrum/`, seco: args.dry_run === true, mudou: criados.length > 0 })
  })

  tool('code_versao', 'Gerencia a versão única SemVer (04-code/VERSION), sincroniza todos os projetos/packages e gera o plano de git tag anotada (executada pelo workflow release-tag.yml ou Release Manager).', {
    acao: { type: 'string', description: 'estado (padrão), definir, bump ou sincronizar.' },
    versao: { type: 'string', description: 'Na ação definir: versão SemVer (ex.: 1.0.0, 0.2.0-beta.1).' },
    tipo: { type: 'string', description: 'Na ação bump: patch, minor, major, alpha, beta ou prod.' },
    dry_run: { type: 'boolean', description: 'Simula sem gravar.' },
    raiz: { type: 'string', description: 'Raiz do projeto.' },
  }, async (args, exec) => {
    const data = await load(rootOf(args, exec))
    const action = accentless(args.acao || 'estado')
    const current = await evaluateVersion(data)
    const tagCommandsOf = (ver) => {
      if (!ver) return []
      const tag = `v${ver}`
      const cmds = [`git tag -a ${tag} -m "Release ${tag}"`, `git push origin ${tag}`]
      for (const s of data.subprojetos?.subprojetos ?? []) {
        if (s.repositorio) cmds.push(`git -C ${s.caminho} tag -a ${tag} -m "Release ${tag}" && git -C ${s.caminho} push origin ${tag}`)
      }
      return cmds
    }
    if (action === 'estado') {
      return ok({ ...corpusStamp(data), ...current, tag: current.versao ? `v${current.versao}` : null, comandosTag: tagCommandsOf(current.versao) })
    }

    let nextVersion = current.versao
    if (action === 'definir') {
      if (!args.versao || !SEMVER_RE.test(String(args.versao).trim())) {
        throw new Error(`versão inválida: "${args.versao}" (use SemVer X.Y.Z ou X.Y.Z-(alpha|beta).N)`)
      }
      nextVersion = String(args.versao).trim()
    } else if (action === 'bump') {
      if (!current.versao) throw new Error(`${CODE_DIR}/${VERSION_FILE} ausente; rode /semear ou /versao {acao:"definir", versao:"0.1.0"}`)
      nextVersion = bumpSemver(current.versao, args.tipo || 'patch')
    } else if (action === 'sincronizar') {
      if (!current.valida) throw new Error(`${CODE_DIR}/${VERSION_FILE} ausente ou inválido; defina uma versão válida primeiro`)
    } else {
      throw new Error(`ação inválida: ${args.acao}`)
    }

    const alterados = []
    const versionFile = path.join(data.codeDir, VERSION_FILE)
    assertInside(data.main, versionFile)
    const beforeVer = existsSync(versionFile) ? await readFile(versionFile, 'utf8') : ''
    const afterVer = `${nextVersion}\n`
    if (beforeVer !== afterVer) {
      if (args.dry_run !== true) await writeAtomic(versionFile, afterVer)
      alterados.push({ arquivo: `${CODE_DIR}/${VERSION_FILE}`, diff: diffLines(beforeVer, afterVer) })
    }

    if (data.exists) {
      const all = await walkFiles(data.codeDir)
      for (const full of all.sort()) {
        const baseName = path.basename(full)
        if (!MANIFEST_NAMES.has(baseName)) continue
        const before = await readFile(full, 'utf8')
        if (readManifestVersion(baseName, before) === null) continue
        const after = rewriteManifestVersion(baseName, before, nextVersion)
        if (before !== after) {
          assertInside(data.main, full)
          if (args.dry_run !== true) await writeAtomic(full, after)
          alterados.push({ arquivo: relPath(data.main, full), diff: diffLines(before, after) })
        }
      }
    }

    const afterState = args.dry_run === true ? current : await evaluateVersion(await load(data.main))
    return ok({
      ...corpusStamp(data),
      versaoAnterior: current.versao,
      versao: nextVersion,
      tag: `v${nextVersion}`,
      comandosTag: tagCommandsOf(nextVersion),
      seco: args.dry_run === true,
      mudou: alterados.length > 0,
      alterados,
      sincronizada: args.dry_run === true ? true : afterState.sincronizada,
    })
  })

  tool('code_infra', 'Revisão contínua de infraestrutura (inicial e a cada evolução de requisitos/NFRs): inspeciona, aprova ou revoga 04-code/infrastructure.md + subprojetos.json por hash de infra e escopo.', {
    acao: { type: 'string', description: 'estado (padrão), aprovar ou revogar.' },
    dry_run: { type: 'boolean', description: 'Simula sem gravar em tmp/04-code/infra.json.' },
    raiz: { type: 'string', description: 'Raiz do projeto.' },
  }, async (args, exec) => {
    const data = await load(rootOf(args, exec))
    const action = accentless(args.acao || 'estado')
    const info = evaluateInfra(data)
    const stateFile = path.join(data.main, STATE_REL, INFRA_STATE_FILE)
    if (action === 'estado') return ok({ ...corpusStamp(data), ...info })
    if (action === 'aprovar') {
      if (info.pendencias.length > 0) {
        throw new Error(`não é possível aprovar revisão de infra; corrija pendências antes:\n- ${info.pendencias.join('\n- ')}`)
      }
      const next = {
        aprovada: true,
        aprovadaEm: new Date().toISOString(),
        infraHash: info.infraHash,
        escopoHash: info.escopoHash,
        nfrIds: data.gather.rules.map((r) => r.id).sort(),
        modulos: [...data.arch.modules].sort(),
      }
      if (args.dry_run !== true) {
        await ensureTmpIgnore(data.main)
        await writeAtomic(stateFile, `${JSON.stringify(next, null, 2)}\n`)
      }
      return ok({
        ...corpusStamp(data),
        ...info,
        modo: 'autonomo',
        aprovada: true,
        desatualizada: false,
        escopoMudou: false,
        revisaoInfraRecomendada: false,
        aprovadaEm: next.aprovadaEm,
        seco: args.dry_run === true,
        mensagem: 'Infraestrutura aprovada para o escopo atual; Time Scrum paralelo liberado em modo autônomo.',
      })
    }
    if (action === 'revogar') {
      const next = { aprovada: false, revogadaEm: new Date().toISOString(), infraHash: info.infraHash, escopoHash: info.escopoHash }
      if (args.dry_run !== true) {
        await ensureTmpIgnore(data.main)
        await writeAtomic(stateFile, `${JSON.stringify(next, null, 2)}\n`)
      }
      return ok({ ...corpusStamp(data), ...info, modo: 'revisao-infra', aprovada: false, seco: args.dry_run === true })
    }
    throw new Error(`ação inválida: ${args.acao}`)
  })

  tool('code_subprojetos', 'Gerencia subprojetos/submodules git em 04-code/subprojetos.json (linguagem, repositório, build e testes) sem executar git mutável.', {
    acao: { type: 'string', description: 'listar (padrão), definir ou remover.' },
    id: { type: 'string', description: 'Identificador kebab-case do subprojeto (ex.: api, web, ios, android).' },
    linguagem: { type: 'string', description: 'Linguagem/stack (ex.: TypeScript/Bun, Rust, Swift, Kotlin).' },
    repositorio: { type: 'string', description: 'URL do repositório git do submodule.' },
    build: { type: 'string', description: 'Comando de build local.' },
    teste: { type: 'string', description: 'Comando de testes automatizados.' },
    modulos: { type: 'array', items: { type: 'string' }, description: 'Módulos de 02-architect/ sob responsabilidade deste subprojeto.' },
    dry_run: { type: 'boolean', description: 'Não grava.' },
    raiz: { type: 'string', description: 'Raiz do projeto.' },
  }, async (args, exec) => {
    const data = await load(rootOf(args, exec))
    const action = accentless(args.acao || 'listar')
    const file = path.join(data.codeDir, 'subprojetos.json')
    assertInside(data.main, file)
    const ver = evaluateVersionSync(data)
    const state = {
      projeto: data.subprojetos.projeto || path.basename(data.main),
      versao: data.subprojetos.versao || ver.versao || '0.1.0',
      subprojetos: [...(data.subprojetos.subprojetos ?? [])],
    }
    if (action === 'listar') {
      return ok({
        arquivo: `${CODE_DIR}/subprojetos.json`,
        total: state.subprojetos.length,
        subprojetos: state.subprojetos,
        comandosSubmodule: state.subprojetos.filter((s) => s.repositorio).map((s) => `git submodule add ${s.repositorio} ${s.caminho}`),
      })
    }
    if (!args.id) throw new Error('informe id do subprojeto')
    if (action === 'remover') {
      state.subprojetos = state.subprojetos.filter((s) => s.id !== args.id)
    } else if (action === 'definir') {
      const entry = {
        id: args.id,
        caminho: `${CODE_DIR}/${args.id}`,
        linguagem: args.linguagem || 'a-definir',
        repositorio: args.repositorio || null,
        build: args.build || null,
        teste: args.teste || null,
        modulos: Array.isArray(args.modulos) ? args.modulos : [],
      }
      const idx = state.subprojetos.findIndex((s) => s.id === args.id)
      if (idx >= 0) state.subprojetos[idx] = entry
      else state.subprojetos.push(entry)
    } else {
      throw new Error(`ação inválida: ${args.acao}`)
    }
    const before = existsSync(file) ? await readFile(file, 'utf8') : ''
    const after = `${JSON.stringify(state, null, 2)}\n`
    const diff = diffLines(before, after)
    if (args.dry_run !== true && diff.mudou) await writeAtomic(file, after)
    return ok({ arquivo: `${CODE_DIR}/subprojetos.json`, total: state.subprojetos.length, subprojetos: state.subprojetos, diff, mudou: diff.mudou, seco: args.dry_run === true })
  })

  tool('code_backlog', 'Deriva ou lista backlog Scrum em tmp/04-code/scrum/backlog.json a partir de 02-architect/, 03-prototype/ e 01-gather/ (sem poluir o git).', {
    acao: { type: 'string', description: 'listar (padrão) ou derivar.' },
    dry_run: { type: 'boolean', description: 'Não grava.' },
    raiz: { type: 'string', description: 'Raiz do projeto.' },
  }, async (args, exec) => {
    const data = await load(rootOf(args, exec))
    const action = accentless(args.acao || 'listar')
    const file = path.join(data.scrumDir, 'backlog.json')
    const rel = `${STATE_REL}/scrum/backlog.json`
    if (action === 'listar') return ok({ arquivo: rel, ...data.backlog })
    if (action !== 'derivar') throw new Error(`ação inválida: ${args.acao}`)
    assertInside(data.main, file)
    const existing = new Map((data.backlog.historias ?? []).map((h) => [h.id, h]))
    const historias = []
    for (const a of data.arch.artifacts) {
      const id = `arch-${a.modulo}-${a.tipo}-${a.id}`
      const prev = existing.get(id)
      const papelSugerido = a.tipo === 'ui' || a.tipo === 'widgets' ? 'dev-frontend'
        : a.tipo === 'entities' || a.tipo === 'types' ? 'dev-dados'
          : a.tipo === 'roles' ? 'sec-review'
            : 'dev-backend'
      historias.push({
        id,
        origemFase: ARCH_DIR,
        modulo: a.modulo,
        tipo: a.tipo,
        artefato: a.id,
        features01: a.features,
        papelSugerido,
        status: prev?.status || 'pendente',
        dod: ['implementado', 'teste-passando', 'rastreavel', 'validado'],
      })
    }
    for (const p of data.proto.items) {
      if (!p.arquivo.endsWith('.feature')) continue
      const id = `qa-gherkin-${p.id}`
      const prev = existing.get(id)
      historias.push({
        id,
        origemFase: PROTO_DIR,
        modulo: 'qa',
        tipo: 'gherkin',
        artefato: p.id,
        features01: [],
        papelSugerido: 'qa',
        status: prev?.status || 'pendente',
        dod: ['traduzido-linguagem-alvo', 'teste-passando', 'validado'],
      })
    }
    const next = { projeto: path.basename(data.main), atualizadoEm: new Date().toISOString(), papeis: SCRUM_ROLES, historias }
    const before = existsSync(file) ? await readFile(file, 'utf8') : ''
    const after = `${JSON.stringify(next, null, 2)}\n`
    const diff = diffLines(before, after)
    if (args.dry_run !== true && diff.mudou) {
      await ensureTmpIgnore(data.main)
      await writeAtomic(file, after)
    }
    return ok({ arquivo: rel, total: historias.length, diff, mudou: diff.mudou, seco: args.dry_run === true })
  })

  tool('code_sprint', 'Gerencia sprints e ondas paralelas de agentes Scrum em tmp/04-code/scrum/sprints.json (exige Sprint 0 aprovado via /aprovar-infra).', {
    acao: { type: 'string', description: 'listar (padrão), criar, planejar-ondas ou integrar.' },
    id: { type: 'string', description: 'Identificador da sprint (ex.: sprint-01).' },
    objetivo: { type: 'string', description: 'Objetivo da sprint.' },
    nota_integracao: { type: 'string', description: 'Na ação integrar: resumo da revisão de integração.' },
    dry_run: { type: 'boolean', description: 'Não grava.' },
    raiz: { type: 'string', description: 'Raiz do projeto.' },
  }, async (args, exec) => {
    const data = await load(rootOf(args, exec))
    const action = accentless(args.acao || 'listar')
    const file = path.join(data.scrumDir, 'sprints.json')
    const rel = `${STATE_REL}/scrum/sprints.json`
    const state = { projeto: data.sprints.projeto || path.basename(data.main), sprints: [...(data.sprints.sprints ?? [])] }
    if (action === 'listar') return ok({ arquivo: rel, ...state })
    assertInside(data.main, file)

    const infra = evaluateInfra(data)
    if (!infra.aprovada) {
      if (infra.desatualizada) {
        throw new Error('04-code/infrastructure.md ou subprojetos.json mudou após aprovação; revise com a pessoa e rode /aprovar-infra (code_infra {acao:"aprovar"}) antes de iniciar a sprint')
      }
      if (infra.escopoMudou) {
        throw new Error('Complexidade/requisitos mudaram desde a última revisão de infra (novos NFRs/módulos); o Tech Lead deve reavaliar se a infra precisa evoluir, propor ajustes se necessário e confirmar com /aprovar-infra (code_infra {acao:"aprovar"})')
      }
      throw new Error('Revisão de infra pendente: apresente 2–3 opções de infraestrutura/stack, preencha 04-code/infrastructure.md + subprojetos.json e obtenha aprovação com /aprovar-infra (code_infra {acao:"aprovar"}) antes de iniciar sprints autônomas')
    }

    if (action === 'criar') {
      const id = args.id || `sprint-${String(state.sprints.length + 1).padStart(2, '0')}`
      if (state.sprints.some((s) => s.id === id)) throw new Error(`sprint já existe: ${id}`)
      state.sprints.push({ id, objetivo: args.objetivo || 'Entrega incremental', status: 'ativa', criadaEm: new Date().toISOString(), tarefas: [], integracoes: [] })
    } else if (action === 'planejar-ondas') {
      const sp = state.sprints.find((s) => (args.id ? s.id === args.id : s.status !== 'concluida'))
      if (!sp) throw new Error('nenhuma sprint ativa encontrada')
      const pending = (sp.tarefas ?? []).filter((t) => t.status !== 'pronta')
      const waves = []
      const doneIds = new Set((sp.tarefas ?? []).filter((t) => t.status === 'pronta').map((t) => t.id))
      const remaining = [...pending]
      let waveNum = 1
      while (remaining.length) {
        const usedFiles = new Set()
        const wave = []
        for (let i = 0; i < remaining.length; i++) {
          const t = remaining[i]
          const depsOk = (t.dependencias ?? []).every((d) => doneIds.has(d))
          const conflict = (t.arquivos ?? []).some((a) => usedFiles.has(a))
          if (depsOk && !conflict) {
            t.onda = waveNum
            for (const a of t.arquivos ?? []) usedFiles.add(a)
            wave.push(t.id)
            remaining.splice(i, 1)
            i--
          }
        }
        if (!wave.length) {
          const first = remaining.shift()
          first.onda = waveNum
          wave.push(first.id)
        }
        for (const id of wave) doneIds.add(id)
        waves.push({ onda: waveNum++, tarefasParalelas: wave })
      }
      sp.ondas = waves
    } else if (action === 'integrar') {
      const sp = state.sprints.find((s) => (args.id ? s.id === args.id : s.status !== 'concluida'))
      if (!sp) throw new Error('nenhuma sprint ativa encontrada')
      const falhas = (sp.tarefas ?? []).filter((t) => t.status === 'falhou' || t.status === 'bloqueada')
      const val = validate(data)
      const okIntegracao = falhas.length === 0 && val.errors.length === 0
      sp.integracoes = sp.integracoes ?? []
      sp.integracoes.push({
        em: new Date().toISOString(),
        aprovada: okIntegracao,
        falhasTarefas: falhas.map((t) => t.id),
        errosValidacao: val.errors.length,
        nota: args.nota_integracao || (okIntegracao ? 'Onda integrada sem erros' : 'Integração bloqueada por falhas/erros'),
      })
      if (okIntegracao && (sp.tarefas ?? []).every((t) => t.status === 'pronta')) sp.status = 'concluida'
    } else {
      throw new Error(`ação inválida: ${args.acao}`)
    }

    const before = existsSync(file) ? await readFile(file, 'utf8') : ''
    const after = `${JSON.stringify(state, null, 2)}\n`
    const diff = diffLines(before, after)
    if (args.dry_run !== true && diff.mudou) {
      await ensureTmpIgnore(data.main)
      await writeAtomic(file, after)
    }
    return ok({ arquivo: rel, sprints: state.sprints, diff, mudou: diff.mudou, seco: args.dry_run === true })
  })

  tool('code_tarefa', 'Cria ou atualiza tarefa Scrum na sprint em tmp/04-code/scrum/sprints.json com papel responsável, arquivos exclusivos, dependências e Definition of Done.', {
    acao: { type: 'string', description: 'definir (padrão) ou atualizar.' },
    sprint: { type: 'string', description: 'Id da sprint (padrão: sprint ativa).' },
    id: { type: 'string', required: true, description: 'Id da tarefa.' },
    titulo: { type: 'string', description: 'Objetivo da tarefa.' },
    papel: { type: 'string', description: `Papel responsável (${SCRUM_ROLES.join(', ')}).` },
    arquivos: { type: 'array', items: { type: 'string' }, description: 'Arquivos exclusivos sob ownership desta tarefa.' },
    dependencias: { type: 'array', items: { type: 'string' }, description: 'Ids de tarefas das quais depende.' },
    status: { type: 'string', description: 'pendente, em-andamento, pronta, bloqueada ou falhou.' },
    onda: { type: 'number', description: 'Número da onda paralela.' },
    dod_ok: { type: 'boolean', description: 'Marca Definition of Done satisfeita.' },
    dry_run: { type: 'boolean', description: 'Não grava.' },
    raiz: { type: 'string', description: 'Raiz do projeto.' },
  }, async (args, exec) => {
    const data = await load(rootOf(args, exec))
    const file = path.join(data.scrumDir, 'sprints.json')
    assertInside(data.main, file)
    const state = { projeto: data.sprints.projeto || path.basename(data.main), sprints: [...(data.sprints.sprints ?? [])] }
    const sp = state.sprints.find((s) => (args.sprint ? s.id === args.sprint : s.status !== 'concluida'))
    if (!sp) throw new Error('nenhuma sprint ativa; crie uma com code_sprint {acao:"criar"}')
    sp.tarefas = sp.tarefas ?? []
    const idx = sp.tarefas.findIndex((t) => t.id === args.id)
    const prev = idx >= 0 ? sp.tarefas[idx] : { id: args.id, titulo: args.id, papel: 'dev-backend', arquivos: [], dependencias: [], status: 'pendente', onda: 1, dodOk: false }
    const nextTask = {
      ...prev,
      ...(args.titulo !== undefined ? { titulo: args.titulo } : {}),
      ...(args.papel !== undefined ? { papel: args.papel } : {}),
      ...(args.arquivos !== undefined ? { arquivos: args.arquivos } : {}),
      ...(args.dependencias !== undefined ? { dependencias: args.dependencias } : {}),
      ...(args.status !== undefined ? { status: args.status } : {}),
      ...(args.onda !== undefined ? { onda: args.onda } : {}),
      ...(args.dod_ok !== undefined ? { dodOk: args.dod_ok } : {}),
    }
    if (idx >= 0) sp.tarefas[idx] = nextTask
    else sp.tarefas.push(nextTask)
    const before = existsSync(file) ? await readFile(file, 'utf8') : ''
    const after = `${JSON.stringify(state, null, 2)}\n`
    const diff = diffLines(before, after)
    if (args.dry_run !== true && diff.mudou) {
      await ensureTmpIgnore(data.main)
      await writeAtomic(file, after)
    }
    return ok({ sprint: sp.id, tarefa: nextTask, diff, mudou: diff.mudou, seco: args.dry_run === true })
  })

  tool('code_write', 'Grava um arquivo dentro de 04-code/ com escrita atômica, diff e validação. Aceita dry_run.', {
    arquivo: { type: 'string', required: true, description: 'Caminho relativo a 04-code/ (ou 04-code/...).' },
    conteudo: { type: 'string', required: true, description: 'Conteúdo completo.' },
    dry_run: { type: 'boolean', description: 'Mostra diff sem gravar.' },
    raiz: { type: 'string', description: 'Raiz do projeto.' },
  }, async (args, exec) => {
    const main = rootOf(args, exec)
    const rel = args.arquivo.startsWith(`${CODE_DIR}/`) ? args.arquivo : `${CODE_DIR}/${args.arquivo}`
    const target = path.resolve(main, rel)
    assertInside(main, target)
    const before = existsSync(target) ? await readFile(target, 'utf8') : ''
    const after = `${String(args.conteudo).replace(/\r\n/g, '\n').trimEnd()}\n`
    const diff = diffLines(before, after)
    if (args.dry_run !== true && diff.mudou) await writeAtomic(target, after)
    const val = validate(await load(main))
    return ok({ arquivo: rel, diff, mudou: diff.mudou, seco: args.dry_run === true, ...(diff.mudou ? {} : { semAlteracao: true }), erros: val.errors.length, avisos: val.warnings.length, primeirosErros: val.errors.slice(0, 5) })
  })

  tool('code_write_lote', 'Grava vários arquivos em 04-code/ e valida uma vez. Aceita dry_run.', {
    itens: {
      type: 'array',
      required: true,
      items: { type: 'object', properties: { arquivo: { type: 'string' }, conteudo: { type: 'string' } }, required: ['arquivo', 'conteudo'] },
      description: 'Arquivos a gravar.',
    },
    dry_run: { type: 'boolean', description: 'Simula sem gravar.' },
    raiz: { type: 'string', description: 'Raiz do projeto.' },
  }, async (args, exec) => {
    const main = rootOf(args, exec)
    const gravados = []
    for (const item of args.itens ?? []) {
      const rel = item.arquivo.startsWith(`${CODE_DIR}/`) ? item.arquivo : `${CODE_DIR}/${item.arquivo}`
      const target = path.resolve(main, rel)
      assertInside(main, target)
      const before = existsSync(target) ? await readFile(target, 'utf8') : ''
      const after = `${String(item.conteudo).replace(/\r\n/g, '\n').trimEnd()}\n`
      const diff = diffLines(before, after)
      if (args.dry_run !== true && diff.mudou) await writeAtomic(target, after)
      gravados.push({ arquivo: rel, diff, mudou: diff.mudou })
    }
    const val = validate(await load(main))
    return ok({ seco: args.dry_run === true, total: gravados.length, gravados, erros: val.errors.length, avisos: val.warnings.length, primeirosErros: val.errors.slice(0, 8) })
  })

  tool('code_patch', 'Substitui trecho exato em um único arquivo de 04-code/. Aceita dry_run.', {
    arquivo: { type: 'string', required: true, description: 'Caminho relativo em 04-code/.' },
    de: { type: 'string', required: true, description: 'Trecho atual.' },
    para: { type: 'string', required: true, description: 'Novo trecho.' },
    dry_run: { type: 'boolean', description: 'Não grava.' },
    raiz: { type: 'string', description: 'Raiz do projeto.' },
  }, async (args, exec) => {
    const main = rootOf(args, exec)
    const rel = args.arquivo.startsWith(`${CODE_DIR}/`) ? args.arquivo : `${CODE_DIR}/${args.arquivo}`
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

  tool('code_verificar', 'Executa comandos de build e teste declarados em 04-code/subprojetos.json (ou package.json em 04-code/) com saída controlada.', {
    subprojeto: { type: 'string', description: 'Filtra para um subprojeto específico.' },
    raiz: { type: 'string', description: 'Raiz do projeto.' },
  }, async (args, exec) => {
    const data = await load(rootOf(args, exec))
    const list = (data.subprojetos.subprojetos ?? []).filter((s) => !args.subprojeto || s.id === args.subprojeto)
    const resultados = []
    for (const sub of list) {
      const cwd = path.resolve(data.main, sub.caminho || `${CODE_DIR}/${sub.id}`)
      if (!existsSync(cwd)) {
        resultados.push({ subprojeto: sub.id, ok: false, motivo: `diretório ausente: ${sub.caminho}` })
        continue
      }
      for (const [etapa, cmd] of [['build', sub.build], ['teste', sub.teste]]) {
        if (!cmd) continue
        if (/\bgit\s+(add|commit|push|tag)\b/i.test(cmd)) {
          resultados.push({ subprojeto: sub.id, etapa, ok: false, motivo: 'comando bloqueado: escrita em git não permitida em code_verificar' })
          continue
        }
        const run = spawnSync('sh', ['-lc', cmd], { cwd, encoding: 'utf8', timeout: 60000 })
        resultados.push({
          subprojeto: sub.id,
          etapa,
          comando: cmd,
          ok: run.status === 0,
          codigo: run.status,
          saida: `${run.stdout || ''}${run.stderr || ''}`.slice(0, 4000),
        })
      }
    }
    return ok({ ...corpusStamp(data), executado: resultados.length, sucesso: resultados.every((r) => r.ok), resultados })
  })

  tool('code_meta', 'Mostra prioridade derivada de 01-gather/ (não editável) e remove blocos manuais de Importância/Prioridade com normalizar.', {
    acao: { type: 'string', description: 'listar (padrão) ou normalizar.' },
    dry_run: { type: 'boolean', description: 'Na normalização: relata sem gravar.' },
    raiz: { type: 'string', description: 'Raiz do projeto.' },
  }, async (args, exec) => {
    const data = await load(rootOf(args, exec))
    const action = accentless(args.acao || 'listar')
    if (action === 'definir') throw new Error('prioridades em 04-code são derivadas de 01-gather/ e não editáveis')
    if (action === 'listar') {
      const itens = data.files.map((f) => ({ arquivo: f.rel, derivado: true, editavel: false, blocoManual: Boolean(findManualWeight(f.text)) }))
      return ok({ editavel: false, total: itens.length, itens })
    }
    if (action !== 'normalizar') throw new Error(`ação inválida: ${args.acao}`)
    const relatorio = []
    for (const f of data.files) {
      const { text, removed } = stripManualWeight(f.text)
      if (!removed) continue
      assertInside(data.main, f.file)
      if (args.dry_run !== true) await writeAtomic(f.file, text)
      relatorio.push({ arquivo: f.rel, removidos: removed, diff: diffLines(f.text, text) })
    }
    return ok({ acao: 'normalizar', dry_run: args.dry_run === true, arquivos: relatorio.length, removidos: relatorio.reduce((s, r) => s + r.removidos, 0), relatorio, mudou: relatorio.length > 0 })
  })

  tool('code_ajuda', 'Imprime regras e catálogo de comandos da fase 04-code; gravar=true gera 04-code/AGENTS.md curto.', {
    gravar: { type: 'boolean', description: 'Gera 04-code/AGENTS.md curto (<=20 linhas).' },
    dry_run: { type: 'boolean', description: 'Mostra diff sem gravar.' },
    raiz: { type: 'string', description: 'Raiz do projeto.' },
  }, async (args, exec) => {
    const text = `${HELP_RULES.join('\n')}\n`
    let extra = {}
    if (args.gravar === true) {
      const main = rootOf(args, exec)
      const file = path.join(main, CODE_DIR, 'AGENTS.md')
      assertInside(main, file)
      const before = existsSync(file) ? await readFile(file, 'utf8') : ''
      const diff = diffLines(before, text)
      if (args.dry_run !== true && diff.mudou) await writeAtomic(file, text)
      extra = { arquivo: `${CODE_DIR}/AGENTS.md`, diff, mudou: diff.mudou, seco: args.dry_run === true }
    }
    return ok({ texto: text, linhas: HELP_RULES.length, comandos: COMMANDS, ...extra })
  })

  try {
    const body = readFileSync(skillFile, 'utf8').replace(/^---[\s\S]*?---\s*/, '')
    ctx.skills.register({
      name: '04-code',
      description: 'Fase 04-code: implementação paralela por time Scrum de agentes LLM, arquitetura técnica, submodules e CI/CD alpha/beta/prod + A/B.',
      source: body,
      content: body,
    })
  } catch (error) {
    ctx.logger?.warn?.(`dhp-04-code: skill não registrado: ${error.message}`)
  }
}
