# `<id>`

> <o que o comando registra ou muda, em uma frase>

```
Importância: 1
Prioridade : 1
```

**papéis.** `<papel>`
**recebe.** `ref-para-<entidade>`, `<campo>`
**devolve.** `<o que devolve>`
**lê de.** `<entidade>` | —
**escreve em.** `<entidade>`
**dispara.** `<evento>` | —
**features.** `<feature>`

## entradas

| nome | tipo | obrigatório | o que é | validação |
|---|---|---|---|---|
| `ref-para-<entidade>` | `<Entidade>Id` | sim | qual registro | precisa existir |
| `<campo>` | `<tipo>` | sim | o dado | <regra> |

## efeito

<O que muda no mundo, validações e invariantes. O que não acontece.>

## referências

- `<identificador>` — por que este artefato depende dele
