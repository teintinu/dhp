/**
 * @teintinu/dhp-requisitos
 * Índice em memória + ferramentas de leitura e edição para um repositório de
 * levantamento de requisitos. Nada derivado é gravado: só os arquivos-fonte.
 */
import { readFileSync } from 'node:fs'
import { readFile, writeFile, readdir, mkdir, rename, stat } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'

export const name = 'dhp-requisitos'
export const inject = ['tools', 'skills', 'workingDirectory']

const ID_HEAD = /^(#{1,2})\s+`([^`]+)`/
const VALID_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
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
      if (inside && line.startsWith('- `')) {
        const m = QUESTION_RE.exec(line)
        questions.push({ file, line: i + 1, ok: !!m, id: m?.[1], text: m?.[2] })
      }
    }
    // mapa
    const mi = text.indexOf('## Mapa da família')
    if (mi >= 0) {
      const section = text.slice(mi)
      maps.push({ file, ids: [...section.matchAll(/^\|\s*`([a-z0-9][a-z0-9-]*)`\s*\|/gm)].map(m => m[1]) })
    }
  }
  const flagsFile = path.join(root, 'features', 'flags-e-fontes.md')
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
      for (const section of ['## história', '## quem usa', '## entra', '## sai']) {
        if (!b.body.includes(section)) warnings.push(`${relative(data.root, b.file)}:${b.start}: card \`${b.id}\` sem ${section.slice(3)}`)
      }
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
  const full = path.resolve(root, target)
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

function insertBefore(text, marker, block) {
  const i = text.indexOf(marker)
  if (i >= 0) return text.slice(0, i) + block + '\n' + text.slice(i)
  return text.trimEnd() + '\n\n' + block + '\n'
}

