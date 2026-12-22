# Passo a passo da fase

A fase começa com levantamento e termina com arquitetura conceitual validada. O resultado de cada rodada é arquivo alterado em `02-architect/`.

## Fase 0 — Enquadrar a leitura

Antes de escrever, leia o levantamento.

1. `req_status` para ver tamanho, erros e perguntas abertas
2. `arch_requirements` com `lista: true` para ver as features e quais já têm arquitetura
3. `req_get` nos cards que mais pesam
4. `req_graph` para ver dependências entre features

Responda:

- quais features formam uma família coesa?
- que entidades e vocabulário o domínio já usa?
- que processo de negócio atravessa várias features?
- que pergunta aberta do levantamento muda a arquitetura?

## Fase 1 — Semear e cumprir marcas

Se `02-architect/` não existe, rode `/semear` (`arch_scaffold`). Ele cria README (com o índice), AGENTS gerado e TODO. Gere/atualize o AGENTS com `/gravar-agents`. Se já existe, leia `AGENTS.md` local antes de editar.

Rode `arch_marca` e execute cada marca `!!`, `@@` ou `##` deixado nos arquivos; conclua com `arch_marca` ação `concluir`. Uma rodada só fecha com a lista vazia.

## Fase 2 — Módulos

Agrupe por coesão de negócio, não por camada.

1. liste as famílias de feature do levantamento
2. para cada família, decida se é módulo ou parte de um módulo
3. dê nome semântico e escreva `o que é` em uma frase
4. declare dependências internas e externas
5. rode `arch_modules` com `acao: definir` para cada módulo
6. rode `arch_graph` e confira ordem e ciclos

Sinais de módulo errado:

- o nome não diz nada para quem conhece o negócio
- o módulo depende de todos os outros
- o módulo não tem entidade nem processo próprio
- duas features do mesmo módulo mudam por motivos diferentes

## Fase 3 — Tipos e entidades

Comece pelos tipos que dão semântica ao dado; depois modele as entidades, porque elas dão nome ao resto.

1. liste os tipos do domínio: medidas e enumerações
2. escreva cada tipo em `types/`, com base, unidades, conversão e opções
3. liste os objetos do mundo que precisam ser lembrados
4. para cada um, defina tabela, campos tipados e validados, índices e referências
5. use `id-do-<entidade>` do tipo `<Entidade>Id` e `ref-para-<entidade>`
6. escreva com `arch_write_lote` em um módulo por vez
7. rode `arch_validate` e corrija tipos e referências

Regra de bolso: se o dado é derivável, não guarde; se o dado é histórico, provavelmente é outra entidade; se o número é medida, provavelmente é um tipo.

## Fase 4 — Comandos, eventos e consultas

Para cada entidade:

1. quem muda este dado? por qual comando?
2. que fato isso produz? quem reage?
3. quem lê este dado? por qual consulta?

Escreva o comando primeiro, depois o evento, depois a consulta. Nomeie evento no passado.

Cuidado:

- comando que não escreve é consulta disfarçada
- evento sem quem reage é ruído
- consulta que precisa escrever revela comando faltando
- comando que faz cinco coisas provavelmente são cinco comandos ou um processo

## Fase 5 — Processos

Procure o trabalho que:

- tem mais de um passo
- pode falhar no meio
- demora
- precisa ser acompanhado
- é disparado por evento ou agendamento

Para cada processo:

1. defina gatilho, instâncias e duração
2. escolha a variável de progresso e os valores
3. liste as variáveis e quem preenche cada uma
4. descreva os passos, o que usam e o que mudam
5. associe variável a evento só quando a mudança precisa ser percebida
6. defina papéis de início

## Fase 6 — Papéis, ui, widgets e config

1. liste os papéis de negócio e o que cada um pode
2. desenhe as superfícies: o que se vê, o que se faz, o que se edita
3. identifique os dados que exigem widget próprio
4. registre os parâmetros configuráveis e o efeito de cada um

A ui não inventa operação: toda ação aponta para processo, comando ou consulta existente.

## Revisão incremental (comandos)

Quando a pessoa pedir `/revisar-tudo`:

1. rode `/revisar-tudo` (`arch_revisao {acao:"iniciar"}`): grava hash por arquivo em `tmp/02-architect/revisao.json` e não toca em documento nenhum
2. revise um arquivo por vez: perguntas, recomendações, ligações com outros artefatos (`/referencias`, `/grafo`) e o efeito da mudança (melhora ou piora o conceito)
3. edite o que for claro; o resto vira `/registrar` (`arch_review {acao:"registrar"}`) no `TODO.md`
4. `/diff-revisao` mostra só o que mudou; `/revisar` percorre em lotes com cursor `arquivo:linha`; `/revisar-diff` lê só os alterados
5. `/concluir-revisao` atualiza o journal e lista alterados por diff real

Mexa apenas em `02-architect/`. O `TODO.md` é texto livre e opcional; `/limpar-todo` remove duplicata exata e referência `arquivo:linha` morta.

## Fase 7 — Fechar

1. `arch_validate` sem erro
2. `arch_status` confere cobertura de features e marcas
3. `arch_marca` vazio: todo pedido foi cumprido
4. `arch_review` diagnóstico: cobertura, módulos vazios, referências, ciclos
5. o que não estiver claro vira `arch_todo` com impacto
6. responda curto: o que foi criado ou alterado

## Quando o levantamento muda

Se uma feature nova aparece:

1. `arch_requirements` para ler o card
2. decida se cabe em módulo existente
3. atualize o artefato que a atende e cite a feature em `**features.**`
4. confira se o evento ou o processo mudou

Se uma feature some:

1. remova a citação em `**features.**`
2. artefato que ficou sem função vira pendência de revisão, não lápide

## Ritmo

Uma rodada boa cabe em um módulo. Prefira:

- criar um módulo inteiro com `arch_write_lote` e validar uma vez
- corrigir muitos campos com `arch_patch`, um de cada vez
- revisar com `arch_review` em lotes, sem ler arquivo inteiro no contexto

Evite:

- gravar arquivo inteiro para mudar uma linha
- validar depois de cada arquivo
- abrir arquivo que a ferramenta já resume
