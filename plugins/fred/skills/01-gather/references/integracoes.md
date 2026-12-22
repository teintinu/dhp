# Integrações

## Integração é feature

Quando o pedido cita provedor, API ou SDK, a integração é uma feature. Não existe catálogo de provedores, pasta `product/provedores/`, coluna `fontes` nem tabela de fontes.

O identificador segue `integracao-<provedor>`, por exemplo `integracao-google-maps` e `integracao-openstreetmap`.

A capacidade continua sendo feature própria: `mapa-vetorial`, `mapa-satelite`, `pesquisar-local`. O card de integração diz quais dessas features ele consegue atender.

## Card de integração

Arquivo próprio em `features/integrations/<provedor>.md`:

```markdown
# `integracao-google-maps`

> ...

**camada.** ambos

## história
## descrição
## url
## pricing
## licenciamento
## sdk
## variações
## bordas
## fora de escopo
## Perguntas abertas
```

Obrigatórios: `descrição`, `url`, `pricing`, `licenciamento`. `camada` aceita `frontend`, `backend` ou `ambos` e é o único campo de arquitetura. `história`, `variações` e `bordas` completam o comportamento. `sdk` só existe quando a integração oferece SDK. As features atendidas saem das citações em crase no corpo, não de lista.

## Descrição

O que a integração entrega, em termos de produto: dados, cobertura, qualidade, restrição. Não é manual de API nem decisão de arquitetura.

## URL

Uma ou mais URLs oficiais: documentação, página de preço, termos. É a fonte para conferir preço e condição.

## Pricing

O objetivo é dar noção de custo, não fechar contrato.

- escreva por unidade de uso (requisição, imagem, tile, minuto, conta) quando existir
- agrupe por feature relacionada quando o preço mudar por recurso
- use `###` para agrupar, nunca `##`: `##` começa outra seção do card
- use tabela quando houver mais de um item
- multiplique pelo volume diário ou mensal estimado
- onde não houver preço público, escreva `sob consulta`
- não invente número, desconto nem limite
- preço é referência e muda; o link oficial é o que se reconfere

```markdown
| feature relacionada | unidade | preço | condição |
|---|---|---|---|
| `mapa-satelite` | imagem | ... | ... |
```

Quando o pricing não couber no card, não escreva prosa infinita: abra uma pergunta aberta `estudar-pricing-<integração>` com impacto — é a issue do levantamento — e deixe a tabela com o que já se sabe.

## Licenciamento

O card registra o que os termos do provedor permitem. Responda o que se sabe; o que não se sabe vira pergunta aberta.

- pode guardar? por quanto tempo?
- pode cachear?
- pode redistribuir?
- exige atribuição? como?
- pode usar comercialmente?
- pode combinar com outro provedor?
- dado derivado herda a licença?
- pode usar offline?
- pode aparecer em tela de terceiro?
- o que acontece se o plano ou os termos mudarem?

```markdown
## licenciamento

- guardar: <sim/não e prazo>
- cachear: <sim/não>
- redistribuir: <sim/não>
- atribuição: <como>
- uso comercial: <sim/não>
```

A regra geral do produto continua em `rules/`; o card guarda o que é específico daquela integração.

## SDK

Só quando a integração oferece SDK. O card precisa dizer em que linguagens o SDK existe, porque isso muda o que o produto consegue construir.

```markdown
## sdk

- linguagens: JavaScript, Python, Java
- plataformas: <se importar>
```

Sem SDK, apague a seção. Com SDK e linguagens desconhecidas, escreva `sob consulta` e abra uma pergunta aberta.

## Features atendidas

A integração cita em crase as features que consegue atender, no corpo do card:

```markdown
## descrição

Atende `mapa-vetorial` e `mapa-satelite`; para o que não atende, descreva sem citar o id (citação negativa não vira aresta).
```

- a relação é integração → feature; não o contrário
- a feature não cita provedor como dependência: ela descreve a capacidade
- duas integrações podem citar a mesma feature
- `/grafo` e `/mapa` extraem a relação das citações; não escreva `features relacionadas`
- quando a ausência de uma feature muda o comportamento, registre em `bordas`
- quando a pessoa escolhe desligar uma feature por custo, registre em `## variações`

## Várias integrações

Uma integração pode ter duas camadas (frontend/backend) no mesmo card, com variações; não crie dois cards só porque a camada muda. `planejar-rota` continua uma feature. O comportamento quando uma falha ou quando as duas discordam fica nas bordas da feature ou no card de integração correspondente, sem duplicar a mesma frase nos dois.

## Licença e privacidade

Licença, privacidade e redistribuição são regra de produto. O card registra o que o provedor permite em `## licenciamento`; a regra que vale para todo o produto fica em `product/regras/`. Preço não substitui licença.

## O que o validador confere

- `integracao-*` tem `## descrição`, `## url`, `## pricing` e `## licenciamento`
- `## url` contém link http(s)
- `## pricing` e `## licenciamento` não estão vazios
- `## sdk`, quando existe, não está vazio e declara as linguagens suportadas
- toda feature citada no card existe e é feature
- `camada`, quando existe, é frontend, backend ou ambos
- integração não se relaciona consigo mesma

## Perguntas que o levantamento deve responder

- quais features essa integração atende e quais não atende?
- o que acontece quando o provedor falha, muda o preço ou impõe limite?
- o que os termos permitem guardar, cachear e redistribuir?
- o preço por feature muda o que a pessoa pode ligar?
- se houver SDK, quais linguagens e plataformas são suportadas?
- o produto repassa o custo, absorve ou limita por plano?
