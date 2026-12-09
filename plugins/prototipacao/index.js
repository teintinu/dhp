/**
 * @teintinu/dhp-prototipacao
 * Lê o levantamento do repositório principal e grava esboços no submodule
 * `prototyping/`. Nenhum arquivo derivado é gravado fora do submodule.
 */
import { readFileSync } from 'node:fs'
import { readFile, writeFile, readdir, mkdir } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import path from 'node:path'

export const name = 'dhp-prototipacao'
export const inject = ['tools', 'skills', 'workingDirectory']

const VALID_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
const ID_HEAD = /^(#{1,2})\s+`([^`]+)`/
const GATHER_DIR = '01-gather'
const MODES = {
  role: { folder: 'roles', ext: 'yml', label: 'roles' },
  cenario: { folder: 'scenarios', ext: 'yml', label: 'cenários' },
  teste: { folder: 'tests', ext: 'ts', label: 'testes' },
  servico: { folder: 'services', ext: 'ts', label: 'serviços' },
  tela: { folder: 'screens', ext: 'tsx', label: 'telas' },
  componente: { folder: 'components', ext: 'tsx', label: 'componentes' },
}
const REQ_KEY = { cenario: 'cenarios', teste: 'casos', servico: 'servicos', tela: 'telas', componente: 'componentes' }

function ok(value) { return JSON.stringify(value, null, 2) }
function clean(text) { return String(text ?? '').replace(/\s+/g, ' ').trim() }

/** Raiz da fase 01-gather, com a mesma resolução do plugin de requisitos. */
function gatherBase(base) {
  if (path.basename(base) === GATHER_DIR) return base
  const nested = path.join(base, GATHER_DIR)
  if (existsSync(nested)) return nested
  if (['product', 'features', 'domain'].some(dir => existsSync(path.join(base, dir)))) return base
  return nested
}

function fenceFilter(lines) {
  const out = []
  let inside = false
  for (const line of lines) {
    if (/^\s*```/.test(line)) { inside = !inside; continue }
    if (!inside) out.push(line)
  }
  return out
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

function blocksOf(file, text) {
  const lines = text.split('\n')
  const vis = fenceFilter(lines)
  const heads = []
  for (let i = 0; i < vis.length; i++) {
    const m = ID_HEAD.exec(vis[i])
    if (m) heads.push({ i, level: m[1].length, id: m[2] })
  }
  const out = []
  for (let h = 0; h < heads.length; h++) {
    const head = heads[h]
    let end = lines.length
    for (let j = h + 1; j < heads.length; j++) {
      if (heads[j].level <= head.level) { end = heads[j].i; break }
    }
    out.push({ file, id: head.id, body: lines.slice(head.i, end).join('\n') })
  }
  return out
}

async function scanRequirements(main) {
  const features = [], cenarios = [], casos = []
  const files = []
  for (const sub of ['features', 'domain']) await walk(path.join(main, sub), files)
  for (const file of files) {
    const text = await readFile(file, 'utf8')
    const list = file.includes(`${path.sep}cenarios${path.sep}`) ? cenarios
      : file.includes(`${path.sep}test-cases${path.sep}`) ? casos : features
    for (const b of blocksOf(file, text)) list.push({ id: b.id, title: '', file })
  }
  return { features, cenarios, casos }
}

async function copyTemplate(src, dest, projeto, force) {
  const entries = await readdir(src, { withFileTypes: true })
  let written = 0
  for (const entry of entries) {
    if (['node_modules', 'dist', '.git', '.vite'].includes(entry.name)) continue
    const from = path.join(src, entry.name)
    const to = path.join(dest, entry.name)
    if (entry.isDirectory()) {
      await mkdir(to, { recursive: true })
      written += await copyTemplate(from, to, projeto, force)
    } else {
      if (existsSync(to) && !force) continue
      const content = readFileSync(from, 'utf8').replace(/__PROJECT__/g, projeto)
      await writeFile(to, content, 'utf8')
      written++
    }
  }
  return written
}

function readConfig(proto) {
  const file = path.join(proto, 'prototyping.config.json')
  if (!existsSync(file)) return { sizes: { mobile: { width: 390, height: 844 }, desktop: { width: 1280, height: 800 } }, size: 'mobile', scenario: null, testCase: null, approved: {} }
  return JSON.parse(readFileSync(file, 'utf8'))
}

async function writeConfig(proto, config) {
  await writeFile(path.join(proto, 'prototyping.config.json'), JSON.stringify(config, null, 2) + '\n', 'utf8')
}

function readRequirements(proto) {
  const file = path.join(proto, 'src', 'data', 'requirements.json')
  if (!existsSync(file)) return { features: [], cenarios: [], casos: [], servicos: [], telas: [], componentes: [] }
  return JSON.parse(readFileSync(file, 'utf8'))
}

async function writeRequirements(proto, data) {
  const file = path.join(proto, 'src', 'data', 'requirements.json')
  await mkdir(path.dirname(file), { recursive: true })
  await writeFile(file, JSON.stringify(data, null, 2) + '\n', 'utf8')
}

async function listData(proto, folder) {
  const dir = path.join(proto, 'src', 'data', folder)
  if (!existsSync(dir)) return []
  return (await readdir(dir)).filter(f => /\.(ya?ml|tsx?)$/.test(f)).map(f => f.replace(/\.(ya?ml|tsx?)$/, ''))
}

function reqList(requirements, mode, scanned) {
  if (mode === 'cenario') return requirements.cenarios ?? []
  if (mode === 'teste') return requirements.casos ?? []
  if (mode === 'servico') return requirements.servicos ?? []
  if (mode === 'tela') return requirements.telas ?? []
  if (mode === 'componente') return requirements.componentes ?? []
  if (mode === 'role') return requirements.roles ?? []
  return scanned?.features ?? []
}

async function statusFor(proto, gather, mode) {
  const requirements = readRequirements(proto)
  const scanned = await scanRequirements(gather)
  const config = readConfig(proto)
  const list = reqList(requirements, mode, scanned)
  const files = await listData(proto, MODES[mode].folder)
  const byId = new Map(list.map(r => [r.id, r]))
  for (const id of files) if (!byId.has(id)) byId.set(id, { id })
  const rows = [...byId.values()].map(r => {
    const done = files.includes(r.id)
    const approved = Boolean(config.approved?.[r.id])
    return { id: r.id, title: r.title || '', estado: approved ? 'aprovado' : done ? 'prototipado' : 'por-fazer' }
  })
  return { mode, total: rows.length, rows }
}

export function apply(ctx) {
  const rootOf = (args, exec) => {
    if (args.raiz) return path.resolve(String(args.raiz))
    const session = exec?.agent?.session
    if (session) { try { return ctx.workingDirectory.get(session) } catch {} }
    return process.cwd()
  }
  const roots = (args, exec) => {
    const main = rootOf(args, exec)
    const gather = gatherBase(main)
    return { main, gather, proto: path.join(main, 'prototyping') }
  }
  const compileParams = (spec = {}) => {
    const properties = {}, required = []
    for (const [key, value] of Object.entries(spec)) {
      const { required: isRequired, ...rest } = value
      properties[key] = rest
      if (isRequired) required.push(key)
    }
    return { type: 'object', properties, ...(required.length ? { required } : {}), additionalProperties: false }
  }
  const tool = (name, description, parameters, execute) => ctx.tools.register({
    name, description,
    parameters: compileParams(parameters),
    output: { schema: { type: 'string' }, render: (_a, value) => [{ type: 'text', text: String(value) }] },
    execute,
  })

  tool('proto_status', 'Resumo da prototipação por modo, com pendências e aprovados.', {
    raiz: { type: 'string', description: 'Raiz do repositório principal.' },
  }, async (args, exec) => {
    const { proto, gather } = roots(args, exec)
    if (!existsSync(proto)) throw new Error('submodule prototyping/ não encontrado')
    const out = {}
    for (const mode of Object.keys(MODES)) {
      const s = await statusFor(proto, gather, mode)
      out[mode] = { total: s.total, aprovados: s.rows.filter(r => r.estado === 'aprovado').length, prototipados: s.rows.filter(r => r.estado === 'prototipado').length, porFazer: s.rows.filter(r => r.estado === 'por-fazer').length }
    }
    return ok({ proto, modos: out })
  })

  tool('proto_list', 'Lista identificadores de um modo com estado.', {
    modo: { type: 'string', required: true, description: 'role, cenario, teste, servico, tela ou componente.' },
    estado: { type: 'string', description: 'aprovado, prototipado ou por-fazer.' },
    raiz: { type: 'string', description: 'Raiz do repositório principal.' },
  }, async (args, exec) => {
    if (!MODES[args.modo]) throw new Error(`modo inválido: ${args.modo}`)
    const { proto, gather } = roots(args, exec)
    const s = await statusFor(proto, gather, args.modo)
    const rows = args.estado ? s.rows.filter(r => r.estado === args.estado) : s.rows
    return ok({ modo: args.modo, total: rows.length, itens: rows.slice(0, 200) })
  })

  tool('proto_read', 'Lê o artefato de prototipação de um identificador.', {
    modo: { type: 'string', required: true, description: 'role, cenario, teste, servico, tela ou componente.' },
    id: { type: 'string', required: true, description: 'Identificador.' },
    raiz: { type: 'string', description: 'Raiz do repositório principal.' },
  }, async (args, exec) => {
    const { proto } = roots(args, exec)
    const mode = MODES[args.modo]
    if (!mode) throw new Error(`modo inválido: ${args.modo}`)
    const file = path.join(proto, 'src', 'data', mode.folder, `${args.id}.${mode.ext}`)
    if (!existsSync(file)) return ok({ id: args.id, existe: false })
    return ok({ id: args.id, arquivo: path.relative(proto, file), conteudo: await readFile(file, 'utf8') })
  })

  tool('proto_write', 'Grava um artefato de prototipação no submodule.', {
    modo: { type: 'string', required: true, description: 'role, cenario, teste, servico, tela ou componente.' },
    id: { type: 'string', required: true, description: 'Identificador.' },
    conteudo: { type: 'string', required: true, description: 'Conteúdo completo do arquivo.' },
    raiz: { type: 'string', description: 'Raiz do repositório principal.' },
  }, async (args, exec) => {
    if (!VALID_ID.test(args.id)) throw new Error(`identificador inválido: ${args.id}`)
    const mode = MODES[args.modo]
    if (!mode) throw new Error(`modo inválido: ${args.modo}`)
    const { proto } = roots(args, exec)
    const dir = path.join(proto, 'src', 'data', mode.folder)
    await mkdir(dir, { recursive: true })
    const file = path.join(dir, `${args.id}.${mode.ext}`)
    await writeFile(file, args.conteudo.trimEnd() + '\n', 'utf8')
    if (REQ_KEY[args.modo]) {
      const req = readRequirements(proto)
      const key = REQ_KEY[args.modo]
      const list = req[key] ?? []
      if (!list.some(r => r.id === args.id)) list.push({ id: args.id, title: '' })
      req[key] = list
      await writeRequirements(proto, req)
    }
    return ok({ gravado: args.id, modo: args.modo, arquivo: path.relative(proto, file) })
  })

  tool('proto_approve', 'Aprova ou desaprova um artefato de prototipação.', {
    id: { type: 'string', required: true, description: 'Identificador.' },
    aprovado: { type: 'boolean', description: 'false desaprova; omitido aprova.' },
    raiz: { type: 'string', description: 'Raiz do repositório principal.' },
  }, async (args, exec) => {
    const { proto } = roots(args, exec)
    const config = readConfig(proto)
    config.approved = config.approved ?? {}
    if (args.aprovado === false) delete config.approved[args.id]
    else config.approved[args.id] = true
    await writeConfig(proto, config)
    return ok({ id: args.id, aprovado: args.aprovado !== false })
  })

  tool('proto_config', 'Lê ou altera a configuração do app de prototipação.', {
    size: { type: 'string', description: 'mobile, desktop ou nome de tamanho.' },
    scenario: { type: 'string', description: 'Cenário selecionado.' },
    caso: { type: 'string', description: 'Caso selecionado.' },
    raiz: { type: 'string', description: 'Raiz do repositório principal.' },
  }, async (args, exec) => {
    const { proto } = roots(args, exec)
    const config = readConfig(proto)
    if (args.size) config.size = args.size
    if (args.scenario !== undefined) config.scenario = args.scenario
    if (args.caso !== undefined) config.testCase = args.caso
    await writeConfig(proto, config)
    return ok(config)
  })

  tool('proto_requirements', 'Lê o bloco do levantamento para um identificador.', {
    id: { type: 'string', required: true, description: 'Identificador.' },
    raiz: { type: 'string', description: 'Raiz do repositório principal.' },
  }, async (args, exec) => {
    const { gather } = roots(args, exec)
    const files = []
    for (const sub of ['features', 'domain']) await walk(path.join(gather, sub), files)
    for (const file of files) {
      const text = await readFile(file, 'utf8')
      for (const b of blocksOf(file, text)) {
        if (b.id === args.id) return ok({ id: b.id, arquivo: path.relative(gather, file), corpo: b.body.slice(0, 8000) })
      }
    }
    throw new Error(`identificador não encontrado no levantamento: ${args.id}`)
  })

  tool('proto_scaffold', 'Cria o app de prototipação no submodule a partir do template do plugin.', {
    projeto: { type: 'string', required: true, description: 'Nome curto do projeto, usado no package.json e no título.' },
    forcar: { type: 'boolean', description: 'Sobrescreve arquivos existentes.' },
    raiz: { type: 'string', description: 'Raiz do repositório principal.' },
  }, async (args, exec) => {
    const projeto = clean(args.projeto).toLowerCase()
    if (!VALID_ID.test(projeto)) throw new Error('projeto deve ser minúsculo, com hífens')
    const { proto } = roots(args, exec)
    if (existsSync(proto)) {
      const existing = await readdir(proto)
      if (existing.length && !args.forcar) throw new Error('prototyping/ já existe; use forcar para sobrescrever')
    }
    await mkdir(proto, { recursive: true })
    const src = new URL('./templates/app/', import.meta.url)
    const written = await copyTemplate(src.pathname, proto, projeto, Boolean(args.forcar))
    return ok({ projeto, destino: proto, arquivos: written })
  })

  tool('proto_index', 'Regenera requirements.json a partir do levantamento.', {
    raiz: { type: 'string', description: 'Raiz do repositório principal.' },
  }, async (args, exec) => {
    const { gather, proto } = roots(args, exec)
    const scanned = await scanRequirements(gather)
    const current = readRequirements(proto)
    const next = {
      features: scanned.features.map(f => ({ id: f.id, title: '' })),
      cenarios: scanned.cenarios.map(f => ({ id: f.id, title: '' })),
      casos: scanned.casos.map(f => ({ id: f.id, title: '' })),
      servicos: current.servicos ?? [],
      telas: current.telas?.length ? current.telas : [{ id: 'principal', title: 'Tela principal' }],
      componentes: current.componentes ?? [],
    }
    await writeRequirements(proto, next)
    return ok({ features: next.features.length, cenarios: next.cenarios.length, casos: next.casos.length, servicos: next.servicos.length, telas: next.telas.length })
  })

  try {
    const skillFile = new URL('./skills/prototipacao/SKILL.md', import.meta.url)
    let body = readFileSync(skillFile, 'utf8').replace(/^---[\s\S]*?---\s*/, '')
    ctx.skills.register({
      name: 'prototipacao',
      description: 'Formato dos esboços de role, cenário, teste, serviço, tela e componente do Pêquab.',
      content: body,
    })
  } catch (error) {
    ctx.logger?.warn?.(`dhp-prototipacao: skill não registrado: ${error.message}`)
  }
}
