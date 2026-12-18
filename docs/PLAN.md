# koboodds — Plan & Brief

**Created:** 2026-12-18
**Status:** Phase 0 — planning. No implementation yet.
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
approval. One league, one market is the experiment.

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

Bun + TypeScript monorepo. The workspace skeleton exists with placeholders:

```
packages/core     pure odds math, models, CLV, staking, tests — no I/O
packages/odds     provider clients and parsers
packages/db       Drizzle schema, migrations, Postgres client
services/worker   scheduled: fetch odds, snapshot, predictions, paper ledger, digest
services/api      Elysia: /health, later Mini App API
services/bot      grammY: commands and scheduled Telegram digest
web               optional kobosol-style Mini App (later; bot first)
scripts           backfill, historical screen, dev helpers
docs              PLAN.md (this file), DATA.md, VALIDATION.md
```

Rules:

- `packages/core` is pure and has no network or database calls; its tests must
  be deterministic.
- Shared live/backtest logic lives in core; scripts must not contain a second
  implementation that drifts from the bot.
- Postgres + Drizzle. Use a new local role/database `koboodds`; never touch
  `kobosol_db` (it was dropped).
- Env names are in `.env.example` (`DATABASE_URL`, `TELEGRAM_BOT_TOKEN`,
  `TELEGRAM_OWNER_ID`, `ODDS_API_KEY`, `PAPER_BANKROLL_UNITS`,
  `PAPER_STAKE_UNITS`, `WITHHOLDING_TAX_RATE`, `TIMEZONE`, …).
- **No deploy workflow yet.** Deployment and production are out of scope until
  a gate passes and the owner approves.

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

## 10. First task for the next agent (do exactly this)

1. Read `AGENTS.md`, `README.md` and this file.
2. Do **Phase 0 only**: fill `docs/DATA.md`, verify providers, report.
3. Do not write application code yet, do not add a deploy workflow, do not
   deploy, do not spend money, do not touch kobosol or sentinel-v2.
4. Stop with the findings and wait for the owner's Phase 1 go-ahead.
