# ShopSense API: agent facts

- Purpose: the ShopSense AI API. It owns catalog state, store offers, search ranking and the optional remote AI
  provider. The local ranking provider is the default. It enforces a Host allowlist and has no staff sign-in
  (loopback only, synthetic data).
- Stack: native Node ESM (Node 24.15.0), no build step. SQLite by default; Postgres is optional. Tests use
  `node --test` and c8 coverage (90% gates).
- Frontend: the sibling `shopsense-frontend` repository (Next.js).
- Ports: the owner's live API uses 5802 (UI 5801). Tests use 5882 (UI 5881). Probe before launching, with
  `node scripts/check-ports.mjs` from the workspace root. Never stop a process you did not start.
- Content model: `data/shopsense-ai-model.json` is a snapshot of the frontend's `public/shopsense-ai-model.json`.
  `node scripts/sync-content-model.mjs --check` must pass.
- Commands: `npm.cmd run check`, `lint`, `format:check`, `test`, `test:cov`, and `npm.cmd audit`.
- DANGER: `.env.local` and other `.env*.local` files hold a live remote-AI key and a hosted database URL.
  Never open, print, copy or commit any `.env*` file except `.env.example`. `node src/main.mjs` does not load them,
  but `npm start`, `npm run dev`, `check:ai` and `catalog:seed:postgres` do: never run those. Run tests and
  acceptance with `SHOPSENSE_STORAGE=sqlite`, `SHOPSENSE_AI_PROVIDER=local`, `SHOPSENSE_AI_FALLBACK_PROVIDER=none`,
  `GEMINI_API_KEY`, `DATABASE_URL`, `SHOPSENSE_DATABASE_CA_FILE` and `SHOPSENSE_ORGANIZATION_ID` set to empty strings,
  and `GEMINI_MODEL` set to a valid `gemini-*` name, through a small Node wrapper.
- Read [README.md](README.md) and [docs/architecture.md](docs/architecture.md). The original blueprint is archived in
  [docs/history/agents-blueprint.md](docs/history/agents-blueprint.md) and is not normative.
