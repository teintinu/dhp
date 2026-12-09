/**
 * @teintinu/dhp-01-gather
 * Índice em memória + ferramentas de leitura e edição para a fase 01-gather
 * do levantamento de requisitos. Nada derivado é gravado: só os arquivos-fonte.
 */
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { tmpdir } from 'node:os'
import { readFile, writeFile, readdir, mkdir, rename, stat, unlink } from 'node:fs/promises'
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

function firstSentence(text) {
  const flat = clean(text)
  if (!flat) return ''
  const match = /^(.+?[.!?])(?:\s|$)/.exec(flat)
  let sentence = match ? match[1] : flat
  if (sentence.length > 140) sentence = `${sentence.slice(0, 137).replace(/[,;:\s]\S*$/, '')}…`
  return sentence
}

/** Descrição e prioridade declaradas nas linhas `>` logo abaixo do identificador. */
function cardMeta(lines, headIndex, end) {
  let description = null
  let descriptionLine = null
  let prioridade = null
  let importancia = null
  let priorityLine = null
  let i = headIndex + 1
  while (i < end) {
    const raw = lines[i]
    if (!raw.trim()) { i++; continue }
    if (!/^\s*>/.test(raw)) break
    const text = raw.trim().replace(/^>\s?/, '')
    const imp = /import[aâ]ncia\s*:\s*([\d.,]+)/i.exec(text)
    const pri = /prioridade\s*:\s*([\d.,]+)/i.exec(text)
    if (imp || pri) {
      if (imp) importancia = toNumber(imp[1])
      if (pri) prioridade = toNumber(pri[1])
      if (priorityLine === null) priorityLine = i
    } else if (description === null) {
      description = clean(text)
      descriptionLine = i
    }
    i++
  }
  return { description, descriptionLine, prioridade, importancia, priorityLine }
}

