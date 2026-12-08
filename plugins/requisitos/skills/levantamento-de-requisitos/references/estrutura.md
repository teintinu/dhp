# Estrutura do repositório

## Raiz

```
AGENTS.md      regras de escrita e gramática
README.md      o que é o produto, camadas, ordem de leitura
TODO.md        o que falta no levantamento
product/       negócio: por quê, escopo, regras, referência
features/      produto: o que o aplicativo faz
domain/        mundo: personas, entidades, cenários, casos
index.csv      opcional: identificador, descricao, arquivo
```

## `product/`

| Arquivo | Responde |
|---|---|
| `product.md` | o que é, para quem, o que não é, pilares |
| `regras/` | regras de negócio que valem em qualquer feature |
| `provedores/` | referência de fontes externas, custo, licença |
| `precos.md` | modelo comercial, quando existir |

Regra: `product/` não repete comportamento de feature. Ele explica a intenção e o limite.

## `features/`

Uma pasta por família. Dentro dela, um ou mais arquivos.

```
features/
  localizar/
    pesquisar-localizacao.md   ← card completo
    demais-buscas.md           ← cards compactos
  planejar/
  navegar/
```

- **card completo** (`#`) quando a feature precisa de tabela, muitas variações ou bordas longas
- **card compacto** (`##`) dentro do arquivo da família no resto
- cada família tem `## Mapa da família` com `feature | quem | fontes | flags | depende`
- `## Fora de escopo` por família impede invenção por analogia

Quando dividir: arquivo acima de ~300 linhas ou ~15 cards, ou assunto claramente distinto. Não crie um arquivo por card por padrão.

## `domain/`

```
domain/
  personas/      quem + README com tabela
  entities/      lugares, veículos, trechos + README
  cenarios/      histórias concretas
  test-cases/    verificação por tema
```

- persona tem arquivo próprio quando é central; caso contrário entra na tabela
- entidade tem tabela por tipo
- cenário tem uma história por seção
- caso tem um comportamento por seção

## `README.md`

Ordem de leitura em três camadas, sem contador e sem inventário. Explica o que é o produto em uma página.

## `AGENTS.md`

Constituição. Seções recomendadas:

0. contexto (quem escreve, com o que, para quê)
1. presente
2. regra de ouro
3. camadas
4. identificadores
5. gramática
6. o que o validador confere
7. checklists
8. estilo
9. o que não fazer
10. git

## `TODO.md`

Lista de pendências do levantamento, em três blocos:

- absorver (material legado que resta)
- escrever (features sem cenário, cenário sem caso)
- revisar (perguntas abertas, decisões pendentes)

Não use `TODO.md` para plano de projeto, prazo ou prioridade.

## Git

Uma edição coerente = um commit, mensagem `camada: intenção`:

```
features: restringe escopo de comboio
domain: liga casos a cenários
product: explica modelo de negócio
```
