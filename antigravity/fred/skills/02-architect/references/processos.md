# Processos

Processo é a unidade de trabalho da solução: começa por um gatilho, avança por passos, guarda variáveis e termina com progresso conhecido. Substitui a ideia de "função que chama um endpoint": o clique inicia um processo; a tela acompanha o processo até o fim.

## Por que processo, e não comando

Um `statement` registra uma mudança pontual. Um processo coordena várias mudanças, espera, decisão e tempo. Use processo quando:

- o trabalho tem mais de um passo e pode falhar no meio
- a pessoa precisa ver andamento, não só o resultado
- o trabalho pode levar horas, dias ou meses
- mais de uma parte da ui precisa reagir ao mesmo trabalho
- o trabalho precisa sobreviver à sessão ou a uma queda
- um evento ou agendamento, e não uma pessoa, dispara o trabalho

Se é um passo só, é `statement`. Se é leitura, é `query`.

## Gatilho

`**inicia com.**` responde o que faz o processo começar. As origens possíveis:

- ação na ui (botão, envio de formulário, confirmação)
- evento de outro processo ou de um comando
- agendamento (hora, intervalo, data)
- chegada de dado externo
- reação a uma mudança de variável de outro processo

Um processo pode ter mais de uma origem. O gatilho é conceito: não descreva rota, endpoint nem fila.

## Instâncias

`**instâncias.**` responde quantos processos iguais podem correr ao mesmo tempo.

- `única`: existe no máximo uma instância viva; iniciar de novo enquanto roda é recusado ou reaproveita a existente
- `uma por <chave>`: existe uma instância por chave de negócio; a chave é um dado do processo (`pedido`, `cliente`, `veiculo`)

A chave define o que é "o mesmo trabalho". Escolher a chave errada gera instância duplicada ou bloqueio indevido.

## Duração e persistência

`**duração.**` responde por quanto tempo o processo pode ficar vivo.

| Valor | O que significa |
|---|---|
| `memória` | começa e termina na mesma sessão; não precisa sobreviver a recarga |
| `segundos`, `minutos` | curto, mas pode precisar de acompanhamento |
| `horas`, `dias`, `meses` | precisa ser persistido e retomado |

Processo persistido tem estado observável, pode ser retomado e pode ser consultado por quem acompanha. Processo em memória pode ser acompanhado pela ui que o iniciou.

## Progresso

`**progresso.**` responde como a pessoa sabe onde o processo está. Sempre é uma variável do processo.

- `status: \`pendente\` | \`pago\` | \`despachado\` | \`entregue\` | \`cancelado\`` — a variável se chama `status` e os valores são finitos e ordenados pelo significado de negócio
- `percentual: \`variavel\`` — a variável guarda de 0 a 100

Os passos atualizam o progresso. O progresso nunca é calculado pela tela.

## Variáveis

Variável é o dado que os passos leem e escrevem. Cada linha de `## variáveis` responde:

- **variável** — nome curto, em crases
- **o que guarda** — o dado e o significado
- **quem preenche** — o gatilho, um passo, uma pessoa ou um evento
- **evento ao mudar** — o evento disparado quando a variável muda, ou `—`

Regra central: **mudar variável não dispara evento automaticamente.** Só dispara quando a linha declara o evento. Quando declara, o payload do evento são as variáveis do processo.

Variáveis típicas: o próprio objeto do processo (`pedido`), o progresso (`status`), o dono (`cliente`), o motivo de espera, o último erro, a data prevista.

## Passos

`## passos` descreve a sequência. Cada linha responde:

- **passo** — nome curto
- **o que acontece** — a decisão, a espera, a validação, o efeito
- **usa** — o `statement`, a `query` ou o `evento` que o passo aciona
- **muda** — as variáveis que o passo escreve

Tipos de passo que valem a pena reconhecer:

| Tipo | Exemplo |
|---|---|
| validação | conferir estoque antes de reservar |
| comando | registrar pagamento |
| espera | aguardar confirmação do provedor |
| decisão | seguir por entrega ou retirada |
| paralelo | reservar estoque e cobrar ao mesmo tempo |
| compensação | estornar quando o passo seguinte falha |
| encerramento | marcar como entregue ou cancelado |

Passo que só lê não muda estado. Passo que só muda estado é um `statement` e o processo pode ser desnecessário.

## Papéis

`**papéis.**` lista quem pode iniciar o processo. Papel não diz quem pode executar cada passo: isso é do `statement` que o passo usa.

Um processo pode ter papéis diferentes do comando que ele chama: quem inicia é `cliente`, mas o passo interno pode rodar como sistema.

## Relação com a ui

- a ui que iniciou acompanha o processo e mostra o progresso
- outra parte da ui pode acompanhar pelo progresso ou por evento, sem ter iniciado
- ação condicionada a papel desabilita quando o usuário não tem o papel
- processo longo mostra estado ao voltar para a tela; processo em memória pode desaparecer

## Relação com eventos

- comando que dispara evento inicia processos que reagem a ele
- processo pode disparar evento no fim ou no meio
- variável associada a evento dispara com o payload das variáveis
- agendamento pode iniciar processo sem pessoa

## Erros e saídas

Todo processo precisa responder o que acontece quando:

- um passo falha: para, compensa ou tenta de novo?
- o prazo vence: cancela, escala para alguém?
- a pessoa desiste: existe cancelamento?
- o processo fica órfão: quem percebe?

Registre isso em `o que acontece` do passo ou no `## efeito` do comando. Se a resposta ainda não existe, vira `arch_todo`.
