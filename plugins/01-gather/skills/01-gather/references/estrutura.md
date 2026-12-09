# Estrutura do repositório

## Raiz

A fase 01-gather fica em uma pasta própria, ao lado das fases seguintes:

```
projeto/
  01-gather/
    AGENTS.md      regras de escrita e gramática
    README.md      o que é o produto, camadas, ordem de leitura
    TODO.md        o que falta no levantamento
    product/       negócio: por quê, escopo, regras, referência
    features/      produto: o que o aplicativo faz
    domain/        mundo: personas, entidades, cenários, casos
    bands/         marca: logomarca, paleta e regras de uso
    index.csv      opcional: identificador, descricao, arquivo
```

Os caminhos abaixo são relativos a `01-gather/`. O plugin procura `01-gather/` dentro da sessão; se a sessão já abre nela, usa a própria pasta.

## Topo de todo arquivo

Todo arquivo, inclusive `README.md`, `AGENTS.md`, `TODO.md` e `bands/`, começa com título e resumo `>`:

````md
# `identificador` ou # título

> o que este arquivo é, em uma frase
````

A prioridade vive no **identificador**, não no arquivo. Cada bloco `# \`id\`` ou `## \`id\`` tem, logo abaixo do título, a descrição e a linha `> Importância: N Prioridade: M`. `produto = prioridade × importância` ordena o trabalho em todas as fases; 0 significa sem prioridade. O padrão é 1 e `req_meta` escreve o que falta.

Linhas começando com `!!`, `@@` ou `##` sem espaço são marcas de revisão: `req_marca` lista e conclui.

## `bands/`

Guarda a marca, não o requisito. Fica fora do mapa da família, do validador e dos cenários.

```
bands/
  README.md      o que a marca representa, arquivos e restrições
  logo.svg       logomarca principal
  logo-mono.svg  versão de uma cor, quando existir
  paleta.md      cores da marca
```

- `paleta.md` tem token, valor, uso e contraste
- imagem tem nome estável e versão legível; não substitua o arquivo sem registrar a decisão
- o que a marca proíbe também fica aqui
- se a marca ainda não existe, a pasta registra a ausência e a pergunta aberta; não invente logo

## `product/`

| Arquivo | Responde |
|---|---|
| `product.md` | o que é, para quem, o que não é, pilares |
| `regras/` | regras de negócio, licença e privacidade |
| `precos.md` | modelo comercial do produto, não preço de integração |

Regra: `product/` não repete comportamento de feature. Ele explica a intenção e o limite.

## `features/`

Uma pasta por família. Dentro dela, um ou mais arquivos.

```
features/
  integracoes/
    integracao-google-maps.md   ← card completo, provedor e custo
  localizar/
    pesquisar-localizacao.md   ← card completo
    demais-buscas.md           ← cards compactos
  planejar/
  navegar/
```

- **card completo** (`#`) quando a feature precisa de tabela, muitas variações ou bordas longas
- **card compacto** (`##`) dentro do arquivo da família no resto
- **integração** é sempre card completo em `features/integracoes/`, porque carrega descrição, url, pricing, licenciamento e features relacionadas; se houver SDK, também as linguagens
- cada família tem `## Mapa da família` com `feature | quem | flags | depende`
- `## fora de escopo` por família impede invenção por analogia

Quando dividir: arquivo acima de ~300 linhas ou ~15 cards, ou assunto claramente distinto. Não crie um arquivo por card por padrão; a exceção é a integração, que ocupa arquivo próprio.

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
- escrever (features sem cenário, cenário sem caso, integração sem pricing ou licenciamento)
- revisar (perguntas abertas, decisões pendentes)

Não use `TODO.md` para plano de projeto, prazo ou prioridade.

## Git

Uma edição coerente = um commit, mensagem `camada: intenção`:

```
features: restringe escopo de comboio
domain: liga casos a cenários
product: explica modelo de negócio
```
