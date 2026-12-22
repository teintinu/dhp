<!-- gerado por arch_ajuda; não edite à mão -->
# 02-architect

> regras de escrita da forma conceitual; sem tecnologia, framework, banco, fila, deploy ou código.
- Leia 01-gather/ só para consultar; nunca edite 01-gather/ nesta fase.
- Cada módulo nasce no índice 02-architect/README.md; um artefato por arquivo em <módulo>/<tipo>/<id>.md.
- Todo artefato tem título com o id entre crases, resumo `>` e termina com `## referências`.
- A prioridade pertence à fase 01 (ordem por prefixo); em 02 não se escreve Importância/Prioridade no markdown (herança só nos nomes de arquivos/pastas).
- Só statement escreve entidade; query só lê; evento é fato; todo campo tem tipo e validação.
- `!!`, `@@` e `##` são marcas inline depois de texto na mesma linha; cumpra e remova com /concluir-marca.
- Relações são citações em crase; nada é citado sem existir. O validador agrega referência quebrada por causa.
- `TODO.md` é texto livre e opcional; o que não fecha vira /registrar e depois /limpar-todo.
- Estado operacional em `tmp/02-architect/`; revisão incremental por hash sem tocar documentos.
- Comandos de leitura: /status /buscar /abrir /listar /validar /portao /grafo /referencias /requisitos /marcas /concluir-marca /todo /diff.
- Comandos de revisão: /revisar /revisar-arquivo /registrar /revisar-tudo /diff-revisao /concluir-revisao.
- Comandos de escrita: /semear /modulos /escrever /escrever-lote /patch /refs /meta /limpar-todo /gravar-agents.
- Use /ajuda para gramática e catálogo; corrija com /patch ou /escrever, um arquivo por vez.
- git add, git commit e git push só sob pedido explícito da pessoa.
