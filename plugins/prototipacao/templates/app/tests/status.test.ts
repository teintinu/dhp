import { describe, expect, test } from 'bun:test'
import { statusOf } from '../src/lib/status'

describe('status de prototipação', () => {
  test('sem arquivo é por fazer', () => {
    expect(statusOf(false, false)).toBe('por-fazer')
  })
  test('com arquivo é prototipado', () => {
    expect(statusOf(true, false)).toBe('prototipado')
  })
  test('aprovado vence o arquivo', () => {
    expect(statusOf(true, true)).toBe('aprovado')
    expect(statusOf(false, true)).toBe('aprovado')
  })
})
