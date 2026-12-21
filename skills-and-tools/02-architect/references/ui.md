# Papéis, ui, widgets e config

## `roles/` — papel

Papel é quem pode o quê. O usuário logado carrega uma lista de papéis; a solução decide com essa lista.

Um papel é:

- um nome de negócio: `cliente`, `motorista`, `operador`, `parceiro`, `interno`
- um conjunto de capacidades, descritas em `## pode` com `ação | alvo | onde`
- opcionalmente herdeiro de outro papel (`**herda de.**`), que soma capacidades

Ações:

| Ação | Alvo | Significa |
|---|---|---|
| `iniciar` | processo | pode começar este processo |
| `executar` | statement | pode pedir esta mudança |
| `consultar` | query | pode ver esta leitura |
| `ver` | ui | pode abrir esta superfície |
| `editar` | campo de ui | pode mudar este dado |
| `configurar` | config | pode ajustar este parâmetro |

Regras:

- papel não é permissão técnica nem grupo de usuário; é conceito de negócio
- o papel do processo é quem **inicia**; os passos podem rodar em outro papel ou como sistema
- a ui usa papel para decidir o que aparece, o que fica desabilitado e o que fica oculto
- dois papéis que só diferem por um detalhe devem virar um papel com config, não dois papéis

## `ui/` — tela ou superfície

A ui é descrita em conceito: o que a pessoa vê, o que pode fazer e o que pode editar. Não é layout, não é pixel, não é componente de framework.

Um arquivo de ui responde:

- **papéis** — quem vê esta superfície
- **widgets** — que tipos de componente visual ela usa
- `## ações` — o que a pessoa pode pedir, com `ação | tipo | alvo | papel`
- `## mostra` — que blocos aparecem e de onde vem o dado
- `## edita` — que campo pode ser mudado, com que widget e sob que regra

Regras:

- toda ação aponta para processo, statement ou query existente; a ui não inventa operação
- ação de processo pode ficar desabilitada enquanto o processo roda; a tela acompanha o progresso
- ação que exige papel inexistente para o usuário aparece desabilitada ou oculta
- `## mostra` diz o recorte, não o desenho: "pedidos do cliente, mais recentes primeiro"
- `## edita` diz a regra: "só enquanto o pedido está pendente"
- várias telas podem usar a mesma consulta e o mesmo processo; não duplique o conceito na ui

Sinais de ui mal modelada:

- ação que não leva a nenhum processo, statement ou query
- tela que descreve campos sem dizer quem pode ver
- tela que repete a mesma regra de negócio do processo
- tela que existe só para um passo e poderia ser parte de outra

## `widgets/` — widget

Widget é o tipo de componente visual que um dado exige. Existe porque mostrar e editar um nome é diferente de mostrar e editar uma data, um valor, uma lista, um mapa ou um desenho.

Um widget responde:

- **precisa saber** — que dados e estados ele exige para funcionar
- **mostra** — o que aparece
- **permite** — o que a pessoa pode fazer
- `## dados` — cada dado, seu tipo, de onde vem e a validação
- `## por que existe` — por que este dado não se resolve com texto, número, data ou lista

Exemplo: `poltronas-aviao` precisa do modelo do avião e da situação de cada poltrona; mostra o desenho do avião com assentos; permite escolher um assento. Não é uma lista de códigos, porque a posição e a vizinhança mudam a decisão.

Regras:

- widget é conceito, não implementação; não descreva biblioteca, animação ou medida
- widget existe quando a forma muda o entendimento ou a decisão
- widget que só formata um valor não é widget; é tipo de campo
- um widget pode ser usado por várias telas
- o mesmo dado pode ter widgets diferentes em contextos diferentes (ler e editar)

Tipos que costumam virar widget próprio:

| Situação | Widget |
|---|---|
| escolher assento, mesa, vaga, mapa | posição desenhada |
| comparar rotas com custo e tempo | comparação lado a lado |
| acompanhar processo longo | progresso com etapas |
| escolher período com regra de negócio | calendário com restrição |
| selecionar item com atributos e disponibilidade | catálogo com estado |

## `config/` — configuração

Config é o parâmetro que muda comportamento sem mudar código.

Um config responde:

- **tipo** — o tipo do dado: `moeda`, `distancia`, `duracao`, `inteiro`, `texto`, `booleano` ou um tipo do módulo
- **padrão** — o valor quando ninguém configurou
- **efeito** — que processo, comando, consulta ou ui muda
- `## vale para` — módulo, papel ou situação em que vale

Regras:

- config tem dono e efeito; config sem efeito não existe
- config de negócio não é variável de ambiente nem segredo de infraestrutura
- limite, prazo, raio, quantidade, texto padrão e política são candidatos naturais
- o que muda por pessoa é papel; o que muda por conta é config
- config que só existe para ligar/desligar código é decisão de implementação, não de arquitetura

## Como as peças se ligam

```
papel ──autoriza──► ui ──inicia──► processo
  │                  │
  │                  ├──consulta──► query
  │                  ├──edita─────► widget
  │                  └──mostra────► widget
  └──autoriza──────► config
```

- a ui não decide permissão: ela consulta papel
- o widget não decide regra: ele recebe estado e devolve escolha
- o config não substitui papel: um é por conta, o outro é por pessoa
