# Jingzhe Workspace App

Runnable frontend baseline for the Jingzhe Workspace UI evolution.

- `app/` — current frontend source, mechanically migrated to the neutral `jz` token namespace.
- `docs/` — architecture, page matrix, design system, migration contract, Claude brief.
- `design/` — neutral tokens and static visual direction.
- `CLAUDE.md` — implementation constraints for Claude.

## Run

```bash
cd app
npm install
npm run dev
```

Build:

```bash
cd app
npm run build
```

The backend API is not included. Grant Claude access to the API contract or a running environment before changing behavior.

## Verify (fixtures, no backend)

Every check runs against a production preview on fixtures (`app/scripts/fixtures/api.mjs`); none needs a backend
and none deploys anything.

```bash
cd app
npm run build
npx vite preview --port 4173 --strictPort &
node scripts/check-v3.mjs --out /tmp/v3          # site-wide acceptance (V3 Phase 10): R S K A M T L P PR Q
node scripts/check-v3.mjs --only K,T --out /tmp/v3-kt
node scripts/check-v3.mjs --only R --inject overflow --first 3   # self-test: a planted defect must turn the group red
```

`check-v3.mjs` compares request sets (group Q) with the ae1d954 build served on port 4179 (`--baseline`). The route
table is `scripts/routes-v3.mjs` (51 entries); `capture.mjs` uses the same table. Phase-specific checks
(`check-tasks.mjs`, `check-dashboard-reports.mjs`, `check-artifacts-reports.mjs`, `check-findings-evidence.mjs`,
`check-knowledge-agent-evidence.mjs`, `check-workbench.mjs`, …) keep their counts; `check-tasks.mjs` now reads the
rows of a virtual page (100 / 200 per page) by scrolling it. R and S are the long groups: `--shard 1/2` and `--shard 2/2`
run them in two processes. `measure-long-lists.mjs` and
`css-usage.mjs` are measurements behind `docs/v3-acceptance.md`, not pass/fail checks.

