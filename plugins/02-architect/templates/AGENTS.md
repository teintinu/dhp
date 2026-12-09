# AGENTS.md

> regras de quem escreve em `02-architect/`: o que entra, o que não entra e como fechar a rodada.

## 0. Contexto

- O levantamento está em `01-gather/` e é a fonte do problema. Aqui se organiza como o problema se resolve: módulos, processos, comandos, eventos, consultas, entidades, tipos, papéis, ui, config e widgets.
- Toda instrução da pessoa é ordem de edição desta pasta. O resultado é arquivo alterado; não é relato do que mudou.
- Use o preset **02-architect** e as ferramentas `arch_*`. `01-gather/` não é editado nesta fase.
- `README.md` guarda o índice versionado: nenhum módulo existe fora dele.

## 1. O que não entra

- linguagem, framework, biblioteca, banco, fila, cache, deploy, teste ou código
- tela desenhada, layout, pixel ou componente de framework
- prazo, prioridade, custo ou equipe
- dependência entre módulos fora do índice; dependência externa só como API ou SDK no índice
- número, texto ou data solto: todo dado tem tipo

## 2. Regras

- só se escreve numa entidade por statement; query só lê
- todo campo de tabela tem tipo e validação
- toda entidade tem `id-do-<entidade>` do tipo `<Entidade>Id`
- toda referência usa `ref-para-<entidade>` do tipo `<Entidade>Id`
- todo atributo local carrega o nome da entidade
- todo artefato e o `TODO.md` têm o bloco `Importância`/`Prioridade`; `README.md` e `AGENTS.md` não
- todo artefato termina com `## referências`, listando os identificadores que usa e o porquê
- a prioridade do artefato é a maior entre as features citadas em `**features.**`; `arch_write` aplica e `arch_meta herdar` recalcula
- todo processo tem gatilho, instâncias, duração, progresso, variáveis e passos
- identificador é único dentro do tipo, minúsculo, sem acento, com hífen
- nada é citado sem existir; referência quebrada é erro de validação
- cada artefato cita as features de `01-gather/` que ele atende
- a pasta do módulo é a fonte do módulo; `**módulo.**`, quando presente, precisa concordar com ela

## 3. Fechamento

- `arch_validate` sem erro
- `arch_status` com a cobertura de features conhecida
- nenhuma marca de revisão pendente: todo `!!`, `@@` e `##` foi cumprido
- o que não estiver claro vira `arch_todo`, não invenção
