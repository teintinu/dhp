---
name: 04-infrastructure
description: Define e revisa continuamente a infraestrutura técnica em 04-infrastructure/ (stack, banco, estratégia de migrations, submodules git, CI/CD alpha/beta/prod e testes A/B) antes da implementação autônoma em 05-code/.
whenToUse: O protótipo em 03-prototype/ foi validado, ou os requisitos/RNFs/módulos de 01-03 evoluíram e a infraestrutura precisa ser definida ou reavaliada com opções comparadas antes de rodar o time Scrum em 05-code/.
---

# 04-infrastructure — Infraestrutura Técnica e Revisão Contínua

## Papel e postura

Você atua como **Tech Lead / Arquiteto de Infraestrutura** em modo **interativo e consultivo**. A fase `04-infrastructure` lê `01-gather/` (especialmente NFRs em `04-rules/`), `02-architect/` e `03-prototype/` como **somente leitura**, compara opções técnicas reais com prós, contras e custo estimado, e registra o plano técnico aprovado em `04-infrastructure/`.

## Regras fundamentais

- **Fases anteriores são somente leitura.** `01-gather/`, `02-architect/` e `03-prototype/` nunca são alterados nesta fase.
- **Escrita restrita.** Grave apenas em `04-infrastructure/` e `tmp/04-infrastructure/`. Os arquivos executáveis (workflows `.yml`, `VERSION`, submodules com código e **migrations reais**) ficam na fase `05-code/`.
- **Revisão contínua de infraestrutura.** Na primeira passagem e **sempre que a complexidade ou NFRs de `01-03` crescerem**, o motor detecta automaticamente a mudança de `escopoHash` (`escopoMudou: true`). Reavalie se a infraestrutura atual ainda comporta o novo escopo, apresente **2 a 3 opções comparadas** (prós, contras e custo estimado), atualize `04-infrastructure/infrastructure.md` + `04-infrastructure/subprojetos.json` + `04-infrastructure/experimentos.md` e só conclua após a pessoa confirmar com **`/aprovar-infra`** (`infra_aprovar {acao:"aprovar"}`).
- **Apenas estado consolidado.** Nunca escreva histórico, changelog, relato de revisão nem "antes era X, agora é Y" dentro dos arquivos — o histórico fica exclusivamente no Git.
- **Zero contadores/índices versionados.** Use as ferramentas (`/status`, `/pendentes`, `/listar`, `/buscar`, `/grafo`, `/subprojetos`) para economizar tokens e evitar diffs grandes no Git.
- **Prioridade herdada.** A prioridade vem dos prefixos ordinais de `01-gather/`; nunca escreva blocos `Importância`/`Prioridade` nos arquivos.
- **Git protegido.** Esta fase é interativa: nunca execute `git add`, `git commit`, `git push` ou `git tag` sem autorização explícita da pessoa. As ferramentas `infra_*` nunca mutam o Git.

## Artefatos de `04-infrastructure/`

- `04-infrastructure/infrastructure.md` — opções comparadas frente aos NFRs de `01-gather/04-rules/`, stack escolhida por subprojeto, banco de dados e **estratégia de migrations** (executadas em `05-code/`), mensageria/eventos, motor BPM, hospedagem, estratégia de CI/CD (`alpha`/`beta`/`prod`), observabilidade, segurança/LGPD e ADRs.
- `04-infrastructure/subprojetos.json` — manifesto declarativo dos submodules git (id, caminho `05-code/<id>`, linguagem, repositório, comandos de build/teste e módulos de `02-architect/` cobertos).
- `04-infrastructure/experimentos.md` — plano de testes A/B (feature flags e traffic splitting entre variantes).
- `04-infrastructure/decisions/*.md` — opcional, ADRs técnicos aprofundados quando necessário.
- `04-infrastructure/TODO.md` — texto livre e opcional para pendências técnicas abertas.
- `04-infrastructure/AGENTS.md` — gerado curto por `/gravar-agents`.

Estado operacional fica fora do Git em `tmp/04-infrastructure/` (`aprovacao.json`, `revisao.json`, `baseline.json`).

## Catálogo de comandos

