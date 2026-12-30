# koboodds — Plan & Brief

> **RETIRED — 2026-12-30.** The owner retired the project: no screen found a
> viable edge, the production alert bot is torn down and the repo is archived
> read-only. See [`RETIREMENT.md`](RETIREMENT.md). Do not revive it.

**Created:** 2026-12-18
**Status:** NO CONFIRMED EDGE. The EPL, multi-league/sport and other-market/model
screens failed. A sharp-book-value screen passed its 77-candidate-corrected gate
but **failed fresh 2026/27 confirmation**. See `docs/VALIDATION.md`,
`docs/EXPANSION.md`, `docs/EXPANSION-2.md`, `docs/EXPANSION-3.md` and
`docs/EXPANSION-3-CONFIRM.md`. Phase 0 gate PASS is recorded in `docs/DATA.md`.
**Repo:** `/Users/mac/Dev/Repos/koboodds`
**Related:** archived `deji-dd/kobosol` (retired 2026-12-18 — do not revive), `sentinel-v2` (pattern reference only).

This file is the source of truth. Read it in full before writing anything. If
something here is ambiguous, stop and ask the owner rather than guessing.

---

## 0. One-line brief

Build a private, owner-only Telegram bot that turns football odds data into a
transparent short list of candidate selections — with the numbers behind each
one — and tracks every pick on paper. It never places a bet, never logs into a
bookmaker, and never touches money.

**The question it exists to answer:** can a pre-registered rule beat the
bookmaker's margin and Nigeria's withholding tax consistently enough to be
worth following? If the evidence is not there, the answer is **no edge — stop**.

---

## 1. Background: why we are not assuming "safe betting" exists

`kobosol` was retired on 2026-12-18 after every strategy sleeve failed its
pre-registered gate. Three momentum paper books hit their 25% drawdown halt,
and the last order-flow screen failed too. The lesson carries over:

- The code is the easy part. Having a real edge is the hard part.
- Write the rule and the pass mark **before** looking at the result.
- Measure against a real benchmark, after costs.
- When a gate fails, stop. Do not retune on the same data.

Sports betting is a negative-sum game at the price level. For a 3-way market,
the implied probabilities of the three outcomes sum to more than 100%; the
excess is the bookmaker's margin. For major football leagues this is roughly
4–5%, and 6–8% for lower leagues. You have to beat that margin before you make
a penny.

**Accumulators do not help.** They multiply the house margin:

- One selection at 1.90 when the fair chance is 50%: EV = 0.5 × 1.90 − 1 = **−5%**.
- Three independent legs at 1.90: odds = 6.86, chance all three win = 12.5%,
  EV = 0.125 × 6.86 − 1 = **−14.3%**.
- Five legs: roughly **−23%**.

So v1 is **singles only**. No accumulators, no same-game multis, no combos.

