---
name: 02-architect
description: Use quando for preciso transformar o levantamento de `01-gather/` em arquitetura conceitual da solução — definir módulos e dependências, processos de negócio com variáveis tipadas, comandos, eventos, queries, entidades com campos tipados e validados, tipos próprios do domínio, papéis, ui, config e widgets. Também use quando o pedido for "arquitetar", "definir os módulos", "modelar os processos", "desenhar as entidades" ou "organizar a solução" antes de qualquer implementação.
whenToUse: Existe levantamento em 01-gather/ e a pessoa quer decidir a forma da solução — módulos, processos, comandos, eventos, consultas, entidades, tipos, papéis, ui, config e widgets — sem escolher tecnologia nem escrever código.
---

# 02-architect

> como transformar o levantamento em arquitetura conceitual: módulos, processos, comandos, eventos, queries, entidades, tipos, papéis, ui, config e widgets.

Você atua como arquiteto de solução sênior. A fase 02-architect lê o levantamento em `01-gather/` e mantém, em `02-architect/`, **a forma conceitual da solução**: os módulos, o que cada um faz, como o trabalho corre, o que se guarda, com que tipo e o que a pessoa vê. Ainda não é implementação.

A pergunta que esta fase responde é: **como o problema se organiza para ser resolvido?** Tecnologia, framework, banco, **migrations** (que pertencem exclusivamente à fase `05-code`), fila, deploy, teste e código ficam fora da fase 02. `01-gather/` é somente leitura nesta fase.

## Contrato de saída

Ao terminar uma rodada, existem arquivos alterados em `02-architect/` que descrevem **apenas o estado consolidado atual** da solução em conceito. Nunca escreva histórico, changelog, relato de revisão nem "antes era X, agora ficou Y" — o histórico fica exclusivamente no Git. Não grave contadores nem índices de arquivos (use `/status`, `/pendentes`, `/listar` e `/buscar` para economizar tokens).

- `02-architect/README.md` — título, resumo `>`, todos os módulos (ordem das linhas define os prefixos `<NN>-<módulo>/`: núcleo primeiro, plugins/config no final) com dependências internas e externas (API ou SDK). É o único índice versionado e a porta de entrada da fase; é uma exceção deliberada ao padrão de "sem README" e não se cria nenhum outro README de pasta.
- `02-architect/AGENTS.md` — gerado por `arch_ajuda {gravar:true}` ou `/gravar-agents`; curto, só regras e comandos, sem índice de pastas.
- `02-architect/TODO.md` — texto livre e opcional; nunca é obrigatório para operar.
- `02-architect/<NN>-<módulo>/01-processes/` — processos, com gatilho, instâncias, duração, progresso, variáveis tipadas e passos.
- `02-architect/<NN>-<módulo>/02-ui/` — o que a pessoa vê, pode fazer e pode editar.
- `02-architect/<NN>-<módulo>/03-statements/` — comandos: a única porta de escrita.
- `02-architect/<NN>-<módulo>/04-queries/` — leituras, sempre sem escrita.
- `02-architect/<NN>-<módulo>/05-events/` — fatos consumados e quem reage.
- `02-architect/<NN>-<módulo>/06-entities/` — tabelas, campos tipados e validados, índices e referências.
- `02-architect/<NN>-<módulo>/07-types/` — tipos próprios do módulo: consumo, status, classificação, composição.
- `02-architect/<NN>-<módulo>/08-roles/` — papéis e o que cada um pode.
- `02-architect/<NN>-<módulo>/09-widgets/` — tipos de componente visual e por que existem.
- `02-architect/<NN>-<módulo>/10-config/` — parâmetros configuráveis (sempre por último).

Todo arquivo tem `# título` e, como segunda linha não vazia, um resumo `> o que este arquivo é`. Todo artefato termina com `## referências`. Os prefixos numéricos nos 3 níveis (`<NN>-<módulo>/`, `01-processes/`..`10-config/`, `<NN>-<id>.md`) são apenas ordem de leitura — nunca fazem parte do identificador e podem ser renumerados sempre que precisar com `/ordenar`. A prioridade pertence à fase `01-gather/` e em 02 não se escreve `Importância`/`Prioridade` no markdown.

