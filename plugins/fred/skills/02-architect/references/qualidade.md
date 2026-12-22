# Qualidade, rubrica e anti-padrões

## Critério de pronto

Uma rodada está pronta quando:

- `/validar` não tem erro; `/portao` não piorou a cobertura; `commit` e `corpusHash` foram devolvidos
- revisão incremental concluída: `arch_revisao` ação `concluir` sem arquivo esquecido; nenhum documento foi mutado por `iniciar`
- os avisos restantes foram lidos e aceitos de propósito
- `README.md` bate com as pastas: nenhum módulo fora do índice
- todo arquivo tem resumo `>` como segunda linha não vazia
- toda feature relevante do levantamento é citada por algum artefato
- todo artefato citado existe
- todo processo tem progresso e variáveis tipadas coerentes com os passos
- toda escrita tem comando; toda leitura tem consulta
- todo campo tem tipo e validação; todo atributo carrega a entidade
- a prioridade pertence à fase 01 e é herdada das features citadas em `**features.**`; não há `Importância`/`Prioridade` em markdown de 02 (só nomes de arquivos/pastas quando refletida)
- todo artefato termina com `## referências`, com identificadores e o porquê
- nenhuma marca de revisão pendente
- o que ficou em aberto está em `arch_todo`, com impacto

## Rubrica

| Dimensão | Pergunta |
|---|---|
| coesão | o módulo muda por um motivo só? |
| acoplamento | a dependência é de negócio e está declarada? |
| completude | o levantamento inteiro tem arquitetura, sem sobra e sem excesso? |
| clareza | quem conhece o negócio entende o nome e a descrição? |
| rastreabilidade | dá para ir da feature ao artefato e voltar? |
| consistência | o mesmo conceito tem o mesmo nome em todo lugar? |
| simplicidade | existe artefato que ninguém usa? |

## Anti-padrões

### Módulo técnico

`core`, `shared`, `utils`, `api`, `services`. É camada, não negócio. Se o módulo não tem entidade nem processo, provavelmente não existe.

### Processo que é comando

Processo com um passo só, sem variável e sem progresso. Vira `statement`.

### Processo que é tela

Processo que descreve campos, botões e navegação. Processo descreve trabalho; a tela está em `ui/`.

### Comando que não escreve

Não muda entidade. É consulta ou é processo.

### Consulta que escreve

Consulta com `escreve em`. É erro de desenho: a escrita precisa de comando.

### Evento sem reação

Evento que ninguém consome ou que só repete o nome do comando. Ou alguém reage, ou o evento não existe.

### Evento como pedido

`enviar-email` como evento. Evento é fato: `email-enviado`.

### Entidade sem id tipado

Toda entidade tem `id-do-<entidade>` do tipo `<Entidade>Id`. Id como texto não existe nesta fase.

### Número, texto ou data solto

Campo `preco` do tipo `decimal`, `distancia` do tipo `inteiro`, `duracao` em minutos. O tipo carrega unidade, conversão e formatação: use `moeda`, `distancia`, `duracao` ou um tipo do módulo.

### Atributo sem a entidade

`nome`, `preco`, `status` dentro de `item`. O nome é `nome-do-item`, `preco-do-item`, `status-do-item`.

### Campo sem validação

Toda linha de tabela de dados tem validação concreta. `—` não vale.

### Marca de revisão esquecida

`!!`, `@@` ou `##` inline no arquivo e a rodada terminou. Execute e conclua com `/concluir-marca`; o texto anterior é preservado.

### Índice por precaução

Índice que nenhuma consulta ou processo usa. Índice é conceito porque alguém procura por ele.

### Referência quebrada

Citar `cliente` sem existir `entities/cliente.md`. O validador acusa; não deixe passar.

### Feature órfã

Feature do levantamento que nenhum artefato cita. `arch_status` mostra a cobertura; trate como arquitetura faltando ou como feature fora de escopo registrada em `arch_todo`.

### Papel que é permissão técnica

`admin`, `superuser`, `role_1`. Papel é conceito de negócio: `operador`, `cliente`, `parceiro`.

### Widget que é formato

Widget para mostrar um texto ou uma data. Isso é tipo de campo, não widget.

### Config que é infraestrutura

`DATABASE_URL`, `PORT`, `SECRET_KEY`. Config é parâmetro de negócio.

### Dependência externa desenhada

Descrever payload, autenticação, retry e biblioteca de uma API externa. O índice registra o que a API fornece e quem usa; o resto é implementação.

## Como registrar o que falta

Use `arch_todo` com impacto:

- **alto** — sem isso a arquitetura não fecha (referência quebrada, processo sem progresso)
- **médio** — decisão de negócio pendente que muda um artefato
- **baixo** — refinamento de descrição que não muda a forma

Pendência sem impacto não ajuda. Se a resposta depende de alguém, a pendência diz de quem.

## Revisão geral

Use `/revisar` (`arch_review`) ou `/revisar-tudo` (`arch_revisao`). `arch_review` faz, nesta ordem:

| Ação | O que faz |
|---|---|
| `diagnostico` | cobertura, módulos sem processo/ui/entidade, referências, ciclos, avisos |
| `lote` | devolve os arquivos em unidades citáveis, com cursor estável `arquivo:linha` até o fim |
| `arquivo` | relê um arquivo com faixa de linhas |
| `registrar` | anexa achado normalizado ao bloco `revisar` do `TODO.md`, sem duplicar impacto |

O modelo lê o diagnóstico, percorre os lotes, corrige o que é claro e transforma o resto em pendência registrada.
