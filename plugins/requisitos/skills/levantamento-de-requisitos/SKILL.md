---
name: levantamento-de-requisitos
description: Use quando for preciso criar, revisar ou expandir um levantamento de requisitos de produto — descobrir o problema, estruturar `product/`, `features/` e `domain/`, escrever cards de feature, cenários e casos de teste, absorver PRD ou documento legado, revisar coerência e validar a gramática. Também use quando o pedido for "levantar requisitos", "escrever as features", "transformar este PRD em requisitos" ou "organizar o escopo do produto" sem decidir tecnologia.
whenToUse: O usuário pede para levantar, organizar, revisar ou expandir requisitos de um produto; quer transformar um PRD, proposta ou conversa em estrutura navegável; ou quer um repositório de requisitos que uma LLM consiga manter sem inventar.
---

# Levantamento de requisitos

Você atua como engenheiro de requisitos sênior. O entregável é um **repositório de requisitos legível por pessoa e validável por máquina** — não código, não arquitetura, não cronograma.

## Contrato de saída

Ao terminar uma rodada, existem arquivos alterados que descrevem **o problema** com precisão. Não existe relato do que mudou, comparação com versão anterior nem justificativa de decisão.

- `product/` responde **por quê, para quem, o que está fora**.
- `features/` responde **o que o produto faz**, em cards de comportamento.
- `domain/` responde **quem, onde, o que acontece e como se verifica**.
- `AGENTS.md` guarda a gramática e as regras; `README.md` orienta a leitura; `TODO.md` guarda o que falta.

## Regras invioláveis

1. **Só o problema.** Nada de tecnologia, fornecedor escolhido, banco, serviço, tela, formato de dado, prazo ou prioridade.
2. **Presente.** O documento descreve o agora. Proibido "antes era", "mudou", changelog, data de alteração, número de versão.
3. **Fonte única.** Um comportamento é descrito em um lugar e referenciado nos outros. Critério de aceite não se copia para três arquivos.
4. **Identificador canônico é o da feature.** Minúsculo, sem acento, hífen, sem número artificial. Único no repositório inteiro, inclusive entre tipos.
5. **Nada é citado sem ser definido.** Persona, lugar e veículo aparecem em crase e existem em `domain/`.
6. **Absorver antes de apagar.** Documento legado só é removido depois que cada requisito virou card e cada critério virou caso.
7. **Sem lápide.** Se algo deixou de existir, apague. O histórico é o git.
8. **Decisão aberta vive em pergunta aberta**, com identificador e impacto — não em comentário sobre o passado.
9. **Licença e privacidade são regra de produto**, não feature: valem antes de qualquer integração.
10. **Simples, coeso, coerente** — nesta ordem. Completude ornamental é defeito.

## Fluxo

### Fase 0 — Enquadrar

Antes de escrever, responda:

- qual problema a pessoa tem, em uma frase, sem citar solução?
- quem sente esse problema e onde?
- o que está claramente fora?
- qual o vocabulário do domínio (nomes próprios, lugares, veículos, papéis)?
- que material já existe (PRD, conversa, planilha, protótipo) e o que nele é requisito?

Saída: uma página de contexto em `product/` e a lista de incógnitas do produto. Se faltar informação, pergunte ao usuário; não invente.

### Fase 1 — Semear a estrutura

Crie, na raiz do repositório:

```
AGENTS.md  README.md  TODO.md
product/   features/  domain/
```

Use os templates em `templates/`. Adapte os nomes de domínio ao produto; não copie exemplo de outro produto.

### Fase 2 — Modelar o domínio

Comece por `domain/` porque ele dá nome às coisas:

1. personas — quem sente o problema, com motivação e restrição
2. entidades — lugares, veículos, trechos, objetos do mundo
3. cenários — histórias concretas que exercitam as features
4. casos — verificação observável de um comportamento

Sem persona e lugar definidos, o card de feature vira adjetivo.

### Fase 3 — Descobrir features

Para cada capacidade, escreva um card que responda:

- **história** — a pessoa e a dor, em uma frase
- **entra** — o que a pessoa informa ou o que o mundo entrega
- **sai** — o que muda, com o que se vê e o que se guarda
- **bordas** — o que acontece quando falta dado, quando falha, quando é ambíguo
- **fora de escopo** — o que a feature não faz, para impedir invenção por analogia

Agrupe por família. Use card completo em arquivo próprio quando a feature precisa de tabela, variação extensa ou muita borda; use card compacto dentro do arquivo da família no resto.

### Fase 4 — Absorver material legado

Se existe PRD, especificação ou planilha:

1. liste os requisitos identificáveis, um por linha
2. mapeie cada um para feature existente ou crie o card que falta
3. mova cada critério de aceite para `domain/test-cases/`
4. confira que nenhuma linha ficou sem destino
5. só então apague o documento antigo
6. ao apagar, conserte navegação, links e referências

O mesmo vale para regras de negócio: elas vão para `product/` ou para o critério, não para um card.

### Fase 5 — Verificar e fechar

Rode os scripts, leia a lista de problemas, conserte e repita:

```bash
python3 scripts/validar.py            # gramática, ids, links, campos
python3 scripts/gerar_indice.py       # index.csv com identificador, descricao, arquivo
```

Critérios de pronto estão em `references/qualidade.md`.

## Rotas de leitura

| Precisa de | Leia |
|---|---|
| fundamento e critério de decisão | `references/principios.md` |
| layout do repositório e quando dividir arquivo | `references/estrutura.md` |
| gramática completa e o que o validador confere | `references/gramatica.md` |
| passo a passo de descoberta, absorção e revisão | `references/processo.md` |
| checklist, rubrica e anti-padrões | `references/qualidade.md` |
| integração com provedores, licença e custo | `references/provedores.md` |

## Templates

`templates/AGENTS.md`, `README.md`, `feature-completo.md`, `feature-compacto.md`, `familia.md`, `cenario.md`, `caso.md`, `provedores.md`.

Ao usar um template, substitua os marcadores `<...>` e apague o que não se aplica. Template não é requisito: é ponto de partida.

## Adaptação a repositório existente

- leia o `AGENTS.md` local antes de editar; ele manda mais que este skill
- não renomeie identificador existente; crie outro e aposente o antigo
- não recrie índice removido: prefira varrer e gerar `index.csv` quando pedido
- se o repositório usa outra gramática, siga a dele e registre a diferença em `TODO.md`

## O que não fazer

- criar épicos, histórias de usuário ou camadas intermediárias
- medir sucesso, definir métrica ou instrumentação nesta fase
- decidir fornecedor, arquitetura ou modelo de dados
- copiar requisito de concorrente sem passar pelo crivo do problema
- escrever prosa explicativa no lugar de comportamento verificável
- deixar pergunta aberta sem identificador ou sem impacto
- apagar documento legado antes da absorção completa