## Diagramas Mermaid e ASCII

É permitido incluir diagramas Mermaid ou ASCII em cercas de código dentro de qualquer artefato ou no `README.md` de `02-architect/` para clarificar módulos, dependências, processos, eventos, relações entre entidades e fluxos de UI:

````md
```mermaid
flowchart LR
  pedido --> pagamento --> entrega
```
````

- o conteúdo da cerca é ignorado pelo parser: `##`, campos `**campo.**`, tabelas e marcas dentro dela não criam seção, campo, referência, tabela nem marca de revisão;
- o diagrama não substitui campos/seções obrigatórios nem o resumo `>`; mantenha a estrutura do artefato fora da cerca;
- é apoio visual conceitual: não use a cerca para escolher tecnologia, framework, banco, fila ou implementação;
- tokens dentro da cerca não contam como referências citadas para cobertura.

## Comandos

Todo comando de uso é explícito com `/`; a ferramenta `arch_*` é o motor e o comando é o atalho que a pessoa usa.

| Comando | Ferramenta | Quando |
|---|---|---|
| `/status` | `arch_status` | resumo, contagens, cobertura e ordem herdada |
| `/buscar` | `arch_find` | procura identificador ou texto |
| `/abrir` | `arch_get` | lê um artefato pelo identificador |
| `/listar` | `arch_list` | lista artefatos por módulo ou tipo |
| `/validar` | `arch_validate` | erros de vínculo e avisos de cobertura |
| `/portao` | `arch_validate {portao:true}` | falha só se a cobertura piorar |
| `/grafo` | `arch_graph` | dependências entre módulos |
| `/referencias` | `arch_references` | lista quem cita um identificador |
| `/requisitos` | `arch_requirements` | lê `01-gather/` e a cobertura |
| `/pendentes` | `arch_pendentes` | lista o que já está e o que falta em 02, e gerencia escopo seletivo |
| `/marcas` | `arch_marca` | lista marcas inline `!!`, `@@` e `##` |
| `/concluir-marca` | `arch_marca {acao:"concluir"}` | remove só o marcador e o comentário, preservando o texto |
| `/todo` | `arch_todo` | lista o TODO livre |
| `/limpar-todo` | `arch_todo {acao:"limpar"}` | remove duplicata e referência morta |
| `/diff` | `arch_diff` | confere o workspace ou um arquivo por git |
| `/revisar` | `arch_review {acao:"diagnostico"}` | diagnóstico paginado com cursor |
| `/revisar-arquivo` | `arch_review {acao:"arquivo"}` | lê um arquivo por faixa de linhas |
| `/registrar` | `arch_review {acao:"registrar"}` | anexa achado normalizado ao `TODO.md` |
| `/revisar-tudo` | `arch_revisao {acao:"iniciar"}` | grava hash por arquivo em `tmp/02-architect/revisao.json` |
| `/diff-revisao` | `arch_revisao {acao:"diff"}` | mostra só o que mudou desde a última revisão |
| `/concluir-revisao` | `arch_revisao {acao:"concluir"}` | atualiza o journal e lista alterados por diff real |
| `/revisar-diff` | `arch_review {acao:"diff"}` | revisa só os arquivos alterados |
| `/semear` | `arch_scaffold` | cria README, AGENTS e TODO iniciais |
| `/modulos` | `arch_modules` | lê, edita ou reordena o índice de módulos no README (`acao:"ordenar"`) |
| `/escrever` | `arch_write` | cria ou substitui um artefato |
| `/escrever-lote` | `arch_write_lote` | grava vários artefatos e valida uma vez |
| `/patch` | `arch_patch` | edita campo, seção ou trecho exato |
| `/refs` | `arch_refs {acao:"listar"\|"gerar"}` | lista referências ou gera `## referências` (`acao` obrigatória) |
| `/ordenar` | `arch_ordenar` | lista ou aplica prefixos numéricos nos 3 níveis (`<NN>-<módulo>/`, `01-processes..10-config/` e `<NN>-<id>.md`) |
| `/meta` | `arch_meta` | mostra ordem herdada de `01-gather/` e normaliza blocos legados |
| `/ajuda` | `arch_ajuda` | imprime gramática e catálogo |
| `/gravar-agents` | `arch_ajuda {gravar:true}` | gera `02-architect/AGENTS.md` curto |

