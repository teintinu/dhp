#!/usr/bin/env node
/**
 * Guardrail PreToolUse do plugin Antigravity `fred`:
 * 1. Bloqueia escrita direta em pastas de fases diferentes da fase ativa em `tmp/pipeline/state.json`.
 * 2. Nas fases interativas (01-gather, 02-architect, 03-prototype, 04-infrastructure), força confirmação
 *    explícita antes de qualquer comando `git add`, `git commit`, `git push` ou `git tag`.
 * 3. Na fase autônoma `05-code`, libera worktrees/branches, `git add`, `git commit`, `git tag` e
 *    `git push` para branches de feature/PR, mas BLOQUEIA (`deny`) `git push` direto para `main`/`master`
 *    (sempre criar o PR e aplicar/mergear o PR para registrar cada mudança no histórico do GitHub).
 */
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'

const PHASES = ['01-gather', '02-architect', '03-prototype', '04-infrastructure', '05-code']
const GIT_WRITE_RE = /\bgit\s+(?:-C\s+\S+\s+)?(add|commit|push|tag)\b/i

function readStdin() {
  try { return readFileSync(0, 'utf8') } catch { return '' }
}

function activePhase(cwd) {
  const stateFile = path.join(cwd, 'tmp', 'pipeline', 'state.json')
  if (!existsSync(stateFile)) return '01-gather'
  try {
    const data = JSON.parse(readFileSync(stateFile, 'utf8'))
    return PHASES.includes(data.faseAtual) ? data.faseAtual : '01-gather'
  } catch {
    return '01-gather'
  }
}

function phaseOfFilePath(targetPath) {
  if (!targetPath) return null
  const norm = String(targetPath).replace(/\\/g, '/')
  for (const phase of PHASES) {
    if (norm.includes(`/${phase}/`) || norm.startsWith(`${phase}/`)) return phase
  }
  return null
}

function currentGitBranch(cwd) {
  try {
    const branch = execFileSync('git', ['rev-parse', '--abbrev-ref', 'HEAD'], { cwd, stdio: ['ignore', 'pipe', 'ignore'] }).toString('utf8').trim()
    if (branch && branch !== 'HEAD') return branch
  } catch {}
  try {
    return execFileSync('git', ['symbolic-ref', '--short', 'HEAD'], { cwd, stdio: ['ignore', 'pipe', 'ignore'] }).toString('utf8').trim()
  } catch {
    return ''
  }
}

function isProtectedRef(token, cwd) {
  const clean = String(token || '').replace(/^['"]|['"]$/g, '').replace(/^\+/, '')
  const dest = clean.includes(':') ? clean.split(':').pop() : clean
  if (/^(HEAD|@)$/i.test(dest)) {
    return /^(main|master)$/i.test(currentGitBranch(cwd))
  }
  return /^(refs\/heads\/)?(main|master)$/i.test(dest)
}

function isDirectPushToProtectedBranch(cmd, cwd) {
  const segments = String(cmd || '').split(/(?:&&|\|\||;|\|)/)
  for (const seg of segments) {
    const match = /\bgit\b[\s\S]*?\bpush\b(.*)$/i.exec(seg)
    if (!match) continue
    const tokens = match[1].trim().split(/\s+/).filter(Boolean)
    let isTagsOnly = false
    const positionals = []
    for (let i = 0; i < tokens.length; i++) {
      const t = tokens[i]
      if (t === '--tags') { isTagsOnly = true; continue }
      if (t === '--all' || t === '--mirror') return true
      if (/^--(repo|receive-pack|exec|push-option|signed|force-with-lease)$/.test(t)) { i++; continue }
      if (t.startsWith('-')) continue
      positionals.push(t)
    }
    if (isTagsOnly && positionals.length <= 1) continue
    // Se algum argumento (refspec/branch) aponta para main/master, bloqueia
    if (positionals.slice(1).some((token) => isProtectedRef(token, cwd))) return true
    if (positionals.length === 1 && isProtectedRef(positionals[0], cwd)) return true
    // Push sem refspec explícito enquanto o HEAD local está em main/master
    if (positionals.length <= 1) {
      const branch = currentGitBranch(cwd)
      if (/^(main|master)$/i.test(branch)) return true
    }
  }
  return false
}

function respond(payload) {
  process.stdout.write(`${JSON.stringify(payload)}\n`)
  process.exit(0)
}

const raw = readStdin().trim()
if (!raw) respond({ decision: 'allow' })

let event
try { event = JSON.parse(raw) } catch { respond({ decision: 'allow' }) }

const toolName = event?.toolCall?.name || ''
const args = event?.toolCall?.args || {}
const cwd = args.Cwd || event?.cwd || process.cwd()
const currentPhase = activePhase(cwd)

if (toolName === 'write_to_file' || toolName === 'replace_file_content') {
  const target = args.TargetFile || args.target_file || ''
  const targetPhase = phaseOfFilePath(target)
  if (targetPhase && targetPhase !== currentPhase) {
    respond({
      decision: 'deny',
      reason: `Fred trava de fase (${currentPhase}): não é permitido alterar arquivos em \`${targetPhase}/\` fora dessa fase. Use /avancar ou /reabrir-fase.`,
    })
  }
}

if (toolName === 'run_command') {
  const cmd = String(args.CommandLine || '')
  if (currentPhase === '05-code') {
    if (isDirectPushToProtectedBranch(cmd, cwd)) {
      respond({
        decision: 'deny',
        reason: 'Fred (05-code): push direto para main/master é bloqueado. Envie para uma branch de feature/release e crie e aplique/mergee o PR para registrar a mudança no histórico do GitHub.',
      })
    }
  } else if (GIT_WRITE_RE.test(cmd)) {
    respond({
      decision: 'force_ask',
      reason: `Fred (${currentPhase}): git add/commit/push/tag exige autorização explícita da pessoa. Na fase 05-code o time é independente em branches/worktrees, sempre criando e aplicando/mergeando o PR.`,
    })
  }
}

respond({ decision: 'allow' })
