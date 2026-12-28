/**
 * @teintinu/dhp-skill-04-infrastructure
 * Fase 04-infrastructure: define e revisa continuamente a infraestrutura técnica em `04-infrastructure/`
 * (`infrastructure.md`, `subprojetos.json`, `experimentos.md`, `decisions/`), lendo `01-gather/`,
 * `02-architect/` e `03-prototype/` apenas em modo leitura.
 * Grava somente em `04-infrastructure/` e `tmp/04-infrastructure/`.
 * As ferramentas infra_* nunca executam git add, git commit, git push ou git tag.
 */
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { mkdir, readdir, readFile, rename, writeFile } from 'node:fs/promises'
import path from 'node:path'

export const name = 'dhp-04-infrastructure'
export const inject = ['tools', 'skills', 'workingDirectory']

const GATHER_DIR = '01-gather'
const ARCH_DIR = '02-architect'
const PROTO_DIR = '03-prototype'
const INFRA_DIR = '04-infrastructure'
const CODE_DIR = '05-code'
const STATE_PARENT = 'tmp'
const STATE_REL = `${STATE_PARENT}/${INFRA_DIR}`
const REVIEW_FILE = 'revisao.json'
const BASELINE_FILE = 'baseline.json'
const APPROVAL_FILE = 'aprovacao.json'
const INFRA_DOC = 'infrastructure.md'
const GENERATED_AGENTS_MARK = '<!-- gerado por infra_ajuda; não edite à mão -->'

const PROMPT_MARKERS = ['!!', '@@', '##']
const ARCH_KINDS = ['processes', 'statements', 'events', 'queries', 'entities', 'types', 'roles', 'ui', 'config', 'widgets']

const COMMANDS = [
  { comando: '/status', ferramenta: 'infra_status', quando: 'resumo da infraestrutura, aprovação, escopoMudou, NFRs de 01, cobertura de módulos de 02 e erros/avisos' },
  { comando: '/pendentes', ferramenta: 'infra_pendentes', quando: 'lista NFRs de 01, módulos de 02 e pendências de infrastructure.md ainda descobertos (economiza tokens)' },
  { comando: '/listar', ferramenta: 'infra_list', quando: 'lista arquivos em 04-infrastructure/' },
  { comando: '/buscar', ferramenta: 'infra_find', quando: 'busca identificador ou texto em 04-infrastructure/' },
  { comando: '/abrir', ferramenta: 'infra_get', quando: 'lê um arquivo de 04-infrastructure/' },
  { comando: '/origem', ferramenta: 'infra_origin', quando: 'lê artefato de origem em 01-gather/, 02-architect/ ou 03-prototype/' },
  { comando: '/validar', ferramenta: 'infra_validate', quando: 'valida infrastructure.md, subprojetos.json, experimentos.md, vínculos 01/02/03, clones e aprovação' },
  { comando: '/portao', ferramenta: 'infra_validate {portao:true}', quando: 'falha só se a cobertura de módulos/NFRs piorar' },
  { comando: '/grafo', ferramenta: 'infra_graph', quando: 'grafo derivado 04-infrastructure → 03-prototype → 02-architect → 01-gather' },
  { comando: '/referencias', ferramenta: 'infra_references', quando: 'lista arquivos de 04-infrastructure/ que citam um identificador' },
  { comando: '/refs', ferramenta: 'infra_refs', quando: 'lista referências de saída de um arquivo de 04-infrastructure/' },
  { comando: '/marcas', ferramenta: 'infra_marca', quando: 'lista marcas inline !! @@ ##' },
  { comando: '/concluir-marca', ferramenta: 'infra_marca {acao:"concluir"}', quando: 'remove marcador e comentário preservando texto anterior' },
  { comando: '/todo', ferramenta: 'infra_todo', quando: 'lista 04-infrastructure/TODO.md' },
  { comando: '/limpar-todo', ferramenta: 'infra_todo {acao:"limpar"}', quando: 'remove duplicatas e referências mortas' },
  { comando: '/diff', ferramenta: 'infra_diff', quando: 'confere alterações em 04-infrastructure/ por git (leitura)' },
  { comando: '/revisar', ferramenta: 'infra_review {acao:"diagnostico"}', quando: 'diagnóstico paginado com cursor' },
  { comando: '/revisar-arquivo', ferramenta: 'infra_review {acao:"arquivo"}', quando: 'lê faixa de linhas' },
  { comando: '/revisar-diff', ferramenta: 'infra_review {acao:"diff"}', quando: 'revisa só arquivos alterados' },
  { comando: '/registrar', ferramenta: 'infra_review {acao:"registrar"}', quando: 'anexa achado normalizado no TODO.md' },
  { comando: '/revisar-tudo', ferramenta: 'infra_revisao {acao:"iniciar"}', quando: 'grava journal por hash em tmp/04-infrastructure/revisao.json' },
  { comando: '/diff-revisao', ferramenta: 'infra_revisao {acao:"diff"}', quando: 'lista apenas alterados desde a última revisão' },
  { comando: '/concluir-revisao', ferramenta: 'infra_revisao {acao:"concluir"}', quando: 'fecha journal e lista diff real' },
  { comando: '/semear', ferramenta: 'infra_scaffold', quando: 'cria infrastructure.md, subprojetos.json, experimentos.md, TODO.md e AGENTS.md' },
  { comando: '/subprojetos', ferramenta: 'infra_subprojetos', quando: 'gerencia manifesto declarativo de submodules git em 04-infrastructure/subprojetos.json' },
  { comando: '/aprovar-infra', ferramenta: 'infra_aprovar {acao:"aprovar"}', quando: 'aprova infrastructure.md + subprojetos.json para o escopo atual de 01-03' },
  { comando: '/escrever', ferramenta: 'infra_write', quando: 'grava arquivo em 04-infrastructure/ com diff e validação' },
  { comando: '/escrever-lote', ferramenta: 'infra_write_lote', quando: 'grava vários arquivos em 04-infrastructure/ e valida uma vez' },
  { comando: '/patch', ferramenta: 'infra_patch', quando: 'edita trecho exato em 04-infrastructure/' },
  { comando: '/meta', ferramenta: 'infra_meta', quando: 'mostra prioridade herdada de 01-gather/ e normaliza blocos legados' },
  { comando: '/ajuda', ferramenta: 'infra_ajuda', quando: 'imprime regras e catálogo de comandos' },
  { comando: '/gravar-agents', ferramenta: 'infra_ajuda {gravar:true}', quando: 'gera 04-infrastructure/AGENTS.md curto' },
]

const HELP_RULES = [
  GENERATED_AGENTS_MARK,
  '# 04-infrastructure',
  '',
  '> definição e revisão contínua da infraestrutura técnica (stack, banco, estratégia de migrations, submodules, CI/CD e A/B).',
  '- Leia 01-gather/, 02-architect/ e 03-prototype/ só para consultar; escreva apenas em 04-infrastructure/ e tmp/04-infrastructure/.',
  '- Revisão contínua: proponha 2–3 opções frente aos NFRs de 01 e módulos de 02 sempre que o escopo crescer; confirme com /aprovar-infra.',
  '- Arquivos executáveis (workflows .yml, VERSION, submodules com código e migrations reais) pertencem exclusivamente à fase 05-code/.',
  '- Apenas estado consolidado (sem histórico/changelog nos arquivos) e sem contadores/índices versionados.',
  '- `!!`, `@@` e `##` são marcas inline após texto na mesma linha; cumpra com /concluir-marca.',
  '- Estado operacional em `tmp/04-infrastructure/`; revisão incremental por hash sem tocar documentos.',
  '- Leitura: /status /pendentes /listar /buscar /abrir /origem /validar /portao /grafo /referencias /refs /marcas /todo /diff.',
  '- Escrita e aprovação: /semear /subprojetos /aprovar-infra /escrever /escrever-lote /patch /revisar /meta /ajuda.',
  '- Fase interativa: git add, git commit, git push e git tag exigem autorização explícita da pessoa; ferramentas infra_* nunca mutam o Git.',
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
  if ([GATHER_DIR, ARCH_DIR, PROTO_DIR, INFRA_DIR, CODE_DIR].includes(base)) return path.dirname(resolved)
  return resolved
}

