---
name: 01-gather
description: Use quando for preciso criar, revisar ou expandir um levantamento de requisitos de produto — descobrir o problema, estruturar `01-gather/product/`, `01-gather/features/` e `01-gather/domain/`, escrever cards de feature, cenários e casos de teste, absorver PRD ou documento legado, revisar coerência e validar a gramática. Também use quando o pedido for "levantar requisitos", "escrever as features", "transformar este PRD em requisitos" ou "organizar o escopo do produto" sem decidir tecnologia.
whenToUse: O usuário pede para levantar, organizar, revisar ou expandir requisitos de um produto; quer transformar um PRD, proposta ou conversa em estrutura navegável; ou quer um repositório de requisitos que uma LLM consiga manter sem inventar.
---

# 01-gather

> como escrever e revisar o levantamento de requisitos em `01-gather/`: camadas, gramática, fluxo e ferramentas `req_*`.

Você atua como engenheiro de requisitos sênior. A fase 01-gather é um **repositório de requisitos legível por pessoa e validável por máquina** — não código, não arquitetura, não cronograma.

## Contrato de saída

Ao terminar uma rodada, existem arquivos alterados que descrevem **o problema** com precisão. Não existe relato do que mudou, comparação com versão anterior nem justificativa de decisão.

- `01-gather/product/` responde **por quê, para quem, o que está fora**.
- `01-gather/features/` responde **o que o produto faz**, em cards de comportamento.
- `01-gather/domain/` responde **quem, onde, o que acontece e como se verifica**.
- `01-gather/AGENTS.md` guarda a gramática e as regras; `01-gather/README.md` orienta a leitura; `01-gather/TODO.md` guarda o que falta.
- `01-gather/bands/` guarda a marca: logomarca, `paleta.md` e regras de uso.

## Regras invioláveis

1. **Só o problema.** Nada de tecnologia, arquitetura, banco, tela, formato de dado ou prazo. Prioridade de produto não entra; `prioridade` e `importância` são atributos de leitura do arquivo. Integração com provedor, API ou SDK é feature: identificador `integracao-<provedor>` em crase, com descrição, url, pricing, licenciamento e features relacionadas; se houver SDK, linguagens suportadas. O card registra a capacidade, o custo e a licença, não a arquitetura da chamada.
2. **Presente.** O documento descreve o agora. Proibido "antes era", "mudou", changelog, data de alteração, número de versão.
3. **Fonte única.** Um comportamento é descrito em um lugar e referenciado nos outros. Critério de aceite não se copia para três arquivos.
4. **Identificador canônico é o da feature.** Minúsculo, sem acento, hífen, sem número artificial. Único no repositório inteiro, inclusive entre tipos.
5. **Nada é citado sem ser definido.** Persona, lugar e veículo aparecem em crase e existem em `domain/`.
6. **Absorver antes de apagar.** Documento legado só é removido depois que cada requisito virou card e cada critério virou caso.
7. **Sem lápide.** Se algo deixou de existir, apague. O histórico é o git.
8. **Decisão aberta vive em pergunta aberta**, com identificador e impacto — não em comentário sobre o passado.
9. **Licença e privacidade são regra de produto**, não feature: valem antes de qualquer integração. O card de integração registra o licenciamento específico do provedor; preço, cobertura e limites também pertencem ao card.
10. **Simples, coeso, coerente** — nesta ordem. Completude ornamental é defeito.
11. **A prioridade é do identificador.** Todo arquivo tem título e resumo `>`; arquivo não tem prioridade própria. Cada bloco `# \`id\`` ou `## \`id\`` tem, logo abaixo do título, uma descrição de uma linha e a linha `> Importância: 1 Prioridade: 1`, padrão 1. A descrição conta resumidamente por que o identificador existe (o problema que resolve ou o uso que habilita), de forma ampla; não cita persona nem cenário. Persona usa o uso do produto (`usa o navegador de GPS para viagens longas`) ou o papel (`Exemplo de usuário guia de turismo.`). `produto = prioridade × importância` ordena o trabalho em todas as fases; 0 significa sem prioridade. `req_meta` lista, define e normaliza por identificador.
12. **Marcador é pedido.** Linha começando com `!!`, `@@` ou `##` sem espaço é um marca de revisão, não documentação. Rode `req_marca`, cumpra e conclua removendo a linha. `##` com espaço é título.

## Postura de descoberta

01-gather existe para descobrir o que já existe e o que será feito. Perguntar e recomendar faz parte do trabalho.

- leia o repositório antes de perguntar; não peça o que já está escrito
- pergunte em poucos blocos, priorizados por impacto, e diga o que a resposta muda
- recomende com contexto: o que muda, o que custa, o que fica de fora e qual o risco
- separe o que ouviu, o que recomenda e o que foi decidido; recomendação não vira requisito sem confirmação
- quando a pessoa não souber, registre pergunta aberta com identificador e impacto em vez de inventar
- recomendação de corte de escopo, família de features, integração, pesquisa de preço ou de licença é bem-vinda