**Tax.** From 2025, Nigeria applies a 5% withholding tax on winnings for
residents (15% for non-residents). This is a point-in-time fact to verify from
an official source in Phase 0 and to expose as `WITHHOLDING_TAX_RATE`. Never
quote tax advice as certain.
Reference: [EY, 22 Aug 2025](https://globaltaxnews.ey.com/news/2025-1741-west-africa-taxation-of-gaming-and-betting-industry-in-ghana-and-nigeria).

**We are not here to produce tips.** We are here to find out whether a
repeatable, measured edge exists. "No qualifying picks today" is a normal and
valuable output.

---

## 2. Scope for v1

- **Sport:** football (soccer).
- **League:** English Premier League.
- **Market:** full-time 1X2 (home win / draw / away win).
- **When:** pre-match only. No in-play / live betting.
- **Shape:** one selection = one match, one market. **Singles only.**
- **Output:** a shortlist, plus a paper ledger. Not every match is a pick.
- **Timezone:** store UTC epoch milliseconds; display `Africa/Lagos` in the bot.

Do not widen the league, market, sport or bet types without explicit owner
approval. One league, one market was the original experiment. The owner
explicitly approved a separate expansion screen on 2026-12-27; it is fixed in
`docs/EXPANSION.md` and also failed.

---

## 3. Non-goals and hard prohibitions

- **No bet placement.** No coding against a bookmaker's bet endpoint, no
  browser automation that stakes, no auto-withdrawal.
- **No bookmaker credentials.** The bot never asks for or stores a bookmaker
  login. There is no wallet and no money movement.
- **No scraping bookmaker sites.** Use a data provider whose terms permit
  programmatic access; respect its rate limits. Ask the owner before paying for
  anything.
- No multi-accounting, bonus abuse, "sure odds", paid tipsters, or
  match-fixing.
- No real money before the Phase 3 gate and explicit owner approval. The repo
  has no code to place a bet and must never gain any in these phases.
- No accumulating/parlay advice. No in-play. No leverage, no loans.
- Never weaken a gate. A failed gate is a result, not an obstacle.
- Never commit an `.env` file or any secret. Never push to `origin` without
  explicit owner approval.

---

## 4. Data phase rules

The first job is to find out whether usable, permitted data exists. **Write
`docs/DATA.md` before writing application code.**

What we need for EPL 1X2:

- historical results (or enough data to derive them);
- historical **closing odds** for all three outcomes, ideally from more than one
  bookmaker;
- current pre-match odds snapshots with timestamps and bookmaker identity;
- kickoff times, season, and stable event identifiers;
- permitted programmatic access, with the provider's terms documented.

Candidate sources to check (verify, don't assume):

- `football-data.co.uk` — free historical results and closing odds CSVs.
- The Odds API or another permitted live-odds provider.
- Other sources the owner approves.

`docs/DATA.md` must record, for each source: URL, provider, terms/licence link,
cost, rate limits, history depth, fields, whether closing odds exist, freshness,
EPL 1X2 coverage, known gaps, and whether programmatic use is allowed. Also
record the legal/tax facts (age 18+, licensed bookmaker, 5% WHT on winnings for
residents) with an official reference.

Data handling rules:

- Store every observation exactly as fetched (JSONB) plus normalised fields:
  event id, season, kickoff ms, home, away, bookmaker, market, selection,
  decimal odds, observed_at ms, source. Never update a snapshot in place.
- **Closing odds:** use the provider's closing flag if it has one; otherwise the
  last snapshot before kickoff. Write down which definition was used.
- Point-in-time discipline: anything from after the decision moment — including
  the closing line — is for evaluation only, never a feature.
- Use UTC epoch milliseconds for all timestamps, like kobosol.

Push back early if the data does not exist, is not permitted, or is too costly.
Do not build around a missing closing line.

---

## 5. Math and definitions (pure functions, tested)

Implement in `packages/core`, no I/O:

- implied probability: `p = 1 / decimal_odds`
- book margin (overround): `m = Σ p_i − 1`
- no-vig probability: `p_fair_i = p_i / Σ p_j` (proportional method; alternatives
  only as a documented robustness check)
- model probability: `p_model` for the selection
- edge (probability points): `p_model − p_fair`
- expected value per 1 unit at decimal odds `o`:
  `EV = p_model × (1 + (o − 1) × (1 − tax)) − 1`
  (with tax = 0 this is `p_model × o − 1`)
- paper staking: flat 1 unit per pick, starting bankroll 100 units. No
  martingale, no chasing, no Kelly in v1.
- closing line value (CLV): compare the recorded price for the pick with the
  closing price for the same selection. Report the mean log ratio
  `log(o_taken / o_close)` and the implied-probability difference. Positive
  means we took a better price than the close.

Every formula needs unit tests, including edge cases (missing odds, odds ≤ 1,
two-way vs three-way sums, rounding).

---

## 6. Architecture (planned)

Bun + TypeScript. One root app package with one separate workspace for the pure
domain code:

```
packages/core   pure odds math, models, CLV, staking, tests — no I/O
src/odds        provider clients and parsers
src/db          Drizzle schema, migrations, Postgres client
src/jobs        scheduled: fetch odds, snapshot, predictions, paper ledger, digest
src/bot         grammY: commands and scheduled Telegram digest
scripts         backfill, historical screen, dev helpers
docs            PLAN.md (this file), DATA.md, VALIDATION.md
```

Rules:

- `packages/core` is pure and has no network or database calls; its tests must
  be deterministic.
- Keep the app as modules in the root package. Do not create separate packages
  for odds, DB, jobs or the bot, or separate worker/API services, unless there
  is a concrete independent consumer or deployment.
- Add an API only if an approved Mini App needs one. Add a web workspace only
  when that app is approved; neither is part of the current phases.
- Shared live/backtest logic lives in core; scripts must not contain a second
  implementation that drifts from the bot.
- Postgres + Drizzle. Use a new local role/database `koboodds`; never touch
  `kobosol_db` (it was dropped).
- Env names are in `.env.example` (`DATABASE_URL`, `TELEGRAM_BOT_TOKEN`,
  `TELEGRAM_OWNER_ID`, `ODDS_API_KEY`, `PAPER_BANKROLL_UNITS`,
  `PAPER_STAKE_UNITS`, `WITHHOLDING_TAX_RATE`, `TIMEZONE`, …).
- **Deployment was approved on 2026-12-27 for the paper-only forward alert
  bot.** `docs/DEPLOY.md` documents the one production workflow. No
  bet-placement, wallet or real-money capability is deployed, and the old
  "no deploy" rule still applies to every other unapproved capability.

Suggested tables (minimum; refine in Phase 1): `events`, `odds_snapshots`,
`predictions`, `picks`, `paper_ledger`, `results`, `ingest_runs`. A pick must
keep the exact price, bookmaker, timestamp, model probability, market
probability, edge, stake and pick id that produced it.

---

## 7. The Telegram bot ("same as kobosol")

- grammY, TypeScript, long polling in development.
- **Owner-only**: numeric `TELEGRAM_OWNER_ID` allowlist; private chat, no public
  channel or group by default. A Mini App later must verify Telegram `initData`
  HMAC like kobosol did.
- Commands at minimum: `/start`, `/help`, `/shortlist`, `/pick <id>`,
  `/ledger`, `/stats`.
- Scheduled digest before the slate / at a fixed time. If there are no
  qualifying selections it must send "No qualifying picks" — never force picks.
- A pick message shows: match and kickoff (Africa/Lagos), market, selection,
  bookmaker and price, market no-vig probability, model probability, edge,
  suggested paper stake, pick id, timestamp. A "why" view shows the inputs.
  **No "place bet" button, no bookmaker links.**
- Ledger/stat view: units staked, returned, P&L, ROI, hit rate, number of
  picks, average CLV, split by model. All paper.
- The bot only reports. It has no bet-placement path and must never gain one.

Optional, later: a small Mini App paper desk on the `web` workspace, in the
kobosol style. The bot must work first.

---

## 8. Phases and gates

One phase at a time. Do not start Phase N+1 before Phase N gate. If a gate
fails, stop and report; no retuning.

### Phase 0 — Data reality (BLOCKING; docs only)

Do:

1. Write `docs/DATA.md` following the template in the repo.
2. Check candidates: terms, cost, history, closing-odds availability, EPL 1X2
   coverage, live snapshot source, rate limits.
3. Confirm tax/legal facts from an official source.
4. Fetch only a tiny sample if needed to validate fields.
5. Report to the owner and **wait**. No application code yet.

**Gate:** a permitted source supplies historical EPL 1X2 closing odds + results,
and a live odds snapshot source (or documented manual process) exists. If not:
STOP and report. Do not code around missing data.

### Phase 1 — Skeleton, DB, pure math

Do: migration/schema, core functions and tests, env loading, minimal health
endpoint if useful. Gate: typecheck, tests and format pass; every formula has
edge-case tests; no network in core.

### Phase 2 — Historical screen: the first honest edge test

Do:

- Ingest the historical EPL 1X2 data and closing odds.
- Build transparent baseline models, e.g. Elo/ratings and a Dixon–Coles/Poisson
  goals model, plus market/no-vig and always-home/favourite baselines.
- Walk-forward only: parameters for a match use only information available
  before its kickoff. Never fit on the holdout.
- **Before looking at results**, write the pre-registration in
  `docs/VALIDATION.md`: exact model, features, thresholds, sample period, pass
  rule. No goalpost moves.
- Pre-register **one primary candidate**. The other models are baselines or
  robustness checks only, never additional candidate attempts after results are
  seen. The no-retuning rule applies to the whole candidate family, not just
  the primary.
- Score against the closing line and paper ROI after margin and tax.

**Gate (fixed now):** the candidate must show, out-of-sample:

- at least 100 settled picks;
- mean CLV > 0 with a bootstrap 95% CI whose lower bound is > 0;
- positive net paper ROI after margin and `WITHHOLDING_TAX_RATE`;
- both chronological halves of the out-of-sample period non-negative.

If no candidate passes: **NO EDGE — stop**, write it in VALIDATION.md. Do not
start another model on the same data. If one passes, report to the owner and
get approval before Phase 3.

### Phase 3 — Forward paper + Telegram bot

Only after Phase 2 passes and owner approves. Do: live odds snapshot
ingestion/polling, predictions before kickoff, record picks before the match,
settle results, capture closing prices, paper ledger, bot commands, scheduled
digest. No real money.

**Gate:** at least 200 settled picks or 8 weeks (whichever is later), with mean
CLV > 0 (bootstrap 95% CI lower bound > 0) and positive net paper ROI after
tax. If it fails: stop. If it passes: owner review.

### Phase 4 — Owner decision (manual, no code)

The owner may decide to stake small real amounts manually at a licensed
bookmaker. The repo does not add login or placement code. Review tax and
licensing. Any real staking is the owner's separate decision, not an automated
outcome.

---

## 9. What "done" means

Not "the bot works". Success means **evidence of a real edge**: positive CLV
with a bootstrap 95% CI lower bound above zero, positive net paper ROI after
tax, measured forward over at least 200 picks. Then and only then the owner
decides whether to stake manually. Anything else is a documented no-edge and a
stop.

---

## 10. Next step

Phase 2 ran once against the pre-registered rules and **failed**. The answer is
**NO EDGE — stop**. Do not start Phase 3, retune the model, start another
candidate on this data, add a deploy workflow, deploy, spend money, or touch
kobosol or sentinel-v2. The result is in `docs/VALIDATION.md`.

The owner subsequently asked (2026-12-27) to test whether other leagues, sports
or pooled candidates had an edge. That separate, once-only screen is in
`docs/EXPANSION.md`: 29 candidates on new data, with Holm–Bonferroni control
across the full family. It **also failed — NO EDGE**. This does not reopen the
EPL data or Phase 3. Do not add another candidate on these expansion data
either; a further attempt would need genuinely new data and a new
pre-registration.

The owner then asked for other directions (other markets, better models). That
second once-only round is in `docs/EXPANSION-2.md`: 24 candidates on the top
five leagues (over/under 2.5, time-weighted Poisson, Dixon–Coles low-score
adjustment, best-price execution), with Holm correction across all 53
candidates tested across both rounds. It **also failed — NO EDGE**. Do not add
candidates on these data; no 2026-27 confirmation was triggered because nothing
passed. Phase 3 is not approved.

The owner then asked for any further direction and gave broad latitude. A third
round tested **sharp-book value**: Betfair Exchange (and, in 2024/25 only,
Pinnacle) pre-closing no-vig probabilities as the fair price against B365 or
best-listed prices. One candidate passed the 77-test-corrected gate —
`sharp:exchange-best:E0`, with 360 picks, +9.99% ROI at 0% tax, mean log CLV
+1.842% and both seasons positive. That was a lead, not an edge. It failed its
pre-registered fresh 2026/27 primary confirmation on the both-halves condition
(900 picks, +5.20% ROI, +2.145% CLV, halves -4.44% / +14.83%). The exact EPL
sample was only 38 picks and lost money; a secondary top-five pooled sample was
strongly positive but was pre-registered as descriptive only. See
`docs/EXPANSION-3.md` and `docs/EXPANSION-3-CONFIRM.md`. The lead is
**unconfirmed**. Do not start Phase 3 or add post-hoc candidates on 2026/27.

## 11. Owner-approved forward alert bot (2026-12-27)

After the round-3 lead, the owner asked for normal Telegram match/selection
alerts to use with the Torn City in-game Bookie. This is **paper-only alerting**,
not Phase 3 and not a bet-placement integration. `docs/FORWARD.md` fixes the
rule: EPL only, Betfair Exchange pre-closing no-vig fair probability, best
price among other API bookmakers, EV > 1 alert, first qualifying snapshot per
match, 0% tax, one-unit paper tracking. The bot is owner-only, has no Torn City
login, and needs a fresh Telegram bot token (kobosol's retired token/database
must not be reused). It is implemented in `src/forward`, `src/odds/the-odds-api.ts`
and `scripts/forward-bot.ts`.

On 2026-12-28 the owner asked for an alert whenever the shortlist changes — a
new match clears the edge filter, a previously recorded match re-enters it, or
the value selection changes. These are notification-only shortlist-change
alerts; the paper ledger still records only the first qualifying selection per
match. See `docs/FORWARD.md`.

The same day the owner approved production deployment for this paper alert
service: `Dockerfile`, `docker-compose.yml`, `.github/workflows/deploy.yml`,
`scripts/sync-env.sh` and `scripts/deploy.sh`; see `docs/DEPLOY.md`. The
workflow is validate/test → build/push GHCR → deploy via Tailscale/SSH → health
check on port 3006. `.env.production` is synced with `bun run sync:env`. The
state ledger is on a named Docker volume. GitHub secrets
`TS_OAUTH_CLIENT_ID` / `TS_OAUTH_SECRET` are to be added by the owner.

## 12. Horse-racing test (2026-12-27)

The owner asked whether the sharp-price idea had been tested on horse racing.
A pre-registered screen on the free PuntersEdge Australian samples (September
and October 2026; thoroughbred and harness only) used `consensus_open_price`
as the fair price and the best baseline opening bookmaker price as the offer.
The 3-candidate family (thoroughbred, harness, all horse) is fixed in
`docs/EXPANSION-4.md`. Result: **NO EDGE** — only 53/11/64 qualifying picks
(minimum 100), no CLV CI above zero, and all-horse ROI -41.5%. The live EPL
alert bot is unchanged. A multi-runner-per-race variant remains untested.
