# dhp

Plugins para o [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness).

Cada plugin é um bundle independente. O índice de market fica na raiz e é servido pelo próprio GitHub:

```
https://raw.githubusercontent.com/teintinu/dhp/main/index.json
```

GitHub Pages não está disponível no plano atual; o `raw` cumpre o mesmo papel.

## Instalar

1. No DSH, abra **Plugins → Discover**.
2. **Add index source** e cole a URL acima.
3. Escolha o plugin e clique em **Install**.

Sem npm, sem clone: o índice aponta para commits deste repositório com o `path` de cada plugin.

## Plugins

| Plugin | O que faz |
|---|---|
| [`@teintinu/dhp-requisitos`](plugins/requisitos) | preset **Levantamento de requisitos**: índice em memória, validação de gramática e ferramentas que editam cards, cenários, casos e mapas |
| [`@teintinu/dhp-off-peak`](plugins/off-peak) | aviso da tarifa de pico da API DeepSeek e pausa automática do trabalho do modelo até o horário fora de pico |

## Estrutura

```
plugins/<nome>/     bundle instalável (package.json + cordis.patch.yml)
icons/              ícones servidos pelo índice
scripts/            geração e verificação do índice
index.json          market index formato 1 (gerado)
```

## Desenvolvimento

```bash
node scripts/gerar-market.mjs       # gera index.json com o commit atual
node scripts/verificar-market.mjs   # valida o índice
node --check plugins/requisitos/index.js
```

O índice é gerado no CI a cada push na `main` e validado contra o commit; não edite `index.json` à mão.

## Licença

MIT.
