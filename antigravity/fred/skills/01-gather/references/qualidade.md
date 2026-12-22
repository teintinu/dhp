# Qualidade

## Critério de pronto

Um levantamento está pronto para uso quando:

- [ ] toda feature de comportamento tem card com `história`, `entra`, `sai` e `bordas`
- [ ] todo card de integração tem `descrição`, `url`, `pricing` e `licenciamento`
- [ ] todo card de integração com SDK declara as linguagens suportadas
- [ ] toda feature relacionada existe e é feature
- [ ] todo identificador citado existe e é único
- [ ] todo link relativo abre
- [ ] o mapa é derivado por `req_mapa` e nenhuma tabela manual ficou no documento
- [ ] logomarca e paleta ficam em `bands/`, fora do mapa e do validador
- [ ] todo cenário tem `quem`, `onde`, `o que acontece`, `o que se espera`
- [ ] todo caso tem `dado`, `quando`, `então`
- [ ] toda pergunta aberta tem identificador e impacto
- [ ] `product/` tem só `produto.md` e `glossary.md`
- [ ] nenhum documento descreve mudança, versão, fase, release, roadmap, sprint, marco, gate ou data
- [ ] nenhuma seção numerada, índice, sumário, anexo, glossário paralelo ou navegação anterior/próximo
- [ ] nenhum card decide tecnologia, arquitetura, contrato de API ou prazo
- [ ] nenhum preço de produto, plano ou proposta comercial
- [ ] nenhuma persona, lugar ou veículo é citado sem definição
- [ ] nenhum catálogo de provedores, coluna `fontes`, `features relacionadas`, `features`, `depende de`, `escopo` ou `origem`
- [ ] nenhum README, índice ou tabela derivada
- [ ] `## fora de escopo` existe uma vez por família, nunca repetido em cada card
- [ ] material legado absorvido foi apagado, sem lápide
- [ ] todo documento tem resumo `>`; feature e test-case têm descrição e peso inteiro ≥ 0
- [ ] nenhum pedido `!!`, `@@` ou `##` inline ficou sem cumprir
- [ ] revisão incremental concluída com `/diff-revisao` e `/concluir-revisao`
- [ ] `/auditar` sem achado de erro e `req_validate` termina sem erro

## Rubrica de revisão

Dê nota de 0 a 2 por item; abaixo de 1,5 corrija antes de seguir:

| Item | 0 | 1 | 2 |
|---|---|---|---|
| problema | solução disfarçada | mistura | problema claro |
| pessoa | genérica | tem motivação | tem tensão e contexto |
| comportamento | adjetivo | parcial | entra, sai e bordas |
| borda | ausente | uma | as que mudam decisão |
| vocabulário | inconsistente | alguns termos | um nome por conceito |
| escopo | aberto | parcial | fora de escopo explícito |

## Anti-padrões

| Anti-padrão | Por que é ruim | Correção |
|---|---|---|
| épico, história de usuário, tema | camada intermediária sem comportamento | card de feature |
| card que lista tela e botão | descreve solução | descrever comportamento |
| critério copiado no card e no caso | duas verdades | caso é o dono da verificação |
| contador de features no README | envelhece e não decide nada | remover; varrer quando precisar |
| índice manual ou README de pasta | vira segunda fonte | `req_status`, `req_find`, `req_mapa` |
| "RF-01" como identificador | código paralelo ao nome | identificador da feature |
| flag inventada no card | quebra o vocabulário | registrar em `flags.md` |
| provedor como dependência de feature | a capacidade passa a depender de um fornecedor | o card `integracao-*` cita a feature; a feature não cita o provedor |
| catálogo de provedores separado | vira camada paralela à feature | card `integracao-*` |
| pricing vazio no card de integração | custo vira surpresa | `## pricing` com unidade, preço e condição |
| licenciamento ausente | o produto guarda ou redistribui sem permissão | `## licenciamento` com guardar, cachear e redistribuir |
| SDK sem linguagens | não se sabe em que plataforma a integração roda | `## sdk` com as linguagens suportadas |
| marca dentro de feature ou de product | mistura identidade com comportamento | `bands/`, com `paleta.md` |
| pergunta aberta solta | ninguém acha, ninguém resolve | identificador + impacto |
| documento absorvido pela metade | requisito perdido | mapa de destino completo antes de apagar |
| prosa explicativa longa | não muda decisão | cortar ou virar borda |
| `## 8.` ou `7.16` | numeração de documento, não de requisito | título sem número |
| versão, fase, release, roadmap | conta a história do documento | apagar; o git guarda |
| índice, sumário, anexo | segunda fonte que envelhece | `/status`, `/mapa`, `/auditar` |
| glossário paralelo | duas definições para o mesmo termo | `product/glossary.md` |
| preço de produto ou plano | proposta comercial, não problema | fora de 01-gather |
| `features`, `features relacionadas`, `depende de`, `escopo`, `origem`, `fontes` | índice escrito à mão | citação em crase + `/mapa`, `/grafo`, `/referencias` |
| "fora de escopo" em cada card | repete o mesmo limite | uma vez por família |

## Falhas comuns de LLM

1. **Inventar identificador** que não existe no repositório
2. **Criar seção nova** em vez de usar a gramática
3. **Repetir o pedido do usuário** como se fosse requisito, sem traduzir para comportamento
4. **Preencher lacuna com suposição** em vez de pergunta aberta
5. **Reescrever tudo** quando o pedido era um ajuste local
6. **Deixar lápide** ("antes era X") em vez de apagar
7. **Adicionar índice/contador** para "ajudar", criando segunda fonte
8. **Misturar regra de produto com feature** (licença, privacidade, atribuição)
9. **Tratar integração como camada separada** ou provedor como dependência de feature
10. **Inventar preço** em vez de usar a fonte oficial ou escrever `sob consulta`
11. **Ignorar licenciamento** ou tratar termos do provedor como detalhe de implementação
12. **Absorver só o título** do requisito e perder o critério

## Revisão de coerência

Antes de fechar:

- procure o mesmo conceito com dois nomes
- procure o mesmo nome com dois conceitos
- procure feature que só existe no mapa
- procure card que não está no mapa
- procure caso apontando para feature inexistente
- procure cenário que não é usado por nenhum caso
- procure `Perguntas abertas` duplicadas entre arquivos