function assertInside(root, target) {
  const resolvedRoot = path.resolve(root)
  const resolvedTarget = path.resolve(target)
  const allowed = [path.join(resolvedRoot, INFRA_DIR), path.join(resolvedRoot, STATE_REL)]
  if (!allowed.some((dir) => resolvedTarget === dir || resolvedTarget.startsWith(dir + path.sep))) {
    throw new Error(`escrita fora de ${INFRA_DIR}/ e ${STATE_REL}/ bloqueada: ${relPath(resolvedRoot, resolvedTarget)}`)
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
    cursor: omitted > 0 ? String(shown.length) : null,
    aviso: omitted > 0 ? `${label}: mostrando ${shown.length} de ${total} (use limite maior ou paginação)` : null,
  }
}

function gitCommit(root) {
  try { return execFileSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: root, stdio: ['ignore', 'pipe', 'ignore'] }).toString('utf8').trim() || null }
  catch { return null }
}

function marcaMarker(line) {
  const raw = String(line ?? '')
  if (/^\s*(#{1,6}\s|!!|@@)/.test(raw)) return null
  if (/^\s*```/.test(raw)) return null
  let best = null
  for (const marker of PROMPT_MARKERS) {
    const escaped = marker.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    const re = new RegExp(`(?<=\\S)\\s+${escaped}(?:\\s+(.*))?$`)
    const match = re.exec(raw)
    if (!match) continue
    const at = match.index
    const prefix = raw.slice(0, at)
    if (!prefix.trim()) continue
    const backticks = (prefix.match(/`/g) ?? []).length
    if (backticks % 2 === 1) continue
    if (/https?:\/\/\S*$/.test(prefix)) continue
    if (!best || at < best.index) best = { marker, text: clean(match[1] ?? ''), index: at, prefix }
  }
  return best
}

function stripManualMeta(text) {
  let removed = 0
  const out = []
  const lines = linesOf(text)
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    if (/^\s*```\s*$/.test(line)) {
      let end = i + 1
      while (end < lines.length && !/^\s*```\s*$/.test(lines[end])) end++
      if (end < lines.length) {
        const block = lines.slice(i, end + 1).join('\n')
        if (/import[aâ]ncia\s*:/i.test(block) && /prioridade\s*:/i.test(block)) {
          removed++
          i = end
          continue
        }
      }
    }
    if (/^\s*(?:>\s*)?(?:\*\*)?(import[aâ]ncia|prioridade)(?:\.\*\*)?\s*:/i.test(line)) { removed++; continue }
    out.push(line)
  }
  return { text: out.join('\n').replace(/\n{3,}/g, '\n\n').replace(/\s+$/, '') + '\n', removed }
}

function hasManualMeta(text) { return stripManualMeta(text).removed > 0 }

async function walkFiles(dir, out = []) {
  if (!existsSync(dir)) return out
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    if (['node_modules', 'dist', '.git', 'tmp'].includes(entry.name)) continue
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) await walkFiles(full, out)
    else if (entry.isFile()) out.push(full)
  }
  return out
}

function splitFilePrefix(fileOrBase) {
  const base = path.basename(String(fileOrBase), '.md')
  const match = /^(\d+)-(.+)$/.exec(base)
  return match ? { prefixo: match[1], id: match[2] } : { prefixo: null, id: base }
}

function extractBackticks(text) {
  const ids = new Set()
  for (const m of String(text ?? '').matchAll(/`([a-z0-9][a-z0-9-]*)`/g)) ids.add(m[1])
  return [...ids]
}

function extractTags(text) {
  const refs = { gather: new Set(), arch: new Set(), proto: new Set() }
  for (const m of String(text ?? '').matchAll(/@(gather|arch|proto)\s+([a-z0-9][a-z0-9._/-]*)/gi)) {
    const kind = m[1].toLowerCase()
    const id = m[2].replace(/[.,;)]+$/, '')
    refs[kind].add(id)
  }
  return refs
}

