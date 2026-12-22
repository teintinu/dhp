# Simulador de Processos BPM na Prototipação

> como conectar telas e relatórios aos processos de `02-architect/` sem escrever código imperativo ad-hoc.

## Princípio

Na fase `03-prototype`, a UI não implementa regras de backend nem SQL. Em vez disso:
1. Cada processo de `02-architect/<módulo>/processes/<id>.md` tem uma definição simulada em `03-prototype/src/data/processes/<id>.yml`.
2. Cliques em botões ou formulários na tela disparam `bpm.startProcess(processId, input)` ou `bpm.advance(instanceId, action)` ou `bpm.dispatchStatement(statementId, payload)`.
3. A tela assina `bpm.subscribe()` para exibir o **status**, o **passo atual**, o **progresso** e as **variáveis do processo**.
4. O usuário abre o **Inspetor BPM** na barra superior do app Vite para acompanhar todos os processos fake em andamento, inspecionar variáveis tipadas, ver eventos emitidos e **injetar eventos externos fake** (ex.: pagamento aprovado, timeout, aprovação manual) para observar a tela reagir ao vivo.

## Formato de `src/data/processes/<id>.yml`

```yaml
id: processar-pedido
origem02: processar-pedido
origem01:
  - abrir-pedido
gatilho: abrir-pedido
papeis:
  - cliente
  - operador
variaveis:
  status:
    tipo: texto
    inicial: rascunho
  valorTotal:
    tipo: moeda
    inicial: 0
passos:
  - id: validar-dados
    statement: abrir-pedido
    proximo: aguardando-confirmacao
    atualiza:
      status: em-analise
  - id: aguardando-confirmacao
    esperaEvento: pedido-confirmado
    proximo: concluido
    atualiza:
      status: confirmado
  - id: concluido
    evento: pedido-finalizado
    atualiza:
      status: finalizado
```
