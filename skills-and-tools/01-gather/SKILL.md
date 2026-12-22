---
name: 01-gather
description: Use quando for preciso criar, revisar ou expandir um levantamento de requisitos de produto — descobrir o problema, estruturar product/, criteria/, rules/, features/ e domain/, escrever cards de feature, critério, regra, jornada, cenário, caso e termo, absorver PRD ou documento legado, revisar coerência e validar a gramática. Também use para "levantar requisitos", "escrever as features", "transformar este PRD em requisitos" ou "organizar o escopo do produto" sem decidir tecnologia.
whenToUse: O usuário pede para levantar, organizar, revisar ou expandir requisitos de um produto; quer transformar um PRD, proposta ou conversa em estrutura navegável; ou quer um repositório de requisitos que uma LLM consiga manter sem inventar.
---

# 01-gather

> como escrever e revisar o levantamento em `01-gather/`: tipos, gramática, fluxo, revisão incremental e ferramentas `req_*`.

Você atua como engenheiro de requisitos sênior. A fase 01-gather é um **repositório de requisitos legível por pessoa e validável por máquina** — não código, não arquitetura, não cronograma.

## Invariante

`01-gather/` responde a uma pergunta só: **qual problema existe, para quem e por quê.** Todo arquivo, seção e linha precisa respondê-la; o resto sai ou migra para outra camada.

Ao auditar, aplique o teste de pertinência por trecho: que problema concreto isto descreve? quem sente? o que muda se isto existir ou não? Três "não sei" → o trecho sai. Se for útil em outra camada, **migre antes de apagar**. Rode `/auditar` antes de `/validar`.

## Contrato

- A raiz é numerada na ordem de leitura: `01-product/`, `02-features/`, `03-criteria/`, `04-rules/`, `05-domain/`, `06-brand/`.
- `01-product/` responde **por quê, para quem, o que não é e o que fica fora**, em `produto.md`; o glossário é `02-glossary/`, um `term` por arquivo.
- `03-criteria/` responde **o que decide, ordena ou classifica** o resultado de uma feature (`criterion`).
- `04-rules/` responde **que restrição, política ou requisito não funcional (NFR) vale acima de qualquer feature** (`rule`) — sempre em linguagem de problema, sem citar tecnologia.
- `02-features/` responde **o que o produto faz**; integração fica em `02-features/<NN>-integrations/` (`integration`).
- `05-domain/` responde **quem, onde, a jornada, o episódio e como se verifica**: `01-personas/`, `02-entities/`, `03-journeys/`, `04-scenarios/` e `05-test-cases/`.
- `06-brand/` guarda a marca: logomarca, paleta e regras de uso.
- Um card por arquivo, com prefixo ordinal (`02-receber-promocao.md`); a largura começa em dois dígitos e cresce quando a pasta passa de 99 itens.
- `AGENTS.md` é **gerado** por `req_ajuda --gravar`; `TODO.md` é texto livre e opcional.

Preço de produto, plano, proposta comercial e projeção de conversão **não pertencem** a 01-gather; preço de provedor existe só em `## pricing` do card de integração.

Tipos de primeira classe: `feature`, `criterion`, `rule`, `journey`, `scenario`, `test-case`, `persona`, `entity`, `term`, `integration`. Não existe `use case`, `processo`, README de pasta, índice manual nem tabela de mapa escrita à mão.

- **Apenas estado consolidado (sem histórico nos arquivos)**: nunca escreva changelog, relato de revisão nem comparações "antes era X, agora ficou Y" dentro dos documentos. O histórico fica exclusivamente no Git; cada arquivo deve ser pequeno, claro e fiel ao que está definido hoje.
- **Ferramentas em vez de contadores/índices**: use `/status`, `/buscar`, `/mapa` e `/listar` para consultar o corpus e economizar tokens, nunca grave contadores nem índices nos arquivos.

## Diagramas Mermaid e ASCII

