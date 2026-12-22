# Canais de Release (`alpha`, `beta`, `prod`), Versão Unificada e Testes A/B

> entrega contínua via GitHub Actions com **versão única (lockstep SemVer)** para todos os projetos/packages gerados.

## Versionamento Unificado (`05-code/VERSION`) e `git tag` (exclusivo da fase 05)

- **`05-code/VERSION`** é a fonte única da verdade (`X.Y.Z`, `X.Y.Z-alpha.N`, `X.Y.Z-beta.N`).
- **Todos os projetos e packages gerados em `05-code/`** (`package.json`, `Cargo.toml`, `pyproject.toml`, `pubspec.yaml`, `build.gradle(.kts)`, `subprojetos.json`) devem ter **exatamente a mesma versão**; qualquer divergência falha em `code_validate`.
- Use **`/versao`** (`code_versao {acao:"bump"|"definir"|"sincronizar"}`) para atualizar todos os manifestos atomicamente (com `dry_run`) e obter a tag alvo (`v<VERSION>`) e `comandosTag`.
- **`git tag` automático por versão (somente na fase `05-code`)**: o workflow `05-code/workflows/release-tag.yml` cria e publica automaticamente a `git tag` anotada `v<VERSION>` sempre que `05-code/VERSION` muda em `main` (e o Release Manager pode taguear submodules sincronizados no modo autônomo da fase 05). Fases `01`, `02` e `03` nunca criam tags.

## Canais

| Canal | Gatilho | Público | Regra |
|---|---|---|---|
| **alpha** | automático a cada `push` na branch de integração | LLM / equipe interna | roda build + testes + regras de `03-prototype` + `code_validate {portao:true}`; publica `${VERSION}-alpha.${SHA}` |
| **beta** | `workflow_dispatch` ou tag `vX.Y.Z-beta.N` | usuários finais beta / early adopters | promove artefato já validado em `alpha` + smoke tests |
| **prod** | `workflow_dispatch` ou tag `vX.Y.Z` com aprovação | todos os usuários finais | promove o **mesmo artefato imutável** validado em `beta`, com rollback imediato |

## Testes A/B

Suporte em duas camadas complementares (declaradas em `04-infrastructure/experimentos.md`):
1. **Feature flags / variantes no aplicativo** (derivadas de `02-architect/*/config/`): atribuição determinística por `hash(userId + experimentoId) % 100`, telemetria de exposição e conversão.
2. **Traffic splitting de deploy (`A` vs `B`)**: roteamento percentual em `beta` ou `prod` entre duas revisões imutáveis, com kill-switch instantâneo para voltar 100% à variante controle.

- **PR obrigatório na fase 05**: o time pode usar worktrees/branches e Git livremente, mas cada mudança deve ser registrada em um PR criado e aplicado/mergeado no GitHub.