function addMapRow(text, row) {
  if (!text.includes('## Mapa da família')) {
    const map = `## Mapa da família\n\n| feature | quem | fontes | flags | depende |\n|---|---|---|---|---|\n${row}\n`
    return insertBefore(text, '## Fora de escopo', map)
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

export function apply(ctx) {
  const rootOf = (args, exec) => {
    if (args.raiz) return path.resolve(String(args.raiz))
    const session = exec?.agent?.session
    if (session) { try { return ctx.workingDirectory.get(session) } catch {} }
    return process.cwd()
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
      raiz: root, arquivos: data.files.length, features: by('feature'), cenarios: by('cenario'),
      casos: by('caso'), perguntas: data.questions.length, mapas: data.maps.length,
      erros: v.errors.length, avisos: v.warnings.length,
      primeirosErros: v.errors.slice(0, 8), primeirosAvisos: v.warnings.slice(0, 8),
    })
  })

  tool('req_find', 'Procura identificador ou texto no índice e devolve poucos resultados.', {
    texto: { type: 'string', description: 'Texto ou identificador procurado.' },
    tipo: { type: 'string', description: 'feature, cenario, caso ou outro.' },
    limite: { type: 'number', description: 'Máximo de resultados (padrão 15).' },
    raiz: { type: 'string', description: 'Raiz do repositório.' },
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
    raiz: { type: 'string', description: 'Raiz do repositório.' },
  }, async (args, exec) => {
    const data = await load(rootOf(args, exec))
    const b = findBlock(data, args.id)
    return ok({ id: b.id, tipo: b.type, arquivo: relative(data.root, b.file), linhas: [b.start, b.end], corpo: b.body.slice(0, 8000) })
  })

  tool('req_references', 'Lista quem cita um identificador: mapa, cenário, caso, texto.', {
    id: { type: 'string', required: true, description: 'Identificador.' },
    raiz: { type: 'string', description: 'Raiz do repositório.' },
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
    raiz: { type: 'string', description: 'Raiz do repositório.' },
  }, async (args, exec) => {
    const data = await load(rootOf(args, exec))
    const v = validate(data)
    return ok({ erros: v.errors.slice(0, 80), avisos: v.warnings.slice(0, 80), totalErros: v.errors.length, totalAvisos: v.warnings.length })
  })

  tool('req_graph', 'Mostra dependências de entrada e saída de um identificador, ou os órfãos.', {
    id: { type: 'string', description: 'Identificador; omitido devolve visão geral.' },
    raiz: { type: 'string', description: 'Raiz do repositório.' },
  }, async (args, exec) => {
    const data = await load(rootOf(args, exec))
    const edges = []
    for (const [, text] of data.texts) {
      const at = text.indexOf('## Mapa da família')
      if (at < 0) continue
      for (const row of text.slice(at).split('\n')) {
        if (!row.startsWith('| `')) continue
        const cells = row.split('|').slice(1, -1).map(c => c.trim())
        if (cells.length < 5) continue
        const from = cells[0].replace(/`/g, '')
        for (const m of cells[cells.length - 1].matchAll(/`([a-z0-9][a-z0-9-]*)`/g)) {
          if (m[1] !== from) edges.push([from, m[1]])
        }
      }
    }
    if (!args.id) {
      const referenced = new Set(edges.flat())
      const ids = new Set(data.blocks.map(b => b.id))
      return ok({ arestas: edges.length, orfaos: [...ids].filter(i => !referenced.has(i)).slice(0, 30) })
    }
    return ok({
      id: args.id,
      depende: edges.filter(e => e[0] === args.id).map(e => e[1]),
      dependentes: edges.filter(e => e[1] === args.id).map(e => e[0]),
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
    fontes: { type: 'string', description: 'Fontes para o mapa.' },
    flags: { type: 'string', description: 'Flags para o mapa.' },
    depende: { type: 'string', description: 'Features das quais depende.' },
    raiz: { type: 'string', description: 'Raiz do repositório.' },
  }, async (args, exec) => {
    const root = rootOf(args, exec)
    assertId(args.id)
    const data = await load(root, true)
    if (data.blocks.some(b => b.id === args.id)) throw new Error(`identificador já existe: ${args.id}`)
    const file = await familyFile(root, args.familia)
    let text = await readFile(file, 'utf8')
    text = insertBefore(text, '## Mapa da família', cardText(args))
    const row = `| \`${args.id}\` | ${clean(args.quem) || '—'} | ${clean(args.fontes) || '—'} | ${clean(args.flags) || '—'} | ${clean(args.depende) || '—'} |`
    text = addMapRow(text, row)
    await writeAtomic(file, text)
    invalidate(root)
    return ok({ criado: args.id, arquivo: relative(root, file), mapa: row })
  })

  tool('req_feature_update', 'Atualiza um campo de um card existente.', {
    id: { type: 'string', required: true, description: 'Identificador.' },
    campo: { type: 'string', required: true, description: 'historia, entra, sai ou bordas.' },
    valor: { type: 'string', required: true, description: 'Novo texto.' },
    raiz: { type: 'string', description: 'Raiz do repositório.' },
  }, async (args, exec) => {
    const root = rootOf(args, exec)
    const data = await load(root, true)
    const b = findBlock(data, args.id)
    let text = await readFile(b.file, 'utf8')
    const lines = text.split('\n')
    const labels = { historia: 'história', entra: 'entra', sai: 'sai', bordas: 'bordas' }
    const label = labels[args.campo] || args.campo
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
        blockLines.splice(section + 1, end - section - 1, '', clean(args.valor))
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
    raiz: { type: 'string', description: 'Raiz do repositório.' },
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
    raiz: { type: 'string', description: 'Raiz do repositório.' },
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
    raiz: { type: 'string', description: 'Raiz do repositório.' },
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
    raiz: { type: 'string', description: 'Raiz do repositório.' },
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
    raiz: { type: 'string', description: 'Raiz do repositório.' },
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
    raiz: { type: 'string', description: 'Raiz do repositório.' },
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
    raiz: { type: 'string', description: 'Raiz do repositório.' },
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
    raiz: { type: 'string', description: 'Raiz do repositório.' },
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
    raiz: { type: 'string', description: 'Raiz do repositório.' },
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
    raiz: { type: 'string', description: 'Raiz do repositório.' },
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
    raiz: { type: 'string', description: 'Raiz do repositório.' },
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
    const skillFile = new URL('./skills/levantamento-de-requisitos/SKILL.md', import.meta.url)
    let body = readFileSync(skillFile, 'utf8')
    body = body.replace(/^---[\s\S]*?---\s*/, '')
    ctx.skills.register({
      name: 'levantamento-de-requisitos',
      description: 'Método completo para levantar, revisar e manter requisitos de produto em product/, features/ e domain/.',
      content: body,
    })
  } catch (error) {
    ctx.logger?.warn?.(`dhp-requisitos: skill não registrado: ${error.message}`)
  }
}
