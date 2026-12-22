# TODO

> ideias futuras e melhorias planejadas para o ecossistema **Fred** (`dhp`).

## futuro

- [ ] **Sincronização assistida multi-ondas (`01 → 02 → 03 → 04 → 05`)**: comando de diff semântico entre ondas quando uma fase anterior é reaberta com `/reabrir-fase`, destacando apenas os módulos/telas/infra/submodules impactados.
- [ ] **Adaptadores prontos de deploy na fase `05-code`**: templates opcionais de provedores específicos (Cloudflare Pages/Workers, Cloud Run, Fly.io, Vercel) plugáveis sobre os workflows agnósticos `deploy-alpha.yml`, `promote-beta.yml` e `promote-prod.yml`.
