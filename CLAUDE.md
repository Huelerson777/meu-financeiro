# PouPay · instruções para agentes

Antes de criar ou mudar telas, textos ou componentes do frontend, leia:

- [docs/DESIGN.md](docs/DESIGN.md): cores (só tokens), tipografia, componentes base
  (`components/ui/`), movimento e o mínimo de acessibilidade.
- [docs/PRODUCT.md](docs/PRODUCT.md): público, vocabulário ("Início",
  "lançamento", "Sobra do mês"...) e voz dos textos, incluindo como escrever erros.

Arquitetura, banco, deploy e variáveis: [README.md](README.md) e `docs/`.

Antes de abrir PR no frontend, rode em `frontend/`:
`npx tsc --noEmit`, `npm run lint`, `npm test` e, se mexeu em fluxo de tela,
`npm run test:e2e` (Playwright; sobe backend e frontend sozinho).
