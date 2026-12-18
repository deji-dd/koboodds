# AGENTS.md — koboodds working notes

`docs/PLAN.md` is the source of truth for scope, phases, gates and rules. Read it
in full before writing anything. This file only records environment facts and
rules that are easy to forget.

## Current state (2026-12-18)

- New repo, scaffold only. **Phase 0 is the next step.**
- No deployment, no Dockerfile/compose, no GitHub remote. Do not add a deploy
  workflow or push anywhere without explicit owner approval.
- `kobosol` was retired the same day: GitHub archived, prod torn down, DB
  dropped. Do not revive it or reuse its database/keys. `sentinel-v2` and the
  archived `kobosol` are pattern references only — never modify them.

## Environment

- Local repo: `/Users/mac/Dev/Repos/koboodds`.
- Bun 1.4.5; TypeScript and other dependencies are pinned to `latest` in the
  workspace manifests. Workspaces: `packages/*`, `services/*`, `web/*`.
- Local Postgres on `127.0.0.1:5432`. Create a **new** role/database `koboodds`.
  Never touch `kobosol_db` (it was dropped).
- Prod host `root@dejis-cloud` (fallback: Tailscale IP with
  `-o HostKeyAlias=dejis-cloud root@100.88.191.109`). Do not deploy or touch
  prod without owner approval.
- Telegram: grammY. Env: `TELEGRAM_BOT_TOKEN`, `TELEGRAM_OWNER_ID`,
  `TELEGRAM_CHAT_ID`. Owner-only allowlist is mandatory.
- Env files `.env.development` / `.env.production` are gitignored.
  `.env.example` is the template. Never print or commit secrets.
- Database: Drizzle + `postgres`. Use `DATABASE_URL`. Store times as UTC epoch
  milliseconds; display `Africa/Lagos` in the bot.

## Hard rules

- **Phase 0 first**: write `docs/DATA.md`, verify the odds source is allowed,
  covered and has closing odds; report to the owner. No application code before
  the Phase 0 gate passes.
- One phase at a time. Do not start Phase N+1 before Phase N gate.
- If a gate fails: stop and report. Do not weaken it and do not retune on the
  same data.
- The bot is an analyst only: **no bet placement, no bookmaker account
  credentials, no scraping bookmaker sites, no multi-accounting, no bonus abuse,
  no accumulators** (singles only in v1).
- No lookahead. Closing odds are for evaluation only, never a feature.
- The bot must be allowed to say "no qualifying picks today".
- Never commit secrets. Never commit or push to `origin` without explicit owner
  approval.
- Match repo style: tabs, double quotes, semicolons; `bun fmt`, `bun check`,
  `bun test`.
- No real money at any point in this repo's phases. A positive Phase 3 gate is
  only a reason for the owner to decide, not an instruction to bet.
