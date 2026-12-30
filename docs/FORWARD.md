# FORWARD — EPL sharp-value alert bot

> **RETIRED — 2026-12-30.** The production alert bot is torn down and the
> project is retired. See [`RETIREMENT.md`](RETIREMENT.md). Do not revive it.

**Owner instruction (2026-12-27):** set up a Telegram bot that sends normal
match/selection alerts for the EPL sharp-book lead. The owner will use the
alerts on the Torn City in-game Bookie. There is **no Torn City integration**:
the bot never logs in, reads a Torn account, or places a bet.

**Status:** code implemented and previewed. Production deployment is prepared in
`docs/DEPLOY.md`; the owner added `.env.production` secrets and will add the
GitHub Tailscale secrets. No forward alert has been sent yet.

## Why only the EPL?

The mixed research was attempted and did **not** produce a qualifying edge:
the 29-candidate multi-league/sport screen failed, the 24-candidate
markets/models round failed, and the fresh 2026/27 broad confirmation failed
its both-halves condition. The one candidate that passed the full 77-test gate
was the EPL `Betfair Exchange fair → best listed price` rule; the top-five
pooled fresh result was strong but was explicitly pre-registered as descriptive
only. Sending mixed-league/sport alerts as if they were validated would be
misleading. A separate exploratory mixed feed can be added later, clearly
labelled, but it is not the same evidence as this EPL lead.

## Alert rule (frozen before forward outcomes)

- **Scope:** upcoming English Premier League matches only.
- **Odds source:** The Odds API `soccer_epl`, `regions=uk`, `markets=h2h`,
  `oddsFormat=decimal`. One request costs 1 credit.
- **Fair probability:** proportional no-vig probabilities from the
  `betfair_ex_uk` h2h market in that snapshot.
- **Best price:** the highest complete three-way h2h price from **all other
  bookmakers** in the same snapshot (the exchange is not used as a price).
- **EV:** `fair_probability * best_price` for each outcome. Pick the largest EV
  only if it is strictly greater than 1 (ties: higher fair probability, then
  home, draw, away). At most one alert per match.
- **Recorded pick:** the **first qualifying snapshot** for a match becomes its
  paper pick. Later qualifying snapshots never replace that recorded pick.
- **Shortlist-change alerts (owner request, 2026-12-28):** every check compares
  the current qualifying shortlist with the previous check's shortlist. A
  Telegram digest is sent when a match newly clears the edge filter, re-enters
  it after dropping below it, or its value selection changes while it is on
  the shortlist. A match that stays on the shortlist with the same selection is
  not re-alerted just because its edge moved. These follow-up alerts are
  notifications only: they are not new paper picks and do not change the
  recorded first-selection ledger. `/shortlist` always shows the current
  snapshot.
- **Settlement:** one flat paper unit at the displayed best price; 0% tax, as
  the owner stated. This is a paper tracker, not a staking instruction.
- Only matches whose `commence_time` is after the snapshot time are eligible.
- **Edge filter (owner request, 2026-12-27):** an alert is emitted only when `expectedValue >= FORWARD_MIN_EDGE` (default **0.02 = +2%**; set 0 to disable). This is an alert-noise filter; the original 360-pick screen used any edge >0. On those already-inspected 2024/25-2025/26 picks, the ≥2% subset was 103 picks at +18.66% ROI — descriptive and post-hoc, not new evidence. The first qualifying snapshot must now also clear the filter before it is recorded.
- **Presentation:** alerts in a digest are sorted by edge, highest first. The list shows the match, selection, minimum odds, best price/bookmaker, fair chance and kickoff. `/history` is also highest edge first (latest 10 of the recorded alerts).

## What the selection means

An alert is **not a prediction of who will win**. The market favourite line is the
betting market's most likely outcome. The **value side** is simply the outcome
whose offered price gives the best expected value against the exchange's fair
probabilities. It is often a draw or underdog because the favourite's price is
usually shorter. For example, if the market has Manchester City at 59% but a
bookmaker offers Tottenham at 5.10 against a fair chance near 19.9%, the alert
may say "Value side: Tottenham" with a small +1.3% edge. That does not say
Tottenham are likely to win.

## How to read an alert

Example fields:

- `Exchange fair chance: 27.1%` — after removing the exchange's margin, a draw
  is implied to have about a 27% chance.
- `Minimum odds: 3.69` — the break-even decimal odds for that chance
  (`1 / 0.271`). If Torn City Bookie offers **less** than this, skip the alert.
- `best found: 3.70 (Grosvenor)` — the highest pre-match price in the API
  snapshot; not a promise that the price is still there when you look.
- `edge +0.2%` — estimated expected profit per unit at the best price
  (`fair_probability * price - 1`). Most alerts are thin; that is the rule.

Decimal odds of `2.50` return 2.50 units for a 1-unit stake (1.50 profit), and
imply a 40% break-even chance (`1 / 2.50`). A 10% ROI is **not** a 10% win rate:
it is profit divided by total amount staked.

The bot includes a line telling you the **minimum** price to accept on the Torn
City Bookie. It does not know what Torn City is showing.

## Running it

The bot is private/owner-only and has no database dependency. State is a local
JSON file at `research/data/forward-state.json` (gitignored), and the ledger
also lives there.

Required environment (`.env.development`, gitignored):

- `ODDS_API_KEY` — already present.
- `TELEGRAM_BOT_TOKEN` — a **new** bot token from @BotFather. Do not reuse the
  retired kobosol bot token; kobosol is archived and its keys/DB are off-limits.
- `TELEGRAM_OWNER_ID` — your numeric Telegram user id (for example from
  @userinfobot). Optional `TELEGRAM_CHAT_ID` otherwise defaults to the owner id.

Optional: `FORWARD_POLL_MINUTES=120` (default), `FORWARD_MIN_EDGE=0.02`
(default; 0 disables the filter), `FORWARD_STATE_PATH`, `TIMEZONE` (default
`Africa/Lagos`).

Commands:

```bash
bun run forward:preview   # one live fetch, prints alerts; sends nothing, saves nothing
bun run forward:bot       # starts the Telegram long-polling bot and periodic checks
```

Bot commands: `/start`, `/help`, `/shortlist` (latest check), `/refresh` (fresh
check, costs 1 credit), `/status`, `/history`. Automatic checks send one
digest of shortlist changes (new qualifiers, filter re-entries or changed
selections). A first-time alert is recorded as the match's paper pick only
after Telegram accepts it; follow-up shortlist notifications do not replace the
recorded pick.

## Quota and safety

- Default polling every **120 minutes** = up to 12 requests/day, about 360/month
  on a 24/7 process, inside the free 500-credit monthly quota. A manual
  `/refresh` costs one extra credit. The bot refuses to poll when the last
  reported remaining balance is 10 or less.
- Alerting is based on The Odds API's snapshot; prices move. Check the Torn
  City Bookie price before acting, and never take below the displayed minimum.
- No automatic bet placement, no account credentials, no money movement, no
  Torn City login. This is still a paper test of an **unconfirmed** lead; offer
  data is not proof that a real edge exists.
- One bot process per state file. Running two pollers would double API use.
- The forward paper test will be judged later on its recorded alerts versus
  closing prices/results; no result or claim exists yet. Do not add another
  candidate after seeing outcomes.

Production deployment, env sync, GH secrets and the `gh` helper are in
`docs/DEPLOY.md`. The local `bun run forward:bot` commands above remain for
development; prod uses the `koboodds-bot` container and port 3006.
