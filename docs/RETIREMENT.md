# RETIREMENT — koboodds

**Retired: 2026-12-30, by the owner.** The owner's instruction: "i want to retire
this, and cleanup prod, i don't think this is viable".

## Decision

**No confirmed edge.** Every pre-registered screen failed its gate:

- Phase 2 EPL model screen — NO EDGE (`docs/VALIDATION.md`).
- 29-candidate multi-league / cross-sport expansion — NO EDGE
  (`docs/EXPANSION.md`).
- 24-candidate other-markets/models round — NO EDGE (`docs/EXPANSION-2.md`).
- Sharp-book lead on 2026/27 — failed fresh confirmation
  (`docs/EXPANSION-3.md`, `docs/EXPANSION-3-CONFIRM.md`).
- Horse-racing screen — NO EDGE, underpowered (`docs/EXPANSION-4.md`).

The EPL sharp-value forward alert bot was a paper-only test of an unconfirmed
lead, not a validated strategy. The owner has now decided the project is not
viable. **Do not revive it, redeploy it, or start further candidates on these
data.** The code and research record stay for history only.

## Production teardown (2026-12-30)

Done on `dejis-cloud` after the owner's instruction, with the final ledger state
backed up first:

- Stopped and removed the `koboodds-bot` container, the `koboodds_default`
  network and the `koboodds_koboodds_forward_state` volume.
- Removed all six `ghcr.io/deji-dd/koboodds:*` images from the host.
- Removed `/opt/koboodds` (the `docker-compose.yml` and `.env.production`).
- Confirmed port 3006 no longer answers and no koboodds containers, volumes,
  images, networks, systemd units or cron entries remain on the host.
- GitHub repository archived (read-only); deploy workflow therefore disabled.
  Repository secrets and Actions caches removed.
- The GHCR container package is a separate GitHub package and may remain; see
  "Remaining cleanup" below.

No database existed for this service (deploy was container + state volume only).

## Preserved

The final forward state was copied off prod before deletion to a local,
gitignored backup:

- `research/data/retirement-2026-12-30/forward-state.json`
- SHA-256 `25db8843b5038a0d07ff529dc22fd0ddcc71827dbd85cf21cf6bcfb1117bd20c`
- At snapshot time: 11 recorded alerts, last check `2026-12-30T20:28:04.027Z`.

The repository itself, including the research results and this record, remains
as history. `.env.development` and `.env.production` are still local and
gitignored.

## Remaining cleanup (owner action, credentials)

The repo (now archived, read-only) no longer runs anything, but credentials
that existed before retirement may still be valid. Revoke/rotate them at the
source:

- Telegram bot token — revoke via @BotFather (`/mybots` → revoke token). The
  bot token is not reused from kobosol.
- The Odds API key — revoke/rotate in the provider dashboard.
- Tailscale OAuth client used by the deploy workflow (`TS_OAUTH_CLIENT_ID` /
  `TS_OAUTH_SECRET`) if it is not shared with another repo.
- Delete the GHCR `koboodds` container package, e.g.
  `gh auth refresh -h github.com -s delete:packages,read:packages` then
  `gh api -X DELETE /user/packages/container/koboodds` (the local `gh` token at
  retirement time lacked the package scopes).
