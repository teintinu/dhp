# dhp

Plugins para o [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness).

Cada plugin é um bundle independente. O índice de market fica na raiz e é publicado pelo GitHub Pages:

```
https://teintinu.github.io/dhp/index.json
```


## Instalar

1. No DSH, abra **Plugins → Discover**.
2. **Add index source** e cole a URL acima.
3. Escolha o plugin e clique em **Install**.

Sem npm, sem clone: o índice aponta para commits deste repositório com o `path` de cada plugin.

## Plugins

| Plugin | O que faz |
|---|---|
| [`@teintinu/dhp-01-gather`](plugins/01-gather) | fase **01-gather**: usa a skill portátil `skills-and-tools/01-gather` e registra as ferramentas `req_*` no DSH, com validação por tipo, auditoria do problema, revisão incremental, comandos `/...`, mapa derivado e contadores de pendências e TODOs |
| [`@teintinu/dhp-02-architect`](plugins/02-architect) | fase **02-architect**: lê o levantamento e mantém os módulos e artefatos conceituais da solução em `02-architect/` — processos, comandos, eventos, queries, entidades, tipos, papéis, ui, config e widgets em markdown, com índice no README, campos tipados e validados, validação, grafo e prompts executáveis |
| [`@teintinu/dhp-off-peak`](plugins/off-peak) | aviso da tarifa de pico da API DeepSeek e pausa automática do trabalho do modelo até o horário fora de pico |
| [`@teintinu/dhp-prototipacao`](plugins/prototipacao) | preset **Prototipação**: gera roles, cenários, testes, serviços, telas e componentes a partir do levantamento, no submodule de prototipação |
| [`@teintinu/dhp-anexar-comentario`](plugins/anexar-comentario) | cita um trecho do arquivo aberto com um comentário e o anexa à mensagem, com edição e remoção pelo próprio anexo |

## Skill portátil 01-gather

A skill `01-gather` também é publicada fora do DSH, com as mesmas ferramentas `req_*`, em:

- [`skills-and-tools/01-gather`](skills-and-tools/01-gather)
- `https://teintinu.github.io/dhp/skills-and-tools/01-gather/SKILL.md`
- `https://teintinu.github.io/dhp/skills-and-tools/01-gather/manifest.json`
- `https://teintinu.github.io/dhp/skills-and-tools/01-gather.zip`

O estado operacional fica em `tmp/01-gather/`; backups de exclusão/mescla ficam em `tmp/.req-backup/`. O plugin `@teintinu/dhp-01-gather` usa uma cópia gerada dessa fonte única. Não edite `plugins/01-gather/lib/engine.js` nem `plugins/01-gather/skills/`; rode o build.

### Usar em outra LLM

1. Baixe o ZIP ou copie `SKILL.md`, `references/` e `templates/` para o diretório de skills do ambiente.
2. Para tool calling, conecte o servidor MCP:

```json
{
  "mcpServers": {
    "01-gather": {
      "command": "node",
      "args": [
        "/caminho/para/skills-and-tools/01-gather/bin/mcp.js",
        "--root",
        "/caminho/do/projeto"
      ]
    }
  }
}
```

3. Sem MCP, use a CLI:

```bash
node skills-and-tools/01-gather/bin/gather.js tools
node skills-and-tools/01-gather/bin/gather.js req_status --root /caminho/do/projeto
node skills-and-tools/01-gather/bin/gather.js req_validate --json '{"portao":true}' --root /caminho/do/projeto
```

O servidor expõe as 38 ferramentas `req_*` com os mesmos nomes e schemas do plugin. O `SKILL.md` explica quando usar cada comando `/...`; o `manifest.json` traz versão, contagem de ferramentas e hashes dos arquivos.

- **Claude Desktop, Cursor e clientes MCP:** conecte o servidor via JSON acima.
- **ChatGPT, Gemini e agentes com shell:** baixe o ZIP, carregue o `SKILL.md` e chame `bin/gather.js` pela CLI.
- **Ambientes sem execução:** carregue `SKILL.md` + `references/` e peça a correção como diff, sem escrita automática.

A publicação é feita pelo workflow de Pages a cada push na `main`; o CI falha se as cópias do plugin estiverem fora de sincronia com a fonte.

A skill não executa `git add`, `git commit` nem `git push` por conta própria: isso só acontece quando a pessoa pede explicitamente.

## Estrutura

```
plugins/<nome>/             bundle instalável (package.json + cordis.patch.yml)
skills-and-tools/01-gather/  fonte única da skill, CLI e servidor MCP
icons/                      ícones servidos pelo índice
scripts/                    geração e verificação do índice do market
index.json                  market index formato 1 (gerado)
```

## Desenvolvimento

```bash
node scripts/gerar-market.mjs       # gera index.json com o commit atual
node scripts/verificar-market.mjs   # valida o índice
node --check plugins/01-gather/index.js
node skills-and-tools/01-gather/scripts/build.mjs --check
node --test skills-and-tools/01-gather/test/*.test.js
```

O índice é gerado no deploy do Pages e não é versionado; os ícones saem do próprio pacote de cada plugin.

## Licença

MIT.
