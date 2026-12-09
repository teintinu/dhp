# Comandos, eventos, consultas e entidades (CQRS + EDA)

A solução separa quem escreve de quem lê e faz o trabalho conversar por evento. Este documento descreve o contrato conceitual; a implementação virá depois.

## O barramento

Todo comando e toda consulta recebem, como primeiro argumento, o **barramento de comunicação entre módulos**. O barramento tem duas faces:

- **escrita** — usada pelo `statement`; permite mudar o estado das entidades
- **leitura** — usada pela `query` (e também pelo `statement`); permite apenas ler
- **evento** — usada por quem produz fato; emite o evento e entrega a quem reage

Conceitualmente:

- o `statement` recebe o barramento de escrita e pode ler e escrever; a escrita é o que ele faz de diferente
- a `query` recebe o barramento de leitura e só lê; tentar escrever numa consulta é erro de desenho
- emitir evento é sempre possível, mas evento é fato, não pedido

O barramento é o que permite um módulo usar o outro sem se acoplar à implementação: quem escreve não conhece quem lê; quem reage não conhece quem emitiu.

## `statements/` — comando

Comando é a única porta de escrita.

Um comando:

- **recebe** os dados da intenção, com tipo e validação em `## entradas`
- **lê** o que precisa para validar
- **escreve em** uma ou mais entidades
- **devolve** o que quem chamou precisa saber (o identificador criado, o resultado)
- **dispara** o evento que representa o fato consumado, quando existe

O `## efeito` é a parte que pensa: o que muda, o que precisa ser verdade antes, o que nunca pode acontecer. Exemplos:

- "não cria pedido sem item; recalcula o total a partir dos itens, nunca confia no valor enviado"
- "só aceita cancelamento enquanto o status for `pendente`; depois disso, recusa"
- "se o estoque acabou entre a leitura e a escrita, recusa e orienta a tentar de novo"

Comando não é formulário, não é tela e não é endpoint. Vários comandos podem atender a uma tela.

Sinais de comando errado:

- não escreve nada (é consulta)
- escreve sem validar nada (é script)
- recebe um pacote genérico de campos sem dizer o que é obrigatório
- dispara evento que só repete o nome do comando

## `events/` — evento

Evento é fato consumado, no passado: `pedido-criado`, `pagamento-recusado`, `rota-alterada`.

Um evento:

- é **disparado por** um comando ou um processo
- carrega em `## dados` o que quem reage precisa, com tipo e validação por campo, sem obrigar a consultar de volta
- diz em `## quando acontece` a condição exata do fato e o que **não** gera o evento
- lista em `**quem reage.**` os processos, telas ou comandos que reagem

Regras:

- o nome descreve o fato: verbo no particípio ou substantivo de ação concluída
- o payload é mínimo e suficiente; dado que só um interessado precisa pode ser buscado por consulta
- evento não é pedido: não peça, não mande fazer, não carregue intenção
- evento sem quem reage é evento órfão: ou alguém reage, ou ele não existe
- evento é passado; mudar o passado não é possível, então não existe "evento cancelado", e sim um novo fato

Relação com processo: evento pode **iniciar** processo. É assim que uma reação em cadeia começa.

## `queries/` — consulta

Consulta é leitura. Nunca escreve.

Uma consulta:

- **lê de** uma ou mais entidades
- **recebe** filtros tipados, com validação
- **devolve** o que importa, descrito em conceito: lista de pedidos com status, total e data; não "um array de objetos com 14 campos"
- declara `## filtros` quando a leitura varia
- pode ser usada por ui, por processo ou por outro módulo

Regras:

- o recorte é parte do conceito: "pedidos do cliente", "abastecimentos do mês", "promoções válidas agora"
- consulta não esconde regra de negócio; se a leitura precisa decidir algo, isso é processo
- consulta não é relatório pronto; relatório é composição de consultas na ui
- consulta não recebe barramento de escrita

## `entities/` — entidade

Entidade é o que se guarda: tabela, campos tipados, índices e referências.

Cada entidade responde:

- **tabela** — onde o dado mora, em conceito (`pedidos.pedido`)
- **campos** — nome qualificado, tipo, obrigatoriedade, significado e validação
- **índices** — como se acha o dado sem varrer; nome próprio, porque é conceito
- **referências** — `ref-para-<entidade>` com tipo `<Entidade>Id`

Regras:

- toda entidade tem `id-do-<entidade>` do tipo `<Entidade>Id`; o tipo é implícito
- todo atributo local carrega a entidade: `nome-do-posto`, `preco-da-gasolina-no-posto`
- toda referência usa `ref-para-<entidade>` e o tipo da entidade alvo
- todo campo tem tipo e validação; número, texto ou data solto não valem
- índice existe porque uma consulta ou um processo precisa dele, não por precaução
- o nome da tabela é conceitual e estável; não é nome de ORM

## `types/` — tipo do módulo

Tipo é o que dá semântica ao dado: medida, enumeração ou composição.

- `distancia`, `duracao`, `moeda`, `percentual` são tipos do núcleo e já vêm com unidade
- `consumo-de-eletricidade` (kWh/km), `consumo-gasolina` (km/l), `consumo-alcool` e `consumo-flex` são tipos do módulo; o flex compõe os outros e tem regra própria
- enumeração tem `## opções` com id, descrição e ícone sugerido, porque quem mostra precisa saber o que cada valor significa e como representá-lo
- `unidades` e `conversão` dizem o que pode ser convertido, por exemplo km para milhas ou litros por 100 km para km por litro
- tipo é reutilizável: qualquer módulo cita o id

Perguntas que revelam entidade faltando:

- onde fica o histórico desta mudança?
- este dado é do processo ou da entidade?
- quem guarda a configuração aplicada no momento do fato?
- este campo é derivável de outro? (se for, não guarde)

## Como as peças se ligam

```
papel ──inicia──► processo ──passo──► statement ──escreve──► entidade
                      │                    │
                      │                    └──dispara──► evento ──inicia──► processo
                      └──passo──► query ──lê──► entidade
ui ──usa──► processo/query/statement
```

- toda escrita tem um `statement` como dono
- todo fato relevante vira `evento`
- toda leitura tem `query` como dono
- processo coordena, não substitui comando nem consulta
