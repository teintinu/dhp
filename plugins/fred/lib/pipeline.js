/**
 * Fred — Orquestrador unificado do pipeline de 5 fases:
 *   01-gather → 02-architect → 03-prototype → 04-infrastructure → 05-code
 *
 * - Inicia sempre em `01-gather` (mesmo que pastas de fases posteriores já existam).
 * - Persiste o estado do pipeline em `tmp/pipeline/state.json`.
 * - Aplica trava de fase em runtime: leitura de fases anteriores é permitida; escrita fora da fase ativa é bloqueada.
 * - Valida portões reais antes de avançar; nunca pula fase e nunca executa git add/commit/push/tag nas ferramentas.
 */
import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import path from 'node:path'

export const name = 'dhp-fred'
export const inject = ['tools', 'skills', 'workingDirectory']

export const PHASES = ['01-gather', '02-architect', '03-prototype', '04-infrastructure', '05-code']
const STATE_PARENT = 'tmp'
const PIPELINE_REL = `${STATE_PARENT}/pipeline`
const STATE_FILE = 'state.json'

const PHASE_PREFIX = {
  '01-gather': 'req_',
  '02-architect': 'arch_',
  '03-prototype': 'proto_',
  '04-infrastructure': 'infra_',
  '05-code': 'code_',
}

// Ferramentas estritamente de leitura (permitidas mesmo fora da fase ativa para consulta e economia de tokens).
const READ_ONLY_TOOLS = new Set([
  // 01-gather
  'req_status', 'req_find', 'req_get', 'req_references', 'req_validate', 'req_audit',
  'req_graph', 'req_diff', 'req_compare', 'req_find_duplicates', 'req_suggest_name',
  // 02-architect
  'arch_status', 'arch_find', 'arch_get', 'arch_list', 'arch_validate', 'arch_graph',
  'arch_references', 'arch_requirements', 'arch_diff',
  // 03-prototype
  'proto_status', 'proto_pendentes', 'proto_list', 'proto_find', 'proto_get', 'proto_origin', 'proto_validate',
  'proto_graph', 'proto_references', 'proto_refs', 'proto_diff',
  // 04-infrastructure
  'infra_status', 'infra_pendentes', 'infra_list', 'infra_find', 'infra_get', 'infra_origin', 'infra_validate',
  'infra_graph', 'infra_references', 'infra_refs', 'infra_diff',
  // 05-code
  'code_status', 'code_pendentes', 'code_list', 'code_find', 'code_get', 'code_origin', 'code_validate',
  'code_graph', 'code_rastreabilidade', 'code_references', 'code_refs', 'code_diff',
])

// Ferramentas híbridas (leitura ou escrita dependendo de argumentos).
function isWriteInvocation(toolName, args = {}) {
  if (toolName.startsWith('pipeline_')) return false
  if (READ_ONLY_TOOLS.has(toolName)) {
    if (toolName.endsWith('_validate') && (args.portao === true || args.atualizar_baseline === true)) return true
    return false
  }
  const acao = String(args?.acao || '').toLowerCase()
  if (['req_marca', 'arch_marca', 'proto_marca', 'infra_marca', 'code_marca'].includes(toolName)) return acao === 'concluir'
  if (['req_todo', 'arch_todo', 'proto_todo', 'infra_todo', 'code_todo'].includes(toolName)) return Boolean(acao) && acao !== 'listar'
  if (['req_meta', 'arch_meta', 'proto_meta', 'infra_meta', 'code_meta'].includes(toolName)) return Boolean(acao) && acao !== 'listar'
  if (['req_ajuda', 'arch_ajuda', 'proto_ajuda', 'infra_ajuda', 'code_ajuda'].includes(toolName)) return args.gravar === true
  if (['req_mapa'].includes(toolName)) return args.gravar === true
  if (['req_ordenar', 'arch_ordenar'].includes(toolName)) return Boolean(acao) && acao !== 'listar'
  if (['arch_modules'].includes(toolName)) return Boolean(acao) && acao !== 'listar'
  if (['arch_refs'].includes(toolName)) return acao !== 'listar'
  if (['arch_pendentes'].includes(toolName)) return Boolean(acao) && acao !== 'listar'
  if (['req_review', 'arch_review', 'proto_review', 'infra_review', 'code_review'].includes(toolName)) return acao === 'registrar'
  if (['req_revisao', 'arch_revisao', 'proto_revisao', 'infra_revisao', 'code_revisao'].includes(toolName)) return !['estado', 'diff'].includes(acao)
  if (['infra_subprojetos', 'code_backlog', 'code_sprint', 'code_pr'].includes(toolName)) return Boolean(acao) && acao !== 'listar'
  if (['infra_aprovar', 'code_versao'].includes(toolName)) return Boolean(acao) && acao !== 'estado'
  return true
}

