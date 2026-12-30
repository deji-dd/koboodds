# koboodds

> **RETIRED — 2026-12-30.** No viable edge was found in any pre-registered
> screen, so the owner has retired the project. The production alert bot is
> torn down and this repo is archived read-only. See
> [`docs/RETIREMENT.md`](docs/RETIREMENT.md). Do not revive it.

**Status: NO CONFIRMED EDGE.** The EPL, multi-league/sport, other-markets/model and horse-racing rounds failed. A later sharp-book-value screen produced one lead that passed the 77-test-corrected gate, but it failed its fresh 2026/27 confirmation. See [docs/VALIDATION.md](docs/VALIDATION.md), [docs/EXPANSION.md](docs/EXPANSION.md), [docs/EXPANSION-2.md](docs/EXPANSION-2.md), [docs/EXPANSION-3.md](docs/EXPANSION-3.md), [docs/EXPANSION-3-CONFIRM.md](docs/EXPANSION-3-CONFIRM.md) and [docs/EXPANSION-4.md](docs/EXPANSION-4.md). Source of truth: [docs/PLAN.md](docs/PLAN.md).

A private, owner-only Telegram bot that analyses football odds and sends back a short list of candidate selections — with the numbers behind each one — and records every pick on paper. It is an analyst, not a bettor: no bookmaker login, no bet placement, no money movement.

## What we are trying to find out

Whether a pre-registered rule can beat the bookmaker's margin (and Nigeria's withholding tax) consistently enough to be worth following. The default answer, if the evidence is not there, is **stop**.

## Scope for v1

- Football, English Premier League, full-time 1X2 only.
- Pre-match only; singles only — no accumulators or same-game multis.
- Telegram bot (grammY) in the kobosol style: owner-only, commands, scheduled digest, paper ledger.
- No real money. No bookmaker account automation.

## Quickstart

```bash
bun install
bun run db:migrate
bun run check
bun test
bun run format:check
```

`bun run db:migrate` expects `DATABASE_URL` in the gitignored `.env.development`
file and a local `koboodds` database. The migration is in `drizzle/`.

See [docs/PLAN.md](docs/PLAN.md) for phases, gates and the exact brief, and [AGENTS.md](AGENTS.md) for the working rules.

## Layout

- `src/bot` — grammY owner-only Telegram bot entrypoint
- `src/jobs` — scheduled ingest, predictions, paper ledger and digest
- `src/odds` — odds-provider clients and parsers
- `src/db` — Drizzle schema, migrations, Postgres client
- `packages/core` — pure odds math, models, CLV, staking; tests
- `scripts` — backfill, historical screen, dev helpers
- `docs` — `PLAN.md` (source of truth), Phase 0 `DATA.md`, `VALIDATION.md`, `EXPANSION.md`, `EXPANSION-2.md`, `EXPANSION-3.md`, `EXPANSION-3-CONFIRM.md`

Run the expansion screens with `bun run expansion:screen`, `bun run expansion2:screen`,
`bun run expansion3:screen` and `bun run expansion3:confirm` (after preparing the
research data described in their docs).

A paper-only owner Telegram alert bot for the remaining EPL sharp-value lead lives in
[`docs/FORWARD.md`](docs/FORWARD.md). Start it with `bun run forward:bot`; preview
with `bun run forward:preview`. It requires a fresh Telegram bot token.

Production deployment (owner-approved 2026-12-27) is in
[`docs/DEPLOY.md`](docs/DEPLOY.md): `bun run sync:env`, then `bun run deploy`
(one GitHub Actions workflow: validate/test → build/push → deploy → health).
The container listens on port 3006 and persists its ledger on a named volume.

The root package is the app; `packages/core` is the only separate workspace.
There is no API or web workspace until one is needed and approved.
