# EXPANSION — multi-league and cross-sport screen

**Pre-registered:** 2026-12-27, after the EPL Phase 2 result was known and
**before any expansion candidate was scored**.
**Status:** COMPLETE — gate FAILED — **NO EDGE** in the pre-registered family.
**Follow-up:** a second owner-approved round on other markets and model
improvements also failed its gate; see `docs/EXPANSION-2.md`.
**Owner decision:** on 2026-12-27 the owner asked to test multiple leagues,
other sports, and mixed/pooled candidates instead of stopping at the failed EPL
screen. That is explicit approval to widen the research scope for this new
screen.

This is a new test on new data. It does not change the Phase 2 EPL result in
`docs/VALIDATION.md`, and it does not reuse the EPL 2019/20–2023/24 data as a
candidate. The old rule still applies: no retuning on the data that produced a
failed gate. The expansion family below is fixed before the run. No candidate
may be added, removed, reweighted or retuned after its result is seen.

## Why this is not an "exhaust every combination" search

Searching many leagues, models and markets and reporting the best one is a
machine for producing false positives. With 29 candidates, at least one
ordinary 95% gate pass is likely by chance even if no edge exists.

The response is not to refuse to look wider; it is to look wider **once**:

1. fix the complete candidate family before scoring it;
2. test every candidate in the family, including the failures;
3. control the family-wise error rate across the whole family; and
4. stop on this data when the family has been scored.

The family has **29 candidates**: 21 non-EPL football divisions (the same
Poisson rule applied separately to each), one pooled all-league football
candidate, six non-soccer competitions using one fixed Elo rule, and one pooled
all-sport candidate. This is the full pre-registered expansion family.

**"Mixing" means pooling picks, not accumulators.** The pooled candidates are
one-unit flat-stake portfolios of the picks produced by the other candidates.
No parlay, same-game multi, combo or variable staking is tested. Accumulators
multiply the bookmaker's margin and remain prohibited by `docs/PLAN.md`.

## Data

### Football — football-data.co.uk all-league workbooks

- Source: `https://football-data.co.uk/mmz4281/<season>/all-euro-data-<range>.xlsx`,
  seasons 2019/20 through 2025/26 (7 files). Same provider, terms and
  two-downloads-per-week fair-use rule recorded in `docs/DATA.md`.
- 22 divisions per season: E0–E3, EC, SC0–SC3, D1–D2, SP1–SP2, I1–I2, F1–F2,
  B1, N1, P1, T1, G1.
- **E0 (EPL) is excluded from the family.** The other 21 divisions are in scope.
- Primary prices: Bet365 `B365H`, `B365D`, `B365A` taken before the close, and
  `B365CH`, `B365CD`, `B365CA` for closing-line evaluation only. Bet365 was
  chosen because it has the broadest complete coverage across the audited
  leagues/seasons; the choice was made from coverage, not from any return.
- 50,672 non-EPL rows across the seven workbooks. 50,671 have a valid
  `FTR`/score result. For evaluation, a row must also have all six Bet365
  prices present and greater than 1. In the 2024/25 and 2025/26 evaluation
  seasons that leaves **14,540 of 14,568** rows (27 missing/invalid six-price
  rows and one missing result; 14,540 have both).
- Missing-odds or missing-result rows are never filled or repaired. Rows with
  valid results are eligible for model training whether or not an odds row is
  complete. No division is excluded.

### Other sports — Pinnacle 2024-25 free season

- Source: `minmaxxxer/pinnacle-historical-odds` repository,
  `data/pinnacle_closing_odds_2024_25.csv`; data licensed
  [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), credit
  "minmaxxxer, Pinnacle historical odds: opening and closing lines".
- One free season, 20,401 events in 38 competitions. This screen uses only the
  **non-soccer** events: NFL (285), NBA (1,321), MLB (2,458), NHL (1,396) and
  ATP/WTA tennis (4,698). ATP Tour (singles) and WTA Tour (singles) are
  separate candidates. Soccer is not part of this group; it is already tested
  by the football family with a proper multi-season history.