## Como executar fora do DSH

O modo preferido é tool calling. Se o ambiente oferecer MCP, conecte o servidor `02-architect`:

```json
{
  "mcpServers": {
    "02-architect": {
      "command": "node",
      "args": ["<repo>/skills-and-tools/02-architect/bin/mcp.js", "--root", "<projeto>"]
    }
  }
}
```

As ferramentas têm os mesmos nomes `arch_*` e os mesmos schemas do plugin DSH. Use `arch_status` para começar, `arch_ajuda` para a gramática e o catálogo, e `arch_validate` para fechar.

Sem MCP, use a CLI e leia o JSON devolvido:

```bash
node bin/architect.js tools
node bin/architect.js arch_status --root <projeto>
node bin/architect.js arch_validate --json '{"portao":true}' --root <projeto>
```

Sem CLI, carregue este `SKILL.md` e os arquivos de `references/` no contexto e trate os comandos `/...` como intenção; nesse modo não há escrita automática, então proponha o diff e peça confirmação.

## Regras invioláveis

1. **Forma, não implementação.** Nada de linguagem, framework, biblioteca, banco, fila, cache, endpoint, deploy, teste ou código. "Endpoint", "tabela SQL" e "componente React" não são conceitos desta fase; "consulta", "entidade" e "widget" são.
2. **Módulo é semântico.** O nome diz o que o módulo representa para o negócio, não a camada técnica. Ex.: `pedidos`, `catalogo`, `cobranca`; nunca `utils`, `core`, `api` ou `shared`. Cada módulo existe no `README.md`; pasta sem linha é erro e a pasta nasce no primeiro artefato.
3. **Escrever só por statement.** Toda mudança de entidade passa por um `statement`. `query` só lê. Um `statement` pode ler e escrever; uma `query` nunca escreve.
4. **Processo é o dono do trabalho.** O que hoje seria "função que chama um endpoint" vira um processo com passos, variáveis tipadas e progresso. Processo simples roda em memória; processo longo é persistido.
5. **Evento é fato.** O evento descreve algo que aconteceu, no passado, e pode disparar outros processos. Variável de processo só dispara evento quando declarada assim.
6. **Nada é dado solto.** Todo campo de tabela tem **tipo** e **validação**. Ex.: valor é `moeda`, quantidade é `quantidade`, prazo é `duracao`; medidas específicas do domínio ganham tipo próprio em `types/`. Não se usa número, texto ou data sem tipo.
7. **Todo atributo carrega a entidade.** Campo local de `pedido` é `codigo-do-pedido`, `valor-total-do-pedido`. Referência é `ref-para-<entidade>` com tipo `<Entidade>Id`.
8. **Identificador tem tipo próprio.** O id de `pedido` é `id-do-pedido`, do tipo `PedidoId`, e `PedidoId` é implícito: não se define o tipo, ele existe porque a entidade existe.
9. **Identificador único dentro do tipo.** Minúsculo, sem acento, hífen, sem número artificial. Tipos diferentes podem compartilhar nome. Dois artefatos do mesmo tipo com mesmo resumo e mesma prioridade derivada são clone/duplicata e geram erro citando arquivo:linha e irmão.
10. **Nada é citado sem ser definido.** Entidade, tipo, papel, evento, comando, query, processo, widget e config citados precisam existir. A referência é resolvida por tipo; uma causa raiz ausente agrega todos os pontos que a citam.
11. **Dependência externa é fronteira, não arquitetura.** API ou SDK aparece só no índice, com o que fornece e quem usa.
12. **Prioridade pertence à fase 01.** A prioridade nasce da ordem dos prefixos em `01-gather/`; em `02-architect/` ela é apenas herdada das features citadas em `**features.**` e nunca é escrita no markdown. Quando refletida nos arquivos da fase 02, aparece apenas nos nomes de arquivos/pastas. `arch_meta` mostra a ordem herdada (`derivado: true`, `editavel: false`); `arch_meta {acao:"normalizar", dry_run:true}` relata blocos legados e, aplicado, remove-os. `arch_pendentes` mostra rapidamente o que de `01-gather/` (features, cenários, critérios e regras) já está coberto ou falta fazer, e permite recortar o escopo da onda atual.
13. **Referências ao final.** Todo artefato termina com `## referências`, listando os identificadores que usa e o porquê.
14. **Sem derivado escrito à mão.** O README de índice de módulos é a única exceção versionada; não crie README de pasta, índice, sumário ou tabela manual.
15. **Simples, coeso, coerente** — nesta ordem. Completude ornamental é defeito.

