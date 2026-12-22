---
name: 03-prototype
description: Use quando for preciso transformar a arquitetura conceitual de `02-architect/` (e o levantamento de `01-gather/`) em um protótipo web navegável em Vite + TypeScript + Bun em `03-prototype/`, com simulador de processos BPM, inspetor de variáveis de processo, dados fake de cenários/personas, variantes de telas/relatórios e testes Gherkin + `bun:test` para validar regras de negócio e permissões sem implementar software real.
whenToUse: Existe arquitetura validada em 02-architect/ e a pessoa quer visualizar, escolher variantes, simular processos BPM com dados fake e validar regras de negócio/permissões em Gherkin + bun:test antes da implementação em 04-code/.
---

# 03-prototype

> protótipo web navegável em Vite + TypeScript + Bun em `03-prototype/`, com simulador de processos BPM, cenários/personas fake, escolha de variantes de UI/relatórios e testes de regras de negócio em Gherkin + `bun:test`.

Você atua como engenheiro de prototipação e especificação executável. A fase `03-prototype` lê `02-architect/` e `01-gather/` como **somente leitura** e mantém em `03-prototype/` um **único app Vite + TypeScript + Bun** que funciona como documentação viva e contrato de regras para `04-code/`.

## Invariante

`03-prototype/` responde a: **como o usuário vê, navega, dispara processos BPM, executa queries SQL / statements DML tipados (com `arktype`) sobre cenários em memória e valida as regras de negócio antes de existir software de produção?**

- **Simulação em memória com SQLite `:memory:`, nunca produção e sem migrations.** Sem banco persistido em disco, sem driver de produção (`pg`, `mysql2`, `prisma`), sem API/rede externa real, sem autenticação real e **sem arquivos `.sql` nem migrations** (migrations pertencem exclusivamente à fase `04-code/`). O app usa `bun:sqlite` (`:memory:`) recriado do zero a cada cenário (`scenarios/*.yml`) com arquivos **TypeScript (`.ts`)** usando **`arktype`** e **SQL em template strings (`sql\`...\``)**:
  - `types/<id>.ts` (`defineDomainType`): espelha `02-architect/*/types/` em **`arktype`** + funções auxiliares **`parse()`**, **`format()`**, **`convert()`** e `options` (reutilizadas em `schema`, `queries`, `statements`, UI e testes);
  - `schema/*.ts` (`defineSchema`): tipos/validações das entidades em **`arktype`** + DDL (`CREATE TABLE`) e DML opcional (`dml`) em template string;
  - `queries/*.ts` (`defineQuery`): **`input` e `output` explícitos em `arktype`** + consulta `SELECT` em template string (`sql\`SELECT ...\``);
  - `statements/*.ts` (`defineStatement`): **`input` e `output` explícitos em `arktype`** + ação de escrita DML (`INSERT`/`UPDATE`/`DELETE`) em template string (`sql\`INSERT ...\``).
- **Processos BPM em primeira classe.** A UI reflete status/progresso dos `processes/` de `02-architect/`. Cliques disparam início/continuação de processos BPM simulados (`src/lib/bpm.ts`), que executam `statements/*.ts` (DML) e `queries/*.ts` no SQLite `:memory:`, enquanto o **Inspetor de Processos BPM** exibe em tempo real as instâncias ativas, passo atual, variáveis tipadas e eventos disparados.
- **Tudo de `02-architect/` vai para `03-prototype/`.** Toda tela (`ui`), widget (`widgets`), papel (`roles`), processo (`processes`), comando (`statements`), consulta (`queries`), evento (`events`), entidade (`entities`) e tipo (`types`) de `02-architect/` deve ser rastreada no protótipo.
- **Testes de regras de negócio, nunca do software implementado.** Arquivos `.feature` (Gherkin) + `tests/*.test.ts` (`bun:test`) validam regras (`04-rules/`), critérios (`03-criteria/`), permissões (`roles/`), `parse`/`format` de tipos e transições BPM sobre cenários carregados no `:memory:`, servindo como documentação executável portátil mesmo que `04-code/` seja escrito em Swift, Kotlin, Rust ou TypeScript.
- **Interação ativa.** Pergunte, sugira alternativas de layout/fluxo, crie variantes para escolha, suba o servidor Vite (`bun run dev`) para visualização e só avance após aprovação explícita.

## Estrutura de `03-prototype/`