async function scanGather(main) {
  const dir = path.join(main, GATHER_DIR)
  const ids = new Set()
  const features = []
  const rules = []
  const byId = new Map()
  if (!existsSync(dir)) return { exists: false, ids, features, rules, byId }
  const files = (await walkFiles(dir)).filter((f) => f.endsWith('.md')).sort()
  let pos = 0
  for (const file of files) {
    const base = path.basename(file)
    if (['AGENTS.md', 'TODO.md'].includes(base)) continue
    const rel = relPath(dir, file)
    const text = await readFile(file, 'utf8')
    const isFeature = rel.startsWith('02-features/') || rel.startsWith('features/')
    const isRule = rel.startsWith('04-rules/') || rel.startsWith('rules/')
    for (const m of text.matchAll(/^#{1,3}\s+`([a-z0-9][a-z0-9-]*)`/gm)) {
      const id = m[1]
      ids.add(id)
      if (!byId.has(id)) byId.set(id, { id, arquivo: `${GATHER_DIR}/${rel}` })
      if (isFeature) features.push({ id, arquivo: `${GATHER_DIR}/${rel}`, posicao: ++pos })
      if (isRule) rules.push({ id, arquivo: `${GATHER_DIR}/${rel}` })
    }
    if (isRule && !/^#{1,3}\s+`[a-z0-9][a-z0-9-]*`/m.test(text)) {
      const id = splitFilePrefix(base).id
      if (id && id !== 'README') {
        ids.add(id)
        if (!byId.has(id)) byId.set(id, { id, arquivo: `${GATHER_DIR}/${rel}` })
        rules.push({ id, arquivo: `${GATHER_DIR}/${rel}` })
      }
    }
  }
  return { exists: true, ids, features, rules, byId }
}

async function scanArch(main) {
  const dir = path.join(main, ARCH_DIR)
  const modules = new Set()
  const artifacts = []
  const byId = new Map()
  if (!existsSync(dir)) return { exists: false, modules, artifacts, byId }
  const files = (await walkFiles(dir)).filter((f) => f.endsWith('.md')).sort()
  for (const file of files) {
    const rel = relPath(dir, file)
    const parts = rel.split('/')
    if (parts.length !== 3) continue
    const modulo = parts[0].replace(/^\d+-/, '')
    const tipo = parts[1].replace(/^\d+-/, '')
    if (!ARCH_KINDS.includes(tipo)) continue
    const text = await readFile(file, 'utf8')
    const head = /^#\s+`([^`]+)`/m.exec(text)
    const id = head ? head[1] : splitFilePrefix(file).id
    modules.add(modulo)
    const entry = { id, tipo, modulo, arquivo: `${ARCH_DIR}/${rel}` }
    artifacts.push(entry)
    byId.set(id, entry)
  }
  return { exists: true, modules, artifacts, byId }
}

async function scanProto(main) {
  const dir = path.join(main, PROTO_DIR)
  const items = []
  const ids = new Set()
  const byId = new Map()
  if (!existsSync(dir)) return { exists: false, items, ids, byId }
  const dataDir = path.join(dir, 'src', 'data')
  const files = await walkFiles(dataDir)
  for (const file of files.sort()) {
    const rel = relPath(dataDir, file)
    const parts = rel.split('/')
    if (parts.length < 2) continue
    const tipo = parts[0]
    const id = path.basename(file, path.extname(file))
    ids.add(id)
    const entry = { id, tipo, arquivo: `${PROTO_DIR}/src/data/${rel}` }
    items.push(entry)
    byId.set(id, entry)
  }
  return { exists: true, items, ids, byId }
}

async function load(main) {
  const infraDir = path.join(main, INFRA_DIR)
  const exists = existsSync(infraDir)
  const files = []
  const marcas = []
  let todo = ''
  let infraDoc = null
  let experimentos = null
  let subprojetos = { projeto: path.basename(main), subprojetos: [] }
  let subprojetosRaw = null
  let subprojetosErro = null

  if (exists) {
    const all = await walkFiles(infraDir)
    for (const full of all.sort()) {
      const rel = relPath(main, full)
      const text = await readFile(full, 'utf8')
      const entry = { full, rel, name: path.basename(full), text, lines: linesOf(text) }
      files.push(entry)
      if (rel === `${INFRA_DIR}/TODO.md`) todo = text
      if (rel === `${INFRA_DIR}/${INFRA_DOC}`) infraDoc = entry
      if (rel === `${INFRA_DIR}/experimentos.md`) experimentos = entry
      if (rel === `${INFRA_DIR}/subprojetos.json`) {
        subprojetosRaw = text
        try { subprojetos = JSON.parse(text) }
        catch (err) { subprojetosErro = err.message }
      }
      if (rel !== `${INFRA_DIR}/AGENTS.md`) {
        entry.lines.forEach((line, idx) => {
          const found = marcaMarker(line)
          if (found) marcas.push({ arquivo: rel, full, linha: idx + 1, marcador: found.marker, texto: found.text })
        })
      }
    }
  }

  const approvalFile = path.join(main, STATE_REL, APPROVAL_FILE)
  let approvalState = null
  if (existsSync(approvalFile)) {
    try { approvalState = JSON.parse(await readFile(approvalFile, 'utf8')) } catch { approvalState = null }
  }

  const gather = await scanGather(main)
  const arch = await scanArch(main)
  const proto = await scanProto(main)

  return {
    main,
    infraDir,
    exists,
    files,
    marcas,
    todo,
    infraDoc,
    experimentos,
    subprojetos,
    subprojetosRaw,
    subprojetosErro,
    approvalState,
    gather,
    arch,
    proto,
  }
}

function corpusHashOf(data) {
  const h = createHash('sha256')
  for (const f of data.files) h.update(`${f.rel}\0${f.text}\0`)
  return h.digest('hex').slice(0, 16)
}

function corpusStamp(data) {
  return { commit: gitCommit(data.main), corpusHash: corpusHashOf(data) }
}

function scopeFingerprint(data) {
  return sha256(JSON.stringify({
    nfrs: data.gather.rules.map((r) => `${r.id}:${r.arquivo}`).sort(),
    modulos: [...data.arch.modules].sort(),
    archTotal: data.arch.artifacts.length,
    protoTotal: data.proto.items.length,
  })).slice(0, 16)
}

function evaluateApproval(data) {
  const infraText = data.infraDoc?.text || ''
  const expText = data.experimentos?.text || ''
  const subText = data.subprojetosRaw || ''
  const infraHash = sha256(`${infraText}\0${subText}\0${expText}`).slice(0, 16)
  const escopoHash = scopeFingerprint(data)
  const pendencias = []

  if (!data.infraDoc) {
    pendencias.push(`${INFRA_DIR}/${INFRA_DOC} ausente; rode /semear e preencha opções comparadas e decisão`)
  } else {
    const placeholders = infraText.match(/:\s*(definir|TBD|TODO:)/gi) ?? []
    if (placeholders.length) pendencias.push(`${INFRA_DIR}/${INFRA_DOC} ainda tem ${placeholders.length} campo(s) "definir"`)
  }
  if (data.subprojetosErro) pendencias.push(`${INFRA_DIR}/subprojetos.json inválido: ${data.subprojetosErro}`)
  const subs = data.subprojetos?.subprojetos ?? []
  if (!subs.length) pendencias.push(`nenhum subprojeto declarado em ${INFRA_DIR}/subprojetos.json (use /subprojetos)`)

  const saved = data.approvalState
  const hashBate = Boolean(saved?.aprovada && saved.infraHash === infraHash)
  const escopoMudou = Boolean(saved?.aprovada && saved.escopoHash && saved.escopoHash !== escopoHash)
  const aprovada = Boolean(hashBate && !escopoMudou && pendencias.length === 0)
  const desatualizada = Boolean(saved?.aprovada && (!hashBate || escopoMudou))

  return {
    aprovada,
    desatualizada,
    escopoMudou,
    revisaoNecessaria: !aprovada,
    infraHash,
    escopoHash,
    aprovadaEm: saved?.aprovadaEm ?? null,
    pendencias,
    nfrsDe01: data.gather.rules.map((r) => r.id),
    subprojetos: subs.length,
  }
}

function validate(data) {
  const errors = []
  const warnings = []
  const brokenByRoot = new Map()
  const addBroken = (id, where, target) => {
    if (!brokenByRoot.has(id)) brokenByRoot.set(id, { id, target, refs: [] })
    brokenByRoot.get(id).refs.push(where)
  }

  if (!data.exists) {
    warnings.push(`${INFRA_DIR}/ ainda não foi inicializada; rode infra_scaffold (/semear)`)
    return {
      errors,
      warnings,
      coverage: { modulos: { total: data.arch.modules.size, cobertos: 0, percentual: data.arch.modules.size ? 0 : 100 }, nfrs: { total: data.gather.rules.length, cobertos: 0, percentual: data.gather.rules.length ? 0 : 100 }, percentual: 0 },
      aprovacao: evaluateApproval(data),
    }
  }

  if (!data.infraDoc) errors.push(`${INFRA_DIR}/${INFRA_DOC}: obrigatório para registrar decisões técnicas`)
  else {
    const placeholders = data.infraDoc.text.match(/:\s*(definir|TBD|TODO:)/gi) ?? []
    if (placeholders.length) errors.push(`${INFRA_DIR}/${INFRA_DOC}: ainda possui ${placeholders.length} campo(s) pendentes ("definir")`)
  }
  if (data.subprojetosErro) errors.push(`${INFRA_DIR}/subprojetos.json: JSON inválido (${data.subprojetosErro})`)

  const subs = Array.isArray(data.subprojetos?.subprojetos) ? data.subprojetos.subprojetos : []
  if (!subs.length) errors.push(`${INFRA_DIR}/subprojetos.json: declare ao menos um subprojeto (use infra_subprojetos)`)

  const seenSubs = new Map()
  const coveredModules = new Set()
  for (const s of subs) {
    if (!s.id) { errors.push(`${INFRA_DIR}/subprojetos.json: subprojeto sem id`); continue }
    if (seenSubs.has(s.id)) errors.push(`${INFRA_DIR}/subprojetos.json: subprojeto duplicado \`${s.id}\` (irmão já declarado)`)
    seenSubs.set(s.id, s)
    if (s.caminho && !String(s.caminho).startsWith(`${CODE_DIR}/`)) {
      errors.push(`${INFRA_DIR}/subprojetos.json: subprojeto \`${s.id}\` deve apontar para \`${CODE_DIR}/<id>\`, não \`${s.caminho}\``)
    }
    for (const mod of s.modulos ?? []) {
      if (data.arch.exists && !data.arch.modules.has(mod)) addBroken(mod, `${INFRA_DIR}/subprojetos.json (${s.id})`, '02-architect (módulo)')
      else coveredModules.add(mod)
    }
  }

  for (const f of data.files) {
    if (f.rel === `${INFRA_DIR}/AGENTS.md` || f.rel === `${INFRA_DIR}/TODO.md`) continue
    if (f.name.endsWith('.md') && hasManualMeta(f.text)) {
      warnings.push(`${f.rel}: bloco manual de Importância/Prioridade; prioridade é herdada de 01-gather/ (use infra_meta normalizar)`)
    }
    const tags = extractTags(f.text)
    for (const id of tags.gather) {
      if (data.gather.exists && !data.gather.ids.has(id)) addBroken(id, f.rel, '01-gather')
    }
    for (const id of tags.arch) {
      if (data.arch.exists && !data.arch.byId.has(id) && !data.arch.modules.has(id)) addBroken(id, f.rel, '02-architect')
    }
    for (const id of tags.proto) {
      if (data.proto.exists && !data.proto.ids.has(id)) addBroken(id, f.rel, '03-prototype')
    }
  }

  for (const item of brokenByRoot.values()) {
    errors.push(`referência quebrada \`${item.id}\` (ausente em ${item.target}) — citado em ${item.refs.length} ponto(s): ${item.refs.slice(0, 5).join(', ')}`)
  }

  // Cobertura de módulos de 02-architect e NFRs de 01-gather/04-rules
  const allModules = [...data.arch.modules].sort()
  const missingModules = allModules.filter((m) => !coveredModules.has(m))
  const modPct = allModules.length ? Math.round((coveredModules.size / allModules.length) * 100) : 100
  if (missingModules.length) {
    warnings.push(`cobertura de módulos de 02-architect em subprojetos.json: ${coveredModules.size}/${allModules.length} (${modPct}%) — descobertos: ${missingModules.join(', ')}`)
  }

  const allText = data.files.map((f) => f.text).join('\n')
  const coveredNfrs = data.gather.rules.filter((r) => allText.includes(`\`${r.id}\``) || allText.includes(`@gather ${r.id}`))
  const missingNfrs = data.gather.rules.filter((r) => !coveredNfrs.includes(r)).map((r) => r.id)
  const nfrPct = data.gather.rules.length ? Math.round((coveredNfrs.length / data.gather.rules.length) * 100) : 100
  if (missingNfrs.length) {
    warnings.push(`cobertura de NFRs/regras (01-gather/04-rules): ${coveredNfrs.length}/${data.gather.rules.length} (${nfrPct}%) — citar em infrastructure.md: ${missingNfrs.join(', ')}`)
  }

  const aprovacao = evaluateApproval(data)
  if (!aprovacao.aprovada) {
    warnings.push(aprovacao.escopoMudou
      ? 'escopo de 01-03 evoluiu desde a última aprovação de infra; reavalie infrastructure.md e confirme com /aprovar-infra'
      : 'infraestrutura ainda não aprovada para o escopo atual; confirme com /aprovar-infra antes de avançar para 05-code')
  }

  const totalItems = allModules.length + data.gather.rules.length
  const totalCovered = coveredModules.size + coveredNfrs.length
  const percentual = totalItems ? Math.round((totalCovered / totalItems) * 100) : 100

  return {
    errors,
    warnings,
    coverage: {
      percentual,
      modulos: { total: allModules.length, cobertos: coveredModules.size, percentual: modPct, descobertos: missingModules },
      nfrs: { total: data.gather.rules.length, cobertos: coveredNfrs.length, percentual: nfrPct, descobertos: missingNfrs },
    },
    aprovacao,
  }
}

function todoItems(text) {
  return linesOf(text).map((line, i) => ({ line: i + 1, text: line })).filter((item) => /^\s*-\s+/.test(item.text))
}

function normalizeFinding(raw) {
  return clean(raw).replace(/^-\s*(\[[ xX]\]\s*)?/, '').replace(/^\*\*(alto|medio|baixo)\*\*\s*[—-]\s*/i, '')
}

function reviewUnits(data) {
  const units = []
  for (const f of data.files) {
    if (f.rel === `${INFRA_DIR}/AGENTS.md`) continue
    units.push({ cursor: `${f.rel}:1`, arquivo: f.rel, linha: 1, texto: f.text })
  }
  return units
}

function cursorIndex(units, cursor) {
  if (!cursor) return 0
  const exact = units.findIndex((u) => u.cursor === cursor)
  if (exact >= 0) return exact
  const [file, lineStr] = String(cursor).split(':')
  const line = Number(lineStr) || 0
  const next = units.findIndex((u) => u.arquivo > file || (u.arquivo === file && u.linha >= line))
  return next >= 0 ? next : units.length
}

export function apply(ctx, config = {}) {
  const rootOf = (args, exec) => projectRootOf(args?.raiz || exec?.root || ctx.workingDirectory?.get?.() || process.cwd())

  const skillPath = config.skillFile ? new URL(config.skillFile, import.meta.url) : new URL('../SKILL.md', import.meta.url)
  const tplDir = new URL('./templates/', skillPath)
  const skillText = existsSync(skillPath) ? readFileSync(skillPath, 'utf8') : '# 04-infrastructure'
  ctx.skills?.register?.({
    name: '04-infrastructure',
    description: 'Fase 04-infrastructure: definição e revisão contínua da infraestrutura técnica (infrastructure.md, subprojetos.json, experimentos.md).',
    source: skillText,
    content: skillText,
  })

  const tool = (toolName, description, parameters, execute) => {
    ctx.tools.register({ name: toolName, description, parameters, execute })
  }

  tool('infra_status', 'Resumo da fase 04-infrastructure: aprovação, escopoMudou, NFRs de 01, cobertura de módulos de 02, subprojetos, marcas, erros e avisos.', {
    raiz: { type: 'string', description: 'Raiz do projeto.' },
  }, async (args, exec) => {
    const data = await load(rootOf(args, exec))
    const val = validate(data)
    return ok({
      ...corpusStamp(data),
      existe: data.exists,
      arquivos: data.files.length,
      aprovacao: val.aprovacao,
      cobertura: val.coverage,
      marcas: data.marcas.length,
      erros: val.errors.length,
      avisos: val.warnings.length,
      primeirosErros: val.errors.slice(0, 10),
      primeirosAvisos: val.warnings.slice(0, 8),
    })
  })

  tool('infra_pendentes', 'Lista rapidamente o que de 01-gather/04-rules/ (NFRs), 02-architect/ (módulos) e infrastructure.md ainda está pendente (economiza tokens).', {
    raiz: { type: 'string', description: 'Raiz do projeto.' },
  }, async (args, exec) => {
    const data = await load(rootOf(args, exec))
    const val = validate(data)
    return ok({
      ...corpusStamp(data),
      revisaoNecessaria: val.aprovacao.revisaoNecessaria,
      escopoMudou: val.aprovacao.escopoMudou,
      pendenciasAprovacao: val.aprovacao.pendencias,
      modulosPendentes: val.coverage.modulos.descobertos,
      nfrsPendentes: val.coverage.nfrs.descobertos,
      cobertura: val.coverage,
    })
  })

  tool('infra_list', 'Lista arquivos de 04-infrastructure/.', {
    raiz: { type: 'string', description: 'Raiz do projeto.' },
  }, async (args, exec) => {
    const data = await load(rootOf(args, exec))
    return ok({ total: data.files.length, arquivos: data.files.map((f) => ({ arquivo: f.rel, linhas: f.lines.length })) })
  })

  tool('infra_find', 'Busca identificador ou texto em 04-infrastructure/.', {
    consulta: { type: 'string', required: true, description: 'Texto ou identificador.' },
    raiz: { type: 'string', description: 'Raiz do projeto.' },
  }, async (args, exec) => {
    const data = await load(rootOf(args, exec))
    const q = accentless(args.consulta)
    const hits = []
    for (const f of data.files) {
      f.lines.forEach((line, idx) => {
        if (accentless(line).includes(q)) hits.push({ arquivo: f.rel, linha: idx + 1, trecho: line.trim() })
      })
    }
    const page = pagedList(hits, 60, 'infra_find')
    return ok({ consulta: args.consulta, ...page })
  })

  tool('infra_get', 'Lê um arquivo de 04-infrastructure/.', {
    arquivo: { type: 'string', required: true, description: 'Caminho relativo a 04-infrastructure/ ou à raiz.' },
    raiz: { type: 'string', description: 'Raiz do projeto.' },
  }, async (args, exec) => {
    const main = rootOf(args, exec)
    const rel = String(args.arquivo).startsWith(`${INFRA_DIR}/`) ? args.arquivo : `${INFRA_DIR}/${args.arquivo}`
    const full = path.join(main, rel)
    if (!existsSync(full)) throw new Error(`arquivo não encontrado: ${rel}`)
    const texto = await readFile(full, 'utf8')
    return ok({ arquivo: rel, linhas: linesOf(texto).length, texto })
  })

  tool('infra_origin', 'Lê artefato de origem em 01-gather/, 02-architect/ ou 03-prototype/ (somente leitura).', {
    id: { type: 'string', required: true, description: 'Identificador de origem.' },
    raiz: { type: 'string', description: 'Raiz do projeto.' },
  }, async (args, exec) => {
    const data = await load(rootOf(args, exec))
    const hit = data.arch.byId.get(args.id) || data.proto.byId.get(args.id) || data.gather.byId.get(args.id)
    if (!hit) throw new Error(`origem não encontrada em 01/02/03: ${args.id}`)
    const full = path.join(data.main, hit.arquivo)
    const texto = existsSync(full) ? await readFile(full, 'utf8') : ''
    return ok({ ...hit, texto })
  })

  tool('infra_validate', 'Valida 04-infrastructure/ em 3 camadas: erros bloqueantes, avisos de cobertura de módulos/NFRs e portão contra tmp/04-infrastructure/baseline.json.', {
    portao: { type: 'boolean', description: 'Compara cobertura contra baseline e falha só se piorar.' },
    atualizar_baseline: { type: 'boolean', description: 'Atualiza tmp/04-infrastructure/baseline.json.' },
    raiz: { type: 'string', description: 'Raiz do projeto.' },
  }, async (args, exec) => {
    const data = await load(rootOf(args, exec))
    const val = validate(data)
    const stamp = corpusStamp(data)
    const base = {
      ...stamp,
      erros: val.errors,
      avisos: val.warnings,
      totalErros: val.errors.length,
      totalAvisos: val.warnings.length,
      cobertura: val.coverage,
      aprovacao: val.aprovacao,
    }
    const baselinePath = path.join(data.main, STATE_REL, BASELINE_FILE)
    const baselineRel = `${STATE_REL}/${BASELINE_FILE}`
    if (args.atualizar_baseline === true) {
      await ensureTmpIgnore(data.main)
      await writeAtomic(baselinePath, `${JSON.stringify({ versao: 1, ...stamp, cobertura: val.coverage }, null, 2)}\n`)
      return ok({ ...base, baseline: baselineRel, baselineAtualizado: true })
    }
    if (args.portao === true) {
      if (!existsSync(baselinePath)) {
        await ensureTmpIgnore(data.main)
        await writeAtomic(baselinePath, `${JSON.stringify({ versao: 1, ...stamp, cobertura: val.coverage }, null, 2)}\n`)
        return ok({ ...base, portao: { passou: true, criado: true, baseline: baselineRel, regressoes: [] } })
      }
      const prev = JSON.parse(await readFile(baselinePath, 'utf8'))
      const regressoes = []
      if (val.coverage.percentual < (prev.cobertura?.percentual ?? 0)) {
        regressoes.push(`cobertura geral: ${prev.cobertura.percentual}% → ${val.coverage.percentual}%`)
      }
      if (val.coverage.modulos.percentual < (prev.cobertura?.modulos?.percentual ?? 0)) {
        regressoes.push(`módulos: ${prev.cobertura.modulos.percentual}% → ${val.coverage.modulos.percentual}%`)
      }
      if (val.coverage.nfrs.percentual < (prev.cobertura?.nfrs?.percentual ?? 0)) {
        regressoes.push(`NFRs: ${prev.cobertura.nfrs.percentual}% → ${val.coverage.nfrs.percentual}%`)
      }
      const out = { ...base, portao: { passou: regressoes.length === 0, baseline: baselineRel, regressoes } }
      if (regressoes.length) throw new Error(`portão de cobertura falhou: ${regressoes.join('; ')}\n${ok(out)}`)
      return ok(out)
    }
    return ok(base)
  })

  tool('infra_graph', 'Grafo derivado 04-infrastructure (subprojetos) → 02-architect (módulos) → 01-gather (NFRs).', {
    raiz: { type: 'string', description: 'Raiz do projeto.' },
  }, async (args, exec) => {
    const data = await load(rootOf(args, exec))
    const subs = (data.subprojetos?.subprojetos ?? []).map((s) => ({
      subprojeto: s.id,
      caminho: s.caminho,
      linguagem: s.linguagem,
      modulos: s.modulos ?? [],
    }))
    return ok({ ...corpusStamp(data), subprojetos: subs, nfrs: data.gather.rules.map((r) => r.id) })
  })

  tool('infra_references', 'Lista arquivos de 04-infrastructure/ que citam um identificador.', {
    id: { type: 'string', required: true, description: 'Identificador.' },
    raiz: { type: 'string', description: 'Raiz do projeto.' },
  }, async (args, exec) => {
    const data = await load(rootOf(args, exec))
    const hits = []
    for (const f of data.files) {
      f.lines.forEach((line, idx) => {
        if (line.includes(`\`${args.id}\``) || line.includes(`@${args.id}`) || line.includes(` ${args.id}`)) {
          hits.push({ arquivo: f.rel, linha: idx + 1, trecho: line.trim() })
        }
      })
    }
    return ok({ id: args.id, total: hits.length, referencias: hits })
  })

  tool('infra_refs', 'Lista referências de saída (01/02/03) de um arquivo de 04-infrastructure/.', {
    arquivo: { type: 'string', required: true, description: 'Caminho relativo a 04-infrastructure/ ou à raiz.' },
    raiz: { type: 'string', description: 'Raiz do projeto.' },
  }, async (args, exec) => {
    const data = await load(rootOf(args, exec))
    const rel = String(args.arquivo).startsWith(`${INFRA_DIR}/`) ? args.arquivo : `${INFRA_DIR}/${args.arquivo}`
    const file = data.files.find((f) => f.rel === rel)
    if (!file) throw new Error(`arquivo não encontrado: ${rel}`)
    const tokens = extractBackticks(file.text)
    const tags = extractTags(file.text)
    const refs = new Set([...tokens, ...tags.gather, ...tags.arch, ...tags.proto])
    const resolved = [...refs]
      .filter((id) => data.gather.ids.has(id) || data.arch.byId.has(id) || data.arch.modules.has(id) || data.proto.ids.has(id))
      .map((id) => ({
        id,
        origem: data.arch.modules.has(id) ? '02-architect/modulo' : data.arch.byId.has(id) ? '02-architect' : data.proto.ids.has(id) ? '03-prototype' : '01-gather',
      }))
    return ok({ arquivo: rel, total: resolved.length, referencias: resolved })
  })

  tool('infra_marca', 'Lista marcas inline (`!!`, `@@`, `##` após texto na mesma linha) e conclui preservando o texto anterior.', {
    acao: { type: 'string', description: 'listar (padrão) ou concluir.' },
    arquivo: { type: 'string', description: 'Na ação concluir: caminho do arquivo.' },
    linha: { type: 'number', description: 'Na ação concluir: número da linha.' },
    dry_run: { type: 'boolean', description: 'Simula sem gravar.' },
    raiz: { type: 'string', description: 'Raiz do projeto.' },
  }, async (args, exec) => {
    const data = await load(rootOf(args, exec))
    const action = accentless(args.acao || 'listar')
    if (action === 'listar') {
      return ok({ total: data.marcas.length, itens: data.marcas.map(({ full, ...rest }) => rest) })
    }
    if (action === 'concluir') {
      const target = data.marcas.find((m) => (!args.arquivo || m.arquivo.endsWith(args.arquivo)) && (!args.linha || m.linha === Number(args.linha)))
      if (!target) throw new Error('marca não encontrada')
      assertInside(data.main, target.full)
      const before = await readFile(target.full, 'utf8')
      const lines = linesOf(before)
      const idx = target.linha - 1
      const found = marcaMarker(lines[idx])
      if (!found) throw new Error('linha não contém marca inline')
      const prefix = found.prefix.replace(/\s+$/, '')
      if (prefix.trim()) lines[idx] = prefix
      else lines.splice(idx, 1)
      const after = lines.join('\n').replace(/\n{3,}/g, '\n\n').replace(/\s+$/, '') + '\n'
      if (args.dry_run !== true) await writeAtomic(target.full, after)
      return ok({ cumprida: target.texto, arquivo: target.arquivo, linha: target.linha, diff: diffLines(before, after), mudou: before !== after, seco: args.dry_run === true })
    }
    throw new Error(`ação inválida: ${args.acao}`)
  })

  tool('infra_todo', 'Lê ou limpa duplicatas e referências arquivo:linha mortas em 04-infrastructure/TODO.md.', {
    acao: { type: 'string', description: 'listar (padrão) ou limpar.' },
    dry_run: { type: 'boolean', description: 'Simula sem gravar.' },
    raiz: { type: 'string', description: 'Raiz do projeto.' },
  }, async (args, exec) => {
    const data = await load(rootOf(args, exec))
    const action = accentless(args.acao || 'listar')
    const todoFile = path.join(data.infraDir, 'TODO.md')
    if (action === 'listar') {
      return ok({ arquivo: `${INFRA_DIR}/TODO.md`, existe: existsSync(todoFile), itens: todoItems(data.todo) })
    }
    if (action === 'limpar') {
      if (!existsSync(todoFile)) return ok({ arquivo: `${INFRA_DIR}/TODO.md`, removidos: 0, semAlteracao: true })
      assertInside(data.main, todoFile)
      const seen = new Set()
      const kept = []
      let removidos = 0
      for (const line of linesOf(data.todo)) {
        if (/^\s*-\s+/.test(line)) {
          const norm = accentless(normalizeFinding(line))
          const refMatch = /([a-zA-Z0-9._/-]+\.[a-z]+):(\d+)/.exec(line)
          let dead = false
          if (refMatch) {
            const p = path.join(data.main, refMatch[1])
            if (!existsSync(p) || Number(refMatch[2]) > linesOf(await readFile(p, 'utf8')).length) dead = true
          }
          if (seen.has(norm) || dead) { removidos++; continue }
          seen.add(norm)
        }
        kept.push(line)
      }
      const after = kept.join('\n').replace(/\n{3,}/g, '\n\n').replace(/\s+$/, '') + '\n'
      const diff = diffLines(data.todo, after)
      if (args.dry_run !== true && diff.mudou) await writeAtomic(todoFile, after)
      return ok({ arquivo: `${INFRA_DIR}/TODO.md`, removidos, diff, mudou: diff.mudou, seco: args.dry_run === true })
    }
    throw new Error(`ação inválida: ${args.acao}`)
  })

  tool('infra_diff', 'Confere alterações em 04-infrastructure/ via git (somente leitura).', {
    raiz: { type: 'string', description: 'Raiz do projeto.' },
  }, async (args, exec) => {
    const main = rootOf(args, exec)
    try {
      const status = execFileSync('git', ['status', '--short', '--', INFRA_DIR], { cwd: main, encoding: 'utf8' }).trim()
      const diff = execFileSync('git', ['diff', '--stat', '--', INFRA_DIR], { cwd: main, encoding: 'utf8' }).trim()
      return ok({ pasta: INFRA_DIR, status: status ? status.split('\n') : [], diff })
    } catch {
      return ok({ pasta: INFRA_DIR, status: [], diff: '', aviso: 'repositório git indisponível' })
    }
  })

  tool('infra_review', 'Revisão de 04-infrastructure/: diagnostico paginado, lote com cursor arquivo:linha, arquivo por faixa, diff ou registrar no TODO.md.', {
    acao: { type: 'string', description: 'diagnostico (padrão), lote, arquivo, diff ou registrar.' },
    cursor: { type: 'string', description: 'Cursor arquivo:linha no lote.' },
    limite: { type: 'number', description: 'Limite de caracteres no lote.' },
    arquivo: { type: 'string', description: 'Na ação arquivo: caminho relativo.' },
    linha: { type: 'number', description: 'Linha inicial.' },
    achados: { type: 'string', description: 'Na ação registrar: achados (um por linha).' },
    impacto: { type: 'string', description: 'alto, medio (padrão) ou baixo.' },
    dry_run: { type: 'boolean', description: 'Simula sem gravar.' },
    raiz: { type: 'string', description: 'Raiz do projeto.' },
  }, async (args, exec) => {
    const data = await load(rootOf(args, exec))
    const action = accentless(args.acao || 'diagnostico')
    if (action === 'diagnostico') {
      const val = validate(data)
      const errosPage = pagedList(val.errors, 20, 'diagnostico erros')
      const avisosPage = pagedList(val.warnings, 15, 'diagnostico avisos')
      return ok({
        ...corpusStamp(data),
        arquivos: data.files.length,
        aprovacao: val.aprovacao,
        cobertura: val.coverage,
        erros: errosPage,
        avisos: avisosPage,
        marcas: data.marcas.length,
      })
    }
    if (action === 'lote') {
      const units = reviewUnits(data)
      let i = cursorIndex(units, args.cursor)
      const limit = Math.min(Math.max(Number(args.limite) || 14000, 1000), 60000)
      const out = []
      let size = 0
      while (i < units.length && (size === 0 || size + units[i].texto.length <= limit)) {
        out.push(units[i]); size += units[i].texto.length; i++
      }
      const proximoCursor = i < units.length ? units[i].cursor : null
      return ok({ total: units.length, exibidos: out.length, unidades: out, cursor: out[0]?.cursor ?? null, proximoCursor, fim: proximoCursor === null, aviso: proximoCursor ? `continue com cursor ${proximoCursor}` : null })
    }
    if (action === 'arquivo') {
      const rel = String(args.arquivo || '').startsWith(`${INFRA_DIR}/`) ? args.arquivo : `${INFRA_DIR}/${args.arquivo}`
      const full = path.join(data.main, rel)
      if (!existsSync(full)) throw new Error(`arquivo não encontrado: ${rel}`)
      const lines = linesOf(await readFile(full, 'utf8'))
      const start = Math.max(Number(args.linha) || 1, 1)
      return ok({ arquivo: rel, linhas: [start, Math.min(start + 299, lines.length)], totalLinhas: lines.length, texto: lines.slice(start - 1, start + 299).join('\n') })
    }
    if (action === 'diff') {
      const revFile = path.join(data.main, STATE_REL, REVIEW_FILE)
      if (!existsSync(revFile)) throw new Error('nenhuma revisão em andamento; rode infra_revisao {acao:"iniciar"}')
      const state = JSON.parse(await readFile(revFile, 'utf8'))
      const changed = data.files.filter((f) => state.arquivos?.[f.rel] !== sha256(f.text)).map((f) => f.rel)
      return ok({ ...corpusStamp(data), alterados: changed, total: changed.length })
    }
    if (action === 'registrar') {
      const findings = String(args.achados || '').split(/\r?\n/).map(normalizeFinding).filter(Boolean)
      if (!findings.length) throw new Error('informe achados')
      const impact = accentless(args.impacto || 'medio') || 'medio'
      const todoFile = path.join(data.infraDir, 'TODO.md')
      assertInside(data.main, todoFile)
      let before = existsSync(todoFile) ? await readFile(todoFile, 'utf8') : '# TODO — 04-infrastructure\n\n## revisar\n\n## feito\n'
      const known = new Set(todoItems(before).map((it) => accentless(normalizeFinding(it.text))))
      let after = before
      const registrados = []
      const ignorados = []
      for (const f of findings) {
        if (known.has(accentless(f))) { ignorados.push(f); continue }
        known.add(accentless(f))
        registrados.push(f)
        after = after.replace(/(## revisar\s*\n)/i, `$1- [ ] **${impact}** — ${f}\n`)
      }
      if (after === before && registrados.length) {
        after = `${before.trimEnd()}\n\n## revisar\n${registrados.map((f) => `- [ ] **${impact}** — ${f}`).join('\n')}\n`
      }
      const diff = diffLines(before, after)
      if (args.dry_run !== true && diff.mudou) await writeAtomic(todoFile, after)
      return ok({ arquivo: `${INFRA_DIR}/TODO.md`, registrados: registrados.length, ignorados: ignorados.length, diff, mudou: diff.mudou, seco: args.dry_run === true })
    }
    throw new Error(`ação inválida: ${args.acao}`)
  })

  tool('infra_revisao', 'Revisão incremental por hash em tmp/04-infrastructure/revisao.json sem tocar documentos.', {
    acao: { type: 'string', description: 'iniciar (padrão), reiniciar, estado, diff ou concluir.' },
    dry_run: { type: 'boolean', description: 'Simula sem gravar journal.' },
    raiz: { type: 'string', description: 'Raiz do projeto.' },
  }, async (args, exec) => {
    const data = await load(rootOf(args, exec))
    const action = accentless(args.acao || 'iniciar')
    const revFile = path.join(data.main, STATE_REL, REVIEW_FILE)
    const journal = `${STATE_REL}/${REVIEW_FILE}`
    const snapshot = () => Object.fromEntries(data.files.map((f) => [f.rel, sha256(f.text)]))
    const state = existsSync(revFile) ? JSON.parse(await readFile(revFile, 'utf8')) : null

    if (action === 'iniciar' || action === 'reiniciar') {
      const next = { versao: 1, iniciadaEm: new Date().toISOString(), arquivos: snapshot() }
      if (args.dry_run !== true) {
        await ensureTmpIgnore(data.main)
        await writeAtomic(revFile, `${JSON.stringify(next, null, 2)}\n`)
      }
      return ok({ ...corpusStamp(data), iniciada: true, total: Object.keys(next.arquivos).length, journal, semMutacao: 'nenhum documento alterado', seco: args.dry_run === true })
    }
    if (action === 'estado') {
      if (!state) return ok({ ...corpusStamp(data), ativa: false, journal })
      const atual = snapshot()
      const alterados = Object.keys(atual).filter((k) => state.arquivos?.[k] !== atual[k])
      const ausentes = Object.keys(state.arquivos ?? {}).filter((k) => !(k in atual))
      return ok({ ...corpusStamp(data), ativa: true, journal, total: Object.keys(atual).length, alterados, ausentes })
    }
    if (action === 'diff') {
      if (!state) throw new Error('nenhuma revisão em andamento; rode infra_revisao {acao:"iniciar"}')
      const atual = snapshot()
      const alterados = Object.keys(atual).filter((k) => state.arquivos?.[k] !== atual[k])
      const ausentes = Object.keys(state.arquivos ?? {}).filter((k) => !(k in atual))
      return ok({ ...corpusStamp(data), journal, alterados, ausentes })
    }
    if (action === 'concluir') {
      if (!state) throw new Error('nenhuma revisão em andamento; rode infra_revisao {acao:"iniciar"}')
      const atual = snapshot()
      const alterados = Object.keys(atual).filter((k) => state.arquivos?.[k] !== atual[k])
      const ausentes = Object.keys(state.arquivos ?? {}).filter((k) => !(k in atual))
      const next = { ...state, concluidaEm: new Date().toISOString(), arquivos: atual }
      if (args.dry_run !== true) await writeAtomic(revFile, `${JSON.stringify(next, null, 2)}\n`)
      return ok({ ...corpusStamp(data), concluida: true, journal, alterados, ausentes, seco: args.dry_run === true })
    }
    throw new Error(`ação inválida: ${args.acao}`)
  })

  tool('infra_scaffold', 'Cria estrutura inicial de 04-infrastructure/: infrastructure.md, subprojetos.json, experimentos.md, TODO.md e AGENTS.md.', {
    projeto: { type: 'string', description: 'Nome curto do projeto.' },
    forcar: { type: 'boolean', description: 'Sobrescreve arquivos existentes.' },
    dry_run: { type: 'boolean', description: 'Simula sem gravar.' },
    raiz: { type: 'string', description: 'Raiz do projeto.' },
  }, async (args, exec) => {
    const main = rootOf(args, exec)
    const projeto = accentless(args.projeto || path.basename(main)).replace(/[^a-z0-9-]+/g, '-').replace(/^-|-$/g, '') || 'app'
    const filesToCreate = [
      [INFRA_DOC, readFileSync(new URL(INFRA_DOC, tplDir), 'utf8').replace(/__PROJECT__/g, projeto)],
      ['experimentos.md', readFileSync(new URL('experimentos.md', tplDir), 'utf8').replace(/__PROJECT__/g, projeto)],
      ['subprojetos.json', `${JSON.stringify({ projeto, subprojetos: [] }, null, 2)}\n`],
      ['TODO.md', readFileSync(new URL('TODO.md', tplDir), 'utf8')],
      ['AGENTS.md', `${HELP_RULES.join('\n')}\n`],
    ]
    const criados = []
    const mantidos = []
    for (const [rel, content] of filesToCreate) {
      const target = path.join(main, INFRA_DIR, rel)
      assertInside(main, target)
      if (existsSync(target) && !args.forcar) { mantidos.push(`${INFRA_DIR}/${rel}`); continue }
      if (args.dry_run !== true) await writeAtomic(target, content)
      criados.push(`${INFRA_DIR}/${rel}`)
    }
    if (args.dry_run !== true) await ensureTmpIgnore(main)
    return ok({ destino: INFRA_DIR, projeto, criados, mantidos, seco: args.dry_run === true, mudou: criados.length > 0 })
  })

  tool('infra_subprojetos', 'Gerencia o manifesto declarativo de submodules git em 04-infrastructure/subprojetos.json (linguagem, caminho em 05-code/, repositório, build, teste e módulos de 02).', {
    acao: { type: 'string', description: 'listar (padrão), definir ou remover.' },
    id: { type: 'string', description: 'Identificador kebab-case do subprojeto (ex.: api, web, ios).' },
    linguagem: { type: 'string', description: 'Linguagem/stack alvo.' },
    repositorio: { type: 'string', description: 'URL git do submodule.' },
    build: { type: 'string', description: 'Comando de build local.' },
    teste: { type: 'string', description: 'Comando de teste local.' },
    modulos: { type: 'array', items: { type: 'string' }, description: 'Módulos de 02-architect/ sob responsabilidade deste subprojeto.' },
    dry_run: { type: 'boolean', description: 'Simula sem gravar.' },
    raiz: { type: 'string', description: 'Raiz do projeto.' },
  }, async (args, exec) => {
    const data = await load(rootOf(args, exec))
    const action = accentless(args.acao || 'listar')
    const file = path.join(data.infraDir, 'subprojetos.json')
    assertInside(data.main, file)
    const state = {
      projeto: data.subprojetos?.projeto || path.basename(data.main),
      subprojetos: [...(data.subprojetos?.subprojetos ?? [])],
    }
    if (action === 'listar') {
      return ok({
        arquivo: `${INFRA_DIR}/subprojetos.json`,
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
    return ok({ arquivo: `${INFRA_DIR}/subprojetos.json`, total: state.subprojetos.length, subprojetos: state.subprojetos, diff, mudou: diff.mudou, seco: args.dry_run === true })
  })

  tool('infra_aprovar', 'Revisão contínua de infraestrutura: inspeciona, aprova ou revoga 04-infrastructure/infrastructure.md + subprojetos.json para o escopo atual de 01-03 em tmp/04-infrastructure/aprovacao.json.', {
    acao: { type: 'string', description: 'estado (padrão), aprovar ou revogar.' },
    dry_run: { type: 'boolean', description: 'Simula sem gravar.' },
    raiz: { type: 'string', description: 'Raiz do projeto.' },
  }, async (args, exec) => {
    const data = await load(rootOf(args, exec))
    const action = accentless(args.acao || 'estado')
    const info = evaluateApproval(data)
    const stateFile = path.join(data.main, STATE_REL, APPROVAL_FILE)
    if (action === 'estado') return ok({ ...corpusStamp(data), ...info })
    if (action === 'aprovar') {
      if (info.pendencias.length > 0) {
        throw new Error(`não é possível aprovar infraestrutura; corrija pendências antes:\n- ${info.pendencias.join('\n- ')}`)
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
        aprovada: true,
        desatualizada: false,
        escopoMudou: false,
        revisaoNecessaria: false,
        aprovadaEm: next.aprovadaEm,
        seco: args.dry_run === true,
        mensagem: 'Infraestrutura aprovada para o escopo atual; pronta para avançar com /avancar para 05-code.',
      })
    }
    if (action === 'revogar') {
      const next = { aprovada: false, revogadaEm: new Date().toISOString(), infraHash: info.infraHash, escopoHash: info.escopoHash }
      if (args.dry_run !== true) {
        await ensureTmpIgnore(data.main)
        await writeAtomic(stateFile, `${JSON.stringify(next, null, 2)}\n`)
      }
      return ok({ ...corpusStamp(data), ...info, aprovada: false, revisaoNecessaria: true, seco: args.dry_run === true })
    }
    throw new Error(`ação inválida: ${args.acao}`)
  })

  tool('infra_write', 'Grava um arquivo dentro de 04-infrastructure/ com escrita atômica, diff e validação. Aceita dry_run.', {
    arquivo: { type: 'string', required: true, description: 'Caminho relativo a 04-infrastructure/ (ex.: infrastructure.md, decisions/01-banco.md).' },
    conteudo: { type: 'string', required: true, description: 'Conteúdo completo do arquivo.' },
    dry_run: { type: 'boolean', description: 'Simula sem gravar.' },
    raiz: { type: 'string', description: 'Raiz do projeto.' },
  }, async (args, exec) => {
    const main = rootOf(args, exec)
    const rel = String(args.arquivo).startsWith(`${INFRA_DIR}/`) ? args.arquivo.slice(INFRA_DIR.length + 1) : args.arquivo
    const target = path.join(main, INFRA_DIR, rel)
    assertInside(main, target)
    const before = existsSync(target) ? await readFile(target, 'utf8') : ''
    const after = String(args.conteudo).replace(/\s+$/, '') + '\n'
    const diff = diffLines(before, after)
    if (args.dry_run !== true && diff.mudou) await writeAtomic(target, after)
    const val = validate(await load(main))
    return ok({ arquivo: `${INFRA_DIR}/${rel}`, diff, mudou: diff.mudou, semAlteracao: !diff.mudou, seco: args.dry_run === true, erros: val.errors.length, avisos: val.warnings.length })
  })

  tool('infra_write_lote', 'Grava vários arquivos em 04-infrastructure/ e valida uma vez. Aceita dry_run.', {
    itens: {
      type: 'array',
      required: true,
      description: 'Lista de {arquivo, conteudo}.',
      items: { type: 'object', properties: { arquivo: { type: 'string' }, conteudo: { type: 'string' } }, required: ['arquivo', 'conteudo'] },
    },
    dry_run: { type: 'boolean', description: 'Simula sem gravar.' },
    raiz: { type: 'string', description: 'Raiz do projeto.' },
  }, async (args, exec) => {
    const main = rootOf(args, exec)
    const results = []
    for (const item of args.itens ?? []) {
      const rel = String(item.arquivo).startsWith(`${INFRA_DIR}/`) ? item.arquivo.slice(INFRA_DIR.length + 1) : item.arquivo
      const target = path.join(main, INFRA_DIR, rel)
      assertInside(main, target)
      const before = existsSync(target) ? await readFile(target, 'utf8') : ''
      const after = String(item.conteudo).replace(/\s+$/, '') + '\n'
      const diff = diffLines(before, after)
      if (args.dry_run !== true && diff.mudou) await writeAtomic(target, after)
      results.push({ arquivo: `${INFRA_DIR}/${rel}`, mudou: diff.mudou, diff })
    }
    const val = validate(await load(main))
    return ok({ itens: results, seco: args.dry_run === true, erros: val.errors.length, avisos: val.warnings.length })
  })

  tool('infra_patch', 'Substitui trecho exato em um único arquivo de 04-infrastructure/. Aceita dry_run.', {
    arquivo: { type: 'string', required: true, description: 'Caminho relativo a 04-infrastructure/.' },
    trecho: { type: 'string', required: true, description: 'Trecho exato e único.' },
    valor: { type: 'string', required: true, description: 'Novo texto.' },
    dry_run: { type: 'boolean', description: 'Simula sem gravar.' },
    raiz: { type: 'string', description: 'Raiz do projeto.' },
  }, async (args, exec) => {
    const main = rootOf(args, exec)
    const rel = String(args.arquivo).startsWith(`${INFRA_DIR}/`) ? args.arquivo.slice(INFRA_DIR.length + 1) : args.arquivo
    const target = path.join(main, INFRA_DIR, rel)
    assertInside(main, target)
    if (!existsSync(target)) throw new Error(`arquivo não encontrado: ${INFRA_DIR}/${rel}`)
    const before = await readFile(target, 'utf8')
    const count = before.split(args.trecho).length - 1
    if (count === 0) throw new Error('trecho não encontrado')
    if (count > 1) throw new Error(`trecho aparece ${count} vezes; informe trecho único`)
    const after = before.replace(args.trecho, args.valor)
    const diff = diffLines(before, after)
    if (args.dry_run !== true && diff.mudou) await writeAtomic(target, after)
    const val = validate(await load(main))
    return ok({ arquivo: `${INFRA_DIR}/${rel}`, diff, mudou: diff.mudou, seco: args.dry_run === true, erros: val.errors.length, avisos: val.warnings.length })
  })

  tool('infra_meta', 'Mostra prioridade herdada de 01-gather/ (não editável) e remove blocos manuais de Importância/Prioridade com normalizar.', {
    acao: { type: 'string', description: 'listar (padrão) ou normalizar.' },
    dry_run: { type: 'boolean', description: 'Simula sem gravar.' },
    raiz: { type: 'string', description: 'Raiz do projeto.' },
  }, async (args, exec) => {
    const data = await load(rootOf(args, exec))
    const action = accentless(args.acao || 'listar')
    if (action === 'definir') throw new Error('prioridade é herdada de 01-gather/ e não editável')
    if (action === 'listar') {
      return ok({
        regra: 'prioridade herdada dos prefixos ordinais de 01-gather/; não editável',
        editavel: false,
        arquivosComBlocoManual: data.files.filter((f) => f.name.endsWith('.md') && hasManualMeta(f.text)).map((f) => f.rel),
      })
    }
    if (action === 'normalizar') {
      const alterados = []
      for (const f of data.files) {
        if (!f.name.endsWith('.md')) continue
        const stripped = stripManualMeta(f.text)
        if (!stripped.removed) continue
        assertInside(data.main, f.full)
        if (args.dry_run !== true) await writeAtomic(f.full, stripped.text)
        alterados.push({ arquivo: f.rel, removidos: stripped.removed, diff: diffLines(f.text, stripped.text) })
      }
      return ok({ alterados, total: alterados.length, mudou: alterados.length > 0, seco: args.dry_run === true })
    }
    throw new Error(`ação inválida: ${args.acao}`)
  })

  tool('infra_ajuda', 'Imprime regras e catálogo de comandos da fase 04-infrastructure; gravar=true gera 04-infrastructure/AGENTS.md curto.', {
    gravar: { type: 'boolean', description: 'Grava 04-infrastructure/AGENTS.md curto.' },
    dry_run: { type: 'boolean', description: 'Simula sem gravar.' },
    raiz: { type: 'string', description: 'Raiz do projeto.' },
  }, async (args, exec) => {
    const main = rootOf(args, exec)
    const content = `${HELP_RULES.join('\n')}\n`
    if (args.gravar === true) {
      const target = path.join(main, INFRA_DIR, 'AGENTS.md')
      assertInside(main, target)
      const before = existsSync(target) ? await readFile(target, 'utf8') : ''
      const diff = diffLines(before, content)
      if (args.dry_run !== true && diff.mudou) await writeAtomic(target, content)
      return ok({ arquivo: `${INFRA_DIR}/AGENTS.md`, linhas: HELP_RULES.length, diff, mudou: diff.mudou, seco: args.dry_run === true })
    }
    return ok({ comandos: COMMANDS, regras: HELP_RULES })
  })
}