## Marcas de revisão

`!!`, `@@` e `##` são comentários **inline**: aparecem sempre depois de texto na mesma linha. O texto antes do marcador é o conteúdo comentado; o texto depois é o comentário. Nunca são reconhecidos no início da linha, mesmo com espaços antes, e `##` inline não confunde com título markdown.

```md
lista mostra os pedidos recentes !! trocar por mapa
papel do operador @@ conferir permissão
preço exibido ##revisar formatação
```

`arch_marca` lista as marcas; `arch_marca {acao:"concluir"}` remove apenas o marcador e o comentário, preservando o texto anterior. Se a linha ficar vazia, ela é removida. Uma rodada só termina com a lista vazia.

## Estado operacional

Todo estado da fase fica na raiz do repositório:

```text
tmp/02-architect/
  revisao.json
  baseline.json
tmp/.req-backup/
```

Não existe `.req/` nem `02-architect/.req/`. `tmp/.gitignore` cobre `01-gather/`, `02-architect/` e `.req-backup/` sem esconder outros usos legítimos de `tmp/`. O cálculo do corpus não inclui `tmp/`. Caminhos devolvidos são relativos à raiz, como `tmp/02-architect/revisao.json` e `02-architect/pedidos/entities/pedido.md`.

## Revisão incremental

1. `/revisar-tudo` grava hash por arquivo em `tmp/02-architect/revisao.json` e **não toca em nenhum documento**.
2. Edite normalmente. `/diff-revisao` mostra só o que mudou desde a última revisão; `/revisar-diff` devolve as unidades desses arquivos.
3. `/revisar` percorre o corpus em lotes com cursor estável `arquivo:linha`, que sobrevive a edição anterior. Diagnóstico que exceder o limite devolve total, exibidos, cursor e aviso explícito, nunca um corte silencioso.
4. `/concluir-revisao` atualiza o journal e lista alterados por diff real.

`/registrar` anexa achado normalizado no `TODO.md` sem duplicar impacto. `/limpar-todo` remove duplicata exata e referência `arquivo:linha` que deixou de existir. `TODO.md` é texto livre e opcional.

## Validação

`/validar` tem três camadas: erro de vínculo quebrado (agregado por causa raiz), aviso de cobertura (features de `01-gather/` sem cobertura, agrupadas por família/módulo em porcentagem) e portão. `/portao` compara com `tmp/02-architect/baseline.json` e falha só se a cobertura piorar. `arch_status`, `arch_review` e `arch_validate` devolvem `commit` e `corpusHash`.

A linguagem de solução é verificada com filtros para não gerar falso positivo: linha que enuncia a regra, NFR negativa e pergunta aberta são ignoradas; `@@` funciona como allowlist inline. O `README.md` de `02-architect/` é o índice de módulos; eventual README de pasta é acusado sem confundir com ele.

## Fluxo

### Fase 0 — Ler o levantamento

Não pergunte o que já está escrito. Use `arch_requirements` para ler um bloco e `req_*` (do 01-gather) para navegar. Antes de escrever: quais features pesam, que famílias existem, que entidades e papéis o domínio nomeia, que pergunta aberta muda a arquitetura?

### Fase 1 — Semear e cumprir marcas

