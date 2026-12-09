/**
 * @teintinu/dhp-01-gather
 * Índice em memória + ferramentas de leitura e edição para a fase 01-gather
 * do levantamento de requisitos. Nada derivado é gravado: só os arquivos-fonte.
 */
import { readFileSync } from 'node:fs'
import { readFile, writeFile, readdir, mkdir, rename, stat } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'

export const name = 'dhp-01-gather'
export const inject = ['tools', 'skills', 'workingDirectory']

const GATHER_DIR = '01-gather'
const ID_HEAD = /^(#{1,2})\s+`([^`]+)`/
const VALID_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
const INTEGRATION_PREFIX = 'integracao-'
const LINK_RE = /\]\(([^)\s]+)\)/g
const QUESTION_RE = /^- `([a-z0-9][a-z0-9-]*)`\s*—\s*(.+?)\s*impacto:\s*(alto|médio|baixo)\.?\s*$/
const TTL = 400
const caches = new Map()

const STOP = new Set('a o as os um uma uns umas de do da dos das em no na nos nas por para com sem que se e ou mas como quando onde quem qual quais seu sua seus suas ele ela eles elas isso isto aquilo mais menos muito pouco já não sim também até sobre entre'.split(/\s+/))

function fenceFilter(lines) {
  const out = []
  let inside = false
  for (let i = 0; i < lines.length; i++) {
    if (/^\s*```/.test(lines[i])) { inside = !inside; continue }
    if (!inside) out.push([i, lines[i]])
  }
  return out
}

function relative(root, file) { return path.relative(root, file) }

/**
 * Raiz da fase 01-gather. Aceita o projeto com `01-gather/` dentro, a própria
 * pasta `01-gather` ou, ainda, um repositório antigo com as camadas na raiz.
 */
function gatherBase(base) {
  if (path.basename(base) === GATHER_DIR) return base
  const nested = path.join(base, GATHER_DIR)
  if (existsSync(nested)) return nested
  if (['product', 'features', 'domain'].some(dir => existsSync(path.join(base, dir)))) return base
  return nested
}

async function walk(dir, out) {
  let entries
  try { entries = await readdir(dir, { withFileTypes: true }) } catch { return }
  for (const entry of entries) {
    if (entry.name.startsWith('.')) continue
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) await walk(full, out)
    else if (entry.isFile() && entry.name.endsWith('.md')) out.push(full)
  }
}

function typeOf(file) {
  if (file.includes(`${path.sep}domain${path.sep}cenarios${path.sep}`)) return 'cenario'
  if (file.includes(`${path.sep}domain${path.sep}test-cases${path.sep}`)) return 'caso'
  if (file.includes(`${path.sep}features${path.sep}`)) return 'feature'
  return 'outro'
}

function isIntegrationBlock(block) {
  if (block.type !== 'feature') return false
  const rel = block.file.split(path.sep).join('/')
  return block.id.startsWith(INTEGRATION_PREFIX) || rel.includes('/features/integracoes/')
}

/** Texto de uma seção `##`, sem o título e sem as seções seguintes. */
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

/** Features relacionadas no card de integração, uma por linha iniciada por item e crase. */
function relatedIds(body) {
  const text = sectionText(body, '## features relacionadas') ?? ''
  const ids = []
  for (const line of text.split('\n')) {
    const m = /^\s*-\s*`([^`]+)`/.exec(line)
    if (m) ids.push(m[1])
  }
  return ids
}

function parseBlocks(file, lines) {
  const vis = fenceFilter(lines)
  const heads = []
  for (const [i, line] of vis) {
    const m = ID_HEAD.exec(line)
    if (m) heads.push({ i, level: m[1].length, id: m[2] })
  }
  const blocks = []
  for (let h = 0; h < heads.length; h++) {
    const head = heads[h]
    let end = lines.length
    for (let j = h + 1; j < heads.length; j++) {
      if (heads[j].level <= head.level) { end = heads[j].i; break }
    }
    blocks.push({
      id: head.id, level: head.level, file, start: head.i + 1, end,
      body: lines.slice(head.i, end).join('\n'), type: typeOf(file),
    })
  }
  return blocks
}

async function build(root) {
  const files = []
  for (const sub of ['features', 'domain', 'product']) await walk(path.join(root, sub), files)
  const blocks = []
  const links = []
  const questions = []
  const maps = []
  const texts = new Map()
  for (const file of files) {
    const text = await readFile(file, 'utf8')
    texts.set(file, text)
    const lines = text.split('\n')
    blocks.push(...parseBlocks(file, lines))
    const vis = fenceFilter(lines)
    for (const [i, line] of vis) {
      LINK_RE.lastIndex = 0
      let m
      while ((m = LINK_RE.exec(line))) {
        const target = m[1]
        if (target.startsWith('http') || target.startsWith('#') || target.startsWith('mailto:')) continue
        links.push({ file, line: i + 1, target, ok: existsSync(path.resolve(path.dirname(file), target.split('#')[0])) })
      }
    }
    // perguntas
    let inside = false
    for (const [i, line] of vis) {
      if (line.startsWith('## Perguntas abertas')) { inside = true; continue }
      if (inside && line.startsWith('## ')) inside = false
      if (inside && /^-\s+\S/.test(line)) {
        const m = QUESTION_RE.exec(line)
        questions.push({
          file, line: i + 1, ok: !!m, id: m?.[1],
          text: m?.[2] ?? clean(line.replace(/^-\s*/, '')),
          impacto: m?.[3],
        })
      }
    }
    // mapa
    const mi = text.indexOf('## Mapa da família')
    if (mi >= 0) {
      const section = text.slice(mi)
      maps.push({ file, ids: [...section.matchAll(/^\|\s*`([a-z0-9][a-z0-9-]*)`\s*\|/gm)].map(m => m[1]) })
    }
  }
  const flagsFile = path.join(root, 'features', 'flags.md')
  const flags = new Set()
  if (existsSync(flagsFile)) {
    for (const line of readFileSync(flagsFile, 'utf8').split('\n')) {
      const m = /^\|\s*`([a-z0-9][a-z0-9-]*)`\s*\|/.exec(line)
      if (m) flags.add(m[1])
    }
  }
  return { root, files, blocks, links, questions, maps, flags, texts, at: Date.now() }
}

async function load(root, force = false) {
  const hit = caches.get(root)
  if (!force && hit && Date.now() - hit.at < TTL) return hit.data
  const data = await build(root)
  caches.set(root, { at: Date.now(), data })
  return data
}

function invalidate(root) { caches.delete(root) }

function validate(data) {
  const errors = []
  const warnings = []
  const seen = new Map()
  for (const b of data.blocks) {
    if (!VALID_ID.test(b.id)) warnings.push(`${relative(data.root, b.file)}:${b.start}: identificador fora do padrão \`${b.id}\``)
    if (seen.has(b.id) && seen.get(b.id) !== b.file) errors.push(`${relative(data.root, b.file)}:${b.start}: identificador duplicado \`${b.id}\` (já em ${relative(data.root, seen.get(b.id))})`)
    else seen.set(b.id, b.file)
    if (b.type === 'feature' && b.level === 2) {
      if (!b.body.includes('**história.**')) warnings.push(`${relative(data.root, b.file)}:${b.start}: card \`${b.id}\` sem **história.**`)
      if (!b.body.includes('**sai.**')) warnings.push(`${relative(data.root, b.file)}:${b.start}: card \`${b.id}\` sem **sai.**`)
    }
    if (b.type === 'feature' && b.level === 1) {
      if (isIntegrationBlock(b)) {
        for (const section of ['## descrição', '## url', '## pricing', '## licenciamento', '## features relacionadas']) {
          if (!b.body.includes(section)) errors.push(`${relative(data.root, b.file)}:${b.start}: integração \`${b.id}\` sem ${section.slice(3)}`)
        }
        if (!b.body.includes('## história')) warnings.push(`${relative(data.root, b.file)}:${b.start}: integração \`${b.id}\` sem história`)
        const related = relatedIds(b.body)
        if (b.body.includes('## features relacionadas') && related.length === 0) errors.push(`${relative(data.root, b.file)}:${b.start}: integração \`${b.id}\` sem features relacionadas`)
        for (const id of related) {
          if (id === b.id) errors.push(`${relative(data.root, b.file)}:${b.start}: integração \`${b.id}\` relaciona a si mesma`)
          else if (!data.blocks.some(x => x.id === id && x.type === 'feature')) errors.push(`${relative(data.root, b.file)}:${b.start}: integração \`${b.id}\` cita \`${id}\` inexistente`)
        }
        const url = sectionText(b.body, '## url')
        if (b.body.includes('## url') && (!url || !/https?:\/\//.test(url))) errors.push(`${relative(data.root, b.file)}:${b.start}: integração \`${b.id}\` sem link http(s) em url`)
        const pricing = sectionText(b.body, '## pricing')
        if (b.body.includes('## pricing') && (!pricing || !clean(pricing))) errors.push(`${relative(data.root, b.file)}:${b.start}: integração \`${b.id}\` sem pricing`)
        const licenciamento = sectionText(b.body, '## licenciamento')
        if (b.body.includes('## licenciamento') && (!licenciamento || !clean(licenciamento))) errors.push(`${relative(data.root, b.file)}:${b.start}: integração \`${b.id}\` sem licenciamento`)
        const sdk = sectionText(b.body, '## sdk')
        if (b.body.includes('## sdk')) {
          if (!sdk || !clean(sdk)) errors.push(`${relative(data.root, b.file)}:${b.start}: integração \`${b.id}\` com sdk vazio`)
          else if (!/linguagens/i.test(sdk)) errors.push(`${relative(data.root, b.file)}:${b.start}: integração \`${b.id}\` com SDK sem linguagens suportadas`)
        }
      } else {
        for (const section of ['## história', '## quem usa', '## entra', '## sai']) {
          if (!b.body.includes(section)) warnings.push(`${relative(data.root, b.file)}:${b.start}: card \`${b.id}\` sem ${section.slice(3)}`)
        }
      }
    }
    if (b.type === 'feature' && isIntegrationBlock(b) && b.level === 2) {
      errors.push(`${relative(data.root, b.file)}:${b.start}: integração \`${b.id}\` precisa de card completo em arquivo próprio`)
    }
    if (b.type === 'feature' && b.file.split(path.sep).join('/').includes('/features/integracoes/') && !b.id.startsWith(INTEGRATION_PREFIX)) {
      warnings.push(`${relative(data.root, b.file)}:${b.start}: integração \`${b.id}\` fora do padrão \`${INTEGRATION_PREFIX}<provedor>\``)
    }
    if (b.type === 'cenario' && b.level === 2) {
      for (const label of ['**quem.**', '**onde.**', '**o que acontece.**', '**o que se espera.**']) {
        if (!b.body.includes(label)) errors.push(`${relative(data.root, b.file)}:${b.start}: cenário \`${b.id}\` sem ${label}`)
      }
    }
    if (b.type === 'caso' && b.level === 2) {
      for (const verb of ['dado', 'quando', 'então']) {
        if (!new RegExp(`^${verb}\\b`, 'm').test(b.body)) errors.push(`${relative(data.root, b.file)}:${b.start}: caso \`${b.id}\` sem ${verb}`)
      }
    }
  }
  for (const l of data.links) if (!l.ok) errors.push(`${relative(data.root, l.file)}:${l.line}: link quebrado ${l.target}`)
  for (const q of data.questions) if (!q.ok) warnings.push(`${relative(data.root, q.file)}:${q.line}: pergunta fora do formato`)
  for (const m of data.maps) {
    const ids = new Set(data.blocks.filter(b => b.file === m.file && b.level <= 2).map(b => b.id))
    for (const id of ids) if (!m.ids.includes(id)) errors.push(`${relative(data.root, m.file)}: \`${id}\` sem linha no mapa da família`)
  }
  return { errors, warnings }
}

function ok(value) { return JSON.stringify(value, null, 2) }
function clean(text) { return String(text ?? '').replace(/\s+/g, ' ').trim() }

function assertId(id) {
  if (!VALID_ID.test(id)) throw new Error(`identificador inválido: ${id}`)
}

function safeInside(root, target) {
  const rel = String(target ?? '').replace(new RegExp(`^${GATHER_DIR}/`), '')
  const full = path.resolve(root, rel)
  if (full !== root && !full.startsWith(root + path.sep)) throw new Error(`caminho fora do repositório: ${target}`)
  return full
}

async function writeAtomic(file, text) {
  const tmp = `${file}.tmp-${process.pid}-${Date.now()}`
  await writeFile(tmp, text, 'utf8')
  await rename(tmp, file)
}

function slug(text) {
  return clean(text).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').split('-').filter(w => w && !STOP.has(w)).slice(0, 4).join('-')
}

function tokens(text) {
  return new Set(clean(text).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').split(/[^a-z0-9]+/).filter(w => w.length > 3 && !STOP.has(w)))
}

function jaccard(a, b) {
  if (!a.size || !b.size) return 0
  let inter = 0
  for (const t of a) if (b.has(t)) inter++
  return inter / (a.size + b.size - inter)
}

function cardText(a) {
  const lines = [`## \`${a.id}\``, '']
  if (a.historia) lines.push(`**história.** ${clean(a.historia)}`, '')
  if (a.entra) lines.push(`**entra.** ${clean(a.entra)}`, '')
  if (a.sai) lines.push(`**sai.** ${clean(a.sai)}`, '')
  if (a.bordas) lines.push(`**bordas.** ${clean(a.bordas)}`, '')
  return lines.join('\n')
}

/** Linhas de item para features relacionadas, aceitando ids soltos ou markdown já pronto. */
function relatedLines(value) {
  const raw = String(value ?? '').trim()
  if (raw === '') return ''
  if (raw.includes('`')) {
    if (!raw.includes('\n') && raw.includes(',')) {
      return raw.split(',').map(part => part.trim()).filter(Boolean)
        .map(part => (part.startsWith('- ') ? part : `- ${part}`)).join('\n')
    }
    return raw.split('\n').map(line => line.trim()).filter(Boolean)
      .map(line => (line.startsWith('- ') ? line : `- ${line}`)).join('\n')
  }
  return raw.split(/[,\n;]+/).map(part => part.trim()).filter(Boolean)
    .map(part => `- \`${part.replace(/`/g, '').toLowerCase()}\``).join('\n')
}

/** URL por linha, completando esquema quando o texto veio sem ele. */
function urlLines(value) {
  return String(value ?? '').split(/[\s,]+/).map(part => part.trim()).filter(Boolean)
    .map(url => (/^https?:\/\//i.test(url) ? url : `https://${url}`))
}

function insertBefore(text, marker, block) {
  const i = text.indexOf(marker)
  if (i >= 0) return text.slice(0, i) + block + '\n' + text.slice(i)
  return text.trimEnd() + '\n\n' + block + '\n'
}

function addMapRow(text, row) {
  if (!text.includes('## Mapa da família')) {
    const map = `## Mapa da família\n\n| feature | quem | flags | depende |\n|---|---|---|---|\n${row}\n`
    const marker = text.includes('## fora de escopo') ? '## fora de escopo' : '## Fora de escopo'
    return insertBefore(text, marker, map)
  }
  const i = text.indexOf('## Mapa da família')
  const after = text.slice(i)
  const lines = after.split('\n')
  let last = 0
  for (let n = 0; n < lines.length; n++) if (lines[n].startsWith('|')) last = n
  lines.splice(last + 1, 0, row)
  return text.slice(0, i) + lines.join('\n')
}

async function familyFile(root, familia) {
  const dir = path.join(root, 'features', familia)
  if (existsSync(dir)) {
    const entries = (await readdir(dir)).filter(n => n.endsWith('.md') && n !== 'README.md').sort()
    if (entries.length) return path.join(dir, entries[0])
  } else {
    await mkdir(dir, { recursive: true })
  }
  const file = path.join(dir, `${familia}.md`)
  if (!existsSync(file)) await writeFile(file, `# ${familia}\n\n`, 'utf8')
  return file
}

function findBlock(data, id) {
  const b = data.blocks.find(x => x.id === id)
  if (!b) throw new Error(`identificador não encontrado: ${id}`)
  return b
}

/* -------------------------------------------------------------------------
 * Revisão geral
 *
 * O diagnóstico é mecânico: rastreabilidade, cobertura, dependências, links e
 * sinais de linguagem. A leitura semântica continua com o modelo, em lotes
 * que percorrem cada linha dos documentos uma única vez.
 * ---------------------------------------------------------------------- */

/** Termos que denunciam solução onde o repositório deve descrever problema. */
const SOLUTION_TERMS_RE = /\b(SQL|HTTP|JSON|React|Vue|Angular|Postgres(?:QL)?|MySQL|MongoDB|AWS|GCP|Azure|Firebase|Docker|Kubernetes|microservi[cç]os?|endpoints?|backend|frontend|framework|SDK|banco de dados)\b/i
/** Marcas de changelog ou lápide, que a gramática proíbe. */
const CHANGELOG_RE = /\b(antes era|antigamente|mudou de|nesta versão|versão anterior|changelog|atualizado em)\b/i
/** Tamanho máximo de uma unidade de leitura, para o lote nunca estourar. */
const REVIEW_UNIT_MAX = 7000
/** Caracteres por lote de leitura; o modelo pode diminuir ou aumentar. */
const REVIEW_LIMIT = 14000

function accentless(text) {
  return clean(text).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
}

function capList(list, cap) {
  if (list.length <= cap) return list
  return [...list.slice(0, cap), `… +${list.length - cap} não listados (use detalhe: "completo")`]
}

function capObject(object, cap) {
  return Object.fromEntries(Object.entries(object).map(([key, value]) => [key, Array.isArray(value) ? capList(value, cap) : value]))
}

function backtickIds(cell) {
  return [...String(cell ?? '').matchAll(/`([^`]+)`/g)].map(m => m[1])
}

/** Linhas de todas as tabelas `## Mapa da família`, com coluna e linha. */
function mapRows(data) {
  const rows = []
  for (const [file, text] of data.texts) {
    const lines = text.split('\n')
    let inside = false
    let header = []
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i]
      if (/^##\s+Mapa da fam/i.test(line)) { inside = true; header = []; continue }
      if (inside && /^##\s+/.test(line)) { inside = false; continue }
      if (!inside || !/^\|\s*`?/.test(line)) continue
      const cells = line.replace(/^\s*\|/, '').replace(/\|\s*$/, '').split('|').map(c => c.trim())
      if (cells.length < 2) continue
      if (header.length === 0 && /^feature$/i.test(cells[0].replace(/`/g, ''))) {
        header = cells.map(c => c.replace(/`/g, '').toLowerCase())
        continue
      }
      const column = (name, fallback) => {
        const at = header.findIndex(c => c === name)
        return at >= 0 ? at : fallback
      }
      const feature = backtickIds(cells[column('feature', 0)])[0]
      if (!feature) continue
      rows.push({
        file, line: i + 1, feature,
        flags: backtickIds(cells[column('flags', 2)] ?? ''),
        depende: backtickIds(cells[column('depende', 3)] ?? ''),
      })
    }
  }
  return rows
}

/** Arestas feature → feature declaradas no mapa, sem repetição. */
function mapEdges(rows) {
  const edges = []
  const seen = new Set()
  for (const row of rows) {
    for (const dep of row.depende) {
      if (dep === row.feature) continue
      const key = `${row.feature}\u0000${dep}`
      if (seen.has(key)) continue
      seen.add(key)
      edges.push([row.feature, dep])
    }
  }
  return edges
}

/** Oferta de cada integração: integração → features relacionadas. */
function integrationOffers(data) {
  const offers = new Map()
  for (const block of data.blocks.filter(isIntegrationBlock)) {
    offers.set(block.id, relatedIds(block.body))
  }
  return offers
}

/** Ciclos simples no grafo de dependências, sem repetir o mesmo conjunto. */
function dependencyCycles(edges, ids) {
  const adj = new Map()
  for (const [from, to] of edges) {
    if (!ids.has(from) || !ids.has(to)) continue
    if (!adj.has(from)) adj.set(from, new Set())
    adj.get(from).add(to)
  }
  const color = new Map()
  const stack = []
  const cycles = []
  const visit = (node) => {
    color.set(node, 1)
    stack.push(node)
    for (const next of adj.get(node) ?? []) {
      if (color.get(next) === 1) {
        const at = stack.indexOf(next)
        if (at >= 0) cycles.push([...stack.slice(at), next])
      } else if (!color.has(next)) {
        visit(next)
      }
    }
    stack.pop()
    color.set(node, 2)
  }
  for (const node of adj.keys()) if (!color.has(node)) visit(node)
  const seen = new Set()
  const unique = []
  for (const cycle of cycles) {
    const key = [...new Set(cycle)].sort().join('|')
    if (seen.has(key)) continue
    seen.add(key)
    unique.push(cycle)
  }
  return unique.slice(0, 10)
}

/** Cobertura entre cards, cenários e casos, mais famílias incompletas. */
function coverageReport(data, edges, rows) {
  const ids = new Set(data.blocks.map(b => b.id))
  const features = data.blocks.filter(b => b.type === 'feature')
  const behaviors = features.filter(b => !isIntegrationBlock(b))
  const scenarios = data.blocks.filter(b => b.type === 'cenario')
  const cases = data.blocks.filter(b => b.type === 'caso')
  const loc = (b) => `${relative(data.root, b.file)}:${b.start}`
  const label = (b) => `\`${b.id}\` — ${loc(b)}`

  const caseFeature = new Map()
  const caseScenario = new Map()
  for (const c of cases) {
    const f = /^feature:\s*`([^`]+)`/m.exec(c.body)
    const s = /^cen[áa]rio:\s*`([^`]+)`/m.exec(c.body)
    if (f) caseFeature.set(c.id, f[1])
    if (s) caseScenario.set(c.id, s[1])
  }
  const scenarioFeatures = new Map()
  const scenarioDeriva = new Map()
  for (const s of scenarios) {
    const m = /^\*\*features\.\*\*\s*(.+)$/m.exec(s.body)
    scenarioFeatures.set(s.id, m ? backtickIds(m[1]) : [])
    scenarioDeriva.set(s.id, /^\*\*deriva de\.\*\*/m.test(s.body))
  }

  const withScenario = new Set([].concat(...scenarioFeatures.values()))
  const withCase = new Set(caseFeature.values())
  const scenarioWithCase = new Set(caseScenario.values())

  const featuresSemCenario = behaviors.filter(f => !withScenario.has(f.id)).map(label)
  const featuresSemCaso = behaviors.filter(f => !withCase.has(f.id)).map(label)
  const cenariosSemCaso = scenarios.filter(s => !scenarioWithCase.has(s.id)).map(label)
  const cenariosSemFeatures = scenarios.filter(s => (scenarioFeatures.get(s.id) ?? []).length === 0).map(label)
  const cenariosSemDeriva = scenarios.filter(s => !scenarioDeriva.get(s.id)).map(label)
  const cenariosFeatureInexistente = []
  for (const s of scenarios) {
    for (const f of scenarioFeatures.get(s.id) ?? []) {
      if (!ids.has(f)) cenariosFeatureInexistente.push(`${label(s)} cita feature \`${f}\` inexistente`)
    }
  }
  const casosSemFeature = cases.filter(c => !caseFeature.has(c.id)).map(label)
  const casosSemCenario = cases.filter(c => !caseScenario.has(c.id)).map(label)
  const casosFeatureInexistente = cases.filter(c => caseFeature.has(c.id) && !ids.has(caseFeature.get(c.id)))
    .map(c => `${label(c)} cita feature \`${caseFeature.get(c.id)}\` inexistente`)
  const casosCenarioInexistente = cases.filter(c => caseScenario.has(c.id) && !ids.has(caseScenario.get(c.id)))
    .map(c => `${label(c)} cita cenário \`${caseScenario.get(c.id)}\` inexistente`)

  const familyDirs = [...new Set(features.map(f => path.dirname(f.file)))]
    .filter(dir => path.basename(dir).toLowerCase() !== 'readme.md')
  const dirHasFora = (dir) => data.files
    .filter(file => path.dirname(file) === dir)
    .some(file => /^##\s+fora de escopo/im.test(data.texts.get(file) ?? ''))
  const familiasSemMapa = familyDirs
    .filter(dir => !data.maps.some(m => path.dirname(m.file) === dir))
    .map(dir => `${relative(data.root, dir)}/`)
  const familiasSemFora = familyDirs
    .filter(dir => !dirHasFora(dir))
    .map(dir => `${relative(data.root, dir)}/`)

  const dependenciasInexistentes = edges
    .filter(([from, to]) => ids.has(from) && !ids.has(to))
    .map(([from, to]) => `\`${from}\` depende de \`${to}\` inexistente`)
  const ciclos = dependencyCycles(edges, ids).map(cycle => cycle.join(' → '))

  const flagsDesconhecidas = []
  if (data.flags.size > 0) {
    for (const row of rows) {
      for (const flag of row.flags) {
        if (!data.flags.has(flag)) flagsDesconhecidas.push(`\`${flag}\` — ${relative(data.root, row.file)}:${row.line}`)
      }
    }
  }

  const mapaDuplicado = []
  const mapaLinhasSemCard = []
  const mapGroups = new Map()
  for (const row of rows) {
    const rel = relative(data.root, row.file)
    const key = `${rel}\u0000${row.feature}`
    if (!mapGroups.has(key)) mapGroups.set(key, [])
    mapGroups.get(key).push(row.line)
    const fileBlocks = data.blocks.filter(b => b.file === row.file)
    if (!fileBlocks.some(b => b.id === row.feature)) mapaLinhasSemCard.push(`\`${row.feature}\` — ${rel}:${row.line}`)
  }
  for (const [key, lines] of mapGroups) {
    if (lines.length < 2) continue
    const [rel, feature] = key.split('\u0000')
    mapaDuplicado.push(`\`${feature}\` — ${rel}:${lines.join(', ')}`)
  }

  const personasCitadas = new Map()
  for (const s of scenarios) {
    const m = /^\*\*quem\.\*\*\s*(.+)$/m.exec(s.body)
    if (!m) continue
    for (const name of backtickIds(m[1])) personasCitadas.set(name, s)
  }
  const personasAchadas = []
  const personaFiles = data.files.filter(f => f.includes(`${path.sep}domain${path.sep}personas${path.sep}`))
  if (personaFiles.length > 0) {
    const personaText = personaFiles.map(f => data.texts.get(f) ?? '').join('\n')
    for (const [name, scenario] of personasCitadas) {
      const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      const found = personaText.includes(`\`${name}\``) || new RegExp(`(^|[^a-z0-9-])${escaped}([^a-z0-9-]|$)`, 'i').test(personaText)
      if (!found) personasAchadas.push(`\`${name}\` — ${label(scenario)}`)
    }
  }

  return {
    featuresSemCenario,
    featuresSemCaso,
    cenariosSemCaso,
    cenariosSemFeatures,
    cenariosSemDeriva,
    cenariosFeatureInexistente,
    casosSemFeature,
    casosSemCenario,
    casosFeatureInexistente,
    casosCenarioInexistente,
    familiasSemMapa,
    familiasSemFora,
    dependenciasInexistentes,
    ciclos,
    flagsDesconhecidas,
    mapaDuplicado,
    mapaLinhasSemCard,
    personasCitadasNaoDefinidas: personasAchadas,
  }
}

/** Leads de revisão semântica: duplicata, ID parecido, pergunta repetida, solução e lápide. */
function suspectReport(data) {
  const features = data.blocks.filter(b => b.type === 'feature')
  const idsParecidos = []
  for (let i = 0; i < features.length; i++) {
    for (let j = i + 1; j < features.length; j++) {
      const a = features[i].id
      const b = features[j].id
      if (a === b) continue
      const at = new Set(a.split('-'))
      const bt = new Set(b.split('-'))
      const score = jaccard(at, bt)
      const prefix = a.startsWith(`${b}-`) || b.startsWith(`${a}-`)
      if (prefix || (score >= 0.66 && at.size > 1 && bt.size > 1)) {
        idsParecidos.push({ a, b, score: Number(score.toFixed(2)), prefix })
      }
    }
  }
  idsParecidos.sort((x, y) => Number(y.prefix) - Number(x.prefix) || y.score - x.score)

  const cardsParecidos = []
  const featureTokens = features.map(f => ({ id: f.id, tokens: tokens(f.body) }))
  for (let i = 0; i < featureTokens.length; i++) {
    for (let j = i + 1; j < featureTokens.length; j++) {
      const score = jaccard(featureTokens[i].tokens, featureTokens[j].tokens)
      if (score >= 0.5) cardsParecidos.push({ a: featureTokens[i].id, b: featureTokens[j].id, score: Number(score.toFixed(2)) })
    }
  }
  cardsParecidos.sort((x, y) => y.score - x.score)

  const perguntas = new Map()
  const perguntasRepetidas = []
  for (const q of data.questions) {
    if (!q.ok) continue
    const key = accentless(q.text ?? '').replace(/[^a-z0-9]+/g, ' ').trim()
    if (!key) continue
    if (perguntas.has(key)) perguntasRepetidas.push(`${q.id} — ${relative(data.root, q.file)}:${q.line} repete ${perguntas.get(key)}`)
    else perguntas.set(key, `${q.id} (${relative(data.root, q.file)}:${q.line})`)
  }

  const linguagemDeSolucao = []
  const lapides = []
  const integrationRanges = new Map()
  for (const b of data.blocks.filter(isIntegrationBlock)) {
    const ranges = integrationRanges.get(b.file) ?? []
    ranges.push([b.start - 1, b.end])
    integrationRanges.set(b.file, ranges)
  }
  for (const [file, text] of data.texts) {
    const rel = relative(data.root, file)
    if (!rel.startsWith('features/') && !rel.startsWith('product/')) continue
    if (rel.endsWith('flags.md')) continue
    const ranges = integrationRanges.get(file) ?? []
    const lines = text.split('\n')
    for (const [i, line] of fenceFilter(lines)) {
      const inIntegration = ranges.some(([from, to]) => i >= from && i < to)
      if (!inIntegration) {
        const term = SOLUTION_TERMS_RE.exec(line)
        if (term) linguagemDeSolucao.push(`"${term[0]}" — ${rel}:${i + 1}: ${clean(line).slice(0, 120)}`)
      }
      if (CHANGELOG_RE.test(line)) lapides.push(`${rel}:${i + 1}: ${clean(line).slice(0, 120)}`)
    }
  }

  return {
    idsParecidos: idsParecidos.map(p => `\`${p.a}\` ↔ \`${p.b}\` (${p.prefix ? 'prefixo' : `similaridade ${p.score}`})`),
    cardsParecidos: cardsParecidos.map(p => `\`${p.a}\` ↔ \`${p.b}\` (similaridade ${p.score})`),
    perguntasRepetidas,
    linguagemDeSolucao,
    lapides,
  }
}

function reviewLayer(rel) {
  if (rel.startsWith('product/')) return 0
  if (rel.startsWith('domain/')) return 1
  return 2
}

function pushUnit(units, data, file, lines, start, end, meta) {
  while (start < end && lines[start].trim() === '') start++
  while (end > start && lines[end - 1].trim() === '') end--
  if (start >= end) return
  const rel = relative(data.root, file)
  const heading = /^#+\s+(.+)$/.exec(lines[start])
  units.push({
    arquivo: rel,
    inicio: start + 1,
    fim: end,
    id: meta.id,
    tipo: meta.tipo,
    titulo: clean(heading ? heading[1] : rel).replace(/`/g, ''),
    texto: lines.slice(start, end).join('\n').replace(/[ \t]+$/gm, ''),
  })
}

/** Unidades que cobrem cada linha de product/, domain/ e features/ uma vez. */
function reviewUnits(data) {
  const units = []
  const files = [...data.texts.keys()].sort((a, b) => {
    const ra = relative(data.root, a)
    const rb = relative(data.root, b)
    return reviewLayer(ra) - reviewLayer(rb) || ra.localeCompare(rb)
  })
  for (const file of files) {
    const lines = (data.texts.get(file) ?? '').split('\n')
    const blocks = data.blocks.filter(b => b.file === file).sort((x, y) => x.start - y.start)
    const covered = new Uint8Array(lines.length)
    for (const block of blocks) {
      const from = Math.max(0, block.start - 1)
      const to = Math.min(lines.length, block.end)
      for (let i = from; i < to; i++) covered[i] = 1
      pushUnit(units, data, file, lines, from, to, { id: block.id, tipo: block.type })
    }
    let i = 0
    while (i < lines.length) {
      if (covered[i]) { i++; continue }
      let end = i
      while (end < lines.length && !covered[end]) end++
      let start = i
      for (let k = i; k < end; k++) {
        if (k > i && /^#{1,2}\s+/.test(lines[k])) {
          pushUnit(units, data, file, lines, start, k, { tipo: 'trecho' })
          start = k
        }
      }
      pushUnit(units, data, file, lines, start, end, { tipo: 'trecho' })
      i = end
    }
  }
  units.sort((a, b) => reviewLayer(a.arquivo) - reviewLayer(b.arquivo) ||
    a.arquivo.localeCompare(b.arquivo) || a.inicio - b.inicio)

  const out = []
  for (const unit of units) {
    if (unit.texto.length <= REVIEW_UNIT_MAX) { out.push(unit); continue }
    const lines = unit.texto.split('\n')
    const chunks = []
    let start = 0
    while (start < lines.length) {
      let end = start
      let chars = 0
      while (end < lines.length && (end === start || chars + lines[end].length + 1 <= REVIEW_UNIT_MAX)) {
        chars += lines[end].length + 1
        end++
      }
      chunks.push({ lines: lines.slice(start, end), offset: start })
      start = end
    }
    chunks.forEach((chunk, index) => {
      out.push({
        ...unit,
        inicio: unit.inicio + chunk.offset,
        fim: unit.inicio + chunk.offset + chunk.lines.length - 1,
        texto: chunk.lines.join('\n'),
        parte: `${index + 1}/${chunks.length}`,
      })
    })
  }
  return out
}

function clampNumber(value, min, max, fallback) {
  const number = Number(value)
  if (!Number.isFinite(number)) return fallback
  return Math.min(max, Math.max(min, Math.floor(number)))
}

const REVIEW_PROTOCOL = [
  'Leia o diagnóstico e todos os lotes antes de concluir; o cursor só termina em fim.',
  'Não edite entre lotes: uma edição desloca o cursor; se editar, recomece em cursor 0.',
  'Procure conceito repetido, solução vazada, comportamento sem borda, persona ou lugar citado sem definição e caso que não prova o card.',
  'Confira cada integração: descrição, url, pricing, licenciamento, features relacionadas, falha do provedor e, se houver SDK, linguagens.',
  'Compare product/, domain/ e features/: contradição entre as três camadas é achado, não detalhe.',
  'Corrija o que é claro na hora, com as ferramentas de edição.',
  'O que depende de decisão vira pergunta aberta com identificador e impacto.',
  'Registre no TODO.md apenas o que ficou pendente, com acao "registrar".',
  'Rode req_validate no fim e mostre o que corrigiu e o que registrou.',
]

/** Insere marcadores no bloco `revisar` do TODO.md, criando-o quando falta. */
function appendReviewBullets(text, bullets) {
  const lines = text.split('\n')
  const head = lines.findIndex(line => /^#{1,6}\s+.*revis/i.test(line))
  if (head < 0) {
    const base = text.trimEnd()
    return `${base}${base === '' ? '' : '\n\n'}## revisar\n\n${bullets.join('\n')}\n`
  }
  const level = /^(#{1,6})/.exec(lines[head])[1].length
  let end = head + 1
  while (end < lines.length) {
    const heading = /^(#{1,6})\s+/.exec(lines[end])
    if (heading && heading[1].length <= level) break
    end++
  }
  let at = end
  while (at > head + 1 && lines[at - 1].trim() === '') at--
  const insert = [...bullets]
  if (at < lines.length && lines[at].trim() !== '') insert.push('')
  lines.splice(at, 0, ...insert)
  return lines.join('\n')
}

export function apply(ctx, config) {
  // A entrada de raiz existe só para carregar a metade de navegador do bundle
  // (os contadores de pendências e TODOs). Ferramentas e skill pertencem ao
  // preset, que monta este mesmo pacote no escopo da sessão.
  if (config?.uiOnly === true) return
  const rootOf = (args, exec) => {
    if (args.raiz) return gatherBase(path.resolve(String(args.raiz)))
    const session = exec?.agent?.session
    if (session) { try { return gatherBase(ctx.workingDirectory.get(session)) } catch {} }
    return gatherBase(process.cwd())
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
  const register = (def) => ctx.tools.register({
    ...def,
    parameters: compileParams(def.parameters),
    output: { schema: { type: 'string' }, render: (_args, value) => [{ type: 'text', text: String(value) }] },
  })
  const tool = (name, description, parameters, execute) => register({ name, description, parameters, execute })

  tool('req_status', 'Resumo do levantamento: contagens, erros e avisos. Use antes de varrer arquivos.', {
    raiz: { type: 'string', description: 'Raiz do repositório; omitido usa o diretório da sessão.' },
  }, async (args, exec) => {
    const root = rootOf(args, exec)
    const data = await load(root)
    const v = validate(data)
    const by = (t) => data.blocks.filter(b => b.type === t).length
    return ok({
      raiz: root, arquivos: data.files.length, features: by('feature'), integracoes: data.blocks.filter(isIntegrationBlock).length,
      cenarios: by('cenario'), casos: by('caso'), perguntas: data.questions.length, mapas: data.maps.length,
      erros: v.errors.length, avisos: v.warnings.length,
      primeirosErros: v.errors.slice(0, 8), primeirosAvisos: v.warnings.slice(0, 8),
    })
  })

  tool('req_find', 'Procura identificador ou texto no índice e devolve poucos resultados.', {
    texto: { type: 'string', description: 'Texto ou identificador procurado.' },
    tipo: { type: 'string', description: 'feature, cenario, caso ou outro.' },
    limite: { type: 'number', description: 'Máximo de resultados (padrão 15).' },
    raiz: { type: 'string', description: 'Raiz do projeto; a fase 01-gather é localizada dentro.' },
  }, async (args, exec) => {
    const data = await load(rootOf(args, exec))
    const q = clean(args.texto).toLowerCase()
    const limit = Math.min(Number(args.limite) || 15, 50)
    const hits = data.blocks.filter(b => (!args.tipo || b.type === args.tipo) &&
      (b.id.includes(q) || b.body.toLowerCase().includes(q)))
      .sort((a, b) => (a.id === q ? 0 : 1) - (b.id === q ? 0 : 1) || a.id.length - b.id.length)
      .slice(0, limit)
    return ok(hits.map(b => ({ id: b.id, tipo: b.type, arquivo: relative(data.root, b.file), linha: b.start })))
  })

  tool('req_get', 'Lê um bloco pelo identificador, com arquivo e linhas.', {
    id: { type: 'string', required: true, description: 'Identificador.' },
    raiz: { type: 'string', description: 'Raiz do projeto; a fase 01-gather é localizada dentro.' },
  }, async (args, exec) => {
    const data = await load(rootOf(args, exec))
    const b = findBlock(data, args.id)
    return ok({ id: b.id, tipo: b.type, arquivo: relative(data.root, b.file), linhas: [b.start, b.end], corpo: b.body.slice(0, 8000) })
  })

  tool('req_references', 'Lista quem cita um identificador: mapa, cenário, caso, texto.', {
    id: { type: 'string', required: true, description: 'Identificador.' },
    raiz: { type: 'string', description: 'Raiz do projeto; a fase 01-gather é localizada dentro.' },
  }, async (args, exec) => {
    const data = await load(rootOf(args, exec))
    const needle = `\`${args.id}\``
    const refs = []
    for (const b of data.blocks) {
      if (b.id === args.id) continue
      if (b.body.includes(needle)) refs.push({ arquivo: relative(data.root, b.file), linha: b.start, tipo: b.type, id: b.id })
    }
    for (const [file, text] of data.texts) {
      if (!text.includes(needle)) continue
      const lines = text.split('\n')
      for (let i = 0; i < lines.length; i++) {
        if (lines[i].includes(needle) && !refs.some(r => r.arquivo === relative(data.root, file) && r.linha <= i + 1 && i + 1 <= (r.fim ?? r.linha))) {
          if (!refs.some(r => r.arquivo === relative(data.root, file) && r.linha === i + 1)) {
            refs.push({ arquivo: relative(data.root, file), linha: i + 1, trecho: lines[i].trim().slice(0, 120) })
          }
        }
      }
    }
    return ok({ id: args.id, total: refs.length, referencias: refs.slice(0, 60) })
  })

  tool('req_validate', 'Roda a validação da gramática e devolve erros e avisos.', {
    raiz: { type: 'string', description: 'Raiz do projeto; a fase 01-gather é localizada dentro.' },
  }, async (args, exec) => {
    const data = await load(rootOf(args, exec))
    const v = validate(data)
    return ok({ erros: v.errors.slice(0, 80), avisos: v.warnings.slice(0, 80), totalErros: v.errors.length, totalAvisos: v.warnings.length })
  })

  tool('req_review', 'Revisão geral de product/, features/ e domain/: diagnóstico mecânico, leitura de cada documento em lotes e registro de incoerências no TODO.md. Use quando o pedido for "revisar", "revisão geral" ou "validar todos os documentos" sem gastar tokens lendo arquivo por arquivo.', {
    acao: { type: 'string', description: 'diagnostico (padrão), lote, arquivo ou registrar.' },
    cursor: { type: 'number', description: 'Unidade inicial do lote; use o valor devolvido em PRÓXIMO.' },
    limite: { type: 'number', description: 'Caracteres por lote (padrão 14000; entre 2000 e 60000).' },
    detalhe: { type: 'string', description: 'curto (padrão) ou completo, no diagnóstico.' },
    arquivo: { type: 'string', description: 'Arquivo relativo a 01-gather, para a ação arquivo.' },
    linha: { type: 'number', description: 'Primeira linha da ação arquivo (padrão 1).' },
    limiteLinhas: { type: 'number', description: 'Linhas na ação arquivo (padrão 400, máximo 800).' },
    achados: { type: 'string', description: 'Na ação registrar: um achado por linha, de preferência com arquivo:linha.' },
    impacto: { type: 'string', description: 'alto, médio ou baixo, na ação registrar.' },
    raiz: { type: 'string', description: 'Raiz do projeto; a fase 01-gather é localizada dentro.' },
  }, async (args, exec) => {
    const root = rootOf(args, exec)
    const acao = accentless(args.acao || 'diagnostico')

    if (acao === 'arquivo') {
      const data = await load(root)
      const rel = clean(args.arquivo).replace(/^\.\//, '').replace(new RegExp(`^${GATHER_DIR}/`), '')
      let text = [...data.texts.entries()].find(([file]) => relative(root, file) === rel)?.[1]
      if (text === undefined) {
        const full = safeInside(root, rel)
        if (!full.endsWith('.md') || !existsSync(full)) throw new Error(`arquivo não encontrado: ${rel}`)
        text = await readFile(full, 'utf8')
      }
      const lines = text.split('\n')
      const start = clampNumber(args.linha, 1, Math.max(1, lines.length), 1)
      const count = clampNumber(args.limiteLinhas, 1, 800, 400)
      const end = Math.min(lines.length, start + count - 1)
      return `${rel}:${start}-${end}\n\n${lines.slice(start - 1, end).join('\n')}`
    }

    if (acao === 'lote') {
      const data = await load(root)
      const units = reviewUnits(data)
      if (units.length === 0) return 'REVISÃO — nenhum documento em product/, features/ ou domain/.'
      const limit = clampNumber(args.limite, 2000, 60000, REVIEW_LIMIT)
      let cursor = clampNumber(args.cursor, 0, units.length, 0)
      if (cursor >= units.length) return `REVISÃO — fim: não há unidade a partir de ${cursor} (total ${units.length}).`
      const first = cursor
      const chosen = []
      let chars = 0
      while (cursor < units.length) {
        const unit = units[cursor]
        if (chosen.length > 0 && chars + unit.texto.length > limit) break
        chosen.push(unit)
        chars += unit.texto.length
        cursor++
        if (chars >= limit) break
      }
      const header = `REVISÃO — unidades ${first + 1}–${cursor} de ${units.length}${cursor >= units.length ? ' (fim)' : ` (restam ${units.length - cursor})`}`
      const parts = chosen.map(unit => {
        const meta = [
          `${unit.arquivo}:${unit.inicio}-${unit.fim}`,
          unit.id ? `\`${unit.id}\`` : null,
          unit.tipo,
          unit.parte ? `parte ${unit.parte}` : null,
        ].filter(Boolean).join(' | ')
        return `=== ${meta}\n${unit.texto}`
      })
      const tail = cursor < units.length
        ? `PRÓXIMO: acao "lote", cursor ${cursor}.`
        : 'FIM da leitura. Corrija o que for claro e registre o resto com acao "registrar".'
      return [header, ...parts, tail].join('\n\n')
    }

    if (acao === 'registrar') {
      const impacto = accentless(args.impacto || 'médio') === 'medio' ? 'médio' : accentless(args.impacto || 'médio')
      if (!['alto', 'médio', 'baixo'].includes(impacto)) throw new Error('impacto deve ser alto, médio ou baixo')
      const lines = String(args.achados ?? '').split(/\r?\n/).map(line => clean(line.replace(/^\s*[-*]\s*/, '')).replace(/[.;]+$/, '')).filter(Boolean)
      if (lines.length === 0) throw new Error('informe achados, um por linha')
      const file = path.join(root, 'TODO.md')
      if (!existsSync(file) && !['features', 'domain', 'product'].some(dir => existsSync(path.join(root, dir)))) {
        throw new Error('não parece um repositório de requisitos: nem TODO.md nem as camadas existem')
      }
      let text = existsSync(file) ? await readFile(file, 'utf8') : '# TODO\n'
      let haystack = accentless(text).replace(/[^a-z0-9]+/g, ' ')
      const bullets = []
      const ignorados = []
      for (const line of lines) {
        const bullet = `- ${line} — impacto: ${impacto}.`
        const key = accentless(bullet).replace(/[^a-z0-9]+/g, ' ')
        if (haystack.includes(key)) { ignorados.push(line); continue }
        bullets.push(bullet)
        haystack += ` ${key}`
      }
      if (bullets.length > 0) {
        await writeAtomic(file, appendReviewBullets(text, bullets))
        invalidate(root)
      }
      return ok({ arquivo: 'TODO.md', registrados: bullets, totalRegistrados: bullets.length, ignorados, totalIgnorados: ignorados.length })
    }

    if (acao !== 'diagnostico' && acao !== 'revisao') throw new Error('acao deve ser diagnostico, lote, arquivo ou registrar')

    const data = await load(root, true)
    const validation = validate(data)
    const rows = mapRows(data)
    const edges = mapEdges(rows)
    const cobertura = coverageReport(data, edges, rows)
    const suspeitas = suspectReport(data)
    const units = reviewUnits(data)
    const completo = clean(args.detalhe || 'curto').toLowerCase() === 'completo'
    const cap = completo ? 500 : 30
    const questions = data.questions.map(q => `${q.id ?? '?'} — ${relative(root, q.file)}:${q.line}${q.ok ? ` (impacto: ${q.impacto})` : ' (formato inválido)'}`)
    const registered = []
    const todoFile = path.join(root, 'TODO.md')
    if (existsSync(todoFile)) {
      const lines = readFileSync(todoFile, 'utf8').split('\n')
      let inside = false
      let level = 0
      for (const line of lines) {
        const heading = /^(#{1,6})\s+/.exec(line)
        if (heading && /revis/i.test(line)) { inside = true; level = heading[1].length; continue }
        if (inside && heading && heading[1].length <= level) inside = false
        if (inside && /^-\s+\S/.test(line)) registered.push(clean(line.replace(/^-\s*/, '')))
      }
    }
    return ok({
      raiz: root,
      contagens: {
        arquivos: data.files.length,
        features: data.blocks.filter(b => b.type === 'feature').length,
        integracoes: data.blocks.filter(isIntegrationBlock).length,
        cenarios: data.blocks.filter(b => b.type === 'cenario').length,
        casos: data.blocks.filter(b => b.type === 'caso').length,
        perguntas: data.questions.length,
        mapas: data.maps.length,
        pendenciasRegistradas: registered.length,
      },
      validacao: {
        totalErros: validation.errors.length,
        erros: capList(validation.errors, completo ? 500 : 120),
        totalAvisos: validation.warnings.length,
        avisos: capList(validation.warnings, completo ? 500 : 20),
      },
      cobertura: capObject(cobertura, cap),
      perguntas: {
        total: data.questions.length,
        altas: data.questions.filter(q => q.ok && q.impacto === 'alto').length,
        lista: capList(questions, cap),
      },
      suspeitas: capObject(suspeitas, cap),
      pendenciasRegistradas: capList(registered, cap),
      leitura: {
        unidades: units.length,
        caracteres: units.reduce((total, unit) => total + unit.texto.length, 0),
        proximo: units.length > 0 ? 'acao "lote", cursor 0' : null,
      },
      protocolo: REVIEW_PROTOCOL,
    })
  })

  tool('req_graph', 'Mostra dependências de entrada e saída de um identificador, ou os órfãos.', {
    id: { type: 'string', description: 'Identificador; omitido devolve visão geral.' },
    raiz: { type: 'string', description: 'Raiz do projeto; a fase 01-gather é localizada dentro.' },
  }, async (args, exec) => {
    const data = await load(rootOf(args, exec))
    const edges = mapEdges(mapRows(data))
    const offers = integrationOffers(data)
    if (!args.id) {
      const referenced = new Set([...edges.flat(), ...offers.keys(), ...[...offers.values()].flat()])
      const ids = new Set(data.blocks.map(b => b.id))
      return ok({ arestas: edges.length, orfaos: [...ids].filter(i => !referenced.has(i)).slice(0, 30) })
    }
    return ok({
      id: args.id,
      depende: edges.filter(e => e[0] === args.id).map(e => e[1]),
      dependentes: edges.filter(e => e[1] === args.id).map(e => e[0]),
      oferece: offers.get(args.id) ?? [],
      oferecidaPor: [...offers.entries()].filter(([, ids]) => ids.includes(args.id)).map(([id]) => id),
    })
  })

  tool('req_feature_create', 'Cria card compacto e linha no mapa da família.', {
    familia: { type: 'string', required: true, description: 'Pasta em features/.' },
    id: { type: 'string', required: true, description: 'Identificador novo.' },
    historia: { type: 'string', required: true, description: 'Uma frase.' },
    entra: { type: 'string', description: 'O que entra.' },
    sai: { type: 'string', required: true, description: 'O que sai.' },
    bordas: { type: 'string', description: 'O que dá errado.' },
    quem: { type: 'string', description: 'Personas para o mapa.' },
    flags: { type: 'string', description: 'Flags para o mapa.' },
    depende: { type: 'string', description: 'Features das quais depende.' },
    raiz: { type: 'string', description: 'Raiz do projeto; a fase 01-gather é localizada dentro.' },
  }, async (args, exec) => {
    const root = rootOf(args, exec)
    assertId(args.id)
    if (args.id.startsWith(INTEGRATION_PREFIX) || args.familia === 'integracoes') throw new Error('integração usa req_integration_create')
    const data = await load(root, true)
    if (data.blocks.some(b => b.id === args.id)) throw new Error(`identificador já existe: ${args.id}`)
    const file = await familyFile(root, args.familia)
    let text = await readFile(file, 'utf8')
    text = insertBefore(text, '## Mapa da família', cardText(args))
    const row = `| \`${args.id}\` | ${clean(args.quem) || '—'} | ${clean(args.flags) || '—'} | ${clean(args.depende) || '—'} |`
    text = addMapRow(text, row)
    await writeAtomic(file, text)
    invalidate(root)
    return ok({ criado: args.id, arquivo: relative(root, file), mapa: row })
  })

  tool('req_integration_create', 'Cria card completo de integração (descrição, url, pricing, licenciamento e features relacionadas) em features/integracoes/.', {
    id: { type: 'string', required: true, description: 'Identificador integracao-<provedor>.' },
    historia: { type: 'string', required: true, description: 'Uma frase na voz da pessoa.' },
    descricao: { type: 'string', required: true, description: 'O que a integração entrega e o que não entrega.' },
    url: { type: 'string', required: true, description: 'Documentação, preço ou termos; uma ou mais URLs.' },
    pricing: { type: 'string', required: true, description: 'Custo por unidade, com tabela quando houver mais de um item.' },
    licenciamento: { type: 'string', required: true, description: 'O que os termos permitem: guardar, cachear, redistribuir, atribuição, uso comercial.' },
    relacionadas: { type: 'string', required: true, description: 'Features que a integração atende, uma por linha ou separadas por vírgula.' },
    linguagens: { type: 'string', description: 'Se houver SDK: linguagens suportadas. Omitir quando não houver SDK.' },
    variacoes: { type: 'string', description: 'Feature desligada ou região; tabela ou texto.' },
    bordas: { type: 'string', description: 'Falha do provedor, limite, preço que muda, feature não coberta.' },
    fora: { type: 'string', description: 'O que a integração não faz.' },
    raiz: { type: 'string', description: 'Raiz do projeto; a fase 01-gather é localizada dentro.' },
  }, async (args, exec) => {
    const root = rootOf(args, exec)
    assertId(args.id)
    if (!args.id.startsWith(INTEGRATION_PREFIX)) throw new Error(`integração deve começar com ${INTEGRATION_PREFIX}`)
    if (!/^https?:\/\//i.test(String(args.url).trim())) throw new Error('url deve começar com http(s)')
    const data = await load(root, true)
    if (data.blocks.some(b => b.id === args.id)) throw new Error(`identificador já existe: ${args.id}`)
    const related = relatedLines(args.relacionadas)
    if (related === '') throw new Error('informe ao menos uma feature relacionada')
    const dir = path.join(root, 'features', 'integracoes')
    await mkdir(dir, { recursive: true })
    const file = path.join(dir, `${args.id}.md`)
    if (existsSync(file)) throw new Error(`arquivo já existe: ${relative(root, file)}`)
    const lines = [
      `# \`${args.id}\``, '',
      `> ${clean(args.historia)}`, '',
      '## história', '', clean(args.historia), '',
      '## descrição', '', clean(args.descricao), '',
      '## url', '', ...urlLines(args.url).map(url => `- ${url}`), '',
      '## pricing', '', String(args.pricing).trim(), '',
      '## licenciamento', '', String(args.licenciamento).trim(), '',
      ...(args.linguagens ? ['## sdk', '', `- linguagens: ${clean(args.linguagens)}`, ''] : []),
      '## features relacionadas', '', related, '',
      ...(args.variacoes ? ['## variações', '', String(args.variacoes).trim(), ''] : []),
      ...(args.bordas ? ['## bordas', '', clean(args.bordas), ''] : []),
      ...(args.fora ? ['## fora de escopo', '', clean(args.fora), ''] : []),
      '## Mapa da família', '',
      '| feature | quem | flags | depende |', '|---|---|---|---|',
      `| \`${args.id}\` | — | — | — |`, '',
    ]
    await writeAtomic(file, lines.join('\n'))
    invalidate(root)
    return ok({ criado: args.id, arquivo: relative(root, file), relacionadas: relatedIds(lines.join('\n')) })
  })

  tool('req_feature_update', 'Atualiza um campo de um card existente, inclusive integração.', {
    id: { type: 'string', required: true, description: 'Identificador.' },
    campo: { type: 'string', required: true, description: 'historia, entra, sai, bordas, descricao, url, pricing, licenciamento, sdk, linguagens, relacionadas ou variacoes.' },
    valor: { type: 'string', required: true, description: 'Novo texto; seções aceitam markdown.' },
    raiz: { type: 'string', description: 'Raiz do projeto; a fase 01-gather é localizada dentro.' },
  }, async (args, exec) => {
    const root = rootOf(args, exec)
    const data = await load(root, true)
    const b = findBlock(data, args.id)
    let text = await readFile(b.file, 'utf8')
    const lines = text.split('\n')
    const labels = {
      historia: 'história', entra: 'entra', sai: 'sai', bordas: 'bordas',
      descricao: 'descrição', url: 'url', pricing: 'pricing', licenciamento: 'licenciamento', sdk: 'sdk', linguagens: 'sdk', relacionadas: 'features relacionadas', variacoes: 'variações',
    }
    const label = labels[args.campo] || args.campo
    const sectionValue = args.campo === 'relacionadas'
      ? relatedLines(args.valor)
      : args.campo === 'url'
        ? urlLines(args.valor).map(url => `- ${url}`).join('\n')
        : args.campo === 'linguagens'
          ? `- linguagens: ${clean(args.valor)}`
          : String(args.valor ?? '').trim()
    const blockLines = b.body.split('\n')
    let changed = false
    for (let i = 0; i < blockLines.length; i++) {
      const m = new RegExp(`^\\*\\*${label}\\.\\*\\*`).exec(blockLines[i])
      if (m) { blockLines[i] = `**${label}.** ${clean(args.valor)}`; changed = true; break }
    }
    if (!changed) {
      const section = blockLines.findIndex(l => l.trim() === `## ${label}`)
      if (section >= 0) {
        let end = section + 1
        while (end < blockLines.length && !blockLines[end].startsWith('## ')) end++
        blockLines.splice(section + 1, end - section - 1, '', ...sectionValue.split('\n'), '')
        changed = true
      }
    }
    if (!changed) throw new Error(`campo não encontrado: ${label}`)
    lines.splice(b.start - 1, b.end - b.start + 1, ...blockLines)
    await writeAtomic(b.file, lines.join('\n'))
    invalidate(root)
    return ok({ atualizado: args.id, campo: label, arquivo: relative(root, b.file) })
  })

  tool('req_scenario_create', 'Cria um cenário em domain/cenarios, no arquivo da persona.', {
    id: { type: 'string', required: true, description: 'Identificador do cenário.' },
    quem: { type: 'string', required: true, description: 'Persona, com crase.' },
    onde: { type: 'string', required: true, description: 'Lugar concreto.' },
    acontece: { type: 'string', required: true, description: 'O que acontece.' },
    faz: { type: 'string', description: 'O que a pessoa faz.' },
    espera: { type: 'string', required: true, description: 'O que se espera.' },
    errado: { type: 'string', description: 'Se der errado.' },
    features: { type: 'string', description: 'Features citadas.' },
    raiz: { type: 'string', description: 'Raiz do projeto; a fase 01-gather é localizada dentro.' },
  }, async (args, exec) => {
    const root = rootOf(args, exec)
    assertId(args.id)
    const data = await load(root, true)
    if (data.blocks.some(b => b.id === args.id)) throw new Error(`identificador já existe: ${args.id}`)
    const persona = clean(args.quem).replace(/`/g, '') || 'geral'
    const dir = path.join(root, 'domain', 'cenarios')
    await mkdir(dir, { recursive: true })
    const file = path.join(dir, `${persona}.md`)
    const block = [
      `## \`${args.id}\``, '', `**quem.** ${args.quem}`, `**onde.** ${clean(args.onde)}`,
      `**o que acontece.** ${clean(args.acontece)}`,
      ...(args.faz ? [`**o que a pessoa faz.** ${clean(args.faz)}`] : []),
      `**o que se espera.** ${clean(args.espera)}`,
      ...(args.errado ? [`**se der errado.** ${clean(args.errado)}`] : []),
      ...(args.features ? [`**features.** ${args.features}`] : []),
      '**deriva de.** —', '',
    ].join('\n')
    const text = existsSync(file) ? await readFile(file, 'utf8') : `# ${persona}\n\n`
    await writeAtomic(file, text.trimEnd() + '\n\n' + block)
    invalidate(root)
    return ok({ criado: args.id, arquivo: relative(root, file) })
  })

  tool('req_case_create', 'Cria um caso de teste com cenário e feature.', {
    id: { type: 'string', required: true, description: 'Identificador caso-*.' },
    cenario: { type: 'string', required: true, description: 'Cenário ligado.' },
    feature: { type: 'string', required: true, description: 'Feature ligada.' },
    dado: { type: 'string', required: true, description: 'Condição.' },
    quando: { type: 'string', required: true, description: 'Ação ou evento.' },
    entao: { type: 'string', required: true, description: 'Resultado observável.' },
    tema: { type: 'string', description: 'Arquivo em domain/test-cases (padrão geral).' },
    raiz: { type: 'string', description: 'Raiz do projeto; a fase 01-gather é localizada dentro.' },
  }, async (args, exec) => {
    const root = rootOf(args, exec)
    assertId(args.id)
    if (!args.id.startsWith('caso-')) throw new Error('caso deve começar com caso-')
    const data = await load(root, true)
    if (data.blocks.some(b => b.id === args.id)) throw new Error(`identificador já existe: ${args.id}`)
    const dir = path.join(root, 'domain', 'test-cases')
    await mkdir(dir, { recursive: true })
    const file = path.join(dir, `${slug(args.tema) || 'geral'}.md`)
    const block = [`## \`${args.id}\``, '', `cenário: \`${args.cenario}\``, `feature: \`${args.feature}\``, '',
      `dado que ${clean(args.dado)}`, `quando ${clean(args.quando)}`, `então ${clean(args.entao)}`, ''].join('\n')
    const text = existsSync(file) ? await readFile(file, 'utf8') : `# test-cases — ${slug(args.tema) || 'geral'}\n\n`
    await writeAtomic(file, text.trimEnd() + '\n\n' + block)
    invalidate(root)
    return ok({ criado: args.id, arquivo: relative(root, file) })
  })

  tool('req_case_link', 'Liga um caso a cenário e feature, sem reescrever o resto.', {
    id: { type: 'string', required: true, description: 'Caso.' },
    cenario: { type: 'string', description: 'Cenário.' },
    feature: { type: 'string', description: 'Feature.' },
    raiz: { type: 'string', description: 'Raiz do projeto; a fase 01-gather é localizada dentro.' },
  }, async (args, exec) => {
    const root = rootOf(args, exec)
    const data = await load(root, true)
    const b = findBlock(data, args.id)
    const lines = (await readFile(b.file, 'utf8')).split('\n')
    const block = b.body.split('\n')
    const set = (key, value) => {
      const i = block.findIndex(l => l.startsWith(`${key}:`))
      if (i >= 0) block[i] = `${key}: \`${value}\``
      else block.splice(1, 0, `${key}: \`${value}\``)
    }
    if (args.cenario) set('cenário', args.cenario)
    if (args.feature) set('feature', args.feature)
    lines.splice(b.start - 1, b.end - b.start + 1, ...block)
    await writeAtomic(b.file, lines.join('\n'))
    invalidate(root)
    return ok({ ligado: args.id, arquivo: relative(root, b.file) })
  })

  tool('req_question_add', 'Adiciona pergunta aberta com identificador e impacto.', {
    arquivo: { type: 'string', required: true, description: 'Arquivo relativo.' },
    id: { type: 'string', required: true, description: 'Identificador da pergunta.' },
    texto: { type: 'string', required: true, description: 'Texto.' },
    impacto: { type: 'string', required: true, description: 'alto, médio ou baixo.' },
    raiz: { type: 'string', description: 'Raiz do projeto; a fase 01-gather é localizada dentro.' },
  }, async (args, exec) => {
    const root = rootOf(args, exec)
    assertId(args.id)
    const impacto = clean(args.impacto).toLowerCase()
    if (!['alto', 'médio', 'baixo'].includes(impacto)) throw new Error('impacto deve ser alto, médio ou baixo')
    const file = safeInside(root, args.arquivo)
    const text = await readFile(file, 'utf8')
    const bullet = `- \`${args.id}\` — ${clean(args.texto).replace(/\.$/, '')}. impacto: ${impacto}.`
    let next
    if (text.includes('## Perguntas abertas')) {
      const i = text.indexOf('## Perguntas abertas')
      const after = text.slice(i)
      const section = after.split('\n')
      let at = 1
      for (let n = 1; n < section.length; n++) { if (section[n].startsWith('- ')) at = n; if (section[n].startsWith('## ') && n > 0) break }
      section.splice(at + 1, 0, bullet)
      next = text.slice(0, i) + section.join('\n')
    } else {
      next = text.trimEnd() + `\n\n## Perguntas abertas\n\n${bullet}\n`
    }
    await writeAtomic(file, next)
    invalidate(root)
    return ok({ pergunta: args.id, arquivo: args.arquivo })
  })

  tool('req_question_resolve', 'Move uma pergunta para Perguntas resolvidas, com a resposta.', {
    arquivo: { type: 'string', required: true, description: 'Arquivo relativo.' },
    id: { type: 'string', required: true, description: 'Identificador.' },
    resposta: { type: 'string', required: true, description: 'Resposta.' },
    raiz: { type: 'string', description: 'Raiz do projeto; a fase 01-gather é localizada dentro.' },
  }, async (args, exec) => {
    const root = rootOf(args, exec)
    const file = safeInside(root, args.arquivo)
    let text = await readFile(file, 'utf8')
    const re = new RegExp(`^- \\\`${args.id}\\\` — .*\\n?`, 'm')
    if (!re.test(text)) throw new Error(`pergunta não encontrada: ${args.id}`)
    text = text.replace(re, '')
    const line = `- \`${args.id}\` — ${clean(args.resposta)}`
    if (text.includes('## Perguntas resolvidas')) text = text.replace(/(## Perguntas resolvidas\n\n)/, `$1${line}\n`)
    else text = text.trimEnd() + `\n\n## Perguntas resolvidas\n\n${line}\n`
    await writeAtomic(file, text)
    invalidate(root)
    return ok({ resolvida: args.id, arquivo: args.arquivo })
  })

  tool('req_rename', 'Renomeia um identificador em todos os arquivos e valida colisão.', {
    id: { type: 'string', required: true, description: 'Identificador atual.' },
    novo: { type: 'string', required: true, description: 'Novo identificador.' },
    raiz: { type: 'string', description: 'Raiz do projeto; a fase 01-gather é localizada dentro.' },
  }, async (args, exec) => {
    const root = rootOf(args, exec)
    assertId(args.novo)
    const data = await load(root, true)
    if (!data.blocks.some(b => b.id === args.id)) throw new Error(`identificador não encontrado: ${args.id}`)
    if (data.blocks.some(b => b.id === args.novo)) throw new Error(`identificador já existe: ${args.novo}`)
    const needle = `\`${args.id}\``
    const files = []
    let total = 0
    for (const [file, text] of data.texts) {
      if (!text.includes(needle)) continue
      const count = text.split(needle).length - 1
      const next = text.split(needle).join(`\`${args.novo}\``)
      await writeAtomic(file, next)
      files.push({ arquivo: relative(root, file), ocorrencias: count })
      total += count
    }
    invalidate(root)
    return ok({ de: args.id, para: args.novo, ocorrencias: total, arquivos: files })
  })

  tool('req_diff', 'Mostra o que mudou no workspace em relação ao HEAD, sem alterar nada.', {
    raiz: { type: 'string', description: 'Raiz do projeto; a fase 01-gather é localizada dentro.' },
  }, async (args, exec) => {
    const root = rootOf(args, exec)
    try {
      const status = execFileSync('git', ['-C', root, 'status', '--short'], { encoding: 'utf8' })
      const stat = execFileSync('git', ['-C', root, 'diff', '--stat'], { encoding: 'utf8' })
      return ok({ status: status.trim().split('\n').slice(0, 40), diffstat: stat.trim().split('\n').slice(0, 40) })
    } catch (error) { return ok({ erro: 'git indisponível ou repositório sem HEAD', detalhe: String(error.message) }) }
  })

  tool('req_compare', 'Compara duas revisões antigas e lista arquivos e identificadores afetados.', {
    de: { type: 'string', required: true, description: 'Revisão inicial.' },
    para: { type: 'string', required: true, description: 'Revisão final.' },
    raiz: { type: 'string', description: 'Raiz do projeto; a fase 01-gather é localizada dentro.' },
  }, async (args, exec) => {
    const root = rootOf(args, exec)
    try {
      const names = execFileSync('git', ['-C', root, 'diff', '--name-status', `${args.de}..${args.para}`, '--', 'features', 'domain', 'product'], { encoding: 'utf8' })
      return ok({ arquivos: names.trim().split('\n').slice(0, 80) })
    } catch (error) { return ok({ erro: 'não foi possível comparar', detalhe: String(error.message) }) }
  })

  tool('req_suggest_name', 'Sugere nomes de identificador a partir da história ou de um texto.', {
    id: { type: 'string', description: 'Identificador existente para analisar.' },
    texto: { type: 'string', description: 'Texto livre.' },
    raiz: { type: 'string', description: 'Raiz do projeto; a fase 01-gather é localizada dentro.' },
  }, async (args, exec) => {
    const data = await load(rootOf(args, exec))
    let base = args.texto
    if (!base && args.id) {
      const b = findBlock(data, args.id)
      base = b.body
    }
    if (!base) throw new Error('informe id ou texto')
    const words = clean(base).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').split(/[^a-z0-9]+/).filter(w => w.length > 3 && !STOP.has(w))
    const candidates = new Set()
    for (let i = 0; i < Math.min(words.length, 6); i++) {
      candidates.add(words.slice(i, i + 2).join('-'))
      candidates.add(words.slice(i, i + 3).join('-'))
    }
    return ok({ sugestoes: [...candidates].filter(c => VALID_ID.test(c)).slice(0, 8) })
  })

  tool('req_find_duplicates', 'Aponta cards com comportamento parecido, por similaridade de texto.', {
    limite: { type: 'number', description: 'Máximo de pares (padrão 10).' },
    raiz: { type: 'string', description: 'Raiz do projeto; a fase 01-gather é localizada dentro.' },
  }, async (args, exec) => {
    const data = await load(rootOf(args, exec))
    const features = data.blocks.filter(b => b.type === 'feature')
    const pairs = []
    for (let i = 0; i < features.length; i++) {
      for (let j = i + 1; j < features.length; j++) {
        const score = jaccard(tokens(features[i].body), tokens(features[j].body))
        if (score >= 0.45) pairs.push({ a: features[i].id, b: features[j].id, score: Number(score.toFixed(2)) })
      }
    }
    pairs.sort((x, y) => y.score - x.score)
    return ok({ pares: pairs.slice(0, Math.min(Number(args.limite) || 10, 30)) })
  })

  tool('req_absorb_plan', 'Lê um documento legado e propõe destino para cada requisito.', {
    fonte: { type: 'string', required: true, description: 'Arquivo relativo ao repositório.' },
    raiz: { type: 'string', description: 'Raiz do projeto; a fase 01-gather é localizada dentro.' },
  }, async (args, exec) => {
    const root = rootOf(args, exec)
    const data = await load(root)
    const file = safeInside(root, args.fonte)
    const text = await readFile(file, 'utf8')
    const features = data.blocks.filter(b => b.type === 'feature')
    const units = []
    for (const line of text.split('\n')) {
      if (/^\|\s*RF-/.test(line)) {
        const cells = line.split('|').map(c => c.trim()).filter(Boolean)
        if (cells.length >= 3) units.push({ origem: cells[0], texto: `${cells[1]} ${cells[2]}` })
      } else if (/^###\s+/.test(line)) units.push({ origem: line.replace(/^#+\s*/, ''), texto: line })
    }
    const plan = units.slice(0, 80).map(u => {
      const t = tokens(u.texto)
      let best = null
      for (const f of features) {
        const score = jaccard(t, tokens(f.body))
        if (!best || score > best.score) best = { id: f.id, score }
      }
      return { origem: u.origem, destino: best && best.score > 0.12 ? best.id : null, score: Number((best?.score || 0).toFixed(2)), texto: clean(u.texto).slice(0, 120) }
    })
    return ok({ fonte: args.fonte, unidades: plan.length, plano: plan })
  })

  // skill do bundle, visível só nesta sessão
  try {
    const skillFile = new URL('./skills/01-gather/SKILL.md', import.meta.url)
    let body = readFileSync(skillFile, 'utf8')
    body = body.replace(/^---[\s\S]*?---\s*/, '')
    ctx.skills.register({
      name: '01-gather',
      description: 'Fase 01-gather do levantamento de requisitos: product/, features/ e domain/ em 01-gather/, com integrações como feature.',
      content: body,
    })
  } catch (error) {
    ctx.logger?.warn?.(`dhp-01-gather: skill não registrado: ${error.message}`)
  }
}