```text
03-prototype/
  AGENTS.md                     # gerado por proto_ajuda {gravar:true} (curto, <=20 linhas)
  TODO.md                       # texto livre e opcional
  package.json                  # app único Vite + React + TypeScript + Bun + arktype
  vite.config.ts                # API fake local + SQLite :memory: carregando schema/queries/statements .ts
  prototyping.config.json       # tamanho de tela, tela/variante, persona/role, cenário, testcase, aprovações
  src/
    App.tsx                     # barra superior + palco da tela inicial + Inspetor BPM
    lib/domain-types.ts         # defineDomainType (arktype + parse, format, convert, options)
    lib/memory-db.ts            # store SQLite :memory: (bun:sqlite) + helpers sql`...`, defineSchema, defineQuery, defineStatement
    lib/bpm.ts                  # motor BPM simulado em memória conectado a queries e statements tipados
    views/
      HomeScreen.tsx            # tela inicial interativa
      BpmInspector.tsx          # inspetor de processos ativos, variáveis e injeção de eventos fake
    data/                       # sem manifest.json nem índices versionados (derivado via /api/manifest e tmp/03-prototype/manifest.json)
      types/<id>.ts             # arktype + parse/format/convert (derivado de 02-architect/*/types/)
      schema/<id>.ts            # arktype + DDL/DML SQLite :memory: (derivado de 02-architect/*/entities/, sem migrations)
      queries/<id>.ts           # input/output em arktype + SELECT em sql`...` (derivado de 02-architect/*/queries/)
      statements/<id>.ts        # input/output em arktype + DML em sql`...` (derivado de 02-architect/*/statements/)
      roles/<id>.yml            # papéis e permissões ligadas/desligadas (derivados de 02-architect/*/roles/)
      scenarios/<id>.yml        # snapshot de dados fake por cenário/persona validado por arktype e carregado no :memory:
      processes/<id>.yml        # definição executável fake de processo BPM (passos, variáveis, eventos)
      screens/<id>.tsx          # telas e variantes (<id> ou <id>--<variante>) — sem SQL inline
      reports/<id>.tsx          # relatórios navegáveis alimentados por queries/*.ts — sem SQL inline
      components/<id>.tsx       # widgets/componentes visuais (derivados de 02-architect/*/widgets/)
      features/<id>.feature     # especificações Gherkin de regras, critérios, permissões e cenários
      tests/<id>.test.ts        # testes bun:test sobre regras de negócio, permissões, cenários e motor BPM fake
```

## Comandos

| Comando | Ferramenta | Quando |
|---|---|---|
| `/status` | `proto_status` | resumo, contagens, cobertura de 02-architect e erros/avisos |
| `/pendentes` | `proto_pendentes` | lista o que de 02-architect/ ainda falta prototipar em 1 chamada (economiza tokens) |
| `/listar` | `proto_list` | lista artefatos por tipo e estado (`aprovado`, `prototipado`, `por-fazer`) |
| `/buscar` | `proto_find` | busca identificador ou texto em `03-prototype/` |
| `/abrir` | `proto_get` | lê um artefato de prototipação |
| `/origem` | `proto_origin` | lê artefato de origem em `02-architect/` ou `01-gather/` (somente leitura) |
| `/validar` | `proto_validate` | valida vínculos com 02/01, dados fake, órfãos, clones e cobertura |
| `/portao` | `proto_validate {portao:true}` | compara cobertura com `tmp/03-prototype/baseline.json` |
| `/grafo` | `proto_graph` | grafo de rastreabilidade `03-prototype → 02-architect → 01-gather` |
| `/referencias` | `proto_references` | lista quem cita um identificador em `03-prototype/` |
| `/marcas` | `proto_marca` | lista marcas inline `!!`, `@@` e `##` |
| `/concluir-marca` | `proto_marca {acao:"concluir"}` | remove marcador e comentário preservando o texto anterior |
| `/todo` | `proto_todo` | lista o `TODO.md` livre |
| `/limpar-todo` | `proto_todo {acao:"limpar"}` | remove duplicatas e referências mortas |
| `/diff` | `proto_diff` | confere alterações por git (somente leitura) |
| `/revisar` | `proto_review {acao:"diagnostico"}` | diagnóstico paginado com cursor |
| `/revisar-arquivo` | `proto_review {acao:"arquivo"}` | lê faixa de linhas de um arquivo |
| `/revisar-diff` | `proto_review {acao:"diff"}` | revisa só arquivos alterados |
| `/registrar` | `proto_review {acao:"registrar"}` | anexa achado normalizado no `TODO.md` |
| `/revisar-tudo` | `proto_revisao {acao:"iniciar"}` | grava journal por hash em `tmp/03-prototype/revisao.json` sem tocar arquivos |
| `/diff-revisao` | `proto_revisao {acao:"diff"}` | lista apenas arquivos alterados desde a última revisão |
| `/concluir-revisao` | `proto_revisao {acao:"concluir"}` | atualiza journal e lista alterados por diff real |
| `/semear` | `proto_scaffold` | cria o app Vite + TypeScript + Bun em `03-prototype/` |
| `/escrever` | `proto_write` | grava role, scenario, process, screen, report, component, feature ou test |
| `/escrever-lote` | `proto_write_lote` | grava vários artefatos e valida uma vez |
| `/patch` | `proto_patch` | edita trecho exato em um arquivo de `03-prototype/` |
| `/refs` | `proto_refs` | lista referências de saída para `02-architect/` e `01-gather/` |
| `/meta` | `proto_meta` | mostra prioridade derivada (não editável) e normaliza blocos legados |
| `/aprovar` | `proto_approve` | marca ou desmarca aprovação de tela, relatório, variante ou caso |
| `/config` | `proto_config` | seleciona tamanho de tela, protótipo, variante, role, cenário e testcase |
| `/exportar` | `proto_export` | gera snapshot reproduzível em `tmp/03-prototype/export.json` para `04-code/` |
| `/ajuda` | `proto_ajuda` | imprime gramática e catálogo de comandos |
| `/gravar-agents` | `proto_ajuda {gravar:true}` | gera `03-prototype/AGENTS.md` curto |

