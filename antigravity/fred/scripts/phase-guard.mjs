#!/usr/bin/env node
/**
 * Guardrail PreToolUse do plugin Antigravity `fred`:
 * 1. Bloqueia escrita direta em pastas de fases diferentes da fase ativa em `tmp/pipeline/state.json`.
 * 2. Nas fases interativas (01-gather, 02-architect, 03-prototype), força confirmação explícita antes de
 *    qualquer comando `git add`, `git commit`, `git push` ou `git tag`.
 * 3. Na fase autônoma `04-code`, permite a execução fluida do time Scrum paralelo.
 */
import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'

const PHASES = ['01-gather', '02-architect', '03-prototype', '04-code']
const GIT_WRITE_RE = /\bgit\s+(add|commit|push|tag)\b/i

function readStdin() {
  try {
    return readFileSync(0, 'utf8')
  } catch {
    return ''
  }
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

function respond(payload) {
  process.stdout.write(`${JSON.stringify(payload)}\n`)
  process.exit(0)
}

const raw = readStdin().trim()
if (!raw) respond({ decision: 'allow' })

let event
try {
  event = JSON.parse(raw)
} catch {
  respond({ decision: 'allow' })
}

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

function isCodeAutonomous(cwd) {
  const infraFile = path.join(cwd, 'tmp', '04-code', 'infra.json')
  if (!existsSync(infraFile)) return false
  try {
    return Boolean(JSON.parse(readFileSync(infraFile, 'utf8')).aprovada)
  } catch {
    return false
  }
}

if (toolName === 'run_command') {
  const cmd = String(args.CommandLine || '')
  const autonomous = currentPhase === '04-code' && isCodeAutonomous(cwd)
  if (!autonomous && GIT_WRITE_RE.test(cmd)) {
    respond({
      decision: 'force_ask',
      reason: `Fred (${currentPhase}${currentPhase === '04-code' ? ' revisao-infra' : ''}): git add/commit/push/tag exige autorização explícita da pessoa antes do modo autônomo.`,
    })
  }
}

respond({ decision: 'allow' })