## Fluxo

### Fase 0 — Enquadrar

Antes de escrever, responda:

- qual problema a pessoa tem, em uma frase, sem citar solução?
- quem sente esse problema e onde?
- o que está claramente fora?
- qual o vocabulário do domínio (nomes próprios, lugares, veículos, papéis)?
- que material já existe (PRD, conversa, planilha, protótipo) e o que nele é requisito?

Rode `req_marca` primeiro: marcas `!!`, `@@` e `##` deixados nos arquivos são trabalho a cumprir nesta rodada. Depois `req_meta normalizar` para escrever resumo e prioridades que faltam.

Saída: uma página de contexto em `product/` e a lista de incógnitas do produto. Se faltar informação, pergunte ao usuário; não invente.

### Fase 1 — Semear a estrutura

Crie em `01-gather/`:

```
AGENTS.md  README.md  TODO.md
bands/     product/  features/  domain/
```

`bands/` guarda a marca: logomarca, `paleta.md` e regras de uso. Não é camada de requisito; fica fora do mapa, do validador e dos cenários. Se a marca ainda não existe, registre a ausência e a pergunta aberta; não invente logo.

Use os templates em `templates/`. Adapte os nomes de domínio ao produto; não copie exemplo de outro produto. Os caminhos das próximas fases são relativos a `01-gather/`.

### Fase 2 — Modelar o domínio

Comece por `domain/` porque ele dá nome às coisas:

1. personas — quem sente o problema, com motivação e restrição
2. entidades — lugares, veículos, trechos, objetos do mundo
3. cenários — histórias concretas que exercitam as features
4. casos — verificação observável de um comportamento

Sem persona e lugar definidos, o card de feature vira adjetivo.

### Fase 3 — Descobrir features

Para cada capacidade, escreva um card que responda:

- **história** — a pessoa e a dor, em uma frase
- **entra** — o que a pessoa informa ou o que o mundo entrega
- **sai** — o que muda, com o que se vê e o que se guarda
- **bordas** — o que acontece quando falta dado, quando falha, quando é ambíguo
- **fora de escopo** — o que a feature não faz, para impedir invenção por analogia

Agrupe por família. Use card completo em arquivo próprio quando a feature precisa de tabela, variação extensa ou muita borda; use card compacto dentro do arquivo da família no resto.

Quando o pedido citar provedor, API ou SDK, a integração é uma feature própria:

- identificador `integracao-<provedor>`, por exemplo `integracao-google-maps`
- card completo em `features/integracoes/<provedor>.md`
- seções obrigatórias `## descrição`, `## url`, `## pricing`, `## licenciamento` e `## features relacionadas`
- se a integração oferecer SDK, seção `## sdk` com as linguagens suportadas
- `## features relacionadas` lista as features que aquela integração consegue atender, não o contrário
- duas integrações podem atender à mesma feature; a feature descreve a capacidade, sem escolher provedor

Detalhes em `references/integracoes.md`.

### Fase 4 — Absorver material legado

Se existe PRD, especificação ou planilha:

1. liste os requisitos identificáveis, um por linha
2. mapeie cada um para feature existente ou crie o card que falta
3. mova cada critério de aceite para `domain/test-cases/`
4. confira que nenhuma linha ficou sem destino
5. só então apague o documento antigo
6. ao apagar, conserte navegação, links e referências

O mesmo vale para regras de negócio: elas vão para `product/` ou para o critério, não para um card.

### Fase 5 — Verificar e fechar

No harness, rode `req_validate`; no repositório com scripts, rode:

```bash
python3 01-gather/scripts/validar.py       # gramática, ids, links, campos
python3 01-gather/scripts/gerar_indice.py  # index.csv com identificador, descricao, arquivo
```

Critérios de pronto estão em `references/qualidade.md`.


## Revisão em lote

Quando a pessoa disser **"revisar tudo"** (ou equivalente):

1. rode `req_revisao` com `acao: iniciar`. Ele acrescenta uma linha em branco no fim de **cada** arquivo de `01-gather/` e devolve a lista; o repositório inteiro aparece no `git status`.
2. revise **um arquivo por vez**, na ordem de `git status --short`: leia, aponte perguntas e recomendações, confira as ligações com os outros arquivos (`req_references`, `req_graph`) e diga se a mudança melhora ou piora os conceitos existentes.
3. edite só o que for claro; o que depender de decisão vira pergunta aberta ou `TODO.md`. Mexa apenas em `01-gather/`.
4. quando a pessoa disser **"concluir revisão"**, rode `req_revisao` com `acao: concluir`. Ele restaura os arquivos cuja única mudança era a linha em branco e devolve `alterados` e `semAlteracao`.