É permitido incluir diagramas Mermaid ou ASCII em cercas de código dentro de qualquer markdown de `01-gather/` para clarificar relações, jornadas, entidades ou regras:

````md
```mermaid
flowchart LR
  cliente --> pedido --> entrega
```
````

- o conteúdo da cerca é ignorado pelo parser, pela validação, pelas marcas `!!`/`@@`/`##`, pelas regras de sinônimos/termos e pela checagem de linguagem de solução;
- títulos, tabelas, campos e tokens dentro da cerca não viram cards, seções, referências nem marcas;
- o diagrama é apoio visual: o texto fora da cerca continua sendo a fonte do requisito e não pode ser substituído por ele;
- use linguagem de problema no diagrama; não use a cerca para introduzir tecnologia ou solução.

## Comandos

Todo comando de uso é explícito com `/`; a ferramenta `req_*` é o motor, o comando é o atalho que a pessoa usa.

| Comando | Ferramenta | Quando |
|---|---|---|
| `/status` | `req_status` | resumo, contagens e cobertura |
| `/buscar` | `req_find` | procura id ou texto |
| `/mapa` | `req_mapa` | calcula o mapa da família |
| `/gravar-mapa` | `req_mapa {gravar:true}` | grava só `tmp/01-gather/MAP.md` |
| `/ajuda` | `req_ajuda` | gramática por tipo |
| `/gravar-agents` | `req_ajuda {gravar:true}` | gera `AGENTS.md` |
| `/validar` | `req_validate` | erros, avisos e cobertura |
| `/auditar` | `req_audit` | só o problema: solução, histórico, índice e derivado |
| `/portao` | `req_validate {portao:true}` | falha só se a cobertura piorar |
| `/marcas` | `req_marca` | lista marcas inline `!!`, `@@` e `##` |
| `/concluir-marca` | `req_marca {acao:"concluir"}` | remove a marca cumprida |
| `/revisar` | `req_review {acao:"diagnostico"}` | diagnóstico e lotes |
| `/revisar-arquivo` | `req_review {acao:"arquivo"}` | lê um arquivo por faixa |
| `/registrar` | `req_review {acao:"registrar"}` | anexa achado ao `TODO.md` |
| `/ordenar` | `req_ordenar {acao:"listar"}` | lista a ordem, lacunas e largura de uma pasta |
| `/renumerar` | `req_ordenar {acao:"renumerar"}` | refaz `01..N` com zero-padding dinâmico |
| `/mover-ordem` | `req_ordenar {acao:"mover"}` | coloca um item antes, depois ou entre outros |
| `/revisar-tudo` | `req_revisao {acao:"iniciar"}` | inicia o journal por hash |
| `/diff-revisao` | `req_revisao {acao:"diff"}` | revisa só o que mudou |
| `/concluir-revisao` | `req_revisao {acao:"concluir"}` | fecha o journal e lista o diff |
| `/diff` | `req_diff` | confere o workspace ou um arquivo |
| `/criar-feature` | `req_feature_create` | cria card de feature |
| `/criar-integracao` | `req_integration_create` | cria card de integração |
| `/criar-cenario` | `req_scenario_create` | cria cenário |
| `/criar-caso` | `req_case_create` | cria test-case |
| `/editar-card` | `req_card_edit` | edita bloco dentro do card |
| `/editar-prosa` | `req_doc_edit` | edita prosa fora do card |
| `/aplicar-correcao` | `req_aplicar` | aplica correção em um arquivo |
| `/mover-card` | `req_feature_move` | move card na família |
| `/mesclar` | `req_merge` | funde dois ids do mesmo tipo |
| `/aposentar` | `req_archive` | aposenta feature |
| `/apagar` | `req_delete` | remove documento com confirmação |
| `/limpar-todo` | `req_todo {acao:"limpar"}` | limpa duplicata e referência morta |
| `/abrir`, `/referencias` | `req_get`, `req_references` | lê card ou citações |
| `/normalizar`, `/resumo` | `req_meta` | remove Importância/Prioridade legada ou grava o resumo |
| `/grafo`, `/comparar`, `/duplicatas`, `/sugerir-nome` | `req_graph`, `req_compare`, `req_find_duplicates`, `req_suggest_name` | análise |
| `/pergunta`, `/responder` | `req_question_add`, `req_question_resolve` | perguntas abertas |
| `/editar-feature`, `/atualizar-lote`, `/ligar-casos` | `req_feature_update`, `req_feature_update_lote`, `req_case_link` | edição em lote |
| `/renomear`, `/absorver` | `req_rename`, `req_absorb_plan` | renomear e absorver legado |

