# AGENTS.md

> regras do repositório de requisitos: o que entra, o que não entra e como validar.

Regras para quem escreve neste repositório. O objetivo é documento **legível por pessoa e validável por máquina**.

## 0. Contexto

- Quem escreve: <uma pessoa, com apoio de LLM>.
- O que é: levantamento de requisitos, não implementação.
- Só o problema: sem tecnologia, arquitetura, prazo, banco, serviço ou código. A prioridade é atributo de leitura de cada identificador, não prioridade de produto.
- Integração com provedor, API ou SDK é feature: `integracao-<provedor>` com descrição, url, pricing, licenciamento e features relacionadas; se houver SDK, linguagens suportadas.
- Perguntar e recomendar é bem-vindo; recomendação não vira requisito sem confirmação.
- Marca fica em `bands/`: logomarca, `paleta.md` e regras de uso. Não é camada de requisito.

## 1. Presente

Proibido: "antes era", "mudou", changelog, data de alteração, versão de feature.

- algo removido: apague, sem lápide
- decisão aberta: `## Perguntas abertas`
- história: git

## 2. Regra de ouro

Antes: procurar o identificador, não inventar. Depois: entrar no mapa da família e ligar o que foi criado.

## 3. Camadas

| Camada | Pasta | Responde |
|---|---|---|
| negócio | `product/` | por quê, quanto, decisões |
| produto | `features/` | o que o aplicativo faz |
| domínio | `domain/` | quem, onde, o que acontece, verificação |

Fonte única: comportamento em um lugar, referência nos outros.

## 4. Identificadores

- minúsculo, sem acento, hífen
- sem número artificial
- único no repositório inteiro, inclusive entre tipos
- canônico é o da feature
- nunca renomear; aposentar

## 5. Gramática

Ver `references/gramatica.md` do skill ou as seções abaixo.

## 6. Validação

`req_validate` no harness; `python3 01-gather/scripts/validar.py` — ids, links, campos, perguntas.

## 7. Checklist

**Feature.** id livre · história em uma frase · entra e sai · bordas · fora de escopo · mapa · cenário.
**Integração.** `integracao-*` · descrição · url · pricing · licenciamento · features relacionadas · SDK com linguagens · bordas.
**Marca.** `bands/README.md` · logomarca · `bands/paleta.md` · uso e restrições.
**Cenário.** campos obrigatórios · features existentes · deriva de.
**Caso.** dado, quando, então · cenário e feature.
**Descrição.** por que o identificador existe, ampla, sem persona nem cenário; persona usa papel ou uso do produto.

## 8. Estilo

Português do Brasil, frase curta, voz ativa, comportamento e não implementação.

## 9. O que não fazer

Sem épico, história de usuário, métrica, arquitetura, fornecedor escolhido fora de card de integração, marca fora de `bands/`, índice manual, contador, lápide.

## 10. Git

Uma edição coerente = um commit `camada: intenção`.
