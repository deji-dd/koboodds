# AGENTS.md — koboodds working notes

`docs/PLAN.md` is the source of truth for scope, phases, gates and rules. Read it
in full before writing anything. This file only records environment facts and
rules that are easy to forget.

## Current state (2026-12-30)

- **RETIRED — 2026-12-30 by owner.** No viable edge; the production alert bot
  was torn down (container, volume, images, `/opt/koboodds`), the GitHub repo
  archived, and the repo is read-only. See `docs/RETIREMENT.md`. Do not revive,
  redeploy, or add candidates on these data.
- **Phase 2 complete — gate FAILED, NO EDGE; the project is stopped.** Read
  `docs/VALIDATION.md`; do not start Phase 3, retune the model, or start another
  candidate on that dataset. Phase 0 PASS is in `docs/DATA.md`.
- **Owner-approved expansion also FAILED — NO EDGE in the 29-candidate family.**
  Read `docs/EXPANSION.md`. The 2026-12-27 screen covered all 21 non-EPL divisions
  in the football-data all-league workbooks and six non-soccer competitions
  (NFL, NBA, MLB, NHL, ATP, WTA); pooled candidates were pre-registered too.
  No candidate passed the full gate (G1 had Holm-significant CLV but negative
  ROI and a negative second half). Do not add another candidate on these data,
  do not retune, and do not start Phase 3.
- **Second owner-approved expansion (EXPANSION-2) also FAILED — NO EDGE.** 24
  candidates on the top five leagues: over/under 2.5, 365-day time-weighted
  Poisson (1X2), Dixon–Coles low-score (1X2), and best-listed-price 1X2, each
  with a pooled candidate. None passed; the combined 53-candidate Holm leaves
  nothing significant. No 2026-27 confirmation was triggered. See
  `docs/EXPANSION-2.md`. Do not add more candidates on these data.
- **Round 3 found one unconfirmed sharp-book lead — no confirmed edge.** The
  round-3 screen (`docs/EXPANSION-3.md`) had one candidate pass the full
  77-candidate-corrected gate: `sharp:exchange-best:E0`, using Betfair Exchange
  pre-closing no-vig probability as fair and taking the best listed price.
  360 picks, +9.99% ROI at 0% tax, mean log CLV +1.842% (95% CI 1.137-2.537),
  both seasons positive. The fresh 2026/27 confirmation
  (`docs/EXPANSION-3-CONFIRM.md`) **failed its pre-registered primary gate**:
  all-22 divisible pooled had 900 picks, +5.20% ROI, +2.145% CLV, but first-half
  ROI -4.44% (second +14.83%). The exact EPL 38-pick sample lost money; a
  pre-registered secondary top-five sample was strongly positive but is
  descriptive only. Treat it as an unconfirmed lead: do not call it an edge, do
  not start Phase 3, and do not add candidates after seeing 2026/27.
- **Horse-racing test (EXPANSION-4) FAILED — NO EDGE, underpowered.** The
  pre-registered consensus-fair/best-opening screen on PuntersEdge Sep-Oct 2026
  (thoroughbred, harness, all horse) produced only 53/11/64 picks (needed 100),
  no CLV CI above zero, and 64 was -41.5% ROI. See `docs/EXPANSION-4.md`. This
  did not change the live EPL alert bot. A multi-runner-per-race variant was
  not tested (300 EV>1 runner quotes existed before the one-pick-per-race rule).
- **Owner-approved forward alert bot (2026-12-27):** code in
  `src/forward`, `src/odds/the-odds-api.ts`, `scripts/forward-bot.ts` and
  `scripts/forward-preview.ts`; rules/setup in `docs/FORWARD.md`. It is
  owner-only Telegram, paper-only, EPL sharp-value alerts for use on the Torn
  City in-game Bookie — **no Torn integration, no login, no bet placement**. It
  is awaiting a fresh Telegram bot token/owner id. Do not reuse kobosol's bot
  token or database.
- The free The Odds API key and local `DATABASE_URL` are in the gitignored
  `.env.development`. The live sample confirmed BetVictor 20/20 on EPL.
- **Owner approved production deployment (2026-12-27) for the paper alert bot.**
  `docs/DEPLOY.md` documents `Dockerfile`, `docker-compose.yml`,
  `.github/workflows/deploy.yml`, `scripts/sync-env.sh`, `scripts/deploy.sh`
  and port 3006. This is one ordered validate → build/push → deploy → health
  workflow, with no DB/migration. GitHub secrets `TS_OAUTH_CLIENT_ID` and
  `TS_OAUTH_SECRET` are to be added by the owner. The owner authorised the
  squash-merge/push to `main` for this release; `develop` is never pushed.
- `kobosol` was retired the same day: GitHub archived, prod torn down, DB
  dropped. Do not revive it or reuse its database/keys. `sentinel-v2` and the
  archived `kobosol` are pattern references only — never modify them.

## Git and deployment workflow

- Do day-to-day work on a **local-only `develop` branch**. Never push it to a
  remote. Rough work and multiple small/WIP commits belong there.
- `main` is the clean release branch. When the work is ready to go live, get
  explicit owner approval, squash-merge `develop` into `main` as one commit,
  then push `main`. Do not merge `develop` with a merge commit and do not work
  directly on `main`.
- Production deployment is **one ordered, multi-step GitHub Actions workflow**,
  modelled on `sentinel-v2/.github/workflows/deploy.yml`: validate/test → build
  and push the image → migrate → deploy → health check. Trigger it from `main`
  and expose `workflow_dispatch` for the same pipeline. Do not split those
  stages into separate production workflows.
- Include a repo-local `gh` deploy helper script that dispatches and watches
  that workflow with the GitHub CLI (`gh workflow run`, then `gh run watch`). It
  is a convenience wrapper for the one workflow, not a second deployment path.
- Deploy only after the relevant phase gate passes and the owner approves.
  Never deploy from `develop` or push `develop`.

## Environment

- Local repo: `/Users/mac/Dev/Repos/koboodds`.
- Bun 1.5.0; TypeScript and other dependencies are pinned to `latest` in the
  workspace manifests. `packages/*` is the only workspace glob.
- One root app package holds `src/bot`, `src/jobs`, `src/odds` and `src/db`.
  `packages/core` is the sole separate workspace because it must stay pure.
  Do not add `services/*`, an API or a web app until a real need is approved.
- Local Postgres on `127.0.0.1:5432`. The local role/database `koboodds` exists.
  The migration in `drizzle/` has been applied locally. Never touch `kobosol_db`
  (it was dropped).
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
- Never commit secrets. Local commits belong on `develop`; never push
  `develop`, and never push `main` to `origin` without explicit owner approval
  (after the approved squash merge).
- Data budget: free tiers only. Do not subscribe to a paid data service or spend
  money without explicit owner approval.
- `packages/core` stays pure: no network, database or environment access.
- The Phase 2 historical screen and its result are fixed in `docs/VALIDATION.md`.
  Do not change the pre-registered rules after seeing the result.
- Match repo style: tabs, double quotes, semicolons; `bun fmt`, `bun check`,
  `bun test`.
- No real money at any point in this repo's phases. A positive Phase 3 gate is
  only a reason for the owner to decide, not an instruction to bet.