function phaseOfTool(toolName) {
  for (const [phase, prefix] of Object.entries(PHASE_PREFIX)) {
    if (toolName.startsWith(prefix)) return phase
  }
  return null
}

function ok(v) { return JSON.stringify(v, null, 2) }

function projectRootOf(dir) {
  const resolved = path.resolve(dir)
  if (PHASES.includes(path.basename(resolved))) return path.dirname(resolved)
  return resolved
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
  const lines = current ? current.replace(/\r\n/g, '\n').split('\n').filter((l, i, a) => i < a.length - 1 || l !== '') : []
  const wanted = ['01-gather/', '02-architect/', '03-prototype/', '04-infrastructure/', '05-code/', 'pipeline/', '.req-backup/']
  let changed = false
  for (const w of wanted) {
    if (!lines.includes(w)) { lines.push(w); changed = true }
  }
  if (changed || !existsSync(gi)) await writeAtomic(gi, `${lines.join('\n')}\n`)
}

function stateFileOf(root) {
  return path.join(root, PIPELINE_REL, STATE_FILE)
}

function defaultState() {
  return {
    versao: 1,
    faseAtual: '01-gather',
    iniciadoEm: new Date().toISOString(),
    escopo02: null,
    transicoes: [],
  }
}

async function loadState(root) {
  const file = stateFileOf(root)
  if (!existsSync(file)) return defaultState()
  try {
    const parsed = JSON.parse(await readFile(file, 'utf8'))
    if (!PHASES.includes(parsed.faseAtual)) parsed.faseAtual = '01-gather'
    return { ...defaultState(), ...parsed }
  } catch {
    return defaultState()
  }
}

async function saveState(root, state) {
  await ensureTmpIgnore(root)
  await writeAtomic(stateFileOf(root), `${JSON.stringify(state, null, 2)}\n`)
}

