# `<id>`

> <o objeto do mundo que a entidade guarda>

```
Importância: 1
Prioridade : 1
```

**tabela.** `<schema>.<tabela>`
**features.** `<feature>`

## campos

| campo | tipo | obrigatório | o que guarda | validação |
|---|---|---|---|---|
| `id-do-<id>` | `<IdDaEntidade>` | sim | identificador | imutável |
| `nome-do-<id>` | `texto` | sim | como a pessoa reconhece | 1 a 120 caracteres |
| `ref-para-<outra-entidade>` | `<OutraEntidade>Id` | não | vínculo com a outra entidade | precisa existir |
| `preco-da-gasolina-no-<id>` | `moeda` | não | preço do litro | maior ou igual a zero |

## índices

- `idx-<id>-por-<campo>` — (`<campo-do-<id>>`)

## referências

- `<identificador>` — por que este artefato depende dele