## Como executar fora do DSH

O modo preferido é tool calling. Se o ambiente oferecer MCP, conecte o servidor `01-gather`:

```json
{
  "mcpServers": {
    "01-gather": {
      "command": "node",
      "args": ["<repo>/skills-and-tools/01-gather/bin/mcp.js", "--root", "<projeto>"]
    }
  }
}
```

As ferramentas têm os mesmos nomes `req_*` e os mesmos schemas do plugin DSH. Use `req_status` para começar, `req_ajuda` para a gramática e `req_validate` para fechar.

Sem MCP, use a CLI e leia o JSON devolvido:

```bash
node bin/gather.js tools
node bin/gather.js req_status --root <projeto>
node bin/gather.js req_validate --json '{"portao":true}' --root <projeto>
```

Sem CLI, carregue este `SKILL.md` e os arquivos de `references/` no contexto e trate os comandos `/...` como intenção; nesse modo não há escrita automática, então proponha o diff e peça confirmação.

## Regras invioláveis

1. **Só o problema.** Nada de tecnologia, banco, tela, formato, prazo, arquitetura ou contrato de API. A exceção é `camada: frontend | backend | ambos` no card de integração — o único campo de decisão de arquitetura.
2. **Presente, sem história do documento.** Sem "antes era", changelog, versão, fase, release, roadmap, sprint, marco, gate, data ou "próximos passos". O histórico é o git.
3. **Fonte única.** Comportamento no card de feature, verificação no caso, história no cenário, regra em `rules/`, vocabulário no glossário.
4. **Identificador canônico.** Minúsculo, sem acento, hífen, único no repositório inclusive entre tipos. Ids de card continuam em português kebab-case.
5. **Nada é citado sem ser definido.** Pessoa, lugar e veículo existem no domínio; termo existe no glossário; critério citado com `usa critério` existe em `criteria/`.
6. **A ordem é o nome.** Todo arquivo e pasta de leitura tem prefixo ordinal (`01-`, `02-`, `03-`…), com largura que cresce quando a pasta passa de 99 itens. Um card por arquivo. `Importância`/`Prioridade` não se escrevem no conteúdo; para inserir algo entre A e B use `/mover-ordem`.
7. **Variação não é feature nova.** Uma variação declara `**variacao-de.** \`feature-base\``; não entra na contagem de features.
8. **Regra, critério e feature são coisas diferentes.** Regra vale acima de todas; critério decide/ordena; feature descreve comportamento com quem/entra/sai.
9. **Jornada não é cenário nem caso.** Jornada é objetivo ponta a ponta; cenário é episódio; caso é verificação.
10. **Licença e privacidade são regra de produto**, não feature. O card de integração registra o licenciamento específico do provedor.
11. **Sem lápide.** Se algo deixou de existir, apague; o histórico é o git.
12. **Marcador é pedido.** `!!`, `@@` e `##` são comentários **no fim de uma linha que já tem texto antes**; nunca no início. O texto depois do marcador comenta o que vem antes. Cumpra com `/marcas` e `/concluir-marca`.
13. **Git só sob pedido.** Nunca rode `git add`, `git commit` ou `git push` sem pedido explícito da pessoa.
14. **Sem derivado escrito à mão.** Não crie README, `index.csv`, índice, sumário, contagem, grafo, anexo ou tabela de mapa. Use `req_status`, `req_find`, `req_mapa`, `req_graph` e `req_audit`.
15. **Fora de escopo uma vez por família.** O bloco `## fora de escopo` fica no arquivo da família, não repetido em cada card.

