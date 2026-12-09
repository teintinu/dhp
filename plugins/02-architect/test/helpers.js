import { mkdtemp, mkdir, writeFile, readFile, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { apply } from '../index.js'

/** Monta um projeto temporário (01-gather e 02-architect) e devolve as ferramentas. */
export async function fixture(files = {}) {
  const base = await mkdtemp(path.join(os.tmpdir(), 'dhp-arch-'))
  for (const [rel, content] of Object.entries(files)) {
    const full = path.join(base, rel)
    await mkdir(path.dirname(full), { recursive: true })
    await writeFile(full, content, 'utf8')
  }
  const tools = new Map()
  const ctx = {
    tools: { register: (def) => tools.set(def.name, def) },
    skills: { register: () => {} },
    workingDirectory: { get: () => base },
    logger: { warn: () => {} },
  }
  apply(ctx, {})
  return {
    base,
    tools,
    async call(name, args = {}) {
      const def = tools.get(name)
      if (!def) throw new Error(`ferramenta não registrada: ${name}`)
      return JSON.parse(await def.execute({ raiz: base, ...args }, {}))
    },
    read(rel) {
      return readFile(path.join(base, rel), 'utf8')
    },
    write(rel, content) {
      return writeFile(path.join(base, rel), content, 'utf8')
    },
    async exists(rel) {
      try { await readFile(path.join(base, rel)); return true } catch { return false }
    },
    cleanup() {
      return rm(base, { recursive: true, force: true })
    },
  }
}

export const README = [
  '# 02-architect',
  '',
  '> arquitetura conceitual da solução',
  '',
  '## Módulos',
  '',
  '| módulo | o que é | depende de | depende de fora |',
  '|---|---|---|---|',
  '| `pedidos` | registra pedidos | `catalogo` | — |',
  '| `catalogo` | produtos | — | — |',
  '| `contas` | clientes | — | — |',
  '',
  '## Dependências externas',
  '',
  '| dependência | tipo | o que fornece | quem usa |',
  '|---|---|---|---|',
  '| — | — | — | — |',
  '',
].join('\n')

export const TIPO_STATUS = [
  '# `status-do-pedido`',
  '',
  '> em que estágio o pedido está',
  '',
  '**base.** enum',
  '',
  '## opções',
  '',
  '| id | descrição | ícone sugerido |',
  '|---|---|---|',
  '| `pendente` | aguardando pagamento | `clock` |',
  '| `pago` | pagamento confirmado | `check` |',
  '| `entregue` | entregue ao cliente | `truck` |',
  '',
].join('\n')

export const ENTIDADE_CLIENTE = [
  '# `cliente`',
  '',
  '> quem compra',
  '',
  '**tabela.** contas.cliente',
  '',
  '## campos',
  '',
  '| campo | tipo | obrigatório | o que guarda | validação |',
  '|---|---|---|---|---|',
  '| `id-do-cliente` | `ClienteId` | sim | identificador | imutável |',
  '| `nome-do-cliente` | `texto` | sim | como a pessoa é chamada | 1 a 120 caracteres |',
  '',
].join('\n')

export const ENTIDADE_PRODUTO = [
  '# `produto`',
  '',
  '> o que está à venda',
  '',
  '**tabela.** catalogo.produto',
  '',
  '## campos',
  '',
  '| campo | tipo | obrigatório | o que guarda | validação |',
  '|---|---|---|---|---|',
  '| `id-do-produto` | `ProdutoId` | sim | identificador | imutável |',
  '| `nome-do-produto` | `texto` | sim | nome do produto | 1 a 120 caracteres |',
  '',
].join('\n')

export const ENTIDADE_PEDIDO = [
  '# `pedido`',
  '',
  '> o que o cliente comprou',
  '',
  '**tabela.** pedidos.pedido',
  '',
  '## campos',
  '',
  '| campo | tipo | obrigatório | o que guarda | validação |',
  '|---|---|---|---|---|',
  '| `id-do-pedido` | `PedidoId` | sim | identificador | imutável |',
  '| `ref-para-cliente` | `ClienteId` | sim | dono do pedido | precisa existir |',
  '| `status-do-pedido` | `status-do-pedido` | sim | progresso | um dos valores do tipo |',
  '',
  '## índices',
  '',
  '- `idx-pedido-por-cliente` — (`ref-para-cliente`)',
  '',
].join('\n')

export const STATEMENT_ABRIR = [
  '# `abrir-pedido`',
  '',
  '> registra o pedido do cliente',
  '',
  '**papéis.** `cliente`',
  '**recebe.** `ref-para-cliente`, `ref-para-produto`',
  '**devolve.** `PedidoId`',
  '**lê de.** `produto`',
  '**escreve em.** `pedido`',
  '**dispara.** `pedido-aberto`',
  '',
  '## entradas',
  '',
  '| nome | tipo | obrigatório | o que é | validação |',
  '|---|---|---|---|---|',
  '| `ref-para-cliente` | `ClienteId` | sim | dono | precisa existir |',
  '| `ref-para-produto` | `ProdutoId` | sim | o que comprou | precisa existir |',
  '',
  '## efeito',
  '',
  'Cria o pedido pendente e recusa produto inexistente.',
  '',
].join('\n')

export const EVENTO_ABERTO = [
  '# `pedido-aberto`',
  '',
  '> um pedido foi registrado',
  '',
  '**disparado por.** `abrir-pedido`',
  '**quem reage.** `processar-pedido`',
  '',
  '## dados',
  '',
  '| campo | tipo | o que é | validação |',
  '|---|---|---|---|',
  '| `ref-para-pedido` | `PedidoId` | pedido criado | precisa existir |',
  '',
  '## quando acontece',
  '',
  'Depois que o pedido é gravado. Recusa não gera evento.',
  '',
].join('\n')

export const QUERY_LISTAR = [
  '# `listar-pedidos`',
  '',
  '> mostra os pedidos do cliente',
  '',
  '**papéis.** `cliente`',
  '**lê de.** `pedido`',
  '**recebe.** `ref-para-cliente`',
  '**devolve.** pedidos com status e data',
  '',
  '## filtros',
  '',
  '| filtro | tipo | o que faz | validação |',
  '|---|---|---|---|',
  '| `ref-para-cliente` | `ClienteId` | restringe ao dono | precisa existir |',
  '',
].join('\n')

export const ROLE_CLIENTE = [
  '# `cliente`',
  '',
  '> quem compra',
  '',
  '## pode',
  '',
  '| ação | alvo | onde |',
  '|---|---|---|',
  '| iniciar | `processar-pedido` | processo |',
  '| consultar | `listar-pedidos` | query |',
  '',
].join('\n')

export const PROCESSO = [
  '# `processar-pedido`',
  '',
  '> leva o pedido de aberto a entregue',
  '',
  '**inicia com.** evento `pedido-aberto`',
  '**instâncias.** uma por `ref-para-pedido`',
  '**duração.** dias',
  '**progresso.** status: `pendente` | `pago` | `entregue`',
  '**papéis.** `cliente`',
  '',
  '## variáveis',
  '',
  '| variável | tipo | o que guarda | validação | quem preenche | evento ao mudar |',
  '|---|---|---|---|---|---|',
  '| `status` | `status-do-pedido` | estágio do pedido | um dos valores do tipo | `registrar-pagamento` | — |',
  '| `ref-para-pedido` | `PedidoId` | pedido em curso | precisa existir | evento `pedido-aberto` | — |',
  '',
  '## passos',
  '',
  '| passo | o que acontece | usa | muda |',
  '|---|---|---|---|',
  '| `registrar-pagamento` | confirma o pagamento | `abrir-pedido` | `status` |',
  '| `entregar` | marca como entregue | `listar-pedidos` | `status` |',
  '',
].join('\n')

export const UI = [
  '# `tela-pedidos`',
  '',
  '> acompanha o pedido do cliente',
  '',
  '**papéis.** `cliente`',
  '',
  '## ações',
  '',
  '| ação | tipo | alvo | papel |',
  '|---|---|---|---|',
  '| acompanhar | processo | `processar-pedido` | `cliente` |',
  '',
  '## mostra',
  '',
  '| bloco | de onde vem | como aparece |',
  '|---|---|---|',
  '| pedidos | `listar-pedidos` | lista com status |',
  '',
].join('\n')

function withMeta(text) {
  if (text.includes('Importância:')) return text
  const lines = text.split('\n')
  const index = lines.findIndex((line) => line.startsWith('> '))
  if (index < 0) return text
  lines.splice(index + 1, 0, '', '```', 'Importância: 1\nPrioridade : 1', '```')
  return lines.join('\n')
}

/** Projeto válido mínimo, sem 01-gather. */
export function baseFiles() {
  const files = {
    '02-architect/README.md': README,
    '02-architect/pedidos/types/status-do-pedido.md': TIPO_STATUS,
    '02-architect/contas/entities/cliente.md': ENTIDADE_CLIENTE,
    '02-architect/catalogo/entities/produto.md': ENTIDADE_PRODUTO,
    '02-architect/pedidos/entities/pedido.md': ENTIDADE_PEDIDO,
    '02-architect/pedidos/statements/abrir-pedido.md': STATEMENT_ABRIR,
    '02-architect/pedidos/events/pedido-aberto.md': EVENTO_ABERTO,
    '02-architect/pedidos/queries/listar-pedidos.md': QUERY_LISTAR,
    '02-architect/contas/roles/cliente.md': ROLE_CLIENTE,
    '02-architect/pedidos/processes/processar-pedido.md': PROCESSO,
    '02-architect/pedidos/ui/tela-pedidos.md': UI,
  }
  const out = {}
  for (const [key, value] of Object.entries(files)) {
    out[key] = key.endsWith('README.md') ? value : withMeta(value)
  }
  return out
}