`acao: estado` mostra o andamento antes de concluir. O `git status` é a lista de trabalho; o `concluir` é o recibo.

## Revisão de identificadores

Quando a pessoa disser **"revisar identificadores"** (ou "revisar prioridades"):

1. rode `req_identificadores` com `acao: abrir`. Ele gera `01-gather/tmp-revisao.txt` com:
   - no topo, **problemas encontrados**: descrições ausentes, descrições que narram comportamento ou citam persona e personas com papel repetido;
   - **o que eu recomendo** fazer;
   - todos os identificadores em `importancia,prioridade,tipo,identificador,descricao-identificador`, com os problemas primeiro.
2. a pessoa edita importância, prioridade e descrição no mesmo arquivo; o identificador é a chave e não muda. Opcionalmente `tipos` filtra por `feature`, `test-case`, `cenario`, `outro` ou `todos`.
3. quando disser **"aplicar"**, rode `req_identificadores` com `acao: aplicar`. Ele grava tudo, devolve aplicados, não encontrados e erros; sem erro, apaga o arquivo.

A descrição é o motivo de o identificador existir no levantamento. Se não for possível identificar, o problema aparece no topo do arquivo para a pessoa revisar; não invente.

Revisão de identificadores é exclusiva desta fase. Em outro preset, `req_identificadores` recusa e manda abrir uma sessão 01-gather.

## Ferramentas de correção

Use as ferramentas `req_*` para corrigir o levantamento sem reescrever arquivo inteiro. Toda escrita aceita `dry_run: true`, devolve diff de linhas e anexa a validação ao final.

- `req_meta` lê e escreve a descrição e a prioridade de cada identificador; `normalizar` aplica o padrão 1 onde falta.
- `req_identificadores` abre `tmp-revisao.txt` com problemas, recomendações e todos os identificadores, e aplica o arquivo editado.
- `req_revisao` conduz a revisão em lote: `iniciar` marca todos os arquivos com uma linha em branco, `estado` mostra o andamento e `concluir` descarta as marcas sem alteração real.
- `req_marca` lista as marcas `!!`, `@@` e `##` por peso e conclui removendo a linha cumprida.
- `req_feature_update` cria a seção que falta, na ordem canônica; aceita `**campo.**` e `## campo`/`### campo`.
- `req_feature_update_lote` aplica vários `{id, campo, valor}` em ordem e devolve aplicado/ignorado/erro por item.
- `req_map_row` edita o `## Mapa da família` por linha: `set`, `add`, `remove` e `move`.
- `req_doc_edit` edita prosa fora de card, por âncora de seção, com `replace`, `append` ou `delete`.
- `req_card_edit` edita um bloco dentro do card por id + trecho exato ou intervalo de linhas, com `replace`, `delete` ou `append`.
- `req_feature_move` move o card entre arquivos da mesma família, levando a linha do mapa.
- `req_case_link` resolve vários vínculos em uma chamada e devolve o resultado por item.
- `req_archive` aposenta a feature mantendo o histórico; `req_delete` remove documento com confirmação e backup.
- `req_merge` funde dois identificadores do mesmo tipo quando um deles é sinônimo do outro; prefira um único id canônico.

## Rotas de leitura

| Precisa de | Leia |
|---|---|
| fundamento e critério de decisão | `references/principios.md` |
| layout do repositório e quando dividir arquivo | `references/estrutura.md` |
| gramática completa e o que o validador confere | `references/gramatica.md` |
| passo a passo de descoberta, absorção e revisão | `references/processo.md` |
| checklist, rubrica e anti-padrões | `references/qualidade.md` |
| integração com provedor, preço e cobertura | `references/integracoes.md` |

## Templates

`templates/AGENTS.md`, `README.md`, `feature-completo.md`, `feature-compacto.md`, `integracao.md`, `familia.md`, `cenario.md`, `caso.md`, `bands/README.md`, `bands/paleta.md`.

Ao usar um template, substitua os marcadores `<...>` e apague o que não se aplica. Template não é requisito: é ponto de partida.

## Adaptação a repositório existente

- leia o `AGENTS.md` local antes de editar; ele manda mais que este skill
- não renomeie identificador existente; crie outro e aposente o antigo
- não recrie índice removido: prefira varrer e gerar `index.csv` quando pedido
- se o repositório usa outra gramática, siga a dele e registre a diferença em `TODO.md`

## O que não fazer

- criar épicos, histórias de usuário ou camadas intermediárias
- medir sucesso, definir métrica ou instrumentação nesta fase
- escolher fornecedor para uma capacidade sem o card de integração correspondente
- criar catálogo de provedores fora de `features/`
- copiar requisito de concorrente sem passar pelo crivo do problema
- escrever prosa explicativa no lugar de comportamento verificável
- deixar pergunta aberta sem identificador ou sem impacto
- apagar documento legado antes da absorção completa
