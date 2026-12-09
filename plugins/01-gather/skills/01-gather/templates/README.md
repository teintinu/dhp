# <produto>

> <uma frase: o problema que o produto resolve, sem citar solução>

**prioridade.** 1
**importância.** 1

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
4. `bands/README.md` — marca, logomarca e paleta.

## Como contribuir

Leia `AGENTS.md` antes de editar. Toda feature de comportamento nova precisa de mapa, cenário e caso; integração precisa de descrição, url, pricing, licenciamento e features relacionadas, mais as linguagens do SDK quando houver. Rode `req_validate` no harness, ou `python3 scripts/validar.py` no repositório com scripts, antes de commitar.
