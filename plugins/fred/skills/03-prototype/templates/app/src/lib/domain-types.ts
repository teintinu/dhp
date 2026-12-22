/**
 * Helpers para tipos de domínio da fase 03-prototype (`src/data/types/*.ts`),
 * espelhando `02-architect/<módulo>/types/*.md` com `arktype` + funções auxiliares
 * (`parse`, `format`, `convert`, `options`).
 *
 * Reutilize os tipos definidos aqui em `schema/*.ts`, `queries/*.ts`, `statements/*.ts`,
 * telas/relatórios (`screens/*.tsx`, `reports/*.tsx`) e testes `bun:test`.
 */

import { type } from 'arktype'
import type { ArkSchemaLike } from './memory-db'

export interface DomainTypeOption {
  id: string
  descricao: string
  icone?: string
}

export interface DomainTypeConfig<T, TParseInput = unknown> {
  id: string
  schema: ArkSchemaLike<T>
  parse?: (raw: TParseInput) => unknown
  format?: (value: T, locale?: string) => string
  convert?: (value: T, fromUnit: string, toUnit: string) => T
  options?: readonly DomainTypeOption[]
}

export interface DomainType<T, TParseInput = unknown> extends DomainTypeConfig<T, TParseInput> {
  parseValue(raw: TParseInput): T
  tryParse(raw: TParseInput): { ok: true; value: T } | { ok: false; error: string }
  formatValue(value: T, locale?: string): string
}

export function defineDomainType<T, TParseInput = unknown>(
  config: DomainTypeConfig<T, TParseInput>,
): DomainType<T, TParseInput> {
  const parseValue = (raw: TParseInput): T => {
    const normalized = config.parse ? config.parse(raw) : raw
    const validated = config.schema(normalized)
    if (validated instanceof type.errors) {
      throw new Error(`tipo \`${config.id}\` inválido (arktype): ${validated.summary}`)
    }
    return validated
  }

  const tryParse = (raw: TParseInput): { ok: true; value: T } | { ok: false; error: string } => {
    try {
      return { ok: true, value: parseValue(raw) }
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : String(error) }
    }
  }

  const formatValue = (value: T, locale = 'pt-BR'): string => {
    const validated = config.schema(value)
    if (validated instanceof type.errors) {
      throw new Error(`valor inválido ao formatar \`${config.id}\` (arktype): ${validated.summary}`)
    }
    return config.format ? config.format(validated, locale) : String(validated)
  }

  return {
    ...config,
    parseValue,
    tryParse,
    formatValue,
  }
}