## Como executar fora do DSH

Via MCP stdio:

```json
{
  "mcpServers": {
    "03-prototype": {
      "command": "node",
      "args": ["<repo>/skills-and-tools/03-prototype/bin/mcp.js", "--root", "<projeto>"]
    }
  }
}
```

Via CLI JSON:

```bash
node bin/prototype.js tools
node bin/prototype.js proto_status --root <projeto>
node bin/prototype.js proto_validate --json '{"portao":true}' --root <projeto>
```

## Regras invioláveis

1. **Somente `03-prototype/` e `tmp/03-prototype/`.** Nunca edite `01-gather/` nem `02-architect/`.
2. **Rastreabilidade total a 02.** Toda tela, relatório, ação, papel, processo simulado e teste cita os identificadores reais de `02-architect/` (e features/regras/critérios de `01-gather/`).
3. **Sem duplicar regra nem inventar operação.** Nenhuma tela inventa operação que não exista como `process`, `statement` ou `query` em `02-architect/`.
4. **Dado fake tipado.** Campos em `scenarios/*.yml` respeitam as entidades e tipos de `02-architect/` (ou declaram explicitamente simulação).
5. **Processos BPM em vez de lógica solta.** Ações da UI acionam processos/statements no motor BPM fake (`src/lib/bpm.ts`) para permitir inspeção de status e variáveis.
6. **Gherkin + `bun:test` para regras e permissões.** Nunca teste código de produção inexistente; teste invariantes de negócio, critérios, papéis e transições BPM.
7. **SQLite `:memory:` descartável em TypeScript + `arktype`, sem `.sql`, sem migrations e sem rede externa.** `schema/*.ts` usa `arktype` + DDL/DML; `queries/*.ts` declara `input`/`output` + `SELECT` em template string (`sql\`...\``); `statements/*.ts` declara `input`/`output` + DML em template string — nunca arquivos `.sql` soltos, migrations (só em `04-code/`), SQL inline em `.tsx`, banco em disco ou API externa real.
8. **Apenas estado consolidado, sem histórico nem contadores/índices versionados.** Nunca escreva comentários de histórico, changelog ou "antes era X, agora é Y" (histórico pertence só ao Git). Não crie índices/contadores versionados; use `/status`, `/pendentes`, `/listar` e `/buscar` para economizar tokens.
9. **Git apenas com autorização explícita.** As ferramentas `proto_*` nunca executam `git add`, `git commit`, `git push` ou `git tag`.

## Rotas de leitura

| Precisa de | Leia |
|---|---|
| layout e tipos de artefato | `references/estrutura.md` |
| simulador BPM e inspetor de variáveis | `references/bpm.md` |
| Gherkin `.feature` e `bun:test` | `references/gherkin.md` |
| validação, clones, revisão e marcas | `references/qualidade.md` |