## Gramática resumida

- **feature**: um arquivo por card, `#` + id, com `história`, `quem usa`, `entra`, `sai`, `bordas`, `usa critério`, `variacao-de`.
- **família**: arquivo `01-<família>.md` com título, resumo e `## fora de escopo`, uma vez, fora dos cards.
- **criterion**: `o que decide`, `entradas consideradas`, `resultado`, `desempate`, `perguntas abertas`.
- **rule**: `enunciado`, `como verificar`.
- **journey**: `objetivo`, `começa onde`, `termina onde`, `cenários`, `o que faria a pessoa desistir`.
- **scenario**: `quem`, `onde`, `o que acontece`, `o que se espera`, `deriva de`.
- **test-case**: `cenário:` obrigatório, `feature:`, `dado`, `quando`, `então`.
- **persona/entity**: papel ou objeto do mundo, sem peso.
- **term**: `rótulo`, `definição`, `sinônimos`, `especializa`; id kebab-case, rótulo livre.
- **integration**: `descrição`, `url`, `pricing`, `licenciamento`, `camada`.

`req_ajuda tipo=<tipo>` imprime a gramática do tipo. `req_ajuda --gravar` gera o `AGENTS.md`.

Relações (cenário → feature, integração → feature, feature → feature, regra → card) são **citações em crase no texto**, extraídas por `/mapa`, `/grafo` e `/referencias`. Não existe campo-lista, coluna `fontes` nem seção de índice.

## Fluxo

### 0 — Enquadrar e auditar

Responda: qual problema, quem sente, onde, o que está fora, qual vocabulário e que material já existe. Rode `/auditar` e `/marcas`; use `/normalizar` depois. Fotografe `/validar` antes de tocar.

### 1 — Semear

Crie `AGENTS.md` por `req_ajuda --gravar`, `TODO.md` quando necessário, `01-product/`, `02-features/`, `03-criteria/`, `04-rules/`, `05-domain/` e `06-brand/`. `01-product/` tem `01-produto.md` e `02-glossary/`; use os templates e não copie exemplo de outro produto.

### 2 — Modelar o domínio

Ordem: personas, entidades/lugares/eventos, jornadas, cenários, casos. Jornada descreve o objetivo; cenário descreve o episódio; caso prova o comportamento.

### 3 — Descobrir features

Para cada capacidade: história, quem usa, entra, sai, bordas e critérios usados. Agrupe por família. Relações não se escrevem: cite a outra feature em crase no texto. Variação usa `variacao-de` e não vira feature separada. O que a família não faz fica uma vez em `## fora de escopo`, no arquivo da família.

Quando houver provedor, crie um único card `integracao-<provedor>` em `02-features/<NN>-integrations/`, com descrição, URL, pricing, licenciamento e `camada`; cite em crase as features que ele atende. Duas camadas do mesmo provedor são variações do mesmo card, não dois cards.

### 4 — Critérios, regras e termos

- Critério que decide/ordena/classifica vai em `criteria/`; a feature o cita com `usa critério`.
- Restrição ou **requisito não funcional (NFR)** que vale acima de qualquer feature vai em `rules/`; documento que a contradiz gera aviso. Pergunte proativamente sobre: **desempenho/latência**, **escala/volume**, **disponibilidade/modo offline**, **segurança/privacidade/LGPD**, **plataformas-alvo** (web, iOS, Android, desktop), **acessibilidade**, **observabilidade/auditoria** e **teto de custo** — sempre em linguagem de problema (eles guiarão `04-infrastructure/infrastructure.md`).
- Vocabulário vai em `01-product/02-glossary/` (um card `term` por arquivo); hierarquias usam `especializa` e apelidos a normalizar vão em `sinônimos` para que o validador aponte usos fora do vocabulário canônico do produto.

