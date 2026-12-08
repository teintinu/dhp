#!/usr/bin/env node
import { readFileSync, existsSync } from 'node:fs'
import path from 'node:path'

const root = path.resolve(new URL('..', import.meta.url).pathname)
const index = JSON.parse(readFileSync(path.join(root, 'index.json'), 'utf8'))
const errors = []
if (index.format !== 1) errors.push('format deve ser 1')
if (!index.title) errors.push('title ausente')
if (!Array.isArray(index.plugins) || index.plugins.length === 0) errors.push('plugins vazio')
const names = new Set()
for (const p of index.plugins ?? []) {
  if (!p.name) errors.push('plugin sem name')
  if (names.has(p.name)) errors.push(`plugin duplicado: ${p.name}`)
  names.add(p.name)
  if (!Array.isArray(p.versions) || !p.versions.length) errors.push(`${p.name}: sem versões`)
  for (const v of p.versions ?? []) {
    if (!/^\d+\.\d+\.\d+/.test(v.version || '')) errors.push(`${p.name}: versão inválida`)
    if (v.source?.type !== 'git') errors.push(`${p.name}: fonte deve ser git`)
    if (!/^[0-9a-f]{40}$/.test(v.source?.commit || '')) errors.push(`${p.name}: commit inválido`)
    if (!v.source?.path) errors.push(`${p.name}: path ausente`)
  }
  if (p.icon) {
    const dir = p.name.split('/')[1]?.replace(/^dhp-/, '')
    const fromPackage = path.join(root, 'plugins', dir || '', 'icon.svg')
    if (!existsSync(fromPackage) && !existsSync(path.join(root, p.icon))) errors.push(`${p.name}: ícone ausente`)
  }
}
if (errors.length) { console.error(errors.join('\n')); process.exit(1) }
console.log(`ok: ${index.plugins.length} plugins, índice válido`)
