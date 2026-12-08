# <produto>

<uma frase: o problema que o produto resolve, sem citar solução>

## Camadas

| Pasta | Responde | Comece por |
|---|---|---|
| `product/` | por quê, escopo, regras | `product/product.md` |
| `features/` | o que o aplicativo faz | `features/README.md` |
| `domain/` | quem, onde, o que acontece | `domain/personas/README.md` |

## Ordem de leitura

1. `product/product.md` — o que é, para quem, o que não é.
2. `features/README.md` — convenções e famílias.
3. `domain/personas/README.md` — quem sente o problema.

## Como contribuir

Leia `AGENTS.md` antes de editar. Toda feature nova precisa de mapa, cenário e caso. Rode `python3 scripts/validar.py` antes de commitar.