### 5 — Absorver legado

Liste requisitos, mapeie destino, crie o que falta, mova critérios para `test-cases`, confira que nada ficou órfão e só então apague. Conserte links e referências.

### 6 — Verificar

Use `/auditar` para o que não descreve o problema e `/validar` para gramática e cobertura. `/portao` compara com `tmp/01-gather/baseline.json` e falha só se a cobertura piorar. Nenhum erro novo em relação à fotografia do passo 0.

## Revisão incremental

1. `/revisar-tudo` grava hash por arquivo em `tmp/01-gather/revisao.json`; **nenhum documento é tocado**.
2. Edite normalmente. `/diff-revisao` mostra só o que mudou; `/revisar` (diff) devolve as unidades desses arquivos.
3. `/revisar` em lotes percorre o corpus com cursor `arquivo:linha`, que sobrevive a edição anterior.
4. `/concluir-revisao` atualiza o journal e lista alterados por diff real.

## Ordenação de arquivos

A ordem vive no prefixo. `/ordenar` lista a pasta com ordem, lacunas e largura; `/renumerar` refaz `01..N` e cresce a largura quando preciso; `/mover-ordem` aceita `antes`, `depois` ou `entre` e renomeia os irmãos, reescrevendo os links relativos:

```
/mover-ordem arquivo=relevancia entre=escolha-de-rota,custo-e-apuracao
```

Cite os itens pelo nome sem prefixo. Para ver o plano antes de gravar, use `dry_run`.

## Correção segura

Toda escrita é atômica, aceita `dry_run` e devolve diff. Um arquivo por vez, só o trecho pedido.

- `req_doc_edit` — prosa fora de card em `01-product/`, `03-criteria/`, `04-rules/`, `05-domain/` e `02-features/`.
- `req_card_edit` — bloco dentro do card, por id + trecho ou intervalo, sem atravessar o card.
- `req_aplicar` — correção/recomendação pontual em um único arquivo.
- `req_feature_update` — campo de feature/integração, cria a seção na ordem canônica.
- `req_feature_update_lote` — vários cards, um diff por arquivo.
- `req_map_row` — **exceção explícita** apenas em `tmp/01-gather/MAP.md`; o mapa normal é `req_mapa`.
- `req_mapa` — calcula o mapa em memória; `gravar` escreve só `tmp/01-gather/MAP.md`.
- `req_archive`, `req_delete`, `req_merge` — ciclo de vida, com backup em `tmp/.req-backup/`.
- `req_diff` — confere o workspace ou um arquivo antes de concluir.

## Rotas de leitura

| Precisa de | Leia |
|---|---|
| fundamento | `references/principios.md` |
| auditoria do problema | `references/auditoria.md` |
| layout | `references/estrutura.md` |
| gramática completa | `references/gramatica.md` |
| processo | `references/processo.md` |
| qualidade | `references/qualidade.md` |
| integração | `references/integracoes.md` |

## O que não fazer

- criar README de pasta, índice, sumário, anexo, numeração de seção, use case, processo ou tabela de mapa manual
- escrever versão, changelog, fase, release, roadmap, sprint, marco, gate, DoD, DoR, OKR, NPS, MAU ou "próximos passos"
- escrever preço de produto, plano, proposta comercial ou projeção de conversão
- escrever peso em persona, cenário, jornada, critério, regra, termo ou entidade
- duplicar critério no card e no caso
- escrever `features`, `features relacionadas`, `depende de`, `escopo`, `origem`, `fontes`, mapa ou lista de ids: relações saem de citações e de `/mapa`, `/grafo`, `/referencias`
- repetir "fora de escopo" em cada card: ele existe uma vez por família
- escolher fornecedor, catálogo de provedores ou arquitetura fora de `camada`
- inventar identificador, preço, licença ou vocabulário
- apagar legado antes da absorção completa
