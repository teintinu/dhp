#!/usr/bin/env node
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs'
import path from 'node:path'

const root = path.resolve(new URL('..', import.meta.url).pathname)
const commit = process.env.DHP_COMMIT || execFileSync('git', ['-C', root, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim()
const commitTime = Number(execFileSync('git', ['-C', root, 'show', '-s', '--format=%ct', commit], { encoding: 'utf8' }).trim())
const pluginsDir = path.join(root, 'plugins')

const categories = {
  requisitos: { title: { pt: 'Requisitos', en: 'Requirements' } },
  custo: { title: { pt: 'Custo', en: 'Cost' } },
  conversa: { title: { pt: 'Conversa', en: 'Conversation' } },
}
const labels = {
  requisitos: { title: { pt: 'Requisitos', en: 'Requirements' } },
  gramatica: { title: { pt: 'Gramática', en: 'Grammar' } },
  arquitetura: { title: { pt: 'Arquitetura', en: 'Architecture' } },
  modulos: { title: { pt: 'Módulos', en: 'Modules' } },
  deepseek: { title: { pt: 'DeepSeek', en: 'DeepSeek' } },
  tarifa: { title: { pt: 'Tarifa', en: 'Tariff' } },
  'feriados-2026': { title: { pt: 'Feriados 2026', en: '2026 holidays' } },
  citacao: { title: { pt: 'Citação', en: 'Quote' } },
  anexo: { title: { pt: 'Anexo', en: 'Attachment' } },
  comentario: { title: { pt: 'Comentário', en: 'Comment' } },
}

const plugins = []
for (const dir of readdirSync(pluginsDir).sort()) {
  const pkgPath = path.join(pluginsDir, dir, 'package.json')
  if (!existsSync(pkgPath)) continue
  const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'))
  if (!pkg.dsh?.bundle) continue
  const meta = {
    'dhp-01-gather': {
      title: { pt: '01-gather', en: '01-gather' },
      description: {
        pt: 'Fase 01-gather: levantamento de requisitos em 01-gather/, com índice em memória, validação de gramática e ferramentas que editam cards, cenários, casos e mapas sem gastar tokens. Traz revisão geral em lotes, com diagnóstico de cobertura e registro de incoerências, e contadores discretos de pendências e TODOs que abrem o primeiro item no painel da direita.',
        en: 'Phase 01-gather: requirements gathering under 01-gather/, with an in-memory index, grammar validation, and tools that edit cards, scenarios, cases, and family maps without spending tokens. Adds batched whole-repository review with coverage diagnostics and finding registration, plus discreet blocker and TODO counters that open the first item in the right panel.',
      },
      category: 'requisitos', labels: ['requisitos', 'gramatica'], icon: 'icons/01-gather.svg',
    },
    'dhp-anexar-comentario': {
      title: { pt: 'Anexar comentário', en: 'Comment attachment' },
      description: {
        pt: 'Adiciona Citar texto à seleção na conversa ou na prévia de arquivos à direita. Escreva um comentário e o trecho entra na mensagem como anexo, com título derivado do comentário e da seleção; clique no anexo para editar o comentário ou removê-lo.',
        en: 'Adds Quote text to a selection in the chat transcript or the right-sidebar file preview. Write a comment and the passage joins the message as an attachment whose title comes from the comment and the selection; click it to edit the comment or remove it.',
      },
      category: 'conversa', labels: ['citacao', 'anexo', 'comentario'], icon: 'icons/anexar-comentario.svg',
    },
    'dhp-prototipacao': {
      title: { pt: 'Prototipação', en: 'Prototyping' },
      description: {
        pt: 'Gera esboços de roles, cenários, testes, serviços, telas e componentes a partir do levantamento, no submodule de prototipação.',
        en: 'Generates sketch roles, scenarios, tests, services, screens, and components from the requirements repository into the prototyping submodule.',
      },
      category: 'requisitos', labels: ['requisitos', 'prototipacao'], icon: 'icons/prototipacao.svg',
    },
    'dhp-02-architect': {
      title: { pt: '02-architect', en: '02-architect' },
      description: {
        pt: 'Fase 02-architect: lê o levantamento em 01-gather/ e mantém os módulos e artefatos conceituais da solução em 02-architect/ — processos, comandos, eventos, queries, entidades, tipos, papéis, ui, config e widgets em markdown. Usa a skill portátil skills-and-tools/02-architect (CLI e MCP), com índice de módulos no README, validação em três camadas, cobertura de features, peso derivado das features (não editável), marcas inline, revisão incremental por hash sem mutar documentos e comandos /... explícitos.',
        en: 'Phase 02-architect: reads the requirements gathered under 01-gather/ and maintains the solution\'s modules and conceptual artifacts under 02-architect/ — processes, statements, events, queries, entities, types, roles, ui, config, and widgets in markdown. Uses the portable skill in skills-and-tools/02-architect (CLI and MCP), with a module index in README, three-layer validation, feature coverage, weight derived from cited features (not editable), inline marks, hash-based incremental review without mutating documents, and explicit /... commands.',
      },
      category: 'requisitos', labels: ['requisitos', 'arquitetura', 'modulos'], icon: 'icons/02-architect.svg',
    },
    'dhp-off-peak': {
      title: { pt: 'Off-peak', en: 'Off-peak' },
      description: {
        pt: 'Avisa quando a tarifa de pico da API DeepSeek está valendo e segura o trabalho do modelo até o horário fora de pico.',
        en: 'Warns when DeepSeek API peak pricing applies and holds model work until off-peak hours.',
      },
      category: 'custo', labels: ['deepseek', 'tarifa', 'feriados-2026'], icon: 'icons/off-peak.svg',
    },
  }[pkg.name.split('/')[1]] || { title: { pt: pkg.name, en: pkg.name }, description: { pt: pkg.description || '', en: pkg.description || '' }, icon: undefined }

  plugins.push({
    name: pkg.name,
    title: meta.title,
    description: meta.description,
    ...(meta.icon ? { icon: meta.icon } : {}),
    author: pkg.author || 'teintinu',
    homepage: pkg.homepage,
    repository: { url: 'https://github.com/teintinu/dhp', directory: `plugins/${dir}` },
    metadata: { category: meta.category, keywords: [], labels: meta.labels || [], sortKeys: {} },
    versions: [{
      version: pkg.version,
      publishTimestamp: commitTime,
      source: { type: 'git', url: 'https://github.com/teintinu/dhp', commit, path: `plugins/${dir}` },
      engines: { dsh: '>=0.2.2-rc.5' },
    }],
  })
}

const index = {
  format: 1,
  title: { pt: 'dhp — plugins do teintinu', en: 'dhp — teintinu plugins' },
  description: {
    pt: 'Plugins de levantamento de requisitos e custo para o DeepSeek Harness.',
    en: 'Requirements gathering and cost plugins for DeepSeek Harness.',
  },
  metadata: { categories, labels, sortKeys: {} },
  plugins,
}

const out = path.join(root, 'index.json')
writeFileSync(out, JSON.stringify(index, null, 2) + '\n')
console.log(`${plugins.length} plugins em ${out} (commit ${commit.slice(0, 8)})`)
