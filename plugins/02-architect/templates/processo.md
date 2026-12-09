# `<id>`

> <o que o processo entrega, em uma frase>

```
Importância: 1
Prioridade : 1
```

**inicia com.** <ação na UI, evento, agendamento ou outra origem>
**instâncias.** única | uma por `ref-para-<entidade>`
**duração.** memória | minutos | horas | dias | meses
**progresso.** status: `pendente` | `em andamento` | `concluído` | `cancelado`
**papéis.** `<papel>`, `<papel>`
**features.** `<feature>`

## variáveis

| variável | tipo | o que guarda | validação | quem preenche | evento ao mudar |
|---|---|---|---|---|---|
| `status` | `<tipo-do-status>` | estágio atual | um dos valores do tipo | `<passo>` | — |
| `<variavel>` | `<tipo>` | <o que guarda> | <regra> | <passo ou origem> | `<evento>` |

## passos

| passo | o que acontece | usa | muda |
|---|---|---|---|
| `<passo-1>` | <o que faz, com que condições e o que decide> | `<statement>`, `<query>`, `<evento>` | `status` |
| `<passo-2>` | <o que faz> | — | — |

## referências

- `<identificador>` — por que este artefato depende dele
