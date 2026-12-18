# koboodds

**Status: Phase 0 — planning. No implementation yet.** Source of truth: [docs/PLAN.md](docs/PLAN.md).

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
bun check
bun test
```

See [docs/PLAN.md](docs/PLAN.md) for phases, gates and the exact brief, and [AGENTS.md](AGENTS.md) for the working rules.

## Layout

- `packages/core` — pure odds math, models, CLV, staking; tests
- `packages/odds` — odds-provider clients and parsers
- `packages/db` — Drizzle schema, migrations, Postgres client
- `services/worker` — scheduled ingest, predictions, paper ledger, digest
- `services/api` — Elysia `/health`, later Mini App API
- `services/bot` — grammY owner-only Telegram bot
- `web` — optional kobosol-style Telegram Mini App (later)
- `scripts` — backfill, historical screen, dev helpers
- `docs` — `PLAN.md` (source of truth), Phase 0 `DATA.md`
