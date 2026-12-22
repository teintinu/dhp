# TODO

> ideias futuras e melhorias planejadas para o ecossistema **Fred** (`dhp`).

## futuro

- [ ] **Avanço automático opcional em modo headless/CI**: permitir um modo explícito `auto_avancar` para fluxos totalmente automatizados (sem quebrar o comportamento interativo padrão das fases `01-gather`, `02-architect` e `03-prototype`, onde o Fred pergunta, sugere e espera confirmação antes de chamar `/avancar`).
- [ ] **Sincronização assistida multi-ondas (`01 → 02 → 03 → 04`)**: comando de diff semântico entre ondas quando uma fase anterior é reaberta com `/reabrir-fase`, destacando apenas os módulos/telas/submodules impactados.
- [ ] **Adaptadores prontos de deploy na fase `04-code`**: templates opcionais de provedores específicos (Cloudflare Pages/Workers, Cloud Run, Fly.io, Vercel) plugáveis sobre os workflows agnósticos `deploy-alpha.yml`, `promote-beta.yml` e `promote-prod.yml`.
