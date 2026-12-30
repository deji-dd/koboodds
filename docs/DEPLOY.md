# DEPLOY — production alert bot

> **RETIRED — 2026-12-30.** The production container, volume, images and
> `/opt/koboodds` deploy directory have been removed and the repo is archived.
> See [`RETIREMENT.md`](RETIREMENT.md). This document is history only.

**Owner approval:** 2026-12-27. The owner explicitly asked for the production
container, GitHub deployment workflow and the same env-sync pattern as the
earlier repos. The earlier "no deployment yet" note is superseded for this
paper-only alert service.

## What gets deployed

One container, `koboodds-bot`, runs `bun run scripts/forward-bot.ts`:

- Telegram long polling (owner-only) and the EPL sharp-value alert loop.
- Local HTTP health endpoint on container port `3006` at `/health`.
- A named Docker volume at `/app/research/data` holds
  `forward-state.json` and the alert ledger across deploys.

There is **no database** for this service and no migration step. No wallets,
bookmaker accounts, Torn City login or bet placement are deployed. The state is
only the alert ledger / API quota.

## One deployment workflow

`.github/workflows/deploy.yml` is the only production path (also manually
dispatchable):

1. **validate-and-test** — install with Bun 1.5, typecheck, format check, tests
2. **build-and-push** — build `linux/amd64` and push
   `ghcr.io/deji-dd/koboodds:sha-<full-sha>` (plus `:latest`) to GHCR
3. **deploy** — Tailscale to `dejis-cloud`, sync compose, pull the immutable
   tag, `docker compose up -d --remove-orphans`, show `docker compose ps`
4. **health check** — `curl http://127.0.0.1:3006/health` with retries; logs
   are printed if it fails

The prod directory is `/opt/koboodds`; the container is `koboodds-bot`, and
the host port is bound to `127.0.0.1:3006` only (existing services use other
ports). The workflow uses a pinned `dejis-cloud` SSH host key; it does not use
`StrictHostKeyChecking=no`.

### Required GitHub configuration

Add these repository secrets (the user said they will add them):

- `TS_OAUTH_CLIENT_ID`
- `TS_OAUTH_SECRET`

The same names are used by the sibling repos. Optional repository variable
`SSH_KNOWN_HOSTS` can override the pinned host key if it is ever rotated.

### Env sync (same as kobosol)

`.env.production` is gitignored and is **not** a GitHub secret. Sync it with:

```bash
bun run sync:env
```

That rsyncs `.env.production` to `root@dejis-cloud:/opt/koboodds/.env.production`
(chmod 600). The deploy job refuses to continue if that file is missing/empty.
The production env needs at least:

- `ODDS_API_KEY`
- `TELEGRAM_BOT_TOKEN` (fresh bot; do not reuse kobosol)
- `TELEGRAM_OWNER_ID` (numeric; quotes are accepted)
- optional `TELEGRAM_CHAT_ID`, `FORWARD_POLL_MINUTES` (default 120),
  `FORWARD_MIN_EDGE` (default 0.02 = +2%; set 0 to disable the filter)

## How to deploy

```bash
bun run sync:env      # local .env.production -> /opt/koboodds/.env.production
bun run deploy        # gh workflow run deploy.yml --ref main; gh run watch
```

`bun run deploy` is the repo-local `gh` wrapper. A push to `main` triggers the
same workflow automatically. The squash merge from `develop` to `main` and the
push are the owner-approved release step; never push `develop`.

## Operational checks

- On the host: `cd /opt/koboodds && docker compose ps` and
  `docker compose logs --tail 50 koboodds-bot`.
- Health: `curl http://127.0.0.1:3006/health` returns 200 only after a
  successful odds check in this process and a check younger than
  `max(3 * poll interval, 30 min)`.
- State: `docker volume inspect koboodds_koboodds_forward_state` and
  `docker compose exec koboodds-bot ls -la /app/research/data`.
- Quota: the state stores the last `x-requests-remaining`; the bot stops
  polling automatically when it is 10 or less.
- The first deploy creates the state volume. `docker compose up` never removes
  volumes, so redeploys keep the ledger.