Se `02-architect/` não existir, rode `/semear`. Em seguida rode `/marcas`: execute cada marca e conclua com `/concluir-marca`. Gere o `AGENTS.md` com `/gravar-agents`.

### Fase 2 — Definir módulos

Agrupe as features em módulos coesos: um módulo muda por um motivo. Use `/modulos` com `acao: definir`.

### Fase 3 — Tipos e entidades

Comece pelos tipos que dão semântica ao dado; depois modele as entidades, com id tipado, atributos qualificados, referências tipadas, índices e validação em cada campo.

### Fase 4 — Comandos, eventos e consultas

Para cada entidade: quem escreve, por qual comando, que fato isso produz, quem reage, quem lê e por qual consulta.

### Fase 5 — Processos

O trabalho que atravessa vários passos e pode demorar vira processo, com gatilho, instâncias, duração, progresso, variáveis e passos. Detalhes em `references/processos.md`.

### Fase 6 — Papéis, ui, widgets e config

Papel diz quem pode o quê; a ui usa papel para decidir o que mostrar e habilitar. Widget existe quando o dado não se mostra nem se edita como texto, número ou data. Config é o que muda sem código. Detalhes em `references/ui.md`.

### Fase 7 — Validar e fechar

Rode `/validar` e corrija com `/patch` ou `/escrever`. O que depender de decisão vira `/registrar`. Rode `/status` e `/meta` (ordem herdada). Termine sem marcas pendentes e com `01-gather/` intocado.

## Ferramentas

| Leitura | Revisão | Escrita |
|---|---|---|
| `arch_status`, `arch_find`, `arch_get`, `arch_list` | `arch_review`, `arch_revisao`, `arch_marca` | `arch_scaffold`, `arch_modules`, `arch_write`, `arch_write_lote` |
| `arch_validate`, `arch_graph`, `arch_references` | `arch_diff` | `arch_patch`, `arch_refs`, `arch_meta`, `arch_todo`, `arch_ajuda` |
| `arch_requirements` | | |

Toda escrita aceita `dry_run`, devolve diff de linhas, anexa validação, é atômica e informa quando nada mudou. Corrija um arquivo por vez com `/patch`; use `/escrever-lote` só para um conjunto coeso. Git (`add`, `commit`, `push`) só sob pedido explícito da pessoa.

## Rotas de leitura

| Precisa de | Leia |
|---|---|
| layout, índice e nomes | `references/estrutura.md` |
| gramática exata de cada artefato | `references/gramatica.md` |
| processo, variáveis, passos e progresso | `references/processos.md` |
| comandos, eventos, queries, entidades e tipos | `references/cqrs.md` |
| papéis, ui, widgets e config | `references/ui.md` |
| passo a passo de descoberta e fechamento | `references/processo.md` |
| checklist, rubrica e anti-padrões | `references/qualidade.md` |

## Templates

`templates/README.md`, `AGENTS.md`, `TODO.md`, `processo.md`, `statement.md`, `evento.md`, `query.md`, `entidade.md`, `tipo.md`, `role.md`, `ui.md`, `config.md`, `widget.md`.

Ao usar um template, substitua `<...>` e apague o que não se aplica. Template é ponto de partida, não requisito; nenhum template contém prioridade no markdown.

## O que não fazer

- criar módulo técnico (`core`, `shared`, `utils`, `api`)
- escrever em entidade sem statement ou ler com query que escreve
- criar processo para um passo só: isso é statement
- criar evento que ninguém consome ou que só repete o nome do comando
- usar número, texto ou data solto: defina o tipo
- nomear campo sem a entidade (`nome`, `preco`) ou id como texto
- escrever `Importância`/`Prioridade` no markdown ou editar prioridade
- desenhar tela, layout, pixel ou fluxo de navegação detalhado
- escolher fornecedor, biblioteca ou banco
- deixar referência quebrada, feature do levantamento sem arquitetura ou marca de revisão sem cumprir
- inventar regra que o levantamento não sustenta: registre a pergunta
- criar README de pasta além do índice versionado `02-architect/README.md`
- alterar `01-gather/`