- Fields used: `start_time_utc`, `league`, `home`, `away`, `result`,
  `open_home`, `open_away`, `close_home`, `close_away`, `match_id`.
- 10,158 non-soccer rows; 10,153 have a valid result, start time and both
  opening and closing prices greater than 1. Five tennis rows are excluded for
  a price at or below 1. No competition is excluded.
- `open_*` is the price taken for the screen; `close_*` is used for evaluation
  only and never as a model input or pick-selection input. The source gives no
  timestamp for an opening price, so this is a historical screen, not a claim
  that an opening price was actually available to bet at.
- Tennis `home` is player 1 in source order. No home advantage is assumed for
  tennis.
- Horse racing is not part of this pre-registered family. A free, licensed
  Australian racing sample ([PuntersEdge](https://github.com/Puntersedge-api/puntersedge-datasets),
  CC BY 4.0) exists, but it needs a separate multi-runner model and a separate
  pre-registration; it cannot be bolted on after seeing results. It is noted
  for a possible later family.

## Football candidate family (22 candidates)

### Model — one candidate per division

The model is exactly the Phase 2 primary candidate from
`docs/VALIDATION.md`, applied separately to each of the 21 non-EPL divisions:

- independent-Poisson goals model with team attack and defence, log intercept
  `mu`, and home advantage `gamma`;
- the same fixed Gaussian penalties: team SD 0.35, `mu` mean log(1.30) with SD
  0.50, `gamma` mean log(1.25) with SD 0.25;
- all earlier matches in that division have equal weight; no time decay;
- teams with no prior top-flight match in the dataset get the prior means;
- fit by penalised Newton updates to the same tolerance, maximum 100
  iterations, and the same 0–20 goal score matrix;
- **walk-forward:** for source date D, the fit uses every match in that
  division from 2019/20 onward with source date strictly before D. Every match
  on D is predicted from that one fit. No result from D is available until the
  next date. No closing price, outside rating, xG, injury or lineup data is a
  feature.

For every evaluated match, compute proportional no-vig probabilities from the
three Bet365 pre-closing prices, compute `p_model - p_fair` for home/draw/away,
and pick the largest edge only if it is strictly greater than zero (ties:
higher model probability, then home/draw/away). At most one pick per match.
Stake one unit flat at the selected Bet365 pre-closing price. Same selections
and same tie-breaking as Phase 2.

The 21 divisions are: E1, E2, E3, EC, SC0, SC1, SC2, SC3, D1, D2, SP1, SP2,
I1, I2, F1, F2, B1, N1, P1, T1, G1.

### Evaluation and gate — every division

- Evaluation seasons: **2024/25 and 2025/26**; these are the two chronological
  halves for the half-ROI condition.
- Use all evaluation rows with a valid result and all six Bet365 prices
  present and greater than 1.
- Per-candidate gate (same four conditions as Phase 2):
  1. at least 100 settled picks;
  2. mean pick-level log CLV `log(odds_taken / odds_close)` > 0 with a
     percentile bootstrap 95% CI whose lower bound is > 0;
  3. positive net paper ROI after `WITHHOLDING_TAX_RATE` (0.05) on profit;
  4. ROI non-negative in both 2024/25 and 2025/26.
- Flat one-unit stakes; a win returns `(odds - 1) * (1 - 0.05)`; a loss is -1.
- Bootstrap: 10,000 non-parametric resamples of pick-level log CLV, with
  replacement, seeded `20261227`.

### Pooled football candidate (1 candidate)

The **all-league pooled** candidate is the union of all picks generated by the
21 division candidates, one unit per pick, no downweighting by league size and
no selection among leagues. It is tested with the same four conditions and the
same 2024/25 vs 2025/26 halves. This is the pre-registered "mixed" football
option.

## Cross-sport candidate family (7 candidates)

### Model — one fixed Elo rule per competition

Six competition candidates: NFL, NBA, MLB, NHL, ATP Tour (singles), WTA Tour
(singles). No competition-specific parameters are fitted.

- Initial rating: 1500 for every team/player at the start of its competition.
  Ratings never cross competitions or genders.
- Elo expected home score: `1 / (1 + 10^((R_away - (R_home + HA)) / 400))`.
  `HA = 65` for NFL, NBA, MLB and NHL; `HA = 0` for ATP and WTA.
- After a match: `actual = 1` for a home win and `0` for an away win (these
  non-soccer data have no draws); `delta = 20 * (actual - expected_home)`;
  home rating += delta; away rating -= delta.
- Walk-forward: sort events by `(start_time_utc, match_id)`. All events with
  the same start time use the ratings before that time, then all update.
- **Burn-in:** consume whole start-time groups from the start of the
  competition until at least 20% of valid events have been consumed. Those
  events only update ratings and are never scored. The remainder is the
  evaluation window. Its first and second chronological halves are formed by
  consuming whole start-time groups until at least half of the evaluation
  window is reached for the first half; the rest is the second half.
- For each evaluated event, model probabilities are `p_home = expected_home`
  and `p_away = 1 - p_home`. Proportional no-vig probabilities are computed
  from `open_home, open_away`. Use the general "largest positive
  model-minus-market edge" rule (home/away only; no draw); take one unit at
  the selected side's opening price. Use that side's closing price for CLV.
- The gate is the same four conditions: at least 100 picks, mean log CLV > 0
  with bootstrap 95% lower bound > 0, positive ROI after 0.05 tax, and
  non-negative ROI in both chronological halves. The same bootstrap and flat
  staking rules apply.

### Pooled cross-sport candidate (1 candidate)

The **all-sport pooled** candidate is the union of all picks from the six
competition candidates, one unit each. Its two halves are the chronological
halves of the pooled evaluation window, from start-time groups. This is the
pre-registered "mixed" cross-sport option.

## Multiplicity control — the expansion gate

The **29 candidates** above are one pre-registered family: 21 division
Poisson candidates, 1 pooled football candidate, 6 Elo competition candidates
and 1 pooled cross-sport candidate.

For every candidate, compute a one-sided bootstrap p-value for
`H0: mean log CLV <= 0` against `H1: mean log CLV > 0` from the same 10,000
resampled means:

`p = (1 + number of resampled means <= 0) / (1 + 10000)`.

Apply Holm–Bonferroni across **all 29** one-sided p-values at family-wise
alpha 0.05 (smallest p compared with 0.05/29, next with 0.05/28, ...;
step-down).

A candidate counts as a pass only if it satisfies all four original gate
conditions **and** its Holm-adjusted p-value is below 0.05. The unadjusted 95%
CI and the four uncorrected conditions are also reported for transparency.

The expansion verdict is a pass if any of the 29 candidates passes that full
gate. If no candidate does: **EXPANSION — NO EDGE — stop this family.** Do not
add another candidate, model or league on these data. If a candidate passes:
report it to the owner and wait; no Phase 3, deployment, account or stake is
authorised by this screen.

## Run log and result

**Run:** 2026-12-27, 21:19–21:20 Africa/Lagos. One execution of
`bun --env-file=.env.development run scripts/expansion-screen.ts`.
**Output:** `research/data/expansion-screen-result.json` (research data, gitignored).

**Verdict: EXPANSION — NO EDGE — stop this family.** No candidate passed the full gate.

The single run scored 22,654 evaluation events: 14,540 football matches across
21 non-EPL divisions and 8,114 non-soccer events across six competitions.
All 29 candidates had at least 100 settled picks (smallest: NFL, 228).
No candidate passed all four original gate conditions. One candidate —
**G1, the Greek Super League** — had a positive mean log CLV that survived
Holm correction (mean log CLV **+2.017%**, 95% bootstrap CI **+0.731% to**
**+3.308%**, one-sided p 0.0009999, Holm-adjusted p **0.029**). It still
failed the full gate: net paper ROI after tax was **-1.02%**, and its two
season ROIs were **+5.20% (2024/25)** and **-7.38% (2025/26)**. Under the
pre-registered gate this is a rejected lead, not an edge.

One candidate had positive net ROI: SC3 at **+1.15%**, but its mean
log CLV was -0.769% (95% CI -2.030% to +0.497%) and its 2025/26 ROI was
-9.36%. The pooled candidates both failed: all-football mean log CLV
-0.305% and ROI -13.13%; all-cross-sport mean log CLV -0.576% and ROI
-7.24%.

### All 29 candidates

ROI is net of 5% tax on profit, one-unit flat stakes. CLV CI is the unadjusted
95% percentile bootstrap interval. `Holm p` is the Holm–Bonferroni adjusted
one-sided p-value across all 29 candidates.

| Candidate                             | Picks | ROI after tax | Mean log CLV | 95% CI             | Holm p | Passed?                        |
| ------------------------------------- | ----: | ------------: | -----------: | ------------------ | -----: | ------------------------------ |
| E1 — English Championship             |  1104 |       -10.93% |      -0.370% | -0.916% to 0.178%  |  1.000 | no — CLV CI, ROI, halves, Holm |
| E2 — English League One               |  1104 |       -10.97% |       0.207% | -0.335% to 0.757%  |  1.000 | no — CLV CI, ROI, halves, Holm |
| E3 — English League Two               |  1104 |       -13.13% |      -0.445% | -0.928% to 0.047%  |  1.000 | no — CLV CI, ROI, halves, Holm |
| EC — English National League          |  1092 |       -18.08% |      -0.972% | -1.593% to -0.366% |  1.000 | no — CLV CI, ROI, halves, Holm |
| SC0 — Scottish Premiership            |   456 |       -13.44% |      -0.666% | -1.660% to 0.306%  |  1.000 | no — CLV CI, ROI, halves, Holm |
| SC1 — Scottish Championship           |   360 |       -15.84% |      -0.731% | -1.737% to 0.258%  |  1.000 | no — CLV CI, ROI, halves, Holm |
| SC2 — Scottish League One             |   359 |        -8.61% |      -0.072% | -1.227% to 1.056%  |  1.000 | no — CLV CI, ROI, halves, Holm |
| SC3 — Scottish League Two             |   360 |         1.15% |      -0.769% | -2.030% to 0.497%  |  1.000 | no — CLV CI, halves, Holm      |
| D1 — German Bundesliga                |   612 |       -18.74% |      -0.713% | -1.463% to 0.039%  |  1.000 | no — CLV CI, ROI, halves, Holm |
| D2 — German 2. Bundesliga             |   612 |       -12.92% |      -0.736% | -1.509% to 0.006%  |  1.000 | no — CLV CI, ROI, halves, Holm |
| SP1 — Spanish La Liga                 |   760 |       -18.65% |       0.140% | -0.488% to 0.787%  |  1.000 | no — CLV CI, ROI, halves, Holm |
| SP2 — Spanish Segunda División        |   924 |       -15.31% |      -0.351% | -1.071% to 0.380%  |  1.000 | no — CLV CI, ROI, halves, Holm |
| I1 — Italian Serie A                  |   760 |        -8.47% |       0.626% | -0.104% to 1.375%  |  1.000 | no — CLV CI, ROI, halves, Holm |
| I2 — Italian Serie B                  |   760 |       -21.83% |      -1.415% | -2.201% to -0.638% |  1.000 | no — CLV CI, ROI, halves, Holm |
| F1 — French Ligue 1                   |   612 |        -4.66% |      -0.144% | -1.021% to 0.738%  |  1.000 | no — CLV CI, ROI, halves, Holm |
| F2 — French Ligue 2                   |   610 |       -16.63% |      -0.807% | -1.599% to -0.011% |  1.000 | no — CLV CI, ROI, halves, Holm |
| B1 — Belgian Pro League               |   618 |       -10.37% |      -0.454% | -1.322% to 0.395%  |  1.000 | no — CLV CI, ROI, halves, Holm |
| N1 — Dutch Eredivisie                 |   612 |       -13.74% |       0.249% | -0.621% to 1.107%  |  1.000 | no — CLV CI, ROI, halves, Holm |
| P1 — Portuguese Primeira Liga         |   612 |        -6.58% |      -0.430% | -1.365% to 0.541%  |  1.000 | no — CLV CI, ROI, halves, Holm |
| T1 — Turkish Süper Lig                |   648 |       -23.08% |      -0.128% | -1.134% to 0.878%  |  1.000 | no — CLV CI, ROI, halves, Holm |
| G1 — Greek Super League               |   461 |        -1.02% |       2.017% | 0.731% to 3.308%   |  0.029 | no — ROI, halves               |
| Pooled all non-EPL football divisions | 14540 |       -13.13% |      -0.305% | -0.479% to -0.135% |  1.000 | no — CLV CI, ROI, halves, Holm |
| NFL (American football)               |   228 |       -26.75% |      -2.794% | -4.401% to -1.258% |  1.000 | no — CLV CI, ROI, halves, Holm |
| NBA (basketball)                      |  1051 |       -10.21% |      -1.767% | -2.678% to -0.850% |  1.000 | no — CLV CI, ROI, halves, Holm |
| MLB (baseball)                        |  1966 |        -3.40% |       0.145% | -0.070% to 0.354%  |  1.000 | no — CLV CI, ROI, halves, Holm |
| NHL (ice hockey)                      |  1115 |        -9.68% |      -1.695% | -2.062% to -1.330% |  1.000 | no — CLV CI, ROI, halves, Holm |
| ATP Tour singles (tennis)             |  1926 |        -7.25% |      -0.748% | -1.306% to -0.207% |  1.000 | no — CLV CI, ROI, halves, Holm |
| WTA Tour singles (tennis)             |  1828 |        -5.71% |       0.475% | -0.124% to 1.054%  |  1.000 | no — CLV CI, ROI, halves, Holm |
| Pooled all non-soccer sports          |  8114 |        -7.24% |      -0.576% | -0.812% to -0.339% |  1.000 | no — CLV CI, ROI, halves, Holm |

### What this does and does not say

- It extends the search to every non-EPL division in the seven-season
  all-league files and to six non-soccer competitions for which a free,
  permitted opening/closing price pair and results exist.
- It does **not** find an edge. The original EPL failure is unchanged.
- "Mixing" did not rescue anything. Pooling all 21 football divisions and
  pooling all six sports both lost and had negative CLV.
- The G1 CLV result is the kind of isolated finding that family-wise
  correction allows occasionally. It fails the pre-registered ROI and
  both-halves tests. No follow-up test on G1 or these data is permitted by
  this pre-registration; any new attempt needs fresh data and a new
  pre-registration.
- Stop this family. No Phase 3, deployment, account, stake, or new
  candidate on these data follows from this result.

## Tax sensitivity — owner's stated rate (post-run)

After the single run, the owner stated that no withholding tax applies to their
Nigerian betting. That is the owner's statement, not a tax-law determination by
this repo. I re-scored the frozen picks at **0% tax**; picks, prices, CLV and the
bootstrap inference are unchanged. The verdict does not change:

- **G1** moves from **-1.02% to +2.44%** ROI, but its 2025/26 half is **-4.14%**,
  so it still fails the both-halves condition.
- **SC3** moves from **+1.15% to +4.63%** ROI, but its 2025/26 half is **-6.20%**
  and its CLV gate still fails.
- No candidate passes all four conditions at 0% tax, and no candidate passes the
  full corrected gate.

The pre-registered 5% gate result above is retained unchanged; this is a
sensitivity check only.

## Reproduction notes

The workbooks and the Pinnacle CSV are gitignored research data, not tracked in
the repo. Download the seven workbooks from
`https://football-data.co.uk/mmz4281/<code>/all-euro-data-<years>.xlsx` with
codes `1920`, `2021`, `2122`, `2223`, `2324`, `2425`, `2526` (for example
`all-euro-data-2024-2025.xlsx`). Download the Pinnacle data from
`https://raw.githubusercontent.com/minmaxxxer/pinnacle-historical-odds/main/data/pinnacle_closing_odds_2024_25.csv`
as `research/data/pinnacle-2024-25.csv`. Then run:

```bash
python3 scripts/prepare-expansion-data.py
bun run expansion:screen
```

The result is written to `research/data/expansion-screen-result.json`, including
every pick, its price and its closing price for audit. The screen is a research
script only; it reads files and calls no betting, account or payment API.
