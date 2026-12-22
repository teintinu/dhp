# Princípios

## 1. Problema, não solução

Requisito descreve **o que precisa ser verdade para a pessoa**, não como o sistema será construído.

| Solução disfarçada | Problema bem formulado |
|---|---|
| "usar PostgreSQL" | "o histórico precisa sobreviver à troca de aparelho" |
| "botão azul no canto" | "achar a ação principal sem procurar" |
| "cache de 5 minutos" | "o preço mostrado não pode estar velho" |
| "microserviço de rotas" | "a rota precisa responder mesmo sem rede" |

Teste: se a frase muda quando a tecnologia muda, ela não é requisito.

A integração é feature separada: `planejar-rota` não cita provedor; `integracao-google-maps` cita, com descrição, url, pricing, licenciamento e as features que atende; se houver SDK, linguagens suportadas. O que não muda com o provedor é a capacidade; o que muda é a integração.

## 2. Presente, sem história do documento

O repositório guarda o estado atual. Nada de "antes", "mudamos", "promovido", changelog, versão, fase, release, roadmap, sprint, marco, gate, data de alteração ou "próximos passos".

- decisão tomada → afirmada no texto
- decisão não tomada → pergunta aberta com identificador e impacto
- algo removido → apagado, sem lápide
- história → `git log`
- cronograma e processo → fora de 01-gather

O teste é por trecho: que problema concreto isto descreve? quem sente? o que muda se existir ou não? Três "não sei" → sai.

## 3. Fonte única e relações por citação

Um comportamento vive em um lugar:

- comportamento → card de feature
- verificação → caso de teste
- história concreta → cenário
- regra de negócio → `rules/`
- critério de decisão → `criteria/`
- vocabulário → `product/glossary.md`

Duplicar critério em três arquivos garante que um ficará errado. Relações (cenário → feature, integração → feature, feature → feature, regra → card) não se escrevem em campo-lista: são citações em crase no texto, extraídas por `/mapa`, `/grafo` e `/referencias`.

## 4. Complexidade do problema

O levantamento existe para revelar complexidade real: exceções, conflitos, dados ausentes, casos de borda, quem decide quando ninguém sabe.

Perguntas que revelam complexidade:

- o que acontece quando o dado não existe?
- quem decide quando duas integrações discordam?
- o que a pessoa vê quando falha?
- qual o pior caso aceitável?
- o que muda se a pessoa estiver offline?
- o que é proibido por lei, contrato ou política?

## 5. Vocabulário controlado

- persona, lugar e veículo têm identificador e definição
- nada é citado sem existir
- o mesmo conceito tem um nome só
- nome próprio com número continua nome próprio (`pr-444`)

## 6. Identificador é contrato

O identificador da feature é o nome canônico. Ele aparece em cenário, caso, teste, backlog e conversa.

- minúsculo, sem acento, hífen; ids de card em português
- sem número artificial
- único no repositório inteiro, inclusive entre tipos
- nunca renomeado; se mudar de ideia, cria outro e aposenta o antigo

## 7. Absorção, não exclusão

Documento legado é fila de entrada. Cada linha tem destino:

- requisito → feature
- critério → caso
- regra → `rules/`
- vocabulário → `product/glossary.md`

Só se apaga depois de conferir que nada ficou órfão.

## 8. Legibilidade por máquina

A gramática existe para o LSP e para a LLM:

- títulos com identificador em crase
- rótulos literais, sempre iguais
- campos obrigatórios explícitos
- links relativos
- listas com marcador e identificador

## 9. Simples, coeso, coerente

Nesta ordem. Um card curto e correto vale mais que um card completo e ambíguo.

- simples: sem ornamento, sem seção que ninguém usa
- coeso: cada arquivo tem um assunto
- coerente: mesma palavra, mesmo formato, mesma regra em todo lugar
