# Testes de Regras de Negócio em Gherkin + `bun:test`

> especificação executável independente de linguagem alvo.

## Objetivo

Os testes da fase `03-prototype` **nunca testam software implementado**. Eles documentam e validam:
- regras de negócio (`01-gather/04-rules/`);
- critérios de decisão/ordenação (`01-gather/03-criteria/`);
- permissões por papel (`02-architect/*/roles/`);
- transições e invariantes de processos BPM (`02-architect/*/processes/`).

Como `04-code/` pode ser implementado em Swift, Kotlin, Rust, Go ou TypeScript, os cenários Gherkin (`.feature`) funcionam como **documentação universal**, enquanto os arquivos `tests/*.test.ts` em `bun:test` garantem que os cenários, papéis e o motor BPM simulado são internamente consistentes.

## Exemplo de `src/data/features/<id>.feature`

```gherkin
@arch:processar-pedido @gather:sem-venda-negativa
Feature: Validação de valor e permissão na abertura de pedido

  Scenario: Bloqueia pedido com valor negativo
    Given o papel "cliente" no cenário "pedido-inicial"
    When tenta iniciar o processo "processar-pedido" com valorTotal -10
    Then a regra "sem-venda-negativa" bloqueia a operação

  Scenario: Papel sem permissão não aprova processo
    Given o papel "visitante" no cenário "pedido-inicial"
    When tenta executar o statement "aprovar-pedido"
    Then a permissão é negada pelo papel "visitante"
```

## Exemplo de `src/data/tests/<id>.test.ts`

```ts
// @arch processar-pedido cliente
// @gather sem-venda-negativa
import { describe, expect, test } from 'bun:test'
import { createBpmEngine } from '../../lib/bpm'

describe('regra sem-venda-negativa e permissões', () => {
  test('impede valor negativo ao iniciar processo', () => {
    const bpm = createBpmEngine()
    expect(() => bpm.assertRule('sem-venda-negativa', { valorTotal: -10 })).toThrow()
  })
})
```
