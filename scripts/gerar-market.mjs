#!/usr/bin/env node
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs'
import path from 'node:path'

const root = path.resolve(new URL('..', import.meta.url).pathname)
const commit = process.env.DHP_COMMIT || execFileSync('git', ['-C', root, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim()
const commitTime = Number(execFileSync('git', ['-C', root, 'show', '-s', '--format=%ct', commit], { encoding: 'utf8' }).trim())
const pluginsDir = path.join(root, 'plugins')

// Plugins antigos consolidados no plugin único `fred` — não publicados no market.
const LEGACY_EXCLUDED = new Set(['01-gather', '02-architect', 'prototipacao'])

const categories = {
  pipeline: { title: { pt: 'Pipeline (Fred)', en: 'Pipeline (Fred)' } },
  custo: { title: { pt: 'Custo', en: 'Cost' } },
  conversa: { title: { pt: 'Conversa', en: 'Conversation' } },
}
const labels = {
  fred: { title: { pt: 'Fred', en: 'Fred' } },
  pipeline: { title: { pt: '4 Fases', en: '4 Phases' } },
  requisitos: { title: { pt: 'Requisitos', en: 'Requirements' } },
  arquitetura: { title: { pt: 'Arquitetura', en: 'Architecture' } },
  prototipacao: { title: { pt: 'Prototipação', en: 'Prototyping' } },
  scrum: { title: { pt: 'Time Scrum', en: 'Scrum Team' } },
  deepseek: { title: { pt: 'DeepSeek', en: 'DeepSeek' } },
  tarifa: { title: { pt: 'Tarifa', en: 'Tariff' } },
  'feriados-2026': { title: { pt: 'Feriados 2026', en: '2026 holidays' } },
  citacao: { title: { pt: 'Citação', en: 'Quote' } },
  anexo: { title: { pt: 'Anexo', en: 'Attachment' } },
  comentario: { title: { pt: 'Comentário', en: 'Comment' } },
}

const plugins = []
for (const dir of readdirSync(pluginsDir).sort()) {
  if (LEGACY_EXCLUDED.has(dir)) continue
  const pkgPath = path.join(pluginsDir, dir, 'package.json')
  if (!existsSync(pkgPath)) continue
  const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'))
  if (!pkg.dsh?.bundle) continue
  const meta = {
    'dhp-fred': {
      title: { pt: 'Fred (5 fases)', en: 'Fred (5 phases)' },
      description: {
        pt: 'Plugin único do pipeline de 5 fases (01-gather → 02-architect → 03-prototype → 04-infrastructure → 05-code): levantamento interativo em markdown, arquitetura conceitual com escopo seletivo e prefixos herdados Opção A, protótipo único Vite/TypeScript/Bun com simulador BPM + Gherkin/bun:test, revisão contínua de infraestrutura e implementação 100% autônoma por time Scrum paralelo com submodules, versão única + git tag e alpha/beta/prod + A/B.',
        en: 'Single 5-phase development pipeline plugin (01-gather → 02-architect → 03-prototype → 04-infrastructure → 05-code): interactive requirements markdown, conceptual business architecture with selective scope, single Vite/TypeScript/Bun BPM prototype with Gherkin/bun:test, continuous infrastructure review, and 100% autonomous parallel LLM Scrum team with git submodules, unified SemVer + git tag and alpha/beta/prod + A/B CI/CD.',
      },
      category: 'pipeline', labels: ['fred', 'pipeline', 'requisitos', 'arquitetura', 'prototipacao', 'infraestrutura', 'scrum'], icon: 'icons/fred.svg',
    },
    'dhp-anexar-comentario': {
      title: { pt: 'Anexar comentário', en: 'Comment attachment' },
      description: {
        pt: 'Adiciona Citar texto à seleção na conversa ou na prévia de arquivos à direita. Escreva um comentário e o trecho entra na mensagem como anexo, com título derivado do comentário e da seleção; clique no anexo para editar o comentário ou removê-lo.',
        en: 'Adds Quote text to a selection in the chat transcript or the right-sidebar file preview. Write a comment and the passage joins the message as an attachment whose title comes from the comment and the selection; click it to edit the comment or remove it.',
      },
      category: 'conversa', labels: ['citacao', 'anexo', 'comentario'], icon: 'icons/anexar-comentario.svg',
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
  title: { pt: 'dhp — Fred e plugins do teintinu', en: 'dhp — Fred and teintinu plugins' },
  description: {
    pt: 'Plugin único Fred (5 fases) e utilitários para DeepSeek Harness e Antigravity.',
    en: 'Unified Fred (5-phase pipeline) plugin and utilities for DeepSeek Harness and Antigravity.',
  },
  metadata: { categories, labels, sortKeys: {} },
  plugins,
}

const out = path.join(root, 'index.json')
writeFileSync(out, JSON.stringify(index, null, 2) + '\n')
console.log(`${plugins.length} plugins em ${out} (commit ${commit.slice(0, 8)})`)
