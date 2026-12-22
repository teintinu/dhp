# Processo

## 0. Auditar

Rode `/auditar` e `/marcas`; fotografe `/validar`. Cada achado tem arquivo, linha, motivo e destino: migre o que pertence a outra camada e só então apague. O detalhe está em `references/auditoria.md`.

## 1. Enquadrar

Pergunte, nesta ordem: problema, pessoa, mundo, limite, material, marca e como saber que o requisito está bem descrito. Não pergunte tecnologia. Se vier solução, traduza para problema e confirme.

## 2. Semear

Crie `AGENTS.md` com `req_ajuda --gravar`. Depois `product/`, `criteria/`, `rules/`, `domain/` e só então `features/`. `product/` tem `produto.md` e `glossary.md`; use templates e não copie exemplo de outro produto.

Todo documento nasce com título e resumo `>` e prefixo ordinal no nome (`01-`, `02-`…). Um card por arquivo; a ordem é o prefixo, não um campo de peso.

## 3. Modelar o domínio

1. personas — motivação e restrição, não idade
2. entidades, lugares e eventos reais
3. jornadas — objetivo ponta a ponta
4. cenários — 3 a 5 por persona central, com dia, hora e imprevisto
5. casos — verificação observável de uma feature

Cada persona precisa de uma tensão: o que quer, o que a impede, o que aceita fazer.

## 4. Escrever features

Uma feature por comportamento distinto, não por tela. Pergunte: o que entra, o que sai, o que varia, o que dá errado, o que não faz, que critério decide.

Se duas features diferem só no provedor, a capacidade é uma feature e a integração é outra. Se diferem no que entra ou sai, são duas features. Se diferem só por veículo, rota ou camada, a segunda é `variacao-de`. Relações não se escrevem: cite a outra feature em crase no texto; `/mapa` e `/grafo` extraem a aresta.

## 5. Critérios, regras e termos

- Critério que ordena/corta/classifica vai em `criteria/`; a feature o cita com `usa critério`.
- Restrição ou **requisito não funcional (NFR)** que vale acima de tudo vai em `rules/` (sempre em linguagem de problema, sem citar ferramentas/frameworks). Checklist obrigatório para perguntar ao usuário antes de fechar a fase 01:
  - **Desempenho e latência**: tempos máximos percebidos pelo usuário;
  - **Escala e volume**: usuários simultâneos, volume esperado de registros/eventos;
  - **Disponibilidade e offline**: tolerância a falhas, funcionamento sem internet e sincronização;
  - **Segurança, privacidade e conformidade**: LGPD/GDPR, consentimento, retenção, criptografia, "sem SDK de advertising";
  - **Plataformas-alvo e alcance**: web, iOS nativo, Android nativo, desktop, idiomas/fuso/moedas;
  - **Acessibilidade e usabilidade**: padrões de leitura/contraste/teclado;
  - **Custo e operação**: teto de custo operacional e necessidade de auditoria/observabilidade.
- Vocabulário vai em `01-product/02-glossary/`; especializações são registradas com `especializa` e termos a normalizar em `sinônimos`.

## 6. Integrações

1. crie um único `integracao-<provedor>` em `features/integrations/`
2. cite em crase as features que ele atende
3. pesquise preço e escreva `pricing` por unidade
4. registre URL de documentação, preço e termos
5. escreva `licenciamento`: guardar, cachear, redistribuir, atribuir, uso comercial
6. se houver SDK, `sdk` com linguagens
7. declare `camada: frontend | backend | ambos`
8. descreva falha, limite e feature não coberta em `bordas`

Não crie catálogo de provedores, coluna `fontes` nem tabela manual.

## 7. Absorver legado

1. recorte requisitos em linhas
2. mapeie destino
3. crie o que falta
4. mova critérios para `domain/test-cases/`
5. confira que nada ficou órfão
6. só então apague e conserte links

## 8. Revisar

Ciclo curto:

1. `/auditar`
2. `/revisar`
3. `/revisar` (lotes) até o cursor terminar
4. `/validar`
5. procure duplicata, solução vazada, órfão e contradição
6. corrija em lote e commite uma vez

### Revisão incremental

1. `/revisar-tudo` grava hash por arquivo em `tmp/01-gather/revisao.json`; não toca em documento
2. edite normalmente
3. `/diff-revisao` mostra só o que mudou
4. `/concluir-revisao` atualiza o journal e lista alterados por diff real

### Revisão com escrita

Use `req_card_edit`, `req_doc_edit` ou `req_aplicar` em um arquivo por vez, com `dry_run` quando útil e `req_diff` para conferir. Aplique uma correção ou recomendação por vez.

## 9. Ambiguidade

- dúvida de produto → pergunta aberta com id e impacto
- dúvida de vocabulário → glossário
- dúvida de escopo → `## fora de escopo`
- dúvida que trava tudo → pergunte, não invente

## 10. Commit

Uma edição coerente por commit. Nunca commite metade de uma absorção.
