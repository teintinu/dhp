# Auditoria do problema

A invariante de `01-gather/` é uma pergunta só: **qual problema existe, para quem e por quê.** Todo arquivo, seção e linha responde a ela; quando não responde, sai ou migra.

## Teste de pertinência

Aplique por trecho, não por arquivo:

1. que problema concreto isto descreve?
2. quem sente esse problema?
3. o que muda, para quem usa, se isto existir ou não existir?

Três "não sei" → o trecho sai. Se for útil em outra camada, **migre antes de apagar**. Nunca apague antes de absorver: requisito vira card, critério vira caso, regra vai para `rules/`, vocabulário vai para o glossário.

## O que não pertence

- versão, `v1.0`, `v2`, "versão do motor", changelog, "antes era", "mudamos"
- fase, release, roadmap, sprint, `T+8`, "semana 1", marco (M1), gate (G1–G7)
- OKR, meta numérica de negócio, NPS, MAU, D30, contagem de requisitos
- DoD, DoR, checklist de lançamento, estratégia de teste, pirâmide de teste
- índice, sumário, README de pasta, "como ler este documento", tabela de mapa, lista de ids, grafo ou contagem por família
- glossário paralelo: o único glossário é `product/glossary.md`, em cards `term`
- anexo, "ambiguidades do SPEC", rastreabilidade, modelo de dados, arquitetura, inventário de telas, hierarquia de flags, "quem faz a chamada", contrato de API
- preço de produto, tabela de plano, proposta comercial, projeção de conversão
- "próximos passos", "o documento é vivo", "atualizar a cada release"
- numeração de seção (`## 8.`, `## 22. Anexos`, `7.16`) e navegação `[Anterior]/[Próximo]`
- título com "PRD", "SPEC" ou "documento de produto": o nome do arquivo diz o que ele é
- `features`, `features relacionadas`, `depende de`, `escopo`, `origem`, `fontes`, `features que toca`: relação é citação em crase, extraída por `/mapa`, `/grafo` e `/referencias`
- "fora de escopo" repetido em cada card: existe uma vez por família
- marcador de revisão sem dono acumulado sem conclusão

## Onde cada coisa mora

| Conteúdo | Destino |
|---|---|
| por que o produto existe, para quem, o que não é, o que fica fora | `product/produto.md` (um arquivo) |
| política acima de qualquer feature (LGPD, licença, dinheiro, segurança) | `rules/` em cards `rule` |
| o que decide, ordena ou classifica um resultado | `criteria/` em cards `criterion` |
| comportamento observável com quem/entra/sai/bordas | `features/<família>/` em cards `feature` |
| provedor externo, com url/pricing/licenciamento/camada | `features/integrations/` em `integracao-*` |
| pessoa, lugar, objeto, episódio, prova, objetivo ponta a ponta | `domain/` |
| palavra do produto | `product/glossary.md` em card `term` |
| marca, paleta | `bands/` |
| como escrever e revisar | `AGENTS.md`, gerado por `/gravar-agents` |

## Derivados são calculados, nunca escritos

Índice, mapa de família, grafo, contagem, cobertura e lista de referências saem de `/status`, `/mapa`, `/grafo`, `/referencias`, `/buscar` e `/auditar`. Nunca escreva à mão, nunca grave tabela derivada em documento. Se alguém pedir "um índice", rode a ferramenta e cole a saída na conversa.

## Procedimento

1. `/status` e `/validar`: fotografe erros, avisos e cobertura antes de tocar.
2. `/marcas`: liste o que está pendente; não conclua marca que não foi cumprida.
3. Varra `product/` primeiro. Se o conteúdo não descreve o problema, decida o destino (`rules/`, `criteria/`, `features/`, glossário) e só então apague.
4. Depois varra `features/` e `domain/` atrás dos mesmos antipadrões.
5. Corrija um arquivo por vez, com `/editar-prosa`, `/editar-card` ou `/aplicar-correcao`; use `dry_run` quando houver dúvida e confira com `/diff`.
6. Apague com `/apagar` (backup em `tmp/.req-backup/`) e diga em que commit o texto continua recuperável.
7. `/auditar` e `/validar` no fim: nenhum erro novo. `/gravar-agents` se a regra mudou.

## Limites do ferramental

`req_*` não cria arquivo de prosa nem renomeia arquivo. Se faltar `rules/`, `criteria/` ou `domain/journeys/`, crie o arquivo com editor ou terminal, **um por vez**, e valide em seguida. Nunca invente identificador, preço, licença ou cota; o que não se sabe fica escrito como "conferir na fonte".

## Critério de aceite

- `product/` tem no máximo `produto.md`, `glossary.md` e, só se insubstituíveis, arquivos de política que ainda não migraram para `rules/`
- nenhum campo-lista de relação (`features`, `features relacionadas`, `depende de`, `escopo`, `origem`, `fontes`)
- zero `## N.`, zero "PRD", zero versão, zero fase, zero índice, zero anexo
- nenhum arquivo de documento sem card — exceção: `product/produto.md` e `product/glossary.md`
- cada arquivo restante responde ao teste de pertinência por escrito, em uma linha
- `/validar` sem erro novo em relação à fotografia inicial
- nenhuma tabela derivada sobrando em documento

## Relatório

Tabela curta: arquivo apagado → em que commit o texto vive → o que foi absorvido e onde. Depois, o que ficou em `product/` e por quê, em uma linha cada. Por último, o que virou ferramenta (`/mapa`, `/status`, `/grafo`, `/auditar`) e o que sobrou pendente, com impacto.
