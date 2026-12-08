---
name: prototipacao
description: Formatos dos esboços de prototipação do Pêquab — role, cenário, teste, serviço, tela e componente — gerados a partir do levantamento.
---

# Prototipação

O objetivo é **esboçar**, não implementar. Dados fake, sem autenticação, sem banco real, sem produção.

## Antes de gerar

1. Leia o identificador no levantamento com `req_get` ou `proto_requirements`.
2. Veja o que já existe com `proto_read`.
3. Gere o artefato e grave com `proto_write`.
4. Diga o caminho e o que ficou de fora.

## Role

`src/data/roles/<id>.yml`

```yaml
id: passageiro
nome: Passageiro
features:
  - pesquisar-localizacao
  - planejar-rota
desligadas:
  - criar-comboio
```

Role é um tipo de pessoa do protótipo. `features` liga, `desligadas` desliga. Use os identificadores do levantamento, não invente.

## Cenário

`src/data/scenarios/<id>.yml` — snapshot do banco fake.

```yaml
id: maria-planeja-umuarama-niteroi
features:
  - pesquisar-localizacao
  - planejar-rota
data:
  pessoa:
    nome: Maria
    veiculo: mg4-urban-54kw
  lugares:
    - nome: Praia das Fontes
      cidade: Beberibe
      uf: CE
      distancia_km: 1180
  viagem:
    origem: Umuarama
    destino: Niterói
    distancia_km: 1180
    pedagio: 84
    custo_previsto: 780
    custo_apurado: 742
  despesas:
    - tipo: recarga
      valor: 320
      lastro: alta
  rota:
    tempo_horas: 15.2
    paradas: 3
```

O cenário é a fonte do backend fake (`/api/scenarios/:id`). Mantenha os campos que a tela usa.

## Teste

`src/data/tests/<id>.ts` — teste Bun do caso correspondente.

```ts
import { describe, expect, test } from 'bun:test'

describe('caso-gasto-em-tres-toques', () => {
  test('registra o gasto em três toques', () => {
    expect(3).toBe(3)
  })
})
```

Use o `caso-*` do levantamento como nome e cubra o `então` observável. O teste pode ser um esboço: o importante é declarar o comportamento esperado.

## Serviço

`src/data/services/<id>.ts` — serviço de negócio no estilo SOA.

```ts
export interface Product {
  viagem: Service
  custo: Service
  localizar: Service
}

export interface Service {
  repo: Repository
}

export interface Repository {
  find(sql: string, params?: unknown[]): Promise<unknown[]>
  insert(table: string, values: Record<string, unknown>): Promise<void>
  update(table: string, values: Record<string, unknown>, where: string): Promise<void>
  delete(table: string, where: string): Promise<void>
}

export async function fecharViagem(product: Product, service: Service, viagemId: string) {
  const [viagem] = await service.repo.find('select * from viagens where id = ?', [viagemId])
  return { viagem }
}
```

Regras:

- primeiro argumento sempre `product: Product`, com acesso aos serviços do produto
- segundo argumento sempre `service: Service`, com o repositório interno (SQL)
- toda função de negócio recebe os dois e devolve dado simples
- inclua teste Bun no mesmo identificador em `tests/`, cobrindo o caso do levantamento

## Tela

`src/data/screens/<id>.tsx` — esboço de tela adicional.

```tsx
export default function TelaPrincipal() {
  return <main>Tela principal</main>
}
```

A tela `principal` já existe no app. Telas novas são esboço de código; o app mostra o arquivo e, quando integrada, renderiza no iframe.

## Componente

`src/data/components/<id>.tsx` — componente reutilizável.

```tsx
export default function PesquisarLocalizacao() {
  return <input placeholder="Para onde você vai?" />
}
```

Sem dependência externa; CSS pode ser inline ou classe simples. Um componente por identificador, nomeados pelo que fazem.

## Configuração

`prototyping.config.json` guarda tamanho do iframe, cenário e caso selecionados e aprovações. Use `proto_config` para alterar e `proto_approve` para aprovar.

## Proibido

- editar `features/`, `domain/`, `product/` do repositório principal
- criar backend real, banco, autenticação ou rede externa
- prometer que o esboço é a implementação