function mentionsId(text, ids) {
  for (const match of String(text ?? '').matchAll(/`([^`]+)`/g)) {
    if (ids.has(match[1])) return true
  }
  return false
}

function narrativeDescription(block, personas) {
  const description = clean(block.meta.description ?? '')
  if (!description) return 'sem descrição'
  if (/^(ela|ele|elas|eles)\b/i.test(description)) return 'começa com "Ela/Ele"'
  if (/^\d/.test(description) || /\b(anos|idade)\b/i.test(description)) return 'descreve biografia ou idade'
  if (mentionsId(description, personas)) return 'cita persona'
  const history = firstSentence(fieldLine(block.body, 'história') || fieldLine(block.body, 'historia'))
  const happens = firstSentence(fieldLine(block.body, 'o que acontece'))
  if ((history && history === description) || (happens && happens === description)) return 'repete a história ou o "o que acontece"'
  return null
}

function fieldLine(body, label) {
  const match = new RegExp(`^\\*\\*${label}\\.\\*\\*\\s*(.+)$`, 'im').exec(body)
  return match ? match[1] : ''
}

/** Melhor esforço para a descrição de uma linha a partir do próprio card. */
/** Regrava descrição e prioridade do card, mantendo o corpo. */
const PRIORITY_TIPOS = new Set(['feature', 'test-case', 'cenario', 'outro'])

function priorityType(block) {
  return block.type === 'caso' ? 'test-case' : block.type
}

function normalizePriorityTipos(values) {
  if (!values || !values.length) return new Set(['feature', 'test-case'])
  const out = new Set()
  for (const value of values) {
    const key = accentless(value).replace(/\s+/g, '-')
    if (key === 'todos' || key === 'all' || key === '*') {
      for (const tipo of PRIORITY_TIPOS) out.add(tipo)
      continue
    }
    if (key === 'caso' || key === 'casos' || key === 'test-cases' || key === 'testcase') { out.add('test-case'); continue }
    if (PRIORITY_TIPOS.has(key)) { out.add(key); continue }
    throw new Error(`tipo inválido: ${value}; use feature, test-case, cenario, outro ou todos`)
  }
  return out
}

function csvCell(text) {
  const value = String(text ?? '')
  return /[",\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value
}

function parseCsv(text) {
  const rows = []
  let row = []
  let field = ''
  let quoted = false
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') { field += '"'; i++ }
        else quoted = false
      } else field += ch
    } else if (ch === '"') quoted = true
    else if (ch === ',') { row.push(field); field = '' }
    else if (ch === '\n') { row.push(field); rows.push(row); row = []; field = '' }
    else if (ch !== '\r') field += ch
  }
  if (field.length || row.length) { row.push(field); rows.push(row) }
  return rows
}

function writeCardMeta(text, block, values) {
  const lines = text.split('\n')
  const head = block.start - 1
  let i = head + 1
  while (i < lines.length && (!lines[i].trim() || /^\s*>/.test(lines[i]))) i++
  const quotes = []
  if (values.description) quotes.push(`> ${values.description}`)
  quotes.push(`> Importância: ${values.importancia} Prioridade: ${values.prioridade}`)
  const out = [...lines.slice(0, head + 1), ...quotes, '', ...lines.slice(i)]
  return out.join('\n').replace(/\n{3,}/g, '\n\n')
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
      meta: cardMeta(lines, head.i, end),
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
  const meta = new Map()
  const marcas = []
  const metaFiles = []
  await walk(root, metaFiles)
  for (const file of metaFiles) {
    const text = texts.get(file) ?? await readFile(file, 'utf8')
    const info = fileMeta(text)
    meta.set(file, info)
    for (const marca of scanMarcas(file, text)) marcas.push(marca)
  }
  const weight = (file) => {
    const info = meta.get(file)
    return (info?.prioridade?.value ?? 1) * (info?.importancia?.value ?? 1)
  }
  for (const marca of marcas) marca.peso = weight(marca.file)
  marcas.sort((a, b) => b.peso - a.peso || a.file.localeCompare(b.file) || a.line - b.line)
  return { root, files, blocks, links, questions, maps, flags, texts, meta, marcas, at: Date.now() }
}

/** Resumo `>` e atributos `prioridade`/`importância` do topo do arquivo. */
function fileMeta(text) {
  const lines = text.split('\n')
  let i = 0
  while (i < lines.length && !lines[i].trim()) i++
  let j = i + 1
  while (j < lines.length && !lines[j].trim()) j++
  const summary = /^>\s?/.test(lines[j] ?? '')
    ? { text: clean(lines[j].replace(/^>\s?/, '')), line: j + 1 }
    : null
  const block = findMetaBlock(lines)
  const legacy = findLegacyMeta(lines)
  const prioridade = block?.prioridade ?? legacy.prioridade?.value ?? null
  const importancia = block?.importancia ?? legacy.importancia?.value ?? null
  return {
    title: (lines[i] ?? '').trim(),
    titleLine: i + 1,
    summary,
    block,
    legacy: legacy.prioridade || legacy.importancia ? legacy : null,
    prioridade: prioridade === null ? null : { raw: String(prioridade), value: prioridade, line: block ? block.contentLine + 1 : (legacy.prioridade?.line ?? 0) + 1 },
    importancia: importancia === null ? null : { raw: String(importancia), value: importancia, line: block ? block.contentLine + 1 : (legacy.importancia?.line ?? 0) + 1 },
  }
}

/** Bloco de revisão no topo: ``` / Importância: N / Prioridade : N / ``` */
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

function findLegacyMeta(lines) {
  const prioridade = []
  const importancia = []
  for (let i = 0; i < lines.length; i++) {
    if (/^##\s/.test(lines[i])) break
    let match = /^\*\*prioridade\.\*\*\s*(.+)$/i.exec(lines[i].trim())
    if (match) { prioridade.push({ line: i, value: toNumber(match[1]) }); continue }
    match = /^\*\*(importância|importancia)\.\*\*\s*(.+)$/i.exec(lines[i].trim())
    if (match) importancia.push({ line: i, value: toNumber(match[2]) })
  }
  return { prioridade: prioridade[0] ?? null, importancia: importancia[0] ?? null }
}

/** Marcador executável: `!!texto`, `@@ texto` ou `##texto` sem espaço (título não conta). */
function marcaMarker(line) {
  const trimmed = String(line).trimStart()
  const marker = trimmed.slice(0, 2)
  if (marker !== '!!' && marker !== '@@' && marker !== '##') return null
  const rest = trimmed.slice(2)
  if (marker === '##' && (!rest || /^\s/.test(rest) || rest.startsWith('#'))) return null
  const text = rest.trim()
  return text ? { marker, text } : null
}

function scanMarcas(file, text) {
  const out = []
  const lines = text.split('\n')
  for (let i = 0; i < lines.length; i++) {
    const found = marcaMarker(lines[i])
    if (found) out.push({ file, line: i + 1, marker: found.marker, text: found.text })
  }
  return out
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

function reviewFile(root) {
  return path.join(REVIEW_DIR, `${createHash('sha256').update(root).digest('hex').slice(0, 16)}.json`)
}

async function loadReview(root) {
  try {
    const state = JSON.parse(await readFile(reviewFile(root), 'utf8'))
    return state?.root === root ? state : null
  } catch {
    return null
  }
}

async function saveReview(root, state) {
  await mkdir(REVIEW_DIR, { recursive: true })
  await writeFile(reviewFile(root), JSON.stringify(state, null, 2), 'utf8')
}

async function clearReview(root) {
  try { await unlink(reviewFile(root)) } catch {}
}

async function load(root, force = false) {
  const hit = caches.get(root)
  if (!force && hit && Date.now() - hit.at < TTL) return hit.data
  const data = await build(root)
  caches.set(root, { at: Date.now(), data })
  return data
}

function invalidate(root) { caches.delete(root) }

/** Campos realmente presentes no intervalo do card, aceitando **campo.** e ##/### campo. */
/** Personas e entidades definidas em domain/, para não confundir uma com a outra. */
function domainIdSets(data) {
  const personas = new Set()
  const entities = new Set()
  for (const block of data.blocks) {
    const rel = relative(data.root, block.file).split(path.sep).join('/')
    if (rel.startsWith('domain/personas/')) personas.add(block.id)
    if (rel.startsWith('domain/entities/')) entities.add(block.id)
  }
  return { personas, entities }
}

function cardFieldSet(data, block) {
  const lines = splitText(data.texts.get(block.file) ?? '').lines
  const end = cardContentEnd(block, lines)
  const cardLines = lines.slice(block.start - 1, end)
  return new Set(scanCardSections(cardLines, block.level >= 2).map(section => section.key))
}

function validate(data) {
  const errors = []
  const warnings = []
  const seen = new Map()
  const { personas, entities } = domainIdSets(data)
  for (const [file, info] of data.meta) {
    const rel = relative(data.root, file)
    if (!info.summary) warnings.push(`${rel}: falta o resumo "> ..." como segunda linha do arquivo; use req_meta`)
    if (info.block || info.legacy) {
      warnings.push(`${rel}: prioridade no arquivo; a prioridade deve ficar nos identificadores; use req_meta para remover`)
    }
  }
  for (const block of data.blocks) {
    const rel = relative(data.root, block.file)
    if (!block.meta.description) warnings.push(`${rel}:${block.start}: card \`${block.id}\` sem descrição de uma linha`)
    if (block.meta.prioridade === null || block.meta.importancia === null) {
      warnings.push(`${rel}:${block.start}: card \`${block.id}\` sem Importância/Prioridade; use req_meta`)
    }
  }
  for (const b of data.blocks) {
    if (!VALID_ID.test(b.id)) warnings.push(`${relative(data.root, b.file)}:${b.start}: identificador fora do padrão \`${b.id}\``)
    if (seen.has(b.id) && seen.get(b.id) !== b.file) errors.push(`${relative(data.root, b.file)}:${b.start}: identificador duplicado \`${b.id}\` (já em ${relative(data.root, seen.get(b.id))})`)
    else seen.set(b.id, b.file)
    if (b.type === 'feature' && b.level === 2) {
      const fields = cardFieldSet(data, b)
      for (const [key, label] of [['historia', 'história'], ['sai', 'sai'], ['quem usa', 'quem usa']]) {
        if (!fields.has(key)) warnings.push(`${relative(data.root, b.file)}:${b.start}: card \`${b.id}\` sem ${label}`)
      }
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
        const fields = cardFieldSet(data, b)
        for (const [key, label] of [['historia', 'história'], ['quem usa', 'quem usa'], ['entra', 'entra'], ['sai', 'sai']]) {
          if (!fields.has(key)) warnings.push(`${relative(data.root, b.file)}:${b.start}: card \`${b.id}\` sem ${label}`)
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
      const quem = /^\*\*quem\.\*\*\s*(.+)$/m.exec(b.body)
      if (quem && personas.size > 0) {
        for (const name of backtickIds(quem[1])) {
          if (entities.has(name) || personas.has(name)) continue
          warnings.push(`${relative(data.root, b.file)}:${b.start}: persona \`${name}\` citada no cenário \`${b.id}\` não existe em domain/personas/. Crie a persona, use uma entidade ou corrija o identificador.`)
        }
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
  const activeFeatures = data.blocks.filter(b => b.type === 'feature' && !/^\*\*aposentada\.\*\*/im.test(b.body))
  const featuresByDir = new Map()
  for (const block of activeFeatures) {
    const dir = path.dirname(block.file)
    if (!featuresByDir.has(dir)) featuresByDir.set(dir, [])
    featuresByDir.get(dir).push(block)
  }
  const mapsByDir = new Map()
  for (const map of data.maps) {
    const dir = path.dirname(map.file)
    if (!mapsByDir.has(dir)) mapsByDir.set(dir, [])
    mapsByDir.get(dir).push(map)
  }
  for (const [dir, blocks] of featuresByDir) {
    const maps = mapsByDir.get(dir) ?? []
    const cardsIn = (file) => data.blocks.filter(b => b.file === file && b.type === 'feature').length
    const familyMap = maps.find(m => path.basename(m.file).toLowerCase() === 'readme.md') ??
      maps.find(m => cardsIn(m.file) > 1) ??
      maps.find(m => blocks.every(block => m.ids.includes(block.id))) ??
      maps.find(m => cardsIn(m.file) === 0) ??
      null
    if (familyMap) {
      for (const block of blocks) {
        if (!familyMap.ids.includes(block.id)) errors.push(`${relative(data.root, familyMap.file)}: \`${block.id}\` sem linha no mapa da família`)
      }
    } else {
      for (const map of maps) {
        const ids = new Set(blocks.filter(block => block.file === map.file && block.level <= 2).map(block => block.id))
        for (const id of ids) if (!map.ids.includes(id)) errors.push(`${relative(data.root, map.file)}: \`${id}\` sem linha no mapa da família`)
      }
    }
  }
  const familyIds = new Map()
  for (const block of data.blocks.filter(b => b.type === 'feature')) {
    const dir = path.dirname(block.file)
    if (!familyIds.has(dir)) familyIds.set(dir, new Set())
    familyIds.get(dir).add(block.id)
  }
  for (const row of mapRows(data)) {
    const ids = familyIds.get(path.dirname(row.file))
    if (ids?.has(row.feature)) continue
    errors.push(`${relative(data.root, row.file)}:${row.line}: linha \`${row.feature}\` sem card na família. Crie o card ou remova a linha.`)
  }
  return { errors, warnings }
}

function ok(value) { return JSON.stringify(value, null, 2) }
function clean(text) { return String(text ?? '').replace(/\s+/g, ' ').trim() }

function assertId(id) {
  if (!VALID_ID.test(id)) throw new Error(`identificador inválido: ${id}`)
}

/** Linha depois do título e do resumo `>`, onde os atributos do arquivo começam. */
function topInsertIndex(lines) {
  let i = 0
  while (i < lines.length && !lines[i].trim()) i++
  let j = i + 1
  while (j < lines.length && !lines[j].trim()) j++
  return /^>\s?/.test(lines[j] ?? '') ? j + 1 : i + 1
}

function insertMetaDefaults(text, info) {
  if (info.block?.layout === 'novo' && !info.legacy) return text
  if (info.block) return writeMeta(text, info.block.prioridade, info.block.importancia)
  if (info.legacy?.prioridade && info.legacy?.importancia) {
    return writeMeta(text, info.legacy.prioridade.value, info.legacy.importancia.value)
  }
  return writeMeta(text, info.prioridade?.value ?? 1, info.importancia?.value ?? 1)
}

/** Remove o bloco de prioridade do arquivo; a prioridade passa a viver nos identificadores. */
function removeMetaBlock(text) {
  const lines = text.split('\n')
  const block = findMetaBlock(lines)
  const legacy = findLegacyMeta(lines)
  const removals = []
  if (block) removals.push([block.start, block.end])
  if (legacy.prioridade) removals.push([legacy.prioridade.line, legacy.prioridade.line])
  if (legacy.importancia) removals.push([legacy.importancia.line, legacy.importancia.line])
  if (!removals.length) return text
  for (const [from, to] of removals.sort((a, b) => b[0] - a[0])) lines.splice(from, to - from + 1)
  return lines.join('\n').replace(/\n{3,}/g, '\n\n').replace(/\s+$/, '') + '\n'
}

function writeMeta(text, prioridade, importancia) {
  const lines = text.split('\n')
  const block = findMetaBlock(lines)
  const legacy = findLegacyMeta(lines)
  const removals = []
  if (block) removals.push([block.start, block.end])
  if (legacy.prioridade) removals.push([legacy.prioridade.line, legacy.prioridade.line])
  if (legacy.importancia) removals.push([legacy.importancia.line, legacy.importancia.line])
  let insert = null
  for (const [from, to] of removals.sort((a, b) => b[0] - a[0])) {
    if (insert === null || from < insert) insert = from
    lines.splice(from, to - from + 1)
  }
  if (insert === null) insert = topInsertIndex(lines)
  const rendered = ['```', `Importância: ${importancia}`, `Prioridade : ${prioridade}`, '```', '']
  const before = insert > 0 && lines[insert - 1]?.trim() ? [''] : []
  lines.splice(insert, 0, ...before, ...rendered)
  return lines.join('\n').replace(/\n{3,}/g, '\n\n').replace(/\s+$/, '') + '\n'
}

function setSummary(text, value) {
  const lines = text.split('\n')
  let i = 0
  while (i < lines.length && !lines[i].trim()) i++
  let j = i + 1
  while (j < lines.length && !lines[j].trim()) j++
  if (/^>\s?/.test(lines[j] ?? '')) {
    lines[j] = `> ${value}`
    return lines.join('\n')
  }
  lines.splice(i + 1, 0, '', `> ${value}`)
  return lines.join('\n').replace(/\n{3,}/g, '\n\n')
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
  const split = splitText(text)
  const map = locateMap(split.lines)
  if (!map) {
    const block = `## Mapa da família\n\n| feature | quem | flags | depende |\n|---|---|---|---|\n${row}\n`
    const marker = text.includes('## fora de escopo') ? '## fora de escopo' : '## Fora de escopo'
    return insertBefore(text, marker, block)
  }
  let last = -1
  for (let n = map.start + 1; n < map.end; n++) {
    if (split.lines[n].trim().startsWith('|')) last = n
  }
  split.lines.splice(last >= 0 ? last + 1 : map.start + 1, 0, row)
  return joinText(split.lines, split.eol)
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
  if (!existsSync(file)) await writeFile(file, `# ${familia}\n\n> família de features de ${familia}, com mapa e cards.\n\n**prioridade.** 1\n**importância.** 1\n\n`, 'utf8')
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
        file, line: i + 1, feature, cells, columns: header,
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
    .some(file => {
      const lines = splitText(data.texts.get(file) ?? '').lines
      const ranges = data.blocks
        .filter(block => block.file === file)
        .map(block => [block.start - 1, cardContentEnd(block, lines)])
      return lines.some((line, index) => /^##\s+fora de escopo/i.test(line) &&
        !ranges.some(([start, end]) => index >= start && index < end))
    })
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
    const familyIds = new Set(data.blocks
      .filter(b => b.type === 'feature' && path.dirname(b.file) === path.dirname(row.file))
      .map(b => b.id))
    if (!familyIds.has(row.feature)) mapaLinhasSemCard.push(`\`${row.feature}\` — ${rel}:${row.line}`)
  }
  for (const [key, lines] of mapGroups) {
    if (lines.length < 2) continue
    const [rel, feature] = key.split('\u0000')
    mapaDuplicado.push(`\`${feature}\` — ${rel}:${lines.join(', ')}`)
  }

  const { personas, entities } = domainIdSets(data)
  const personasCitadas = new Map()
  for (const s of scenarios) {
    const m = /^\*\*quem\.\*\*\s*(.+)$/m.exec(s.body)
    if (!m) continue
    for (const name of backtickIds(m[1])) personasCitadas.set(name, s)
  }
  const personasAchadas = []
  if (personas.size > 0) {
    for (const [name, scenario] of personasCitadas) {
      if (entities.has(name) || personas.has(name)) continue
      personasAchadas.push(`\`${name}\` — ${label(scenario)}`)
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

/* -------------------------------------------------------------------------
 * Edição segura: seções de card, mapa da família, prosa, lote e ciclo de vida.
 *
 * Toda escrita passa por writeAtomic (tmp + rename), devolve diff de linhas e
 * roda a validação existente ao final. O texto fora do trecho pedido não é
 * reescrito.
 * ---------------------------------------------------------------------- */

const FIELD_META = {
  historia: { key: 'historia', label: 'história', structured: false },
  entra: { key: 'entra', label: 'entra', structured: false },
  sai: { key: 'sai', label: 'sai', structured: false },
  variacoes: { key: 'variacoes', label: 'variações', structured: false },
  bordas: { key: 'bordas', label: 'bordas', structured: false },
  depende: { key: 'depende de', label: 'depende de', structured: false },
  'depende de': { key: 'depende de', label: 'depende de', structured: false },
  fora: { key: 'fora de escopo', label: 'fora de escopo', structured: false },
  'fora de escopo': { key: 'fora de escopo', label: 'fora de escopo', structured: false },
  descricao: { key: 'descricao', label: 'descrição', structured: true },
  url: { key: 'url', label: 'url', structured: true },
  pricing: { key: 'pricing', label: 'pricing', structured: true },
  licenciamento: { key: 'licenciamento', label: 'licenciamento', structured: true },
  sdk: { key: 'sdk', label: 'sdk', structured: true },
  linguagens: { key: 'sdk', label: 'sdk', structured: true },
  relacionadas: { key: 'features relacionadas', label: 'features relacionadas', structured: true },
  'features relacionadas': { key: 'features relacionadas', label: 'features relacionadas', structured: true },
  'perguntas abertas': { key: 'perguntas abertas', label: 'Perguntas abertas', structured: true },
  quem: { key: 'quem usa', label: 'quem usa', structured: false },
  'quem usa': { key: 'quem usa', label: 'quem usa', structured: false },
}

const SECTION_KEYS = new Map()
for (const meta of Object.values(FIELD_META)) SECTION_KEYS.set(meta.key, meta)
SECTION_KEYS.set('quem usa', { key: 'quem usa', label: 'quem usa', structured: false })
SECTION_KEYS.set('fora de escopo', { key: 'fora de escopo', label: 'fora de escopo', structured: false })

/** Ordem canônica usada para inserir uma seção nova no lugar certo. */
const CARD_ORDER = {
  feature: ['historia', 'quem usa', 'entra', 'sai', 'variacoes', 'bordas', 'depende de', 'fora de escopo', 'perguntas abertas'],
  integracao: ['historia', 'descricao', 'url', 'pricing', 'licenciamento', 'sdk', 'features relacionadas', 'variacoes', 'bordas', 'fora de escopo', 'perguntas abertas'],
}

function normKey(text) {
  return clean(text).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[`*#]/g, '').replace(/\.$/, '').replace(/\s+/g, ' ')
}

function fieldMeta(campo) {
  const normalized = clean(campo)
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
  const key = normKey(normalized)
  return FIELD_META[key] ?? FIELD_META[key.replace(/\s+/g, '-')] ?? null
}

function splitText(text) {
  const eol = String(text).includes('\r\n') ? '\r\n' : '\n'
  const normalized = eol === '\r\n' ? String(text).replace(/\r\n/g, '\n') : String(text)
  return { lines: normalized.split('\n'), eol }
}

function joinText(lines, eol) { return lines.join(eol) }

/** Diff de linhas: bloco alterado por prefixo/sufixo comum, sem reescrever o resto. */
function computeDiff(oldLines, newLines, limit = 200) {
  let prefix = 0
  while (prefix < oldLines.length && prefix < newLines.length && oldLines[prefix] === newLines[prefix]) prefix++
  let suffix = 0
  while (suffix < oldLines.length - prefix && suffix < newLines.length - prefix &&
    oldLines[oldLines.length - 1 - suffix] === newLines[newLines.length - 1 - suffix]) suffix++
  const oldEnd = oldLines.length - suffix
  const newEnd = newLines.length - suffix
  const entries = []
  for (let i = prefix; i < oldEnd; i++) entries.push({ tipo: '-', linha: i + 1, texto: oldLines[i] })
  for (let i = prefix; i < newEnd; i++) entries.push({ tipo: '+', linha: i + 1, texto: newLines[i] })
  const diff = {
    linhaInicial: prefix + 1,
    linhasRemovidas: oldEnd - prefix,
    linhasAdicionadas: newEnd - prefix,
    oldStart: prefix,
    oldEnd,
    newStart: prefix,
    newEnd,
    totalMudancas: entries.length,
    alteracoes: entries.slice(0, limit),
  }
  if (entries.length > limit) diff.alteracoes.push({ tipo: '…', texto: `${entries.length - limit} alterações omitidas` })
  return diff
}

function assertDiffInside(diff, min, max, file) {
  if (diff.oldStart === diff.oldEnd) {
    if (diff.oldStart < min || diff.oldStart > max) {
      throw new Error(`${file}: alteração fora do trecho pedido (linha ${diff.oldStart + 1}, esperado entre ${min + 1} e ${max + 1}). Nada foi gravado.`)
    }
    return
  }
  if (diff.oldStart < min || diff.oldEnd > max) {
    throw new Error(`${file}: alteração fora do trecho pedido (linhas ${diff.oldStart + 1}–${diff.oldEnd}, esperado entre ${min + 1} e ${max + 1}). Nada foi gravado.`)
  }
}

async function withValidation(root, result) {
  invalidate(root)
  const data = await load(root, true)
  const v = validate(data)
  return {
    ...result,
    validacao: {
      totalErros: v.errors.length,
      totalAvisos: v.warnings.length,
      erros: v.errors.slice(0, 80),
      avisos: v.warnings.slice(0, 80),
    },
  }
}

function relOf(root, file) { return relative(root, file) }

function normalizeRel(root, value) {
  const raw = clean(value).replace(/^\.\//, '').replace(new RegExp(`^${GATHER_DIR}/`), '')
  return relOf(root, safeInside(root, raw))
}

function valueToLines(value) {
  const lines = String(value ?? '').replace(/\r\n?/g, '\n').split('\n')
  while (lines.length && lines[0].trim() === '') lines.shift()
  while (lines.length && lines[lines.length - 1].trim() === '') lines.pop()
  return lines
}

function fieldValueLines(campo, valor) {
  const key = fieldMeta(campo)?.key
  if (key === 'features relacionadas' || campo === 'relacionadas') return valueToLines(relatedLines(valor))
  if (key === 'url') return urlLines(valor).map(url => `- ${url}`)
  if (campo === 'linguagens') return [`- linguagens: ${clean(valor)}`]
  return valueToLines(valor)
}

function fieldStyle(block, meta, sections = [], multiCard = false) {
  if (multiCard) return 'bold'
  if (meta.structured) return 'heading'
  const order = orderFor(block)
  const target = order.indexOf(meta.key)
  if (target >= 0 && sections.length) {
    const ranked = sections
      .map(section => ({ section, rank: order.indexOf(section.key) }))
      .filter(item => item.rank >= 0)
    const before = ranked.filter(item => item.rank < target).sort((a, b) => b.rank - a.rank)[0]
    const after = ranked.filter(item => item.rank > target).sort((a, b) => a.rank - b.rank)[0]
    const neighbor = before ?? after
    if (neighbor) return neighbor.section.style
  }
  return block.level >= 2 ? 'bold' : 'heading'
}

function sectionStartSet(lines, stopAtMap = true) {
  const set = new Set()
  let fence = false
  for (let i = 1; i < lines.length; i++) {
    if (stopAtMap && isMapHeading(lines[i])) break
    if (/^\s*```/.test(lines[i])) { fence = !fence; continue }
    if (fence) continue
    const bold = /^\*\*([^*\n]+?)\*\*/.exec(lines[i])
    const heading = /^(#{2,6})\s+(.+?)\s*$/.exec(lines[i])
    if (bold && SECTION_KEYS.has(normKey(bold[1]))) set.add(i)
    else if (heading && SECTION_KEYS.has(normKey(heading[2]))) set.add(i)
  }
  return set
}

/** Seções reconhecidas de um card, com início, fim e conteúdo. */
function scanCardSections(lines, stopAtMap = true) {
  const starts = sectionStartSet(lines, stopAtMap)
  const sections = []
  let fence = false
  for (let i = 1; i < lines.length; i++) {
    if (stopAtMap && isMapHeading(lines[i])) break
    if (/^\s*```/.test(lines[i])) { fence = !fence; continue }
    if (fence) continue
    const bold = /^\*\*([^*\n]+?)\*\*\s*(.*)$/.exec(lines[i])
    const heading = /^(#{2,6})\s+(.+?)\s*$/.exec(lines[i])
    let key = null
    let style = null
    let label = null
    let level = 0
    let inline = ''
    if (bold) {
      key = SECTION_KEYS.get(normKey(bold[1]))?.key ?? null
      style = 'bold'; label = bold[1].replace(/\.$/, '').trim(); inline = bold[2] ?? ''
    } else if (heading) {
      key = SECTION_KEYS.get(normKey(heading[2]))?.key ?? null
      style = 'heading'; label = heading[2].trim(); level = heading[1].length
    }
    if (!key) continue
    let end = i + 1
    if (style === 'bold') {
      while (end < lines.length && lines[end].trim() !== '' && !starts.has(end) && !/^#{1,6}\s/.test(lines[end])) end++
    } else {
      while (end < lines.length) {
        if (starts.has(end)) break
        if (isMapHeading(lines[end])) break
        const next = /^(#{1,6})\s+/.exec(lines[end])
        if (next && next[1].length <= level) break
        end++
      }
    }
    sections.push({ key, style, label, level, start: i, end, inline })
  }
  return sections
}

function orderFor(block) {
  return isIntegrationBlock(block) ? CARD_ORDER.integracao : CARD_ORDER.feature
}

function findSection(sections, key) { return sections.find(s => s.key === key) ?? null }

function renderNewSection(block, meta, valueLines, sections = [], multiCard = false) {
  const style = fieldStyle(block, meta, sections, multiCard)
  if (style === 'bold') {
    const first = valueLines.length ? ` ${valueLines[0]}` : ''
    return [`**${meta.label}.**${first}`, ...valueLines.slice(1)]
  }
  return [`## ${meta.label}`, '', ...valueLines]
}

function insertSectionOrdered(lines, block, meta, valueLines, sections, multiCard = false) {
  const order = orderFor(block)
  const rank = order.indexOf(meta.key)
  let at = null
  const higher = sections.filter(s => order.indexOf(s.key) > rank).sort((a, b) => a.start - b.start)
  if (higher.length) {
    at = higher[0].start
  } else if (sections.length) {
    at = Math.max(...sections.map(s => s.end))
  } else {
    at = -1
    for (let i = 1; i < lines.length; i++) {
      if (/^##\s+/.test(lines[i])) { at = i; break }
    }
    if (at < 0) {
      at = lines.length
      while (at > 1 && lines[at - 1].trim() === '') at--
    }
  }
  const rendered = renderNewSection(block, meta, valueLines, sections, multiCard)
  const before = lines.slice(0, at)
  while (before.length > 1 && before[before.length - 1].trim() === '') before.pop()
  const after = lines.slice(at)
  while (after.length && after[0].trim() === '') after.shift()
  lines.splice(0, lines.length, ...before, '', ...rendered, '', ...after)
}

function applySectionValue(lines, section, valueLines) {
  if (section.style === 'bold') {
    const first = valueLines.length ? ` ${valueLines[0]}` : ''
    lines.splice(section.start, section.end - section.start, `**${section.label}.**${first}`, ...valueLines.slice(1))
  } else {
    lines.splice(section.start + 1, section.end - section.start - 1, ...(valueLines.length ? ['', ...valueLines, ''] : ['']))
  }
}

/** Aplica um campo a um card nas linhas informadas; usado pela edição única e pelo lote. */
function applyFeatureField(lines, file, rel, id, meta, valueLines, multiCard) {
  const block = parseBlocks(file, lines).find(item => item.id === id)
  if (!block) throw new Error(`${rel}: card \`${id}\` não encontrado. Confira o identificador.`)
  if (block.type !== 'feature') throw new Error(`${rel}:${block.start}: \`${id}\` é ${block.type}, não feature. Use a ferramenta do tipo certo.`)
  const contentEnd = cardContentEnd(block, lines)
  const blockLines = lines.slice(block.start - 1, contentEnd)
  const sections = scanCardSections(blockLines, block.level >= 2)
  const existing = findSection(sections, meta.key)
  let acao = 'atualizada'
  if (existing) {
    applySectionValue(blockLines, existing, valueLines)
  } else {
    insertSectionOrdered(blockLines, block, meta, valueLines, sections, multiCard)
    acao = 'criada'
  }
  const next = [...lines.slice(0, block.start - 1), ...blockLines, ...lines.slice(contentEnd)]
  return { acao, block, lines: next, contentEnd }
}

/* ----------------------------- mapa da família ------------------------- */

const MAP_DEFAULT_COLUMNS = ['feature', 'quem', 'flags', 'depende']

function isMapHeading(line) {
  return /^##\s+/.test(line) && normKey(line.replace(/^##\s+/, '')) === 'mapa da familia'
}

function locateMap(lines) {
  for (let i = 0; i < lines.length; i++) {
    if (!isMapHeading(lines[i])) continue
    let end = i + 1
    while (end < lines.length && !/^##\s+/.test(lines[end])) end++
    return { start: i, end }
  }
  return null
}

/**
 * Fim real do conteúdo de um card. O parser fecha blocos apenas em títulos com
 * id; o último card compacto da família, portanto, avançaria até o fim do
 * arquivo. Aqui o card compacto termina no mapa; o card completo (nível 1) é o
 * arquivo inteiro, inclusive o que vem depois do mapa.
 */
function cardContentEnd(block, lines) {
  if (block.level >= 2) {
    for (let i = block.start - 1; i < block.end && i < lines.length; i++) {
      if (isMapHeading(lines[i])) return i
    }
  }
  return block.end
}

function splitTableRow(line) {
  return line.replace(/^\s*\|/, '').replace(/\|\s*$/, '').split('|').map(cell => cell.trim())
}

function joinTableRow(cells) { return `| ${cells.join(' | ')} |` }

function isSeparatorRow(cells) {
  return cells.length > 0 && cells.every(cell => /^:?-{3,}:?$/.test(cell.replace(/\s/g, '')))
}

function parseIds(value) {
  const raw = String(value ?? '').trim()
  if (raw === '' || raw === '—' || raw === '-') return []
  const ticked = [...raw.matchAll(/`([^`]+)`/g)].map(m => m[1].trim()).filter(Boolean)
  if (ticked.length) return ticked
  return raw.split(/[,;\n]+/).map(part => part.trim().replace(/^[-•]\s*/, '').trim()).filter(Boolean)
}

function formatIds(ids) { return ids.length ? ids.map(id => `\`${id}\``).join(', ') : '—' }

function parseMap(text) {
  const { lines } = splitText(text)
  const range = locateMap(lines)
  if (!range) return { range: null, lines, columns: [...MAP_DEFAULT_COLUMNS], headerLine: -1, rows: [] }
  let headerLine = -1
  let columns = [...MAP_DEFAULT_COLUMNS]
  for (let i = range.start + 1; i < range.end; i++) {
    if (!lines[i].trim().startsWith('|')) continue
    const cells = splitTableRow(lines[i])
    if (normKey(cells[0] ?? '') === 'feature') {
      headerLine = i
      columns = cells.map(cell => normKey(cell))
      break
    }
  }
  const rows = []
  if (headerLine >= 0) {
    const featureAt = Math.max(0, columns.indexOf('feature'))
    for (let i = headerLine + 1; i < range.end; i++) {
      const line = lines[i]
      if (!line.trim().startsWith('|')) continue
      const cells = splitTableRow(line)
      if (isSeparatorRow(cells)) continue
      const feature = parseIds(cells[featureAt] ?? '')[0] ?? (cells[featureAt] ?? '').replace(/`/g, '').trim()
      if (!feature) continue
      rows.push({ line: i, feature, cells })
    }
  }
  return { range, lines, columns, headerLine, rows }
}

function mapColumnValue(row, columns, name) {
  const at = columns.indexOf(name)
  return at >= 0 ? (row.cells[at] ?? '') : ''
}

function rowValues(row, columns) {
  return {
    feature: row.feature,
    quem: mapColumnValue(row, columns, 'quem'),
    fontes: mapColumnValue(row, columns, 'fontes'),
    flags: formatIds(parseIds(mapColumnValue(row, columns, 'flags'))),
    depende: formatIds(parseIds(mapColumnValue(row, columns, 'depende'))),
  }
}

function validateDependencies(root, data, rowFile, rowLine, feature, depends) {
  const warnings = []
  const errors = []
  const ids = new Set(data.blocks.map(b => b.id))
  const wildcard = depends.filter(dep => dep.includes('*'))
  if (wildcard.length) {
    errors.push(`${relOf(root, rowFile)}:${rowLine}: dependência com curinga ${wildcard.map(dep => `\`${dep}\``).join(', ')}. Use o identificador exato da feature.`)
  }
  if (depends.includes(feature)) {
    errors.push(`${relOf(root, rowFile)}:${rowLine}: \`${feature}\` não pode depender de si mesma. Remova a auto-dependência.`)
  }
  for (const dep of depends) {
    if (!dep.includes('*') && !ids.has(dep)) warnings.push(`${relOf(root, rowFile)}:${rowLine}: \`${feature}\` depende de \`${dep}\`, que não tem card. Crie o card ou corrija o identificador.`)
  }
  const rows = mapRows(data)
  const edges = []
  const seen = new Set()
  for (const row of rows) {
    for (const dep of row.depende) {
      if (dep === row.feature || dep.includes('*')) continue
      const key = `${row.feature}\u0000${dep}`
      if (seen.has(key)) continue
      seen.add(key)
      edges.push([row.feature, dep])
    }
  }
  // substitui as arestas declaradas por esta linha
  const filtered = edges.filter(([from]) => from !== feature)
  for (const dep of depends) {
    if (dep === feature || dep.includes('*')) continue
    const key = `${feature}\u0000${dep}`
    if (!seen.has(key) || !filtered.some(([from, to]) => from === feature && to === dep)) filtered.push([feature, dep])
  }
  const cycles = dependencyCycles(filtered, ids)
  if (cycles.length) {
    const cycle = cycles[0]
    errors.push(`${relOf(root, rowFile)}:${rowLine}: dependência criaria ciclo: ${cycle.join(' → ')}. Remova uma das arestas do ciclo.`)
  }
  return { errors, warnings }
}

function mapWarnings(root, data, file, id, line) {
  const warnings = []
  const sameFile = data.blocks.some(b => b.file === file && b.id === id)
  const sameFamily = data.blocks.some(b => path.dirname(b.file) === path.dirname(file) && b.id === id)
  if (!sameFile) {
    warnings.push(sameFamily
      ? `${relOf(root, file)}:${line}: linha \`${id}\` sem card no mesmo arquivo (o card existe na família). Confira se a linha deve ficar neste mapa.`
      : `${relOf(root, file)}:${line}: linha \`${id}\` sem card no mesmo arquivo nem na família. Crie o card ou remova a linha.`)
  }
  return warnings
}

function insertTableRow(text, rowText) {
  const { lines, eol } = splitText(text)
  const map = locateMap(lines)
  if (!map) return addMapRow(text, rowText)
  const parsed = parseMap(text)
  const at = (parsed.rows.length ? parsed.rows[parsed.rows.length - 1].line + 1 : (parsed.headerLine >= 0 ? parsed.headerLine + 2 : map.start + 1))
  lines.splice(at, 0, rowText)
  return joinText(lines, eol)
}

/* ----------------------------- prosa fora do card ---------------------- */

function locateSection(lines, ancora, file, skip = () => false) {
  const want = normKey(ancora)
  const found = []
  let fence = false
  for (let i = 0; i < lines.length; i++) {
    if (/^\s*```/.test(lines[i])) { fence = !fence; continue }
    if (fence || skip(i)) continue
    const m = /^(#{1,6})\s+(.+?)\s*$/.exec(lines[i])
    if (m && normKey(m[2]) === want) found.push({ start: i, level: m[1].length, title: m[2].trim() })
  }
  if (found.length === 0) {
    const headings = lines.map((line, i) => ({ line, i })).filter(({ line, i }) => !skip(i) && /^#{1,6}\s+/.test(line)).slice(0, 8)
    const hint = headings.length ? ` Seções disponíveis: ${headings.map(({ line, i }) => `${i + 1}: ${line.trim()}`).join('; ')}.` : ''
    throw new Error(`${file}: âncora de seção não encontrada: "${ancora}". Confira o título ou passe a âncora exata.${hint}`)
  }
  if (found.length > 1) {
    throw new Error(`${file}: âncora de seção ambígua: "${ancora}" aparece nas linhas ${found.map(s => s.start + 1).join(', ')}. Use um título único.`)
  }
  const section = found[0]
  let end = section.start + 1
  while (end < lines.length) {
    const m = /^(#{1,6})\s+/.exec(lines[end])
    if (m && m[1].length <= section.level) break
    end++
  }
  return { ...section, end }
}

function assertOutsideCards(data, file, start, end) {
  const fileLines = splitText(data.texts.get(file) ?? '').lines
  for (const block of data.blocks.filter(b => b.file === file)) {
    const blockEnd = cardContentEnd(block, fileLines)
    if (start < blockEnd && end > block.start - 1) {
      throw new Error(`${relOf(data.root, file)}:${start + 1}: o trecho está dentro do card \`${block.id}\` (linhas ${block.start}–${blockEnd}). Use req_feature_update ou req_map_row em vez de req_doc_edit.`)
    }
  }
}

function occurrencesOf(haystack, needle) {
  const out = []
  let from = 0
  while (needle.length > 0) {
    const at = haystack.indexOf(needle, from)
    if (at < 0) break
    out.push(at)
    from = at + needle.length
  }
  return out
}

/* ----------------------------- mover card ------------------------------- */

async function familyPath(root, familia) {
  const dir = path.join(root, 'features', familia)
  if (existsSync(dir)) {
    const entries = (await readdir(dir)).filter(name => name.endsWith('.md') && name !== 'README.md').sort()
    if (entries.length) return path.join(dir, entries[0])
  }
  return path.join(dir, `${familia}.md`)
}

function convertCardForDestination(cardLines, id, targetLevel) {
  const map = locateMap(cardLines)
  const cleanLines = map ? [...cardLines.slice(0, map.start), ...cardLines.slice(map.end)] : cardLines
  const header = `#${'#'.repeat(targetLevel - 1)} \`${id}\``
  const m = /^(#{1,2})\s+`([^`]+)`/.exec(cleanLines[0] ?? '')
  const sourceLevel = m ? m[1].length : targetLevel
  if (sourceLevel === targetLevel) {
    return [header, ...cleanLines.slice(1)]
  }
  const sections = scanCardSections(cleanLines)
  if (sections.length === 0) return [header, ...cleanLines.slice(1)]
  const out = [header]
  let cursor = 1
  for (const section of sections) {
    out.push(...cleanLines.slice(cursor, section.start))
    const body = section.style === 'bold'
      ? [section.inline, ...cleanLines.slice(section.start + 1, section.end)]
      : cleanLines.slice(section.start + 1, section.end)
    while (body.length && body[0].trim() === '') body.shift()
    while (body.length && body[body.length - 1].trim() === '') body.pop()
    const meta = SECTION_KEYS.get(section.key)
    if (section.style === 'bold' && targetLevel === 1) {
      out.push(`## ${meta?.label ?? section.label}`, '', ...body, '')
    } else if (section.style === 'heading' && targetLevel === 2) {
      const simple = body.length <= 1 && !body.some(line => /^\s*(?:\||[-*+]\s|\d+[.)]\s)/.test(line))
      if (simple) {
        const first = body[0] ?? ''
        out.push(`**${meta?.label ?? section.label}.**${first ? ` ${first}` : ''}`, '')
      } else {
        // Tabelas, listas e prosa longa continuam como seção: colapsar em uma
        // linha quebraria o markdown.
        out.push(`## ${meta?.label ?? section.label}`, '', ...body, '')
      }
    } else {
      out.push(...cleanLines.slice(section.start, section.end))
    }
    cursor = section.end
  }
  out.push(...cleanLines.slice(cursor))
  return out
}

function rebaseLinks(cardLines, sourceFile, destFile) {
  const fromDir = path.dirname(sourceFile)
  const toDir = path.dirname(destFile)
  if (fromDir === toDir) return cardLines
  return cardLines.map(line => line.replace(/\]\(([^)\s]+)\)/g, (whole, target) => {
    if (/^(https?:|#|mailto:)/i.test(target) || target.startsWith('/')) return whole
    const [pathPart, fragment] = target.split('#')
    if (!pathPart) return whole
    const absolute = path.resolve(fromDir, pathPart)
    const rebased = path.relative(toDir, absolute).split(path.sep).join('/') || path.basename(absolute)
    return `](${rebased}${fragment ? `#${fragment}` : ''})`
  }))
}

async function moveFeatureCard(root, args, data) {
  const id = args.id
  assertId(id)
  const origin = args.origem || args.arquivo
  let source = data.blocks.find(b => b.id === id && (!origin || relOf(root, b.file) === normalizeRel(root, origin)))
  if (!source && args.destino) {
    const direct = normalizeRel(root, String(args.destino).trim())
    let full = path.resolve(root, direct)
    if (!direct.endsWith('.md') && existsSync(full)) full = path.join(full, `${id}.md`)
    const already = data.blocks.find(b => b.id === id && b.file === full)
    if (already) {
      const base = {
        acao: 'ja_esta_no_destino',
        id,
        arquivo: relOf(root, full),
        de: relOf(root, full),
        para: relOf(root, full),
        avisos: [],
        diffs: [],
      }
      if (args.dry_run) return { ...base, dry_run: true }
      return await withValidation(root, base)
    }
  }
  if (!source) throw new Error(`${origin ? normalizeRel(root, origin) : 'repositório'}: card \`${id}\` não encontrado. Confira o identificador${origin ? ' e o arquivo de origem' : ''}.`)
  if (source.type !== 'feature') throw new Error(`${relOf(root, source.file)}:${source.start}: \`${id}\` é ${source.type}, não feature. Use a ferramenta do tipo certo.`)

  let destFile = null
  if (args.destino) {
    const value = String(args.destino).trim()
    const direct = normalizeRel(root, value)
    const full = path.resolve(root, direct)
    if (direct.endsWith('.md')) destFile = full
    else if (existsSync(full)) destFile = path.join(full, `${id}.md`)
    else throw new Error(`${value}: destino deve ser um arquivo .md ou uma pasta existente. Informe, por exemplo, features/${path.basename(path.dirname(source.file))}/${id}.md.`)
  } else if (args.destinoFamilia || args.familia) {
    destFile = await familyPath(root, args.destinoFamilia || args.familia)
  } else {
    throw new Error(`card \`${id}\`: informe destino (arquivo .md) ou destinoFamilia. Ex.: {"id":"${id}","destino":"features/${path.basename(path.dirname(source.file))}/${id}.md"}.`)
  }

  if (!origin && source.file === destFile) {
    const other = data.blocks.find(b => b.id === id && b.file !== destFile)
    if (other) source = other
  }
  if (destFile === source.file) {
    const base = {
      acao: 'ja_esta_no_destino',
      id,
      arquivo: relOf(root, destFile),
      de: relOf(root, source.file),
      para: relOf(root, destFile),
      avisos: [],
      diffs: [],
    }
    if (args.dry_run) return { ...base, dry_run: true }
    return await withValidation(root, base)
  }
  const destBlocks = data.blocks.filter(b => b.file === destFile && b.id === id)
  if (destBlocks.length) {
    throw new Error(`${relOf(root, destFile)}:${destBlocks[0].start}: identificador \`${id}\` já existe no destino. Corrija o identificador antes de mover ou escolha outro arquivo.`)
  }
  if (path.dirname(destFile) !== path.dirname(source.file)) {
    throw new Error(`${relOf(root, destFile)}: destino fora da família de \`${id}\` (${relOf(root, path.dirname(source.file))}/). Mova apenas entre arquivos da mesma família.`)
  }

  const sourceText = await readFile(source.file, 'utf8')
  const destExists = existsSync(destFile)
  const destText = destExists
    ? await readFile(destFile, 'utf8')
    : (path.basename(destFile) === `${id}.md` ? '' : `# ${path.basename(path.dirname(destFile))}\n\n`)
  if (destText.includes(`## \`${id}\``) || destText.includes(`# \`${id}\``)) {
    throw new Error(`${relOf(root, destFile)}: identificador \`${id}\` já existe no destino. Escolha outro arquivo.`)
  }

  const sourceSplit = splitText(sourceText)
  const destSplit = splitText(destText)
  const sourceCardEnd = cardContentEnd(source, sourceSplit.lines)
  const cardLines = sourceSplit.lines.slice(source.start - 1, sourceCardEnd)
  while (cardLines.length > 1 && cardLines[cardLines.length - 1].trim() === '') cardLines.pop()

  // A linha do mapa vive no mapa da família. Se o destino não tem mapa,
  // ela permanece onde está; nunca criamos um mapa dentro do arquivo do card.
  const destinationHasMap = Boolean(locateMap(destSplit.lines))
  const keepSourceRow = !destinationHasMap
  const sourceRows = mapRows(data).filter(row => row.file === source.file && row.feature === id)
  const sourceRow = sourceRows[0] ?? null
  const sourceRowValues = sourceRow ? rowValues(sourceRow, parseMap(sourceText).columns) : null
  const removeLines = new Set()
  for (let i = source.start - 1; i < sourceCardEnd; i++) removeLines.add(i)
  if (!keepSourceRow) for (const row of sourceRows) removeLines.add(row.line - 1)
  let newSourceLines = sourceSplit.lines.filter((_, i) => !removeLines.has(i))
  if (!keepSourceRow && path.basename(source.file) === `${id}.md`) {
    const leftoverMap = locateMap(newSourceLines)
    if (leftoverMap) newSourceLines.splice(leftoverMap.start, leftoverMap.end - leftoverMap.start)
  }
  while (newSourceLines.length && newSourceLines[newSourceLines.length - 1].trim() === '') newSourceLines.pop()

  // card no destino, com nível e links ajustados
  const destCards = data.blocks.filter(block => block.file === destFile)
  const targetLevel = destCards.length ? destCards[0].level : source.level
  const moved = convertCardForDestination(rebaseLinks(cardLines, source.file, destFile), id, targetLevel)
  const destMap = locateMap(destSplit.lines)
  let at = destMap ? destMap.start : destSplit.lines.length
  while (at > 0 && destSplit.lines[at - 1].trim() === '') at--
  const destBefore = destSplit.lines.slice(0, at)
  while (destBefore.length && destBefore[destBefore.length - 1].trim() === '') destBefore.pop()
  const destAfter = destSplit.lines.slice(at)
  while (destAfter.length && destAfter[0].trim() === '') destAfter.shift()
  destSplit.lines = [...(destBefore.length ? [...destBefore, ''] : []), ...moved, '', ...destAfter]
  while (destSplit.lines.length && destSplit.lines[destSplit.lines.length - 1].trim() === '') destSplit.lines.pop()

  let nextDestText = joinText(destSplit.lines, destSplit.eol)
  const destMapBefore = parseMap(nextDestText)
  const existingDestRows = destMapBefore.rows.filter(row => row.feature === id)
  const previousValues = existingDestRows[0] ? rowValues(existingDestRows[0], destMapBefore.columns) : null
  if (existingDestRows.length) {
    const destLines = splitText(nextDestText)
    for (const row of [...existingDestRows].sort((a, b) => b.line - a.line)) destLines.lines.splice(row.line, 1)
    nextDestText = joinText(destLines.lines, destLines.eol)
  }
  const combineCell = (name) => {
    if (name === 'flags' || name === 'depende') {
      return formatIds([...new Set([...parseIds(previousValues?.[name]), ...parseIds(sourceRowValues?.[name])])])
    }
    const source = clean(sourceRowValues?.[name])
    if (source && source !== '—') return source
    return previousValues?.[name] ?? '—'
  }

  let rowForDest = null
  if (sourceRow) {
    const destMapNow = parseMap(nextDestText)
    if (destMapNow.range) {
      rowForDest = joinTableRow(destMapNow.columns.map(name => {
        if (name === 'feature') return `\`${id}\``
        if (['depende', 'flags', 'quem', 'fontes'].includes(name)) return combineCell(name)
        return '—'
      }))
      nextDestText = insertTableRow(nextDestText, rowForDest)
    }
  }

  const newSourceText = joinText(newSourceLines, sourceSplit.eol)
  const warnings = []
  if (!sourceRow) warnings.push(`${relOf(root, source.file)}:${source.start}: linha de origem não existia para \`${id}\`; nenhuma linha foi criada no mapa do destino.`)
  else if (sourceRows.length > 1 && !keepSourceRow) warnings.push(`${relOf(root, source.file)}: ${sourceRows.length} linhas de mapa para \`${id}\`; todas foram movidas para uma única linha no destino.`)
  else if (keepSourceRow) warnings.push(`${relOf(root, source.file)}: linha de \`${id}\` permaneceu no mapa da família; nenhum mapa novo foi criado no arquivo do card.`)

  if (args.dry_run) {
    return {
      dry_run: true,
      acao: 'moveria',
      id,
      de: relOf(root, source.file),
      para: relOf(root, destFile),
      avisos: warnings,
      diffs: [
        { arquivo: relOf(root, source.file), diff: computeDiff(splitText(sourceText).lines, newSourceLines) },
        { arquivo: relOf(root, destFile), diff: computeDiff(splitText(destText).lines, splitText(nextDestText).lines) },
      ],
    }
  }

  await mkdir(path.dirname(destFile), { recursive: true })
  await writeAtomic(destFile, nextDestText)
  try {
    if (newSourceText.trim() === '' && path.basename(source.file) === `${id}.md`) {
      const { unlink } = await import('node:fs/promises')
      await unlink(source.file)
    } else {
      await writeAtomic(source.file, newSourceText)
    }
  } catch (error) {
    await writeAtomic(destFile, destText)
    throw error
  }

  return await withValidation(root, {
    acao: 'movida',
    id,
    de: relOf(root, source.file),
    para: relOf(root, destFile),
    avisos: warnings,
    mapa: rowForDest,
    diffs: [
      { arquivo: relOf(root, source.file), diff: computeDiff(splitText(sourceText).lines, newSourceLines) },
      { arquivo: relOf(root, destFile), diff: computeDiff(splitText(destText).lines, splitText(nextDestText).lines) },
    ],
  })
}

/* ----------------------------- lote de vínculos ------------------------- */

/** Funde o conteúdo do card de origem no card canônico, sem perder seções únicas. */
function mergeCardContent(dstCard, srcCard, source, target, destino, multiCard = false) {
  const dstLines = [...dstCard]
  const dstLevel = /^(#{1,2})\s+/.exec(dstLines[0] ?? '')?.[1]?.length ?? target.level
  const srcMap = locateMap(srcCard)
  const srcClean = srcMap ? [...srcCard.slice(0, srcMap.start), ...srcCard.slice(srcMap.end)] : [...srcCard]
  const srcSections = scanCardSections(srcClean, false)
  const pseudo = { level: dstLevel, type: source.type, file: target.file, id: destino }

  if (source.type === 'caso') {
    const body = srcClean.slice(1).filter(line => line.trim())
    const existingKeys = new Set(dstLines.map(line => /^(cenário|feature):/.exec(line)?.[1]).filter(Boolean))
    for (const line of body) {
      const key = /^(cenário|feature):/.exec(line)?.[1]
      if (key) {
        if (existingKeys.has(key)) continue
        existingKeys.add(key)
      }
      if (dstLines.some(item => item.trim() === line.trim())) continue
      let at = dstLines.length
      while (at > 1 && dstLines[at - 1].trim() === '') at--
      dstLines.splice(at, 0, line)
    }
    dstLines[0] = `${'#'.repeat(dstLevel)} \`${destino}\``
    return dstLines
  }

  if (source.type === 'cenario' || source.type === 'outro') {
    const fieldKey = (line) => {
      const m = /^\*\*([^*\n]+?)\.\*\*\s*(.*)$/.exec(line)
      return m ? { key: normKey(m[1]), value: m[2] } : null
    }
    const dstFieldLines = new Map()
    dstLines.forEach((line, index) => {
      const field = fieldKey(line)
      if (field && !dstFieldLines.has(field.key)) dstFieldLines.set(field.key, index)
    })
    for (const line of srcClean.slice(1)) {
      if (!line.trim()) continue
      const field = fieldKey(line)
      if (field) {
        const at = dstFieldLines.get(field.key)
        if (at !== undefined) {
          if (field.key === 'features') {
            const merged = formatIds([...new Set([...parseIds(dstLines[at].replace(/^\*\*features\.\*\*/, '')), ...parseIds(field.value)])])
            dstLines[at] = `**features.** ${merged}`
          } else if (!dstLines[at].replace(/^\*\*[^*]+\.\*\*/, '').trim() && field.value.trim()) {
            dstLines[at] = line.trim()
          }
          continue
        }
        let insertAt = dstLines.length
        while (insertAt > 1 && dstLines[insertAt - 1].trim() === '') insertAt--
        dstLines.splice(insertAt, 0, line.trim())
        dstFieldLines.set(field.key, insertAt)
        continue
      }
      if (dstLines.some(item => item.trim() === line.trim())) continue
      let insertAt = dstLines.length
      while (insertAt > 1 && dstLines[insertAt - 1].trim() === '') insertAt--
      dstLines.splice(insertAt, 0, line)
    }
    dstLines[0] = `${'#'.repeat(dstLevel)} \`${destino}\``
    return dstLines
  }

  // preâmbulo (citação, avisos) que só existe na origem
  const firstSrc = srcSections.length ? srcSections[0].start : srcClean.length
  const srcPreamble = srcClean.slice(1, firstSrc).filter(line => line.trim() && !dstLines.some(d => d.trim() === line.trim()))
  if (srcPreamble.length) {
    const firstDst = scanCardSections(dstLines, false)[0]?.start ?? dstLines.length
    let at = firstDst
    while (at > 1 && dstLines[at - 1].trim() === '') at--
    dstLines.splice(at, 0, ...srcPreamble)
  }

  for (const section of srcSections) {
    const meta = SECTION_KEYS.get(section.key)
    const content = section.style === 'bold'
      ? [section.inline, ...srcClean.slice(section.start + 1, section.end)]
      : srcClean.slice(section.start + 1, section.end)
    while (content.length && content[0].trim() === '') content.shift()
    while (content.length && content[content.length - 1].trim() === '') content.pop()
    if (content.length === 0) continue
    const sections = scanCardSections(dstLines, false)
    const existing = findSection(sections, section.key)
    if (!existing) {
      if (meta) insertSectionOrdered(dstLines, pseudo, meta, content, sections, multiCard)
      else {
        const map = locateMap(dstLines)
        const at = map ? map.start : dstLines.length
        while (at > 1 && dstLines[at - 1].trim() === '') dstLines.splice(at - 1, 1)
        dstLines.splice(at, 0, ...srcClean.slice(section.start, section.end), '')
      }
      continue
    }
    const current = existing.style === 'bold'
      ? [existing.inline, ...dstLines.slice(existing.start + 1, existing.end)]
      : dstLines.slice(existing.start + 1, existing.end)
    const unique = content.filter(line => line.trim() && !current.some(item => item.trim() === line.trim()))
    if (unique.length === 0) continue
    if (existing.style === 'bold' && existing.inline.trim() === '' && unique[0]) {
      dstLines[existing.start] = `**${existing.label}.** ${unique.shift()}`
    }
    let at = existing.end
    if (existing.style === 'heading') {
      while (at > existing.start + 1 && dstLines[at - 1].trim() === '') at--
    }
    dstLines.splice(at, 0, ...unique)
  }

  // cabeçalho canônico e nenhuma sobra do id absorvido
  dstLines[0] = `${'#'.repeat(dstLevel)} \`${destino}\``
  return dstLines
}

function normalizeIdList(value) {
  if (value === undefined || value === null) return []
  const raw = Array.isArray(value) ? value : String(value).split(/[\n,;]+/)
  return raw.map(item => {
    if (item && typeof item === 'object') return clean(item.id)
    return clean(item)
  }).filter(Boolean)
}

/* ----------------------------- exclusão -------------------------------- */

function fileReferences(data, file) {
  const refs = []
  const target = path.resolve(file)
  const ids = new Set(data.blocks.filter(b => b.file === file).map(b => b.id))
  for (const link of data.links) {
    const linked = path.resolve(path.dirname(link.file), link.target.split('#')[0])
    if (linked !== target) continue
    const owner = data.blocks.find(b => b.file === link.file && b.start <= link.line && link.line <= b.end)
    refs.push({
      arquivo: relOf(data.root, link.file), linha: link.line, tipo: owner?.type ?? typeOf(link.file),
      id: owner?.id, motivo: 'link', critico: owner ? owner.type === 'cenario' || owner.type === 'caso' || isIntegrationBlock(owner) : typeOf(link.file) === 'cenario' || typeOf(link.file) === 'caso',
    })
  }
  for (const block of data.blocks) {
    if (block.file === file) continue
    if (!ids.size) break
    const cited = [...ids].find(id => block.body.includes(`\`${id}\``))
    if (!cited) continue
    const critical = block.type === 'cenario' || block.type === 'caso' || isIntegrationBlock(block)
    if (refs.some(ref => ref.arquivo === relOf(data.root, block.file) && ref.linha === block.start && ref.id === block.id)) continue
    refs.push({
      arquivo: relOf(data.root, block.file), linha: block.start, tipo: block.type, id: block.id,
      motivo: `cita \`${cited}\``,
      critico: critical,
    })
  }
  const seen = new Set()
  return refs.filter(ref => {
    const key = `${ref.arquivo}\u0000${ref.linha}\u0000${ref.motivo}`
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}

export function apply(ctx, config) {
  // A entrada de raiz existe só para carregar a metade de navegador do bundle
  // (os contadores de pendências e TODOs). Ferramentas e skill pertencem ao
  // preset, que monta este mesmo pacote no escopo da sessão.
  if (config?.uiOnly === true) return
  const reviewEnabled = config?.identifiers !== false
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
      marcas: data.marcas.length,
      primeirasMarcas: data.marcas.slice(0, 5).map(p => ({
        arquivo: relative(root, p.file), linha: p.line, marcador: p.marker, marca: p.text, peso: p.peso,
      })),
    })
  })

  tool('req_meta', 'Lê ou edita a descrição e a prioridade de cada identificador de 01-gather/. Cada card tem uma descrição de uma linha e a linha de Importância/Prioridade; o arquivo não tem prioridade própria.', {
    acao: { type: 'string', description: 'listar (padrão), definir, resumo ou normalizar.' },
    arquivo: { type: 'string', description: 'Arquivo relativo a 01-gather, nas ações definir e resumo.' },
    id: { type: 'string', description: 'Na ação definir: identificador do card.' },
    resumo: { type: 'string', description: 'Novo texto do resumo "> ..." do arquivo.' },
    descricao: { type: 'string', description: 'Nova descrição de uma linha do card.' },
    prioridade: { type: 'number', description: 'Prioridade; 0 significa sem prioridade.' },
    importancia: { type: 'number', description: 'Importância; multiplica a prioridade.' },
    limite: { type: 'number', description: 'Máximo de itens na listagem (padrão 80).' },
    raiz: { type: 'string', description: 'Raiz do projeto; a fase 01-gather é localizada dentro.' },
  }, async (args, exec) => {
    const root = rootOf(args, exec)
    const data = await load(root, true)
    const action = accentless(args.acao || 'listar')

    const rows = data.blocks.map((block) => ({
      arquivo: relative(root, block.file),
      id: block.id,
      tipo: 'card',
      descricao: block.meta.description ?? '',
      prioridade: block.meta.prioridade ?? 1,
      importancia: block.meta.importancia ?? 1,
      produto: (block.meta.prioridade ?? 1) * (block.meta.importancia ?? 1),
    })).sort((a, b) => b.produto - a.produto || a.arquivo.localeCompare(b.arquivo) || a.id.localeCompare(b.id))

    if (action === 'listar') {
      const limit = Math.min(Number(args.limite) || 80, 300)
      return ok({ total: rows.length, itens: rows.slice(0, limit) })
    }

    if (action === 'normalizar') {
      const changedFiles = []
      const semResumo = []
      const semDescricao = []
      let changedCards = 0
      for (const file of data.meta.keys()) {
        const original = await readFile(file, 'utf8')
        const info = fileMeta(original)
        if (!info.summary) semResumo.push(relative(root, file))
        let text = removeMetaBlock(original)
        let changed = text !== original
        const lines = text.split('\n')
        const blocks = parseBlocks(file, lines)
        for (const block of [...blocks].sort((a, b) => b.start - a.start)) {
          const missing = !block.meta.description || block.meta.prioridade === null || block.meta.importancia === null
          if (!missing) continue
          const description = block.meta.description || ''
          if (!description) semDescricao.push(`${relative(root, file)}:${block.start} \`${block.id}\``)
          text = writeCardMeta(text, block, {
            description,
            prioridade: block.meta.prioridade ?? 1,
            importancia: block.meta.importancia ?? 1,
          })
          changedCards++
          changed = true
        }
        if (changed) {
          await writeAtomic(file, text)
          changedFiles.push(relative(root, file))
        }
      }
      invalidate(root)
      return ok({ arquivos: changedFiles.length, cards: changedCards, semResumo: semResumo.slice(0, 40), semDescricao: semDescricao.slice(0, 40) })
    }

    if (action === 'resumo') {
      const rel = normalizeRel(root, args.arquivo)
      const file = path.join(root, rel)
      if (!existsSync(file)) throw new Error(`arquivo não encontrado: ${rel}`)
      if (!clean(args.resumo)) throw new Error('informe o resumo')
      const text = setSummary(await readFile(file, 'utf8'), clean(args.resumo))
      await writeAtomic(file, text)
      invalidate(root)
      return ok({ arquivo: rel, resumo: clean(args.resumo) })
    }

    if (action === 'definir') {
      if (!clean(args.id)) throw new Error('informe o id do identificador; o arquivo não tem prioridade própria')
      const rel = normalizeRel(root, args.arquivo)
      const file = path.join(root, rel)
      if (!existsSync(file)) throw new Error(`arquivo não encontrado: ${rel}`)
      const block = data.blocks.find((item) => item.id === clean(args.id) && item.file === file)
      if (!block) throw new Error(`card não encontrado em ${rel}: ${args.id}`)
      if (args.prioridade !== undefined && !(Number(args.prioridade) >= 0)) throw new Error('prioridade precisa ser número maior ou igual a zero')
      if (args.importancia !== undefined && !(Number(args.importancia) >= 0)) throw new Error('importância precisa ser número maior ou igual a zero')
      const description = args.descricao !== undefined ? clean(args.descricao) : block.meta.description ?? ''
      if (!description) throw new Error('informe a descrição do card')
      let text = await readFile(file, 'utf8')
      text = writeCardMeta(text, block, {
        description,
        prioridade: args.prioridade !== undefined ? Number(args.prioridade) : block.meta.prioridade ?? 1,
        importancia: args.importancia !== undefined ? Number(args.importancia) : block.meta.importancia ?? 1,
      })
      await writeAtomic(file, text)
      invalidate(root)
      return ok({
        arquivo: rel,
        id: args.id,
        descricao: description,
        prioridade: args.prioridade !== undefined ? Number(args.prioridade) : block.meta.prioridade ?? 1,
        importancia: args.importancia !== undefined ? Number(args.importancia) : block.meta.importancia ?? 1,
      })
    }

    throw new Error(`ação inválida: ${args.acao}`)
  })

  tool('req_identificadores', 'Revisão de identificadores: gera tmp-revisao.txt com os problemas encontrados e o que recomendo no topo, seguido de todos os identificadores (importância, prioridade, tipo, descrição), problemas primeiro. Aplica o arquivo de volta. Use para "revisar identificadores" ou "revisar prioridades" e, no fim, "aplicar".', {
    acao: { type: 'string', description: 'abrir (padrão) ou aplicar.' },
    tipos: { type: 'array', items: { type: 'string' }, description: 'Opcional: filtra por feature, test-case, cenario, outro ou todos. Omitido revisa todos.' },
    raiz: { type: 'string', description: 'Raiz do projeto; a fase 01-gather é localizada dentro.' },
  }, async (args, exec) => {
    if (!reviewEnabled) {
      throw new Error('revisar identificadores é feito no preset 01-gather; abra uma sessão 01-gather e use req_identificadores')
    }
    const root = rootOf(args, exec)
    const data = await load(root, true)
    const action = accentless(args.acao || 'abrir')
    const file = path.join(root, 'tmp-revisao.txt')

    if (action === 'abrir') {
      const tipos = args.tipos && args.tipos.length ? normalizePriorityTipos(args.tipos) : null
      const selected = tipos ? data.blocks.filter((block) => tipos.has(priorityType(block))) : [...data.blocks]
      const personas = new Set(data.blocks.filter((block) => block.file.includes(`${path.sep}personas${path.sep}`)).map((block) => block.id))

      const narrativeReason = (block) => narrativeDescription(block, personas)

      const missing = selected.filter((block) => !clean(block.meta.description ?? ''))
      const problematic = selected.filter((block) => {
        const reason = narrativeReason(block)
        return reason && reason !== 'sem descrição'
      })
      const rank = (block) => (missing.includes(block) ? 0 : problematic.includes(block) ? 1 : 2)

      const personaBlocks = data.blocks.filter((block) => block.file.includes(`${path.sep}personas${path.sep}`) && clean(block.meta.description ?? ''))
      const groups = new Map()
      for (const block of personaBlocks) {
        const key = clean(block.meta.description ?? '').toLowerCase().replace(/[.;]+$/, '')
        if (!groups.has(key)) groups.set(key, [])
        groups.get(key).push(block)
      }
      const duplicatePersonas = [...groups.entries()].filter(([, list]) => list.length > 1)

      const sample = (list) => {
        const ids = list.map((block) => `\`${block.id}\``)
        return ids.slice(0, 8).join(', ') + (ids.length > 8 ? ` e mais ${ids.length - 8}` : '')
      }

      const problemas = []
      if (missing.length) problemas.push(`- ${missing.length} identificador(es) sem descrição: ${sample(missing)}`)
      if (problematic.length) problemas.push(`- ${problematic.length} descrição(ões) que não explicam o motivo de existir: ${sample(problematic)}`)
      for (const [key, list] of duplicatePersonas) problemas.push(`- personas com papel parecido (${key}): ${sample(list)}`)
      if (!problemas.length) problemas.push('- nenhum problema mecânico encontrado; revise as descrições e prioridades abaixo')

      const recomendacoes = []
      if (missing.length) recomendacoes.push('- preencha a descrição com o motivo de o identificador existir no levantamento')
      if (problematic.length) recomendacoes.push('- reescreva as descrições que narram comportamento como o motivo do identificador existir (o que ele cobre ou exemplifica no levantamento)')
      for (const [key, list] of duplicatePersonas) recomendacoes.push(`- revise as personas ${sample(list)}: o papel "${key}" se repete; avalie se são a mesma persona`)
      recomendacoes.push('- edite importancia e prioridade à vontade; o identificador é a chave e não deve mudar')

      const ordered = selected.sort((a, b) => {
        const produtoA = (a.meta.prioridade ?? 1) * (a.meta.importancia ?? 1)
        const produtoB = (b.meta.prioridade ?? 1) * (b.meta.importancia ?? 1)
        return rank(a) - rank(b) || produtoB - produtoA || priorityType(a).localeCompare(priorityType(b)) || a.id.localeCompare(b.id)
      })
      const typeWidth = Math.max('tipo'.length, ...ordered.map((block) => priorityType(block).length))
      const idWidth = Math.max('identificador'.length, ...ordered.map((block) => block.id.length))
      const rows = ['importancia,prioridade,tipo,identificador,descricao-identificador']
      for (const block of ordered) {
        const tipo = priorityType(block).padEnd(typeWidth, ' ')
        const id = block.id.padEnd(idWidth, ' ')
        const importancia = String(block.meta.importancia ?? 1).padStart(4, ' ')
        const prioridade = String(block.meta.prioridade ?? 1).padStart(4, ' ')
        rows.push(`${importancia},${prioridade},${tipo},${id},${csvCell(block.meta.description ?? '')}`)
      }

      const text = [
        '# Revisão de identificadores — 01-gather',
        '',
        '## Problemas encontrados',
        '',
        ...problemas,
        '',
        '## O que eu recomendo',
        '',
        ...recomendacoes,
        '',
        '## Identificadores',
        '',
        '# Edite importancia, prioridade e descricao-identificador. Linhas com problema vêm primeiro.',
        ...rows,
        '',
      ].join('\n')
      await writeFile(file, text, 'utf8')
      return ok({
        arquivo: relative(root, file),
        identificadores: ordered.length,
        comProblema: missing.length + problematic.length,
        personasRepetidas: duplicatePersonas.length,
        problemas,
        recomendacoes,
        proximo: 'aplicar',
      })
    }

    if (action === 'aplicar') {
      if (!existsSync(file)) throw new Error('tmp-revisao.txt não encontrado; use a ação abrir')
      const text = await readFile(file, 'utf8')
      const lines = text.split('\n')
      const headerIndex = lines.findIndex((line) => line.trim() === 'importancia,prioridade,tipo,identificador,descricao-identificador')
      if (headerIndex < 0) throw new Error('cabeçalho de identificadores não encontrado; use a ação abrir')

      const rows = parseCsv(lines.slice(headerIndex).join('\n'))
      rows.shift()
      const erros = []
      const byFile = new Map()
      for (let index = 0; index < rows.length; index++) {
        const row = rows[index]
        if (!row.join('').trim()) continue
        const [importanceCell, priorityCell, , idCell, descriptionCell] = row
        const id = clean(idCell)
        const importancia = Number(String(importanceCell ?? '').trim().replace(',', '.'))
        const prioridade = Number(String(priorityCell ?? '').trim().replace(',', '.'))
        if (!id) { erros.push({ linha: index + headerIndex + 2, erro: 'identificador vazio' }); continue }
        if (!(importancia >= 0) || !(prioridade >= 0)) { erros.push({ linha: index + headerIndex + 2, id, erro: 'importância/prioridade inválida' }); continue }
        const block = data.blocks.find((item) => item.id === id)
        if (!block) { erros.push({ linha: index + headerIndex + 2, id, erro: 'identificador não encontrado' }); continue }
        if (!byFile.has(block.file)) byFile.set(block.file, [])
        byFile.get(block.file).push({
          block,
          importancia,
          prioridade,
          description: clean(descriptionCell ?? '') || block.meta.description || '',
        })
      }

      let aplicados = 0
      for (const [target, items] of byFile) {
        let body = await readFile(target, 'utf8')
        for (const item of [...items].sort((a, b) => b.block.start - a.block.start)) {
          body = writeCardMeta(body, item.block, {
            description: item.description,
            prioridade: item.prioridade,
            importancia: item.importancia,
          })
          aplicados++
        }
        await writeAtomic(target, body)
      }

      let arquivoRemovido = null
      if (!erros.length) {
        await unlink(file)
        arquivoRemovido = relative(root, file)
      }
      invalidate(root)
      const validation = validate(await load(root, true))
      return ok({
        aplicados,
        naoEncontrados: erros.filter((error) => error.erro === 'identificador não encontrado').length,
        erros,
        errosValidacao: validation.errors.length,
        avisos: validation.warnings.length,
        arquivoRemovido,
        ...(erros.length ? { proximo: 'corrija o arquivo e aplique de novo' } : {}),
      })
    }

    throw new Error(`ação inválida: ${args.acao}`)
  })

  tool('req_marca', 'Lista as marcas de revisão (`!!texto`, `@@texto` ou `##texto` sem espaço) e remove a marca depois de cumprida. A ordem respeita prioridade × importância.', {
    acao: { type: 'string', description: 'listar (padrão) ou concluir.' },
    arquivo: { type: 'string', description: 'Na ação concluir: arquivo relativo a 01-gather.' },
    linha: { type: 'number', description: 'Na ação concluir: linha do marcador.' },
    texto: { type: 'string', description: 'Na ação concluir: trecho único da marca.' },
    limite: { type: 'number', description: 'Máximo de itens na listagem (padrão 50).' },
    raiz: { type: 'string', description: 'Raiz do projeto; a fase 01-gather é localizada dentro.' },
  }, async (args, exec) => {
    const root = rootOf(args, exec)
    const data = await load(root, true)
    const action = accentless(args.acao || 'listar')
    if (action === 'listar') {
      const limit = Math.min(Number(args.limite) || 50, 200)
      return ok({
        total: data.marcas.length,
        itens: data.marcas.slice(0, limit).map((item) => ({
          arquivo: relative(root, item.file),
          linha: item.line,
          marcador: item.marker,
          marca: item.text,
          peso: item.peso,
        })),
        omitidos: Math.max(0, data.marcas.length - limit),
      })
    }
    if (action === 'concluir') {
      let target = null
      if (args.arquivo) {
        const rel = normalizeRel(root, args.arquivo)
        const file = path.join(root, rel)
        const line = Number(args.linha) || 0
        target = data.marcas.find((item) => item.file === file && (!line || item.line === line))
      } else if (clean(args.texto)) {
        const needle = accentless(args.texto)
        const hits = data.marcas.filter((item) => accentless(item.text).includes(needle))
        if (hits.length > 1) throw new Error(`texto aparece em ${hits.length} marcas; informe arquivo e linha`)
        target = hits[0]
      }
      if (!target) throw new Error('marca não encontrada')
      const lines = (await readFile(target.file, 'utf8')).split('\n')
      const index = target.line - 1
      if (!marcaMarker(lines[index] ?? '')) throw new Error('a linha não é mais uma marca')
      lines.splice(index, 1)
      const text = lines.join('\n').replace(/\n{3,}/g, '\n\n')
      await writeAtomic(target.file, text.endsWith('\n') ? text : `${text}\n`)
      invalidate(root)
      return ok({ cumprida: target.text, arquivo: relative(root, target.file), linha: target.line })
    }
    throw new Error(`ação inválida: ${args.acao}`)
  })

  tool('req_revisao', 'Revisão em lote: marca cada arquivo com uma linha em branco no fim para aparecer no git status e, ao concluir, restaura as marcas sem alteração real e lista o que mudou. Use quando a pessoa disser "revisar tudo".', {
    acao: { type: 'string', description: 'iniciar (padrão), estado ou concluir.' },
    raiz: { type: 'string', description: 'Raiz do projeto; a fase 01-gather é localizada dentro.' },
  }, async (args, exec) => {
    const root = rootOf(args, exec)
    const action = accentless(args.acao || 'iniciar')
    const state = await loadReview(root)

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
      await walk(root, files)
      const entries = []
      for (const file of files) {
        const before = await readFile(file, 'utf8')
        const marked = markText(before)
        await writeAtomic(file, marked)
        entries.push({
          path: relative(root, file),
          hash: hashOf(before),
          added: marked.length - before.length,
          trailing: trailingNewlines(before),
        })
      }
      await saveReview(root, { root, at: Date.now(), files: entries })
      invalidate(root)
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
        const file = path.join(root, entry.path)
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
      if (action === 'concluir') {
        await clearReview(root)
        invalidate(root)
      }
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
      `> ${clean(args.descricao)}`, '',
      '**prioridade.** 1', '**importância.** 1', '',
      '## descrição', '', clean(args.descricao), '',
      '## história', '', clean(args.historia), '',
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

  tool('req_feature_update', 'Atualiza um campo de um card existente, inclusive integração. Cria a seção quando ela falta, na ordem canônica, aceitando **campo.** e ## campo/### campo. Com dry_run devolve o diff sem gravar.', {
    id: { type: 'string', required: true, description: 'Identificador.' },
    campo: { type: 'string', required: true, description: 'historia, quem usa, entra, sai, variações, bordas, depende, fora de escopo, descricao, url, pricing, licenciamento, sdk, linguagens, relacionadas ou variacoes.' },
    valor: { type: 'string', required: true, description: 'Novo texto; seções aceitam markdown e quebras de linha.' },
    dry_run: { type: 'boolean', description: 'Devolve o diff sem gravar.' },
    raiz: { type: 'string', description: 'Raiz do projeto; a fase 01-gather é localizada dentro.' },
  }, async (args, exec) => {
    const root = rootOf(args, exec)
    const data = await load(root, true)
    const b = findBlock(data, args.id)
    const meta = fieldMeta(args.campo)
    if (!meta) throw new Error(`${relOf(root, b.file)}:${b.start}: campo inválido "${args.campo}". Use historia, quem usa, entra, sai, variações, bordas, depende, fora de escopo, descricao, url, pricing, licenciamento, sdk, linguagens, relacionadas ou variacoes.`)
    const split = splitText(await readFile(b.file, 'utf8'))
    const rel = relOf(root, b.file)
    const multiCard = data.blocks.filter(other => other.file === b.file).length > 1
    const valueLines = fieldValueLines(args.campo, args.valor)
    const applied = applyFeatureField(split.lines, b.file, rel, args.id, meta, valueLines, multiCard)
    const newLines = applied.lines
    const diff = computeDiff(split.lines, newLines)
    assertDiffInside(diff, b.start - 1, applied.contentEnd, rel)
    const result = {
      acao: applied.acao,
      id: args.id,
      campo: meta.key,
      arquivo: rel,
      secao: meta.label,
      dry_run: args.dry_run === true,
      diff,
    }
    if (args.dry_run === true) return ok(result)
    if (diff.totalMudancas > 0) {
      await writeAtomic(b.file, joinText(newLines, split.eol))
      return ok(await withValidation(root, result))
    }
    return ok(await withValidation(root, result))
  })

  tool('req_feature_update_lote', 'Atualiza vários cards em uma chamada: aplica itens em ordem, devolve aplicado/ignorado/erro por item, um único diff por arquivo e uma única validação no fim.', {
    itens: {
      type: 'array',
      required: true,
      description: 'Lista de {id, campo, valor}.',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string', description: 'Identificador do card.' },
          campo: { type: 'string', description: 'Campo a atualizar.' },
          valor: { type: 'string', description: 'Novo texto.' },
        },
        required: ['id', 'campo', 'valor'],
      },
    },
    dry_run: { type: 'boolean', description: 'Devolve os diffs sem gravar.' },
    raiz: { type: 'string', description: 'Raiz do projeto; a fase 01-gather é localizada dentro.' },
  }, async (args, exec) => {
    const root = rootOf(args, exec)
    const data = await load(root, true)
    const items = Array.isArray(args.itens) ? args.itens : []
    if (items.length === 0) throw new Error('informe "itens" com ao menos um {id, campo, valor}.')
    const overlays = new Map()
    const overlayFor = (file) => {
      if (!overlays.has(file)) {
        const original = data.texts.get(file) ?? ''
        overlays.set(file, { ...splitText(original), original })
      }
      return overlays.get(file)
    }
    const changedByFile = new Map()
    const results = []
    const avisos = []

    for (let index = 0; index < items.length; index++) {
      const raw = items[index] ?? {}
      const id = clean(typeof raw === 'object' ? raw.id : '')
      const campo = clean(typeof raw === 'object' ? raw.campo : '')
      const valor = typeof raw === 'object' ? String(raw.valor ?? '') : ''
      try {
        if (!id) throw new Error(`item ${index + 1}: informe o campo "id".`)
        if (!campo) throw new Error(`item ${index + 1} (\`${id}\`): informe o campo "campo".`)
        const block = data.blocks.find(item => item.id === id)
        if (!block) throw new Error(`item ${index + 1}: identificador \`${id}\` não encontrado. Confira o id.`)
        if (block.type !== 'feature') throw new Error(`item ${index + 1}: \`${id}\` é ${block.type}, não feature. Use a ferramenta do tipo certo.`)
        const meta = fieldMeta(campo)
        if (!meta) throw new Error(`item ${index + 1} (\`${id}\`): campo inválido "${campo}". Use historia, quem usa, entra, sai, variações, bordas, depende, fora de escopo, descricao, url, pricing, licenciamento, sdk, linguagens, relacionadas ou variacoes.`)
        const file = block.file
        const rel = relOf(root, file)
        const overlay = overlayFor(file)
        const multiCard = data.blocks.filter(other => other.file === file).length > 1
        const valueLines = fieldValueLines(campo, valor)
        const applied = applyFeatureField(overlay.lines, file, rel, id, meta, valueLines, multiCard)
        const diff = computeDiff(overlay.lines, applied.lines)
        if (diff.totalMudancas === 0) {
          results.push({ indice: index + 1, id, campo: meta.key, resultado: 'ignorado', motivo: 'o campo já estava com esse valor.', arquivo: rel, linha: applied.block.start })
          continue
        }
        overlay.lines = applied.lines
        if (!changedByFile.has(file)) changedByFile.set(file, new Set())
        changedByFile.get(file).add(id)
        results.push({ indice: index + 1, id, campo: meta.key, resultado: 'aplicado', acao: applied.acao, arquivo: rel, linha: applied.block.start, diff })
      } catch (error) {
        results.push({ indice: index + 1, id, campo, resultado: 'erro', motivo: error.message })
      }
    }

    const diffs = []
    const porArquivo = []
    for (const [file, overlay] of overlays) {
      const diff = computeDiff(splitText(overlay.original).lines, overlay.lines)
      if (diff.totalMudancas === 0) continue
      diffs.push({ arquivo: relOf(root, file), diff })
      const cards = changedByFile.get(file)?.size ?? 0
      if (cards > 0) porArquivo.push({ arquivo: relOf(root, file), cardsAlterados: cards })
    }
    const result = {
      acao: 'lote',
      dry_run: args.dry_run === true,
      total: results.length,
      aplicados: results.filter(item => item.resultado === 'aplicado').length,
      ignorados: results.filter(item => item.resultado === 'ignorado').length,
      erros: results.filter(item => item.resultado === 'erro').length,
      itens: results,
      porArquivo,
      avisos,
      diffs,
    }
    if (args.dry_run === true) {
      const v = validate(data)
      return ok({ ...result, validacao: { totalErros: v.errors.length, totalAvisos: v.warnings.length, erros: v.errors.slice(0, 80), avisos: v.warnings.slice(0, 80) } })
    }
    const written = []
    try {
      for (const [file, overlay] of overlays) {
        const next = joinText(overlay.lines, overlay.eol)
        if (next === overlay.original) continue
        await writeAtomic(file, next)
        written.push({ file, original: overlay.original })
      }
    } catch (error) {
      for (const { file, original } of written.reverse()) await writeAtomic(file, original).catch(() => {})
      throw error
    }
    if (written.length === 0) {
      const v = validate(data)
      return ok({ ...result, validacao: { totalErros: v.errors.length, totalAvisos: v.warnings.length, erros: v.errors.slice(0, 80), avisos: v.warnings.slice(0, 80) } })
    }
    return ok(await withValidation(root, result))
  })

  tool('req_map_row', 'Edita a tabela "## Mapa da família" por linha: set (feature/quem/fontes/flags/depende), add, remove ou move junto com o card. Rejeita curinga e ciclo de dependência; avisa quando a linha não tem card.', {
    operacao: { type: 'string', required: true, description: 'set, add, remove ou move.' },
    id: { type: 'string', required: true, description: 'Identificador da feature na linha.' },
    arquivo: { type: 'string', description: 'Arquivo do mapa (relativo a 01-gather).' },
    familia: { type: 'string', description: 'Família; usa o arquivo da família quando arquivo é omitido.' },
    campo: { type: 'string', description: 'No set: feature, quem, fontes, flags ou depende.' },
    valor: { type: 'string', description: 'Novo valor do campo no set.' },
    quem: { type: 'string', description: 'No add: personas da linha.' },
    fontes: { type: 'string', description: 'No add/set: fontes da linha.' },
    flags: { type: 'string', description: 'No add: flags da linha.' },
    depende: { type: 'string', description: 'No add/set: features das quais depende.' },
    destino: { type: 'string', description: 'No move: arquivo .md de destino na mesma família.' },
    destinoFamilia: { type: 'string', description: 'No move: família de destino quando não houver arquivo.' },
    origem: { type: 'string', description: 'No move: arquivo de origem do card, quando o id aparece em mais de um lugar.' },
    dry_run: { type: 'boolean', description: 'Devolve o diff sem gravar.' },
    raiz: { type: 'string', description: 'Raiz do projeto; a fase 01-gather é localizada dentro.' },
  }, async (args, exec) => {
    const root = rootOf(args, exec)
    const op = normKey(args.operacao)
    if (!['set', 'add', 'remove', 'move'].includes(op)) throw new Error(`operação inválida: ${args.operacao}. Use set, add, remove ou move.`)
    assertId(args.id)
    const data = await load(root, true)

    if (op === 'move') {
      return ok(await moveFeatureCard(root, {
        id: args.id,
        origem: args.origem || args.arquivo,
        destino: args.destino,
        destinoFamilia: args.destinoFamilia || args.familia,
        dry_run: args.dry_run === true,
      }, data))
    }

    let file = null
    if (args.arquivo) file = safeInside(root, clean(args.arquivo))
    else if (args.familia) file = await familyPath(root, args.familia)
    else {
      const hits = mapRows(data).filter(item => item.feature === args.id)
      if (hits.length === 1) file = hits[0].file
      else if (hits.length > 1) {
        throw new Error(`linha \`${args.id}\` aparece em ${hits.length} mapas: ${hits.map(item => `${relOf(root, item.file)}:${item.line}`).join(', ')}. Informe "arquivo" ou "familia" para escolher o mapa.`)
      } else {
        throw new Error(`linha \`${args.id}\`: nenhum mapa contém essa linha. Informe "arquivo" ou "familia" para localizar o mapa. Ex.: {"operacao":"set","id":"${args.id}","arquivo":"features/<familia>/<familia>.md","campo":"depende","valor":"..."}.`)
      }
    }
    const rel = relOf(root, file)
    const exists = existsSync(file)
    if (!exists && op !== 'add') throw new Error(`${rel}: arquivo não encontrado. Para criar o mapa use operacao "add".`)
    let text = exists ? await readFile(file, 'utf8') : `# ${path.basename(path.dirname(file))}\n\n`
    const split = splitText(text)
    const parsed = parseMap(text)
    const warnings = []
    const errors = []
    let linha = null

    if (op === 'set') {
      const campo = normKey(args.campo)
      if (!['feature', 'quem', 'fontes', 'flags', 'depende'].includes(campo)) {
        throw new Error(`${rel}: campo inválido "${args.campo}". Use feature, quem, fontes, flags ou depende.`)
      }
      if (!parsed.range) throw new Error(`${rel}: seção "## Mapa da família" não encontrada. Crie o mapa com operacao "add" ou adicione a seção antes de usar set.`)
      const row = parsed.rows.find(item => item.feature === args.id)
      if (!row) throw new Error(`${rel}: linha \`${args.id}\` não encontrada no mapa (linhas ${parsed.range.start + 1}–${parsed.range.end}). Confira o identificador ou use operacao "add".`)
      linha = row.line + 1
      if (!parsed.columns.includes(campo)) {
        if (parsed.headerLine < 0) throw new Error(`${rel}:${linha}: mapa sem cabeçalho reconhecível. Recrie a tabela antes de definir "${campo}".`)
        const headerCells = splitTableRow(split.lines[parsed.headerLine])
        headerCells.push(campo)
        split.lines[parsed.headerLine] = joinTableRow(headerCells)
        const sepIndex = parsed.headerLine + 1
        if (sepIndex < parsed.range.end && /^\s*\|/.test(split.lines[sepIndex])) {
          const sepCells = splitTableRow(split.lines[sepIndex])
          sepCells.push('---')
          split.lines[sepIndex] = joinTableRow(sepCells)
        }
        for (const item of parsed.rows) {
          const cells = splitTableRow(split.lines[item.line])
          cells.push('—')
          split.lines[item.line] = joinTableRow(cells)
        }
        parsed.columns.push(campo)
      }
      const column = parsed.columns.indexOf(campo)
      const cells = splitTableRow(split.lines[row.line])
      if (campo === 'feature') {
        const novo = clean(args.valor).replace(/`/g, '')
        assertId(novo)
        if (parsed.rows.some(item => item !== row && item.feature === novo)) {
          const other = parsed.rows.find(item => item !== row && item.feature === novo)
          throw new Error(`${rel}:${other.line + 1}: a linha \`${novo}\` já existe no mapa. Escolha outro identificador.`)
        }
        cells[column] = `\`${novo}\``
        warnings.push(`${rel}:${row.line + 1}: a coluna feature agora aponta para \`${novo}\`; o card correspondente precisa existir com esse identificador.`)
      } else if (campo === 'depende') {
        const depends = parseIds(args.valor)
        const check = validateDependencies(root, data, file, row.line + 1, args.id, depends)
        errors.push(...check.errors)
        warnings.push(...check.warnings)
        cells[column] = formatIds(depends)
      } else if (campo === 'flags') {
        cells[column] = formatIds(parseIds(args.valor))
      } else if (campo === 'quem') {
        cells[column] = clean(args.valor) || '—'
      } else if (campo === 'fontes') {
        cells[column] = clean(args.valor) || '—'
      }
      split.lines[row.line] = joinTableRow(cells)
      warnings.push(...mapWarnings(root, data, file, campo === 'feature' ? clean(args.valor).replace(/`/g, '') : args.id, row.line + 1))
    } else if (op === 'add') {
      if (parsed.range && parsed.rows.some(item => item.feature === args.id)) {
        const row = parsed.rows.find(item => item.feature === args.id)
        throw new Error(`${rel}:${row.line + 1}: linha \`${args.id}\` já existe no mapa. Use operacao "set" para alterar.`)
      }
      if (!parsed.range) {
        const columns = [...MAP_DEFAULT_COLUMNS]
        if (clean(args.fontes)) columns.push('fontes')
        const depends = parseIds(args.depende)
        if (depends.length) {
          const check = validateDependencies(root, data, file, 1, args.id, depends)
          errors.push(...check.errors)
          warnings.push(...check.warnings)
        }
        const cells = columns.map(name => name === 'feature' ? `\`${args.id}\`` : (name === 'depende' ? formatIds(depends) : (name === 'flags' ? formatIds(parseIds(args.flags)) : (name === 'quem' ? (clean(args.quem) || '—') : (clean(args.fontes) || '—')))))
        const mapBlock = [
          '## Mapa da família', '',
          joinTableRow(columns),
          joinTableRow(columns.map(() => '---')),
          joinTableRow(cells),
        ].join('\n')
        const marker = text.includes('## fora de escopo') ? '## fora de escopo' : '## Fora de escopo'
        text = insertBefore(text, marker, mapBlock)
      } else {
        const depends = parseIds(args.depende)
        if (depends.length) {
          const check = validateDependencies(root, data, file, parsed.rows.length ? parsed.rows[parsed.rows.length - 1].line + 2 : parsed.range.start + 2, args.id, depends)
          errors.push(...check.errors)
          warnings.push(...check.warnings)
        }
        if (clean(args.fontes) && !parsed.columns.includes('fontes')) {
          warnings.push(`${rel}: o mapa não tem coluna "fontes"; o valor foi ignorado. Use req_map_row set campo "fontes" para criar a coluna ou acrescente-a à tabela.`)
        }
        const cells = parsed.columns.map(name => {
          if (name === 'feature') return `\`${args.id}\``
          if (name === 'depende') return formatIds(depends)
          if (name === 'flags') return formatIds(parseIds(args.flags))
          if (name === 'quem') return clean(args.quem) || '—'
          if (name === 'fontes') return clean(args.fontes) || '—'
          return '—'
        })
        text = insertTableRow(text, joinTableRow(cells))
      }
      const after = parseMap(text)
      const row = after.rows.find(item => item.feature === args.id)
      linha = row ? row.line + 1 : null
      warnings.push(...mapWarnings(root, data, file, args.id, linha ?? 1))
    } else if (op === 'remove') {
      if (!parsed.range) throw new Error(`${rel}: seção "## Mapa da família" não encontrada. Nada a remover.`)
      const rows = parsed.rows.filter(item => item.feature === args.id)
      if (rows.length === 0) throw new Error(`${rel}: linha \`${args.id}\` não encontrada no mapa. Confira o identificador.`)
      if (rows.length > 1) warnings.push(`${rel}: ${rows.length} linhas de \`${args.id}\`; todas foram removidas.`)
      for (const row of [...rows].sort((a, b) => b.line - a.line)) {
        split.lines.splice(row.line, 1)
        linha = row.line + 1
      }
      text = joinText(split.lines, split.eol)
      if (data.blocks.some(b => b.file === file && b.id === args.id)) {
        warnings.push(`${rel}: o card \`${args.id}\` continua no arquivo sem linha no mapa. Rode req_validate e recoloque a linha ou remova o card.`)
      }
    }

    if (errors.length) throw new Error(errors.join('\n'))
    const newLines = (op === 'remove' || op === 'set') ? split.lines : splitText(text).lines
    const oldLines = splitText(exists ? await readFile(file, 'utf8') : '').lines
    const diff = computeDiff(oldLines, newLines)
    const min = parsed.range ? parsed.range.start : 0
    const max = parsed.range ? parsed.range.end : oldLines.length
    assertDiffInside(diff, min, max, rel)
    const result = {
      acao: op === 'add' ? 'adicionada' : op === 'remove' ? 'removida' : 'atualizada',
      id: args.id,
      arquivo: rel,
      linha,
      dry_run: args.dry_run === true,
      avisos: warnings,
      diff,
    }
    if (args.dry_run === true) return ok(result)
    if (diff.totalMudancas > 0 || !exists) {
      await mkdir(path.dirname(file), { recursive: true })
      await writeAtomic(file, joinText(newLines, split.eol))
      return ok(await withValidation(root, result))
    }
    return ok(await withValidation(root, result))
  })

  tool('req_doc_edit', 'Edita prosa fora de card (product/**, features/**.md e README de família) por âncora de seção: replace de trecho exato, append ao fim da seção ou delete da seção. Exige trecho único, devolve diff e não toca em card.', {
    arquivo: { type: 'string', required: true, description: 'Arquivo .md relativo a 01-gather.' },
    ancora: { type: 'string', required: true, description: 'Título da seção, com ou sem ##.' },
    operacao: { type: 'string', required: true, description: 'replace, append ou delete.' },
    antigo: { type: 'string', description: 'No replace: trecho exato que deve casar uma única vez.' },
    novo: { type: 'string', description: 'Texto novo (replace/append).' },
    conteudo: { type: 'string', description: 'Alternativa a novo no append.' },
    dry_run: { type: 'boolean', description: 'Devolve o diff sem gravar.' },
    raiz: { type: 'string', description: 'Raiz do projeto; a fase 01-gather é localizada dentro.' },
  }, async (args, exec) => {
    const root = rootOf(args, exec)
    const op = normKey(args.operacao)
    if (!['replace', 'append', 'delete'].includes(op)) throw new Error(`operação inválida: ${args.operacao}. Use replace, append ou delete.`)
    const file = safeInside(root, clean(args.arquivo))
    const rel = relOf(root, file)
    const relPosix = rel.split(path.sep).join('/')
    const allowed = /^(product\/|features\/)/.test(relPosix) && relPosix.endsWith('.md')
    if (!allowed) throw new Error(`${rel}: req_doc_edit edita prosa em product/** e features/*.md. Para card use req_feature_update; para arquivo fora dessas camadas, informe o caminho correto.`)
    if (!existsSync(file)) throw new Error(`${rel}: arquivo não encontrado. Confira o caminho relativo a 01-gather.`)
    const data = await load(root, true)
    const split = splitText(await readFile(file, 'utf8'))
    const originalLines = split.lines.slice()
    const cardRanges = data.blocks
      .filter(block => block.file === file)
      .map(block => [block.start - 1, cardContentEnd(block, split.lines)])
    const insideCard = (line) => cardRanges.some(([start, end]) => line >= start && line < end)
    const want = normKey(args.ancora)
    const anchorAt = (i) => {
      const heading = /^(#{1,6})\s+(.+?)\s*$/.exec(split.lines[i] ?? '')
      if (heading && normKey(heading[2]) === want) return heading
      const bold = /^\*\*([^*\n]+?)\.\*\*/.exec(split.lines[i] ?? '')
      return bold && normKey(bold[1]) === want ? bold : null
    }
    const cardAnchor = split.lines.findIndex((line, i) => insideCard(i) && anchorAt(i))
    if (cardAnchor >= 0 && !split.lines.some((line, i) => !insideCard(i) && anchorAt(i))) {
      const range = cardRanges.find(([start, end]) => cardAnchor >= start && cardAnchor < end)
      const block = data.blocks.find(item => item.file === file && item.start - 1 === range?.[0])
      throw new Error(`${rel}:${cardAnchor + 1}: a âncora "${args.ancora}" pertence ao card \`${block?.id ?? '?'}\` (linhas ${range ? `${range[0] + 1}–${range[1]}` : '?'}); use req_card_edit com {"id":"${block?.id ?? '?'}", ...}.`)
    }
    const section = locateSection(split.lines, args.ancora, rel, insideCard)
    if (normKey(section.title) === 'mapa da familia') {
      throw new Error(`${rel}:${section.start + 1}: o mapa da família não é prosa. Use req_map_row para editar linhas do mapa.`)
    }
    assertOutsideCards(data, file, section.start, section.end)
    let newLines = null
    let removed = null

    if (op === 'replace') {
      const antigo = String(args.antigo ?? '')
      if (antigo === '') throw new Error(`${rel}:${section.start + 1}: replace exige "antigo" não vazio. Informe o trecho exato a substituir.`)
      const sectionText = split.lines.slice(section.start, section.end).join('\n')
      const occurrences = occurrencesOf(sectionText, antigo)
      if (occurrences.length !== 1) {
        // section.start é 0-based; o slice inclui o título, então o número de
        // linhas anterior à ocorrência já dá a linha 1-based correta.
        const lineOf = (offset) => section.start + (sectionText.slice(0, offset).split('\n').length)
        const locs = occurrences.slice(0, 20).map(at => `${rel}:${lineOf(at)}`)
        throw new Error(occurrences.length === 0
          ? `${rel}:${section.start + 1}: trecho não encontrado na seção "${section.title}". Confira espaços e quebras de linha; o replace exige casamento exato.`
          : `${rel}: trecho ambíguo: ${occurrences.length} ocorrências da seção "${section.title}" em ${locs.join(', ')}. Escolha um trecho que case uma única vez.`)
      }
      const offsets = []
      let total = 0
      for (const line of split.lines) { offsets.push(total); total += line.length + 1 }
      const base = offsets[section.start]
      const full = split.lines.join('\n')
      const at = base + occurrences[0]
      const next = full.slice(0, at) + String(args.novo ?? '') + full.slice(at + antigo.length)
      newLines = next.split('\n')
    } else if (op === 'append') {
      const content = valueToLines(args.novo ?? args.conteudo ?? '')
      if (content.length === 0) throw new Error(`${rel}:${section.start + 1}: append exige "novo" com texto. Informe o conteúdo a acrescentar.`)
      let at = section.end
      while (at > section.start + 1 && split.lines[at - 1].trim() === '') {
        split.lines.splice(at - 1, 1)
        at--
      }
      const insert = []
      if (at > section.start + 1 && split.lines[at - 1].trim() !== '') insert.push('')
      insert.push(...content, '')
      split.lines.splice(at, 0, ...insert)
      newLines = split.lines
    } else {
      removed = split.lines.slice(section.start, section.end).join('\n')
      const next = [...split.lines.slice(0, section.start), ...split.lines.slice(section.end)]
      let at = section.start
      while (at > 0 && at < next.length && next[at - 1].trim() === '' && next[at].trim() === '') next.splice(at, 1)
      newLines = next
    }

    const diff = computeDiff(originalLines, newLines)
    assertDiffInside(diff, section.start, section.end, rel)
    const result = {
      acao: op === 'replace' ? 'substituido' : op === 'append' ? 'acrescentado' : 'removido',
      arquivo: rel,
      ancora: section.title,
      linhas: [section.start + 1, section.end],
      dry_run: args.dry_run === true,
      diff,
      ...(removed ? { removido: removed.slice(0, 4000) } : {}),
    }
    if (args.dry_run === true) return ok(result)
    if (diff.totalMudancas > 0) {
      await writeAtomic(file, joinText(newLines, split.eol))
      return ok(await withValidation(root, result))
    }
    return ok(await withValidation(root, result))
  })

  tool('req_card_edit', 'Edita um bloco dentro de card identificado pelo id: replace de trecho exato, delete de bloco ou append ao fim de uma seção. Aceita id + trecho exato ou id + intervalo de linhas; recusa atravessar a fronteira do card.', {
    id: { type: 'string', required: true, description: 'Identificador do card.' },
    operacao: { type: 'string', required: true, description: 'replace, delete ou append.' },
    antigo: { type: 'string', description: 'No replace/delete por trecho: texto exato, deve casar uma única vez dentro do card.' },
    novo: { type: 'string', description: 'Texto novo no replace/append.' },
    secao: { type: 'string', description: 'No append: campo do card onde acrescentar (ex.: entra, sai, bordas).' },
    linhaInicio: { type: 'number', description: 'Alternativa ao trecho: primeira linha do bloco (1-based).' },
    linhaFim: { type: 'number', description: 'Alternativa ao trecho: última linha do bloco (1-based, inclusive).' },
    dry_run: { type: 'boolean', description: 'Devolve o diff sem gravar.' },
    raiz: { type: 'string', description: 'Raiz do projeto; a fase 01-gather é localizada dentro.' },
  }, async (args, exec) => {
    const root = rootOf(args, exec)
    const op = normKey(args.operacao)
    if (!['replace', 'delete', 'append'].includes(op)) throw new Error(`operação inválida: ${args.operacao}. Use replace, delete ou append.`)
    const data = await load(root, true)
    const b = findBlock(data, args.id)
    const rel = relOf(root, b.file)
    const split = splitText(await readFile(b.file, 'utf8'))
    const cardStart = b.start - 1
    const cardEnd = cardContentEnd(b, split.lines)
    const cardLines = split.lines.slice(cardStart, cardEnd)
    const cardText = cardLines.join('\n')
    const offsets = []
    let offset = 0
    for (const line of split.lines) { offsets.push(offset); offset += line.length + 1 }
    let newLines = null
    let linhas = null

    if (op === 'replace' || op === 'delete') {
      const antigo = String(args.antigo ?? '')
      if (antigo !== '') {
        const occurrences = occurrencesOf(cardText, antigo)
        const lineOf = (at) => cardStart + cardText.slice(0, at).split('\n').length
        if (occurrences.length !== 1) {
          if (occurrences.length === 0) {
            throw new Error(`${rel}:${b.start}: trecho não encontrado no card \`${args.id}\` (linhas ${b.start}–${cardEnd}). Confira espaços e quebras de linha; o ${op} exige casamento exato.`)
          }
          const locs = occurrences.slice(0, 20).map(at => `${rel}:${lineOf(at)}`)
          throw new Error(`${rel}: trecho ambíguo dentro do card \`${args.id}\`: ${occurrences.length} ocorrências em ${locs.join(', ')}. Use um trecho único ou informe linhaInicio/linhaFim.`)
        }
        const absolute = offsets[cardStart] + occurrences[0]
        const full = split.lines.join('\n')
        const replacement = op === 'delete' ? '' : String(args.novo ?? '')
        newLines = (full.slice(0, absolute) + replacement + full.slice(absolute + antigo.length)).split('\n')
        linhas = [lineOf(occurrences[0]), lineOf(occurrences[0]) + antigo.split('\n').length - 1]
      } else if (args.linhaInicio !== undefined && args.linhaFim !== undefined) {
        const start = Number(args.linhaInicio)
        const end = Number(args.linhaFim)
        if (!Number.isInteger(start) || !Number.isInteger(end) || start < 1 || end < start) {
          throw new Error(`${rel}:${b.start}: intervalo inválido (${args.linhaInicio}–${args.linhaFim}). Use linhas inteiras, com início ≥ 1 e fim ≥ início.`)
        }
        if (start < b.start || end > cardEnd) {
          throw new Error(`${rel}:${start}: o intervalo ${start}–${end} atravessa a fronteira do card \`${args.id}\` (linhas ${b.start}–${cardEnd}). Ajuste o intervalo para dentro do card.`)
        }
        const replacement = op === 'delete' ? '' : String(args.novo ?? '')
        const replacementLines = replacement === '' ? [] : replacement.split('\n')
        newLines = [...split.lines.slice(0, start - 1), ...replacementLines, ...split.lines.slice(end)]
        linhas = [start, end]
      } else {
        throw new Error(`${rel}:${b.start}: ${op} dentro do card exige "antigo" (trecho exato) ou "linhaInicio" e "linhaFim".`)
      }
    } else {
      if (!args.secao) throw new Error(`${rel}:${b.start}: append dentro do card exige "secao" (ex.: entra, sai, bordas).`)
      const sections = scanCardSections(cardLines, b.level >= 2)
      const meta = fieldMeta(args.secao)
      const key = meta?.key ?? normKey(args.secao)
      const section = findSection(sections, key)
      if (!section) {
        const available = sections.map(item => item.key).join(', ') || 'nenhuma seção reconhecida'
        throw new Error(`${rel}:${b.start}: seção "${args.secao}" não encontrada no card \`${args.id}\`. Seções disponíveis: ${available}.`)
      }
      const content = valueToLines(args.novo ?? '')
      if (content.length === 0) throw new Error(`${rel}:${b.start}: append exige "novo" com texto.`)
      const absoluteStart = cardStart + section.start
      const absoluteEnd = cardStart + section.end
      let at = absoluteEnd
      while (at > absoluteStart + 1 && split.lines[at - 1].trim() === '') at--
      const insert = []
      if (at > absoluteStart + 1 && split.lines[at - 1].trim() !== '') insert.push('')
      insert.push(...content, '')
      newLines = [...split.lines.slice(0, at), ...insert, ...split.lines.slice(at)]
      linhas = [at + 1, at + insert.length]
    }

    const diff = computeDiff(split.lines, newLines)
    assertDiffInside(diff, cardStart, cardEnd, rel)
    const result = {
      acao: op === 'replace' ? 'substituido' : op === 'delete' ? 'removido' : 'acrescentado',
      id: args.id,
      arquivo: rel,
      linhas,
      dry_run: args.dry_run === true,
      diff,
    }
    if (args.dry_run === true) return ok(result)
    if (diff.totalMudancas > 0) {
      await writeAtomic(b.file, joinText(newLines, split.eol))
      return ok(await withValidation(root, result))
    }
    return ok(await withValidation(root, result))
  })

  tool('req_feature_move', 'Move um card entre arquivos da mesma família (inclusive para o arquivo próprio da feature), levando a linha do mapa e ajustando links. Falha se o id já existir no destino.', {
    id: { type: 'string', required: true, description: 'Identificador do card.' },
    destino: { type: 'string', description: 'Arquivo .md de destino na mesma família.' },
    destinoFamilia: { type: 'string', description: 'Família de destino quando não houver arquivo.' },
    origem: { type: 'string', description: 'Arquivo de origem, quando o id aparece em mais de um lugar.' },
    dry_run: { type: 'boolean', description: 'Devolve o diff sem gravar.' },
    raiz: { type: 'string', description: 'Raiz do projeto; a fase 01-gather é localizada dentro.' },
  }, async (args, exec) => {
    const root = rootOf(args, exec)
    const data = await load(root, true)
    return ok(await moveFeatureCard(root, {
      id: args.id,
      origem: args.origem,
      destino: args.destino,
      destinoFamilia: args.destinoFamilia,
      dry_run: args.dry_run === true,
    }, data))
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

  tool('req_case_link', 'Liga casos a cenário/feature e cenários a features em lote. Aceita listas de ids e devolve, por item, ligado, ignorado com motivo ou erro; um item inválido não impede os demais.', {
    id: { type: 'string', description: 'Caso único (forma antiga).' },
    casos: { type: 'array', items: { type: 'string' }, description: 'Ids de casos a ligar.' },
    cenarios: { type: 'array', items: { type: 'string' }, description: 'Ids de cenários: alvos dos casos e origem dos vínculos com features.' },
    features: { type: 'array', items: { type: 'string' }, description: 'Ids de features alvo.' },
    itens: { type: 'array', items: { type: 'object', properties: { id: { type: 'string' }, cenario: { type: 'string' }, feature: { type: 'string' } } }, description: 'Itens explícitos {id, cenario, feature}; tem precedência sobre as listas.' },
    cenario: { type: 'string', description: 'Cenário único aplicado a todos os casos.' },
    feature: { type: 'string', description: 'Feature única aplicada a todos os casos e cenários.' },
    dry_run: { type: 'boolean', description: 'Devolve os diffs sem gravar.' },
    raiz: { type: 'string', description: 'Raiz do projeto; a fase 01-gather é localizada dentro.' },
  }, async (args, exec) => {
    const root = rootOf(args, exec)
    const data = await load(root, true)
    const byId = new Map()
    for (const block of data.blocks) if (!byId.has(block.id)) byId.set(block.id, block)
    const casos = normalizeIdList(args.casos)
    if (args.id && casos.length === 0) casos.push(clean(args.id))
    const cenarios = normalizeIdList(args.cenarios)
    const features = normalizeIdList(args.features)
    const explicit = Array.isArray(args.itens) ? args.itens : []
    const work = []

    if (explicit.length) {
      explicit.forEach((item, index) => {
        const id = clean(typeof item === 'object' ? item.id : item)
        if (!id) { work.push({ id: `item-${index + 1}`, tipo: '?', cenario: '', feature: '', resultado: 'erro', motivo: `item ${index + 1} sem id. Informe {"id":"caso-..."}.` }); return }
        const block = byId.get(id)
        if (!block) { work.push({ id, tipo: '?', cenario: '', feature: '', resultado: 'erro', motivo: `\`${id}\` não encontrado no índice. Confira o identificador.` }); return }
        work.push({ id, tipo: block.type, cenario: clean(item.cenario || args.cenario), feature: clean(item.feature || args.feature) })
      })
    } else {
      casos.forEach((id, index) => {
        const cenario = clean(args.cenario) || (cenarios.length === 1 ? cenarios[0] : (cenarios[index] ?? ''))
        const feature = clean(args.feature) || (features.length === 1 ? features[0] : (features[index] ?? ''))
        work.push({ id, tipo: 'caso', cenario, feature })
      })
      cenarios.forEach((id, index) => {
        const target = clean(args.feature) || (features.length === 1 ? features[0] : (features[index] ?? ''))
        work.push({ id, tipo: 'cenario', cenario: '', feature: target })
      })
    }

    if (work.length === 0) throw new Error('informe ao menos um id em casos, cenarios, features ou itens. Ex.: {"casos":["caso-a","caso-b"],"cenario":"cenario-x","feature":"feature-y"}.')

    const overlays = new Map()
    const overlayFor = (file) => {
      if (!overlays.has(file)) {
        const split = splitText(data.texts.get(file) ?? '')
        overlays.set(file, { ...split, original: data.texts.get(file) ?? '' })
      }
      return overlays.get(file)
    }
    const results = []
    const warnings = []

    for (const item of work) {
      if (item.resultado === 'erro') { results.push(item); continue }
      try {
        const block = byId.get(item.id)
        if (!block) throw new Error(`\`${item.id}\` não encontrado no índice. Confira o identificador.`)
        if (item.tipo === 'caso') {
          if (block.type !== 'caso') throw new Error(`${relOf(root, block.file)}:${block.start}: \`${item.id}\` é ${block.type}, não caso. Use a lista correta.`)
          if (!item.cenario && !item.feature) {
            results.push({ id: item.id, tipo: 'caso', resultado: 'ignorado', motivo: 'sem cenário ou feature informado; nada a ligar.' })
            continue
          }
          if (item.cenario) {
            const c = byId.get(item.cenario)
            if (!c || c.type !== 'cenario') throw new Error(`cenário \`${item.cenario}\` não existe${c ? ` (é ${c.type})` : ''}. Crie o cenário ou corrija o id.`)
          }
          if (item.feature) {
            const f = byId.get(item.feature)
            if (!f || f.type !== 'feature') throw new Error(`feature \`${item.feature}\` não existe${f ? ` (é ${f.type})` : ''}. Crie a feature ou corrija o id.`)
          }
          const ov = overlayFor(block.file)
          const now = parseBlocks(block.file, ov.lines).find(b => b.id === item.id)
          if (!now) throw new Error(`${relOf(root, block.file)}: card \`${item.id}\` não encontrado após edição anterior. Reordene os itens do lote.`)
          const card = ov.lines.slice(now.start - 1, now.end)
          const set = (key, value) => {
            const at = card.findIndex(line => line.startsWith(`${key}:`))
            if (at >= 0) {
              if (card[at] === `${key}: \`${value}\``) return false
              card[at] = `${key}: \`${value}\``
              return true
            }
            const insertAt = card.length > 1 && card[1].trim() === '' ? 2 : 1
            card.splice(insertAt, 0, `${key}: \`${value}\``)
            return true
          }
          let changed = false
          if (item.cenario) changed = set('cenário', item.cenario) || changed
          if (item.feature) changed = set('feature', item.feature) || changed
          if (!changed) {
            results.push({ id: item.id, tipo: 'caso', resultado: 'ignorado', motivo: 'já ligado a esses valores.', arquivo: relOf(root, block.file), linha: now.start })
            continue
          }
          ov.lines.splice(now.start - 1, now.end - now.start + 1, ...card)
          results.push({ id: item.id, tipo: 'caso', resultado: 'ligado', arquivo: relOf(root, block.file), linha: now.start, cenario: item.cenario || undefined, feature: item.feature || undefined })
        } else if (item.tipo === 'cenario') {
          if (block.type !== 'cenario') throw new Error(`${relOf(root, block.file)}:${block.start}: \`${item.id}\` é ${block.type}, não cenário. Use a lista correta.`)
          if (!item.feature) {
            results.push({ id: item.id, tipo: 'cenario', resultado: 'ignorado', motivo: 'sem feature informada para o cenário.', arquivo: relOf(root, block.file), linha: block.start })
            continue
          }
          const f = byId.get(item.feature)
          if (!f || f.type !== 'feature') throw new Error(`feature \`${item.feature}\` não existe${f ? ` (é ${f.type})` : ''}. Crie a feature ou corrija o id.`)
          const ov = overlayFor(block.file)
          const now = parseBlocks(block.file, ov.lines).find(b => b.id === item.id)
          if (!now) throw new Error(`${relOf(root, block.file)}: card \`${item.id}\` não encontrado após edição anterior. Reordene os itens do lote.`)
          const card = ov.lines.slice(now.start - 1, now.end)
          const at = card.findIndex(line => /^\*\*features\.\*\*/.test(line))
          const current = at >= 0 ? parseIds(card[at].replace(/^\*\*features\.\*\*/, '')) : []
          if (current.includes(item.feature)) {
            results.push({ id: item.id, tipo: 'cenario', resultado: 'ignorado', motivo: `já cita \`${item.feature}\` em **features.**.`, arquivo: relOf(root, block.file), linha: now.start })
            continue
          }
          const next = formatIds([...current, item.feature])
          if (at >= 0) card[at] = `**features.** ${next}`
          else {
            let insertAt = card.length
            while (insertAt > 1 && card[insertAt - 1].trim() === '') insertAt--
            card.splice(insertAt, 0, `**features.** ${next}`)
          }
          ov.lines.splice(now.start - 1, now.end - now.start + 1, ...card)
          results.push({ id: item.id, tipo: 'cenario', resultado: 'ligado', arquivo: relOf(root, block.file), linha: now.start, feature: item.feature })
        } else {
          results.push({ id: item.id, tipo: item.tipo ?? '?', resultado: 'ignorado', motivo: `tipo ${item.tipo ?? '?'} não recebe vínculo por esta ferramenta; use casos ou cenarios.` })
        }
      } catch (error) {
        results.push({ id: item.id, tipo: item.tipo, resultado: 'erro', motivo: error.message })
      }
    }

    const written = []
    const diffs = []
    try {
      for (const [file, ov] of overlays) {
        const newText = joinText(ov.lines, ov.eol)
        const diff = computeDiff(splitText(ov.original).lines, ov.lines)
        if (diff.totalMudancas === 0) continue
        diffs.push({ arquivo: relOf(root, file), diff })
        if (args.dry_run === true) continue
        await writeAtomic(file, newText)
        written.push({ file, original: ov.original })
      }
    } catch (error) {
      for (const { file, original } of written.reverse()) await writeAtomic(file, original).catch(() => {})
      throw error
    }

    const summary = {
      acao: args.dry_run === true ? 'simularia' : 'ligado',
      dry_run: args.dry_run === true,
      total: results.length,
      ligados: results.filter(r => r.resultado === 'ligado').length,
      ignorados: results.filter(r => r.resultado === 'ignorado').length,
      erros: results.filter(r => r.resultado === 'erro').length,
      itens: results,
      avisos: warnings,
      diffs,
    }
    if (args.dry_run === true || written.length === 0) return ok(summary)
    return ok(await withValidation(root, summary))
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

  tool('req_archive', 'Aposenta uma feature: marca o card como **aposentada.**, mantém o histórico e remove suas linhas do mapa. Com dry_run, só mostra o diff.', {
    id: { type: 'string', required: true, description: 'Feature a aposentar.' },
    motivo: { type: 'string', description: 'Motivo curto da aposentadoria; fica no marcador.' },
    dry_run: { type: 'boolean', description: 'Devolve o diff sem gravar.' },
    raiz: { type: 'string', description: 'Raiz do projeto; a fase 01-gather é localizada dentro.' },
  }, async (args, exec) => {
    const root = rootOf(args, exec)
    const data = await load(root, true)
    const block = findBlock(data, args.id)
    if (block.type !== 'feature') throw new Error(`${relOf(root, block.file)}:${block.start}: \`${args.id}\` é ${block.type}, não feature. req_archive só aposenta features.`)
    const marker = `**aposentada.** ${clean(args.motivo) || '—'}`
    const files = new Set([block.file])
    for (const row of mapRows(data)) if (row.feature === args.id) files.add(row.file)
    const overlays = new Map()
    const original = new Map()
    for (const file of files) {
      const text = data.texts.get(file) ?? await readFile(file, 'utf8')
      original.set(file, text)
      overlays.set(file, splitText(text))
    }

    let removedRows = 0
    for (const [file, ov] of overlays) {
      const rows = mapRows(data).filter(row => row.file === file && row.feature === args.id)
      for (const row of [...rows].sort((a, b) => b.line - a.line)) {
        ov.lines.splice(row.line - 1, 1)
        removedRows++
      }
    }

    const cardOv = overlays.get(block.file)
    const now = parseBlocks(block.file, cardOv.lines).find(b => b.id === args.id)
    if (!now) throw new Error(`${relOf(root, block.file)}: card \`${args.id}\` não localizado após remover linhas do mapa. Nada foi gravado.`)
    const card = cardOv.lines.slice(now.start - 1, now.end)
    const at = card.findIndex(line => /^\*\*aposentada\.\*\*/i.test(line))
    if (at >= 0) card[at] = marker
    else {
      const insertAt = card.length > 1 && card[1].trim() === '' ? 2 : 1
      card.splice(insertAt, 0, marker, '')
    }
    cardOv.lines.splice(now.start - 1, now.end - now.start + 1, ...card)

    const diffs = []
    for (const [file, ov] of overlays) {
      const diff = computeDiff(splitText(original.get(file)).lines, ov.lines)
      if (diff.totalMudancas) diffs.push({ arquivo: relOf(root, file), diff })
    }
    const result = {
      acao: 'aposentada',
      id: args.id,
      arquivo: relOf(root, block.file),
      marcador: marker,
      linhasDeMapaRemovidas: removedRows,
      avisos: removedRows === 0 ? [`${relOf(root, block.file)}: \`${args.id}\` não tinha linha no mapa; confira se o mapa está correto.`] : [],
      dry_run: args.dry_run === true,
      diffs,
    }
    if (args.dry_run === true) return ok(result)
    const written = []
    try {
      for (const [file, ov] of overlays) {
        const next = joinText(ov.lines, ov.eol)
        if (next === original.get(file)) continue
        await writeAtomic(file, next)
        written.push({ file, text: original.get(file) })
      }
    } catch (error) {
      for (const { file, text } of written.reverse()) await writeAtomic(file, text).catch(() => {})
      throw error
    }
    return ok(await withValidation(root, result))
  })

  tool('req_delete', 'Remove um arquivo de documento com confirmação explícita, backup em .req-backup/ e recusa se cenário, caso ou integração o referenciar.', {
    arquivo: { type: 'string', required: true, description: 'Arquivo .md relativo a 01-gather.' },
    confirmar: { type: 'boolean', required: true, description: 'Precisa ser true; confirma a remoção.' },
    dry_run: { type: 'boolean', description: 'Devolve o diff sem gravar.' },
    raiz: { type: 'string', description: 'Raiz do projeto; a fase 01-gather é localizada dentro.' },
  }, async (args, exec) => {
    const root = rootOf(args, exec)
    if (args.confirmar !== true) throw new Error(`${clean(args.arquivo)}: exclusão exige confirmação explícita. Chame de novo com {"confirmar":true}.`)
    const file = safeInside(root, clean(args.arquivo))
    const rel = relOf(root, file)
    if (!rel.endsWith('.md')) throw new Error(`${rel}: req_delete remove documentos .md. Informe o arquivo com extensão.`)
    if (!existsSync(file)) throw new Error(`${rel}: arquivo não encontrado. Confira o caminho relativo a 01-gather.`)
    const data = await load(root, true)
    const cards = data.blocks.filter(b => b.file === file && ['feature', 'cenario', 'caso'].includes(b.type))
    if (cards.length) {
      throw new Error(`${rel}:${cards[0].start}: req_delete remove documentos, não cards. O arquivo contém ${cards.length > 1 ? `${cards.length} cards` : `o card \`${cards[0].id}\``}. Use req_archive para aposentar uma feature ou req_merge para absorver um identificador; depois remova o arquivo vazio.`)
    }
    const refs = fileReferences(data, file)
    const critical = refs.filter(ref => ref.critico)
    if (critical.length) {
      throw new Error(`${rel}: recusado: o arquivo é referenciado por ${critical.map(ref => `${ref.arquivo}:${ref.linha} (${ref.tipo}${ref.id ? ` \`${ref.id}\`` : ''}, ${ref.motivo})`).join('; ')}. Remova ou corrija essas referências antes de apagar; use req_doc_edit ou req_feature_update.`)
    }
    const warnings = refs.filter(ref => !ref.critico).map(ref => `${ref.arquivo}:${ref.linha}: ${ref.tipo}${ref.id ? ` \`${ref.id}\`` : ''} referencia o arquivo por ${ref.motivo}; o link ficará quebrado após a remoção.`)
    const text = await readFile(file, 'utf8')
    const stamp = new Date().toISOString().replace(/[:.]/g, '-')
    const backup = path.join(root, '.req-backup', stamp, rel)
    const result = {
      acao: 'removido',
      arquivo: rel,
      backup: relOf(root, backup),
      dry_run: args.dry_run === true,
      avisos: warnings,
      diff: computeDiff(splitText(text).lines, []),
    }
    if (args.dry_run === true) return ok(result)
    await mkdir(path.dirname(backup), { recursive: true })
    await rename(file, backup)
    return ok(await withValidation(root, result))
  })

  tool('req_merge', 'Mescla um identificador duplicado no identificador canônico: une conteúdo, atualiza referências, consolida o mapa e remove o card/arquivo de origem. Vale para features, personas, cenários, casos e outros cards do mesmo tipo.', {
    origem: { type: 'string', required: true, description: 'Identificador que será absorvido.' },
    destino: { type: 'string', required: true, description: 'Identificador canônico que permanece.' },
    dry_run: { type: 'boolean', description: 'Devolve os diffs sem gravar.' },
    raiz: { type: 'string', description: 'Raiz do projeto; a fase 01-gather é localizada dentro.' },
  }, async (args, exec) => {
    const root = rootOf(args, exec)
    const origem = clean(args.origem)
    const destino = clean(args.destino)
    assertId(origem)
    assertId(destino)
    if (origem === destino) throw new Error(`\`${origem}\`: origem e destino são iguais. Informe dois identificadores distintos.`)
    const data = await load(root, true)
    const source = data.blocks.find(b => b.id === origem)
    const target = data.blocks.find(b => b.id === destino)
    if (!source) throw new Error(`identificador não encontrado: \`${origem}\`. Confira o id a absorver.`)
    if (!target) throw new Error(`identificador não encontrado: \`${destino}\`. Confira o id canônico.`)
    if (source.type !== target.type) throw new Error(`${relOf(root, source.file)}:${source.start}: \`${origem}\` é ${source.type} e \`${destino}\` é ${target.type}. Só mescle identificadores do mesmo tipo.`)
    if (isIntegrationBlock(source) !== isIntegrationBlock(target)) throw new Error(`\`${origem}\` e \`${destino}\` têm papéis diferentes (integração e feature). Mescle apenas cards do mesmo papel.`)

    const srcText = data.texts.get(source.file) ?? await readFile(source.file, 'utf8')
    const dstText = data.texts.get(target.file) ?? await readFile(target.file, 'utf8')
    const srcLinesOriginal = splitText(srcText).lines
    const dstLinesOriginal = splitText(dstText).lines
    const srcEnd = cardContentEnd(source, srcLinesOriginal)
    const dstEnd = cardContentEnd(target, dstLinesOriginal)
    const replaceRefs = (line) => line.split(`\`${origem}\``).join(`\`${destino}\``)
    const srcCard = srcLinesOriginal.slice(source.start - 1, srcEnd).map(replaceRefs)
    const dstCard = dstLinesOriginal.slice(target.start - 1, dstEnd).map(replaceRefs)
    const mergedCard = mergeCardContent(dstCard, srcCard, source, target, destino, data.blocks.filter(other => other.file === target.file).length > 1)
    const warnings = []

    // referências textuais em todos os arquivos
    const needle = `\`${origem}\``
    const overlays = new Map()
    for (const [file, text] of data.texts) {
      if (!text.includes(needle)) continue
      overlays.set(file, splitText(text.split(needle).join(`\`${destino}\``)))
    }
    const overlayFor = (file) => {
      if (!overlays.has(file)) overlays.set(file, splitText(data.texts.get(file) ?? ''))
      return overlays.get(file)
    }
    // links para o arquivo de origem passam a apontar para o destino
    if (source.file !== target.file) {
      const sourceAbs = path.resolve(source.file)
      for (const link of data.links) {
        if (path.resolve(path.dirname(link.file), link.target.split('#')[0]) !== sourceAbs) continue
        const ov = overlayFor(link.file)
        const line = ov.lines[link.line - 1]
        if (line === undefined) continue
        const [targetPath, fragment] = link.target.split('#')
        const rebased = path.relative(path.dirname(link.file), target.file).split(path.sep).join('/')
        ov.lines[link.line - 1] = line.split(`](${targetPath}`).join(`](${rebased}${fragment ? `#${fragment}` : ''}`)
      }
    }

    // reescreve os cards: destino recebe o conteúdo, origem sai
    const srcOv = overlayFor(source.file)
    const dstOv = overlayFor(target.file)
    const srcStart = source.start - 1
    const dstStart = target.start - 1
    if (source.file === target.file) {
      if (srcStart < dstStart) {
        const next = [...srcOv.lines.slice(0, srcStart), ...srcOv.lines.slice(srcEnd, dstStart), ...mergedCard, ...srcOv.lines.slice(dstEnd)]
        srcOv.lines = next
      } else {
        const next = [...srcOv.lines.slice(0, dstStart), ...mergedCard, ...srcOv.lines.slice(dstEnd, srcStart), ...srcOv.lines.slice(srcEnd)]
        srcOv.lines = next
      }
    } else {
      srcOv.lines = [...srcOv.lines.slice(0, srcStart), ...srcOv.lines.slice(srcEnd)]
      dstOv.lines = [...dstOv.lines.slice(0, dstStart), ...mergedCard, ...dstOv.lines.slice(dstEnd)]
    }

    // consolida o mapa: uma linha para o destino, no arquivo do card canônico
    const currentRows = []
    for (const [file, ov] of overlays) {
      const parsed = parseMap(joinText(ov.lines, ov.eol))
      for (const row of parsed.rows) {
        if (row.feature !== destino) continue
        currentRows.push({ file, row, columns: parsed.columns })
      }
    }
    // Se o mapa da origem estava dentro do próprio card (arquivo nível 1),
    // ele saiu junto com o card; os valores originais ainda precisam ir para o
    // mapa consolidado.
    const originalRows = mapRows(data)
      .filter(row => row.feature === origem || row.feature === destino)
      .map(row => ({ file: row.file, row, columns: row.columns ?? MAP_DEFAULT_COLUMNS }))
    const allRowItems = [...currentRows, ...originalRows]
    const targetRow = currentRows.find(item => item.file === target.file) ?? originalRows.find(item => item.file === target.file) ?? null
    const preferred = (name) => {
      if (targetRow) {
        const value = mapColumnValue(targetRow.row, targetRow.columns, name)
        if (clean(value) && clean(value) !== '—') return value
      }
      return allRowItems.map(item => mapColumnValue(item.row, item.columns, name))
        .find(value => clean(value) && clean(value) !== '—') ?? '—'
    }
    const depends = [...new Set(allRowItems.flatMap(item => parseIds(mapColumnValue(item.row, item.columns, 'depende'))))]
      .filter(dep => dep && dep !== origem && dep !== destino && !dep.includes('*'))
    const mergedRow = {
      quem: preferred('quem'),
      fontes: preferred('fontes'),
      flags: formatIds([...new Set(allRowItems.flatMap(item => parseIds(mapColumnValue(item.row, item.columns, 'flags'))))]),
      depende: formatIds(depends),
    }
    const mapFiles = new Set([...currentRows.map(item => item.file), target.file])
    for (const file of mapFiles) {
      const ov = overlayFor(file)
      const text = joinText(ov.lines, ov.eol)
      const parsed = parseMap(text)
      if (!parsed.range) {
        if (file === target.file && target.type === 'feature') {
          const cells = MAP_DEFAULT_COLUMNS.map(name => name === 'feature' ? `\`${destino}\`` : (mergedRow[name] ?? '—'))
          const next = addMapRow(text, joinTableRow(cells))
          ov.lines = splitText(next).lines
        }
        continue
      }
      const rows = parsed.rows.filter(row => row.feature === destino)
      if (file !== target.file) {
        for (const row of [...rows].sort((a, b) => b.line - a.line)) ov.lines.splice(row.line, 1)
        continue
      }
      if (rows.length) {
        const keep = rows[0]
        const cells = splitTableRow(ov.lines[keep.line])
        for (const name of ['quem', 'fontes', 'flags', 'depende']) {
          const at = parsed.columns.indexOf(name)
          if (at >= 0) cells[at] = mergedRow[name]
        }
        ov.lines[keep.line] = joinTableRow(cells)
        for (const row of [...rows.slice(1)].sort((a, b) => b.line - a.line)) ov.lines.splice(row.line, 1)
      } else {
        const cells = parsed.columns.map(name => {
          if (name === 'feature') return `\`${destino}\``
          if (name === 'flags' || name === 'depende' || name === 'quem' || name === 'fontes') return mergedRow[name] ?? '—'
          return '—'
        })
        const next = insertTableRow(joinText(ov.lines, ov.eol), joinTableRow(cells))
        ov.lines = splitText(next).lines
      }
    }
    if (allRowItems.some(item => parseIds(mapColumnValue(item.row, item.columns, 'flags')).length || parseIds(mapColumnValue(item.row, item.columns, 'depende')).length)) {
      warnings.push(`${relOf(root, target.file)}: flags e dependências das linhas de mapa foram unidas em \`${destino}\`; confira se a união preserva o comportamento.`)
    }

    const diffs = []
    for (const [file, ov] of overlays) {
      const before = splitText(data.texts.get(file) ?? '').lines
      const diff = computeDiff(before, ov.lines)
      if (diff.totalMudancas) diffs.push({ arquivo: relOf(root, file), diff })
    }
    const result = {
      acao: 'mesclado',
      origem,
      destino,
      tipo: source.type,
      arquivos: [...overlays.keys()].map(file => relOf(root, file)),
      avisos: warnings,
      dry_run: args.dry_run === true,
      diffs,
    }
    if (args.dry_run === true) return ok(result)
    const written = []
    try {
      for (const [file, ov] of overlays) {
        const next = joinText(ov.lines, ov.eol)
        const before = data.texts.get(file) ?? ''
        if (next === before) continue
        if (next.trim() === '' && file === source.file) {
          const backup = path.join(root, '.req-backup', `mescla-${Date.now()}`, relOf(root, file))
          await mkdir(path.dirname(backup), { recursive: true })
          await rename(file, backup)
          continue
        }
        await writeAtomic(file, next)
        written.push({ file, text: before })
      }
    } catch (error) {
      for (const { file, text } of written.reverse()) await writeAtomic(file, text).catch(() => {})
      throw error
    }
    return ok(await withValidation(root, result))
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