function gitCommit(root) {
  try {
    return execFileSync('git', ['-C', root, 'rev-parse', '--short', 'HEAD'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim()
  } catch {
    return null
  }
}

function nextPhaseOf(phase) {
  const idx = PHASES.indexOf(phase)
  return idx >= 0 && idx < PHASES.length - 1 ? PHASES[idx + 1] : null
}

/**
 * Monta o plugin unificado Fred com os 5 motores recebidos por injeção
 * (permite o mesmo código rodar tanto em `skills-and-tools/fred/` quanto nos bundles gerados `plugins/fred/` e `antigravity/fred/`).
 */
export function applyFred(ctx, { engines, skillFiles, config = {} }) {
  const registeredTools = new Map()
  const registeredSkills = new Map()
  let bypassGuard = false

  const rootOf = (args, exec) => {
    if (args?.raiz) return projectRootOf(args.raiz)
    const session = exec?.agent?.session
    if (session) { try { return projectRootOf(ctx.workingDirectory.get(session)) } catch {} }
    return projectRootOf(process.cwd())
  }

  const wrappedCtx = {
    ...ctx,
    skills: {
      register(skill) {
        const normalized = {
          ...skill,
          source: String(skill.source ?? skill.content ?? ''),
          content: String(skill.content ?? skill.source ?? ''),
        }
        registeredSkills.set(normalized.name, normalized)
        ctx.skills?.register?.(normalized)
      },
    },
    tools: {
      register(tool) {
        const originalExecute = tool.execute
        const guarded = {
          ...tool,
          async execute(args = {}, exec = {}) {
            if (!bypassGuard && isWriteInvocation(tool.name, args)) {
              const ownerPhase = phaseOfTool(tool.name)
              if (ownerPhase) {
                const root = rootOf(args, exec)
                const state = await loadState(root)
                if (state.faseAtual !== ownerPhase) {
                  throw new Error(
                    `trava de fase ativa (${state.faseAtual}): ferramenta de escrita \`${tool.name}\` pertence à fase \`${ownerPhase}\`. ` +
                    (PHASES.indexOf(ownerPhase) < PHASES.indexOf(state.faseAtual)
                      ? `Fases anteriores são somente leitura; use /reabrir-fase se quiser voltar explicitamente.`
                      : `Conclua a fase \`${state.faseAtual}\` e use /avancar antes de escrever em \`${ownerPhase}\`.`),
                  )
                }
              }
            }
            return originalExecute(args, exec)
          },
        }
        registeredTools.set(tool.name, guarded)
        ctx.tools?.register?.(guarded)
      },
    },
  }

  // Registra os 5 motores com seus respectivos SKILL.md
  for (const phase of PHASES) {
    engines[phase].apply(wrappedCtx, { ...config, skillFile: skillFiles[phase] })
  }

  async function callInternal(toolName, args, root) {
    const tool = registeredTools.get(toolName)
    if (!tool) throw new Error(`ferramenta interna ausente: ${toolName}`)
    bypassGuard = true
    try {
      const raw = await tool.execute({ ...args, raiz: root }, {})
      return JSON.parse(raw)
    } finally {
      bypassGuard = false
    }
  }

  async function checkReviewPending(root, phase) {
    const revFile = path.join(root, STATE_PARENT, phase, 'revisao.json')
    if (!existsSync(revFile)) return { emAndamento: false, alterados: 0 }
    try {
      const rev = JSON.parse(await readFile(revFile, 'utf8'))
      if (rev.concluidaEm) return { emAndamento: false, alterados: 0 }
      const toolName = `${PHASE_PREFIX[phase]}revisao`
      const diff = await callInternal(toolName, { acao: 'diff' }, root)
      const count = Array.isArray(diff.alterados) ? diff.alterados.length : 0
      return { emAndamento: count > 0, alterados: count }
    } catch {
      return { emAndamento: false, alterados: 0 }
    }
  }

  async function evaluateGate(root, phase) {
    const bloqueios = []
    if (phase === '01-gather') {
      const gatherDir = path.join(root, '01-gather')
      if (!existsSync(gatherDir)) bloqueios.push('diretório 01-gather/ não existe')
      else {
        const val = await callInternal('req_validate', { portao: true }, root)
        const erros = Array.isArray(val.erros) ? val.erros : []
        if (erros.length) bloqueios.push(`req_validate retornou ${erros.length} erro(s)`)
        if (val.portao && (val.portao.ok === false || val.portao.passou === false)) bloqueios.push('portão de cobertura de 01-gather falhou')
        const marcas = await callInternal('req_marca', { acao: 'listar' }, root)
        if ((marcas.total ?? 0) > 0) bloqueios.push(`${marcas.total} marca(s) pendente(s) em 01-gather/`)
        const rev = await checkReviewPending(root, '01-gather')
        if (rev.emAndamento) bloqueios.push(`revisão incremental de 01-gather pendente (${rev.alterados} arquivo(s) alterado(s))`)
      }
      return { fase: phase, pronto: bloqueios.length === 0, bloqueios }
    }

    if (phase === '02-architect') {
      const archDir = path.join(root, '02-architect')
      if (!existsSync(archDir)) bloqueios.push('diretório 02-architect/ não existe')
      else {
        const val = await callInternal('arch_validate', { portao: true }, root)
        const erros = Array.isArray(val.erros) ? val.erros : []
        if (erros.length) bloqueios.push(`arch_validate retornou ${erros.length} erro(s)`)
        if (val.portao && (val.portao.ok === false || val.portao.passou === false)) bloqueios.push('portão de cobertura de 02-architect falhou')
        const marcas = await callInternal('arch_marca', { acao: 'listar' }, root)
        if ((marcas.total ?? 0) > 0) bloqueios.push(`${marcas.total} marca(s) pendente(s) em 02-architect/`)
        const rev = await checkReviewPending(root, '02-architect')
        if (rev.emAndamento) bloqueios.push(`revisão incremental de 02-architect pendente (${rev.alterados} arquivo(s) alterado(s))`)
      }
      return { fase: phase, pronto: bloqueios.length === 0, bloqueios }
    }

    if (phase === '03-prototype') {
      const protoDir = path.join(root, '03-prototype')
      if (!existsSync(protoDir)) bloqueios.push('diretório 03-prototype/ não existe')
      else {
        const val = await callInternal('proto_validate', { portao: true }, root)
        const erros = Array.isArray(val.erros) ? val.erros : []
        if (erros.length) bloqueios.push(`proto_validate retornou ${erros.length} erro(s)`)
        if (val.portao && val.portao.ok === false) bloqueios.push('portão de cobertura de 03-prototype falhou')
        const marcas = await callInternal('proto_marca', { acao: 'listar' }, root)
        if ((marcas.total ?? 0) > 0) bloqueios.push(`${marcas.total} marca(s) pendente(s) em 03-prototype/`)
        const rev = await checkReviewPending(root, '03-prototype')
        if (rev.emAndamento) bloqueios.push(`revisão incremental de 03-prototype pendente (${rev.alterados} arquivo(s) alterado(s))`)
      }
      return { fase: phase, pronto: bloqueios.length === 0, bloqueios }
    }

    if (phase === '04-infrastructure') {
      const infraDir = path.join(root, '04-infrastructure')
      if (!existsSync(infraDir)) bloqueios.push('diretório 04-infrastructure/ não existe')
      else {
        const val = await callInternal('infra_validate', { portao: true }, root)
        const erros = Array.isArray(val.erros) ? val.erros : []
        if (erros.length) bloqueios.push(`infra_validate retornou ${erros.length} erro(s)`)
        if (val.portao && val.portao.passou === false) bloqueios.push('portão de cobertura de 04-infrastructure falhou')
        if (!val.aprovacao?.aprovada) {
          bloqueios.push(val.aprovacao?.escopoMudou
            ? 'escopo de 01-03 mudou desde a última aprovação de infra; revise e rode /aprovar-infra'
            : 'infraestrutura ainda não aprovada; confirme com /aprovar-infra (infra_aprovar {acao:"aprovar"})')
        }
        const marcas = await callInternal('infra_marca', { acao: 'listar' }, root)
        if ((marcas.total ?? 0) > 0) bloqueios.push(`${marcas.total} marca(s) pendente(s) em 04-infrastructure/`)
        const rev = await checkReviewPending(root, '04-infrastructure')
        if (rev.emAndamento) bloqueios.push(`revisão incremental de 04-infrastructure pendente (${rev.alterados} arquivo(s) alterado(s))`)
      }
      return { fase: phase, pronto: bloqueios.length === 0, bloqueios }
    }

    // 05-code (fase final)
    const codeDir = path.join(root, '05-code')
    if (!existsSync(codeDir)) bloqueios.push('diretório 05-code/ não existe')
    else {
      const val = await callInternal('code_validate', { portao: true }, root)
      if ((val.erros ?? []).length) bloqueios.push(`code_validate retornou ${val.erros.length} erro(s)`)
      if (val.portao && val.portao.ok === false) bloqueios.push('portão de cobertura de 05-code falhou')
    }
    return { fase: phase, pronto: bloqueios.length === 0, bloqueios }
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

  const registerPipelineTool = (tname, description, parameters, execute) => {
    const def = {
      name: tname,
      description,
      parameters: compileParams(parameters),
      output: { schema: { type: 'string' }, render: (_a, value) => [{ type: 'text', text: String(value) }] },
      execute,
    }
    registeredTools.set(tname, def)
    ctx.tools?.register?.(def)
  }

  registerPipelineTool('pipeline_status', 'Estado atual do pipeline Fred (01-gather → 02-architect → 03-prototype → 04-infrastructure → 05-code), prontidão do portão da fase atual, escopo e histórico.', {
    raiz: { type: 'string', description: 'Raiz do projeto.' },
  }, async (args, exec) => {
    const root = rootOf(args, exec)
    const state = await loadState(root)
    const gate = await evaluateGate(root, state.faseAtual)
    const proximaFase = nextPhaseOf(state.faseAtual)
    return ok({
      commit: gitCommit(root),
      raiz: root,
      estadoArquivo: `${PIPELINE_REL}/${STATE_FILE}`,
      faseAtual: state.faseAtual,
      proximaFase,
      skillAtiva: state.faseAtual,
      skillsCarregadas: [...registeredSkills.keys()],
      prontoParaAvancar: Boolean(proximaFase && gate.pronto),
      portao: gate,
      escopo02: state.escopo02,
      transicoes: state.transicoes,
      modoFase: state.faseAtual === '05-code' ? 'autonomo-scrum-paralelo' : 'interativo-com-confirmacao',
    })
  })

  registerPipelineTool('pipeline_avancar', 'Avalia o portão da fase atual e avança de forma idempotente para a próxima fase (01→02→03→04→05). Na transição 01→02 aceita escopo seletivo de features/cenários/famílias. Aceita dry_run.', {
    escopo: {
      type: 'object',
      properties: {
        features: { type: 'array', items: { type: 'string' } },
        cenarios: { type: 'array', items: { type: 'string' } },
        familias: { type: 'array', items: { type: 'string' } },
      },
      description: 'Opcional na transição 01→02: recorte seletivo de features/cenários/famílias para a onda atual.',
    },
    dry_run: { type: 'boolean', description: 'Avalia o portão e relata a transição sem persistir estado nem semear.' },
    raiz: { type: 'string', description: 'Raiz do projeto.' },
  }, async (args, exec) => {
    const root = rootOf(args, exec)
    const state = await loadState(root)
    const proxima = nextPhaseOf(state.faseAtual)
    if (!proxima) {
      return ok({ avancou: false, faseAtual: state.faseAtual, motivo: 'pipeline já está na fase final (05-code)', seco: args.dry_run === true })
    }
    const gate = await evaluateGate(root, state.faseAtual)
    if (!gate.pronto) {
      return ok({ avancou: false, faseAtual: state.faseAtual, proximaFase: proxima, portao: gate, seco: args.dry_run === true })
    }
    if (args.dry_run === true) {
      return ok({ avancou: true, seco: true, de: state.faseAtual, para: proxima, portao: gate, escopo02: args.escopo ?? state.escopo02 })
    }

    const origem = state.faseAtual
    const nextState = {
      ...state,
      faseAtual: proxima,
      escopo02: origem === '01-gather' && args.escopo ? args.escopo : state.escopo02,
      transicoes: [
        ...(state.transicoes ?? []),
        { de: origem, para: proxima, em: new Date().toISOString(), tipo: 'avancar', ...(args.escopo ? { escopo: args.escopo } : {}) },
      ],
    }
    await saveState(root, nextState)

    // Prepara/seeda a próxima fase de forma idempotente (sem sobrescrever arquivos existentes e sem tocar fases anteriores)
    let preparacao = null
    if (proxima === '02-architect') {
      if (!existsSync(path.join(root, '02-architect'))) {
        preparacao = await callInternal('arch_scaffold', {}, root)
      }
      if (args.escopo && ((args.escopo.features?.length) || (args.escopo.familias?.length) || (args.escopo.cenarios?.length))) {
        await callInternal('arch_pendentes', { acao: 'definir-escopo', ...args.escopo }, root)
      }
    } else if (proxima === '03-prototype') {
      if (!existsSync(path.join(root, '03-prototype'))) {
        preparacao = await callInternal('proto_scaffold', { projeto: path.basename(root) }, root)
      }
    } else if (proxima === '04-infrastructure') {
      if (!existsSync(path.join(root, '04-infrastructure'))) {
        preparacao = await callInternal('infra_scaffold', { projeto: path.basename(root) }, root)
      }
    } else if (proxima === '05-code') {
      if (!existsSync(path.join(root, '05-code'))) {
        preparacao = await callInternal('code_scaffold', { projeto: path.basename(root) }, root)
      }
    }

    return ok({
      avancou: true,
      seco: false,
      de: origem,
      para: proxima,
      skillAtiva: proxima,
      portao: gate,
      preparacao,
      modoFase: proxima === '05-code' ? 'autonomo-scrum-paralelo' : 'interativo-com-confirmacao',
    })
  })

  registerPipelineTool('pipeline_retomar', 'Retoma o pipeline exatamente na fase atual salva em tmp/pipeline/state.json (ou 01-gather se novo), sem pular nem repetir efeitos.', {
    raiz: { type: 'string', description: 'Raiz do projeto.' },
  }, async (args, exec) => {
    const root = rootOf(args, exec)
    const state = await loadState(root)
    if (!existsSync(stateFileOf(root))) await saveState(root, state)
    const gate = await evaluateGate(root, state.faseAtual)
    return ok({
      retomado: true,
      faseAtual: state.faseAtual,
      proximaFase: nextPhaseOf(state.faseAtual),
      skillAtiva: state.faseAtual,
      prontoParaAvancar: Boolean(nextPhaseOf(state.faseAtual) && gate.pronto),
      portao: gate,
      transicoes: state.transicoes.length,
    })
  })

  registerPipelineTool('pipeline_reabrir', 'Reabre explicitamente uma fase anterior sob pedido do usuário (ex.: voltar para 01-gather para evoluir requisitos ou 04-infrastructure para revisão contínua da infra). Aceita dry_run.', {
    fase: { type: 'string', required: true, description: 'Fase alvo: 01-gather, 02-architect, 03-prototype ou 04-infrastructure.' },
    motivo: { type: 'string', description: 'Justificativa registrada no histórico.' },
    dry_run: { type: 'boolean', description: 'Relata sem alterar estado.' },
    raiz: { type: 'string', description: 'Raiz do projeto.' },
  }, async (args, exec) => {
    if (!PHASES.includes(args.fase)) throw new Error(`fase inválida: ${args.fase}`)
    const root = rootOf(args, exec)
    const state = await loadState(root)
    const idxCur = PHASES.indexOf(state.faseAtual)
    const idxTarget = PHASES.indexOf(args.fase)
    if (idxTarget >= idxCur) throw new Error(`pipeline_reabrir só reabre fases anteriores à fase atual (${state.faseAtual}); para avançar use pipeline_avancar`)
    if (args.dry_run === true) {
      return ok({ reaberto: true, seco: true, de: state.faseAtual, para: args.fase, motivo: args.motivo || 'pedido explícito' })
    }
    const nextState = {
      ...state,
      faseAtual: args.fase,
      transicoes: [
        ...(state.transicoes ?? []),
        { de: state.faseAtual, para: args.fase, em: new Date().toISOString(), tipo: 'reabrir', motivo: args.motivo || 'pedido explícito' },
      ],
    }
    await saveState(root, nextState)
    return ok({ reaberto: true, seco: false, de: state.faseAtual, para: args.fase, skillAtiva: args.fase })
  })

  return { tools: registeredTools, skills: registeredSkills }
}
