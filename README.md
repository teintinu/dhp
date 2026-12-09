# dhp

Plugins para o [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness).

Cada plugin é um bundle independente. O índice de market fica na raiz e é publicado pelo GitHub Pages:

```
https://teintinu.github.io/dhp/index.json
```


## Instalar

1. No DSH, abra **Plugins → Discover**.
2. **Add index source** e cole a URL acima.
3. Escolha o plugin e clique em **Install**.

Sem npm, sem clone: o índice aponta para commits deste repositório com o `path` de cada plugin.

## Plugins

| Plugin | O que faz |
|---|---|
| [`@teintinu/dhp-01-gather`](plugins/01-gather) | fase **01-gather**: levantamento de requisitos em `01-gather/`, com índice em memória, validação de gramática, revisão geral em lotes, ferramentas que editam cards, cenários, casos e mapas, resumo `>` e prioridade/importância por arquivo, prompts executáveis (`!!`, `@@`, `##`) e contadores de pendências e TODOs no canto da página |
| [`@teintinu/dhp-02-architect`](plugins/02-architect) | fase **02-architect**: lê o levantamento e mantém os módulos e artefatos conceituais da solução em `02-architect/` — processos, comandos, eventos, queries, entidades, tipos, papéis, ui, config e widgets em markdown, com índice no README, campos tipados e validados, validação, grafo e prompts executáveis |
| [`@teintinu/dhp-off-peak`](plugins/off-peak) | aviso da tarifa de pico da API DeepSeek e pausa automática do trabalho do modelo até o horário fora de pico |
| [`@teintinu/dhp-prototipacao`](plugins/prototipacao) | preset **Prototipação**: gera roles, cenários, testes, serviços, telas e componentes a partir do levantamento, no submodule de prototipação |
| [`@teintinu/dhp-anexar-comentario`](plugins/anexar-comentario) | cita um trecho do arquivo aberto com um comentário e o anexa à mensagem, com edição e remoção pelo próprio anexo |

## Estrutura

```
plugins/<nome>/     bundle instalável (package.json + cordis.patch.yml)
icons/              ícones servidos pelo índice
scripts/            geração e verificação do índice
index.json          market index formato 1 (gerado)
```

## Desenvolvimento

```bash
node scripts/gerar-market.mjs       # gera index.json com o commit atual
node scripts/verificar-market.mjs   # valida o índice
node --check plugins/01-gather/index.js
```

O índice é gerado no deploy do Pages e não é versionado; os ícones saem do próprio pacote de cada plugin.

## Licença

MIT.