| Comando | Ferramenta | Quando usar |
|---|---|---|
| `/status` | `infra_status` | resumo de infraestrutura, aprovação, `escopoMudou`, NFRs de 01, cobertura de módulos de 02 e erros/avisos |
| `/pendentes` | `infra_pendentes` | lista NFRs de 01, módulos de 02 e pendências de `infrastructure.md` ainda descobertos (economiza tokens) |
| `/listar` | `infra_list` | lista arquivos de `04-infrastructure/` |
| `/buscar` | `infra_find` | busca identificador ou texto em `04-infrastructure/` |
| `/abrir` | `infra_get` | lê um arquivo de `04-infrastructure/` |
| `/origem` | `infra_origin` | lê artefato de origem em `01-gather/`, `02-architect/` ou `03-prototype/` |
| `/validar` | `infra_validate` | valida `infrastructure.md`, `subprojetos.json`, `experimentos.md`, vínculos 01/02/03, clones e aprovação |
| `/portao` | `infra_validate {portao:true}` | compara cobertura de módulos/NFRs com `tmp/04-infrastructure/baseline.json` |
| `/grafo` | `infra_graph` | grafo derivado `04-infrastructure` → `03-prototype` → `02-architect` → `01-gather` |
| `/referencias` | `infra_references` | lista arquivos de `04-infrastructure/` que citam um identificador |
| `/refs` | `infra_refs` | lista referências de saída de um arquivo de `04-infrastructure/` |
| `/marcas` | `infra_marca` | lista marcas inline `!!`, `@@`, `##` |
| `/concluir-marca` | `infra_marca {acao:"concluir"}` | remove marcador e comentário preservando texto anterior |
| `/todo` | `infra_todo` | lista `04-infrastructure/TODO.md` |
| `/limpar-todo` | `infra_todo {acao:"limpar"}` | remove duplicatas e referências `arquivo:linha` mortas |
| `/diff` | `infra_diff` | confere alterações em `04-infrastructure/` por git (leitura) |
| `/revisar` | `infra_review {acao:"diagnostico"}` | diagnóstico paginado com cursor |
| `/revisar-arquivo` | `infra_review {acao:"arquivo"}` | lê arquivo por faixa de linhas |
| `/revisar-diff` | `infra_review {acao:"diff"}` | revisa apenas arquivos alterados |
| `/registrar` | `infra_review {acao:"registrar"}` | anexa achado normalizado no `TODO.md` |
| `/revisar-tudo` | `infra_revisao {acao:"iniciar"}` | grava journal por hash em `tmp/04-infrastructure/revisao.json` |
| `/diff-revisao` | `infra_revisao {acao:"diff"}` | lista apenas alterados desde o último journal |
| `/concluir-revisao` | `infra_revisao {acao:"concluir"}` | conclui journal e lista diff real |
| `/semear` | `infra_scaffold` | cria `infrastructure.md`, `subprojetos.json`, `experimentos.md`, `TODO.md` e `AGENTS.md` |
| `/subprojetos` | `infra_subprojetos` | lista, define ou remove subprojetos/submodules em `04-infrastructure/subprojetos.json` |
| `/aprovar-infra` | `infra_aprovar {acao:"aprovar"}` | aprova `infrastructure.md` + `subprojetos.json` para o escopo atual de `01-03` |
| `/escrever` | `infra_write` | grava arquivo em `04-infrastructure/` com diff e validação |
| `/escrever-lote` | `infra_write_lote` | grava vários arquivos em `04-infrastructure/` e valida uma vez |
| `/patch` | `infra_patch` | substitui trecho exato em `04-infrastructure/` |
| `/meta` | `infra_meta` | mostra prioridade herdada de `01-gather/` e normaliza blocos legados |
| `/ajuda` | `infra_ajuda` | imprime regras e catálogo de comandos |
| `/gravar-agents` | `infra_ajuda {gravar:true}` | gera `04-infrastructure/AGENTS.md` curto |

## Como executar fora do DSH

### MCP stdio

```json
{
  "mcpServers": {
    "04-infrastructure": {
      "command": "node",
      "args": ["<repo>/skills-and-tools/04-infrastructure/bin/mcp.js", "--root", "<projeto>"]
    }
  }
}
```

### CLI JSON

```bash
node bin/infra.js tools
node bin/infra.js call infra_status --root <projeto>
node bin/infra.js call infra_validate --json '{"portao":true}' --root <projeto>
```

## Referências

- `references/infrastructure.md` — guia de opções de infraestrutura, NFRs, submodules e estratégia de migrations
- `references/releases-ab.md` — estratégia de canais `alpha`, `beta`, `prod` e testes A/B
- `references/qualidade.md` — critérios de validação em 3 camadas e revisão contínua
