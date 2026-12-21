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
| [`@teintinu/dhp-02-architect`](plugins/02-architect) | fase **02-architect**: usa a skill portátil `skills-and-tools/02-architect` e mantém os módulos e artefatos conceituais da solução em `02-architect/` — processos, comandos, eventos, queries, entidades, tipos, papéis, ui, config e widgets em markdown, com índice no README, validação em três camadas, cobertura de features, peso derivado das features, marcas inline, revisão incremental por hash e comandos `/...` |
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

## Skill portátil 02-architect

A skill `02-architect` usa a fonte única [`skills-and-tools/02-architect`](skills-and-tools/02-architect) e é publicada fora do DSH com as mesmas ferramentas `arch_*`:

- [`skills-and-tools/02-architect`](skills-and-tools/02-architect)
- `https://teintinu.github.io/dhp/skills-and-tools/02-architect/SKILL.md`
- `https://teintinu.github.io/dhp/skills-and-tools/02-architect/manifest.json`
- `https://teintinu.github.io/dhp/skills-and-tools/02-architect.zip`

O plugin `@teintinu/dhp-02-architect` continua instalável pelo market e usa apenas cópias geradas dessa fonte: `index.js`, `lib/engine.js` e `skills/02-architect/**`. Não edite as cópias em `plugins/02-architect`; rode o build.

O estado operacional fica em `tmp/02-architect/` (`revisao.json`, `baseline.json`); backups operacionais ficam em `tmp/.req-backup/`. O `README.md` de `02-architect/` é o índice de módulos versionado, exceção deliberada ao padrão de sem README de pasta. O peso de um artefato é derivado das features citadas em `**features.**` e não é escrito nem editável. As marcas `!!`, `@@` e `##` são comentários inline, sempre depois de texto na mesma linha. A revisão é incremental por hash e não muta documentos.

### Usar em outra LLM

1. Baixe o ZIP ou copie `SKILL.md`, `references/` e `templates/` para o diretório de skills do ambiente.
2. Para tool calling, conecte o servidor MCP:

```json
{
  "mcpServers": {
    "02-architect": {
      "command": "node",
      "args": [
        "/caminho/para/skills-and-tools/02-architect/bin/mcp.js",
        "--root",
        "/caminho/do/projeto"
      ]
    }
  }
}
```

3. Sem MCP, use a CLI:

```bash
node skills-and-tools/02-architect/bin/architect.js tools
node skills-and-tools/02-architect/bin/architect.js arch_status --root /caminho/do/projeto
node skills-and-tools/02-architect/bin/architect.js arch_validate --json '{"portao":true}' --root /caminho/do/projeto
```

O servidor expõe as 21 ferramentas `arch_*` com os mesmos nomes e schemas do plugin. O `SKILL.md` cataloga os comandos `/status`, `/buscar`, `/abrir`, `/listar`, `/validar`, `/portao`, `/grafo`, `/referencias`, `/requisitos`, `/marcas`, `/concluir-marca`, `/todo`, `/diff`, `/revisar`, `/revisar-arquivo`, `/registrar`, `/revisar-tudo`, `/diff-revisao`, `/concluir-revisao`, `/revisar-diff`, `/semear`, `/modulos`, `/escrever`, `/escrever-lote`, `/patch`, `/refs`, `/meta`, `/limpar-todo`, `/gravar-agents` e `/ajuda`; o `manifest.json` traz versão, contagem de ferramentas e hashes dos arquivos.

- **Claude Desktop, Cursor e clientes MCP:** conecte o servidor via JSON acima.
- **ChatGPT, Gemini e agentes com shell:** baixe o ZIP, carregue o `SKILL.md` e chame `bin/architect.js` pela CLI.
- **Ambientes sem execução:** carregue `SKILL.md` + `references/` e peça a correção como diff, sem escrita automática.

A skill publicada não depende de `01-gather` em runtime; ela apenas consome os arquivos do levantamento em `01-gather/`, que são somente leitura nesta fase. O plugin DSH `@teintinu/dhp-02-architect` continua instalável pelo market.

A publicação de `/skills-and-tools/02-architect/` e `/skills-and-tools/02-architect.zip` é automática no push da `main`, integrada ao mesmo workflow de Pages do 01-gather; o CI roda os testes do plugin e da skill, o `build --check`, a verificação do market e a checagem de sincronia das cópias geradas.

A skill não executa `git add`, `git commit` nem `git push` por conta própria: isso só acontece quando a pessoa pede explicitamente.

## Estrutura

```
plugins/<nome>/              bundle instalável (package.json + cordis.patch.yml)
skills-and-tools/01-gather/  fonte única da skill 01, CLI e servidor MCP
skills-and-tools/02-architect/ fonte única da skill 02, CLI e servidor MCP
scripts/                    geração e verificação do índice do market
index.json                  market index formato 1 (gerado)
tmp/                        estado operacional das fases (ignorado pelo git)
```

## Desenvolvimento

```bash
node scripts/gerar-market.mjs       # gera index.json com o commit atual
node scripts/verificar-market.mjs   # valida o índice
node --check plugins/01-gather/index.js
node skills-and-tools/01-gather/scripts/build.mjs --check
node --test skills-and-tools/01-gather/test/*.test.js
node --check plugins/02-architect/index.js
node skills-and-tools/02-architect/scripts/build.mjs --check
node --test skills-and-tools/02-architect/test/*.test.js
node --test plugins/02-architect/test/*.test.js
```

O índice é gerado no deploy do Pages e não é versionado; os ícones saem do próprio pacote de cada plugin.

## Licença

MIT.
