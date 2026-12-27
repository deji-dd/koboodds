# EXPANSION 2 — other markets and model improvements

**Pre-registered:** 2026-12-27, after the first expansion result was known and
**before any round-2 candidate was scored**.
**Status:** COMPLETE — gate FAILED — **NO EDGE** in this round.
**Owner decision:** after the first expansion failed, the owner asked for more
directions — other markets, better models — on a sample of popular leagues.
That is explicit approval for this second, separate screen.

This round does **not** change the original EPL result or the round-1 result.
It is exploratory: four of the five leagues' 1X2 outcomes in this evaluation
window were also scored in round 1. It is therefore not independent
confirmation. Any round-2 pass would need the fresh 2026-27 holdout described
below before it could be called a lead.

## Data and sample

- **Leagues (top five only):** EPL (`E0`), La Liga (`SP1`), Serie A (`I1`),
  Bundesliga (`D1`), Ligue 1 (`F1`). Chosen for popularity; no performance
  information was used to choose them.
- **Provider:** football-data.co.uk all-euro-data workbooks, seasons 2019/20
  through 2025/26. Same free terms and fair-use rules as `docs/DATA.md`.
- **Training:** all valid-result matches in the same league from 2019/20 onward
  with source date strictly before the match date; fits are grouped by date.
  No result from the same date is used. No outside rating, xG, injury, lineup
  or closing-price feature.
- **Evaluation:** 2024/25 and 2025/26, the two chronological halves. All five
  leagues have complete Bet365 1X2, over/under 2.5 and best-price fields for
  all 3,504 evaluation matches; any row with a missing or invalid required price
  is dropped rather than repaired.
- **Tax:** this round uses **0%** — the owner's stated Nigerian betting tax
  position, recorded in the round-1 tax-sensitivity note. A win returns
  `odds - 1`; a loss is `-1`.
- **Stake:** one unit flat per pick. **Singles only**; no accumulators.

The complete round-2 candidate family has **24 candidates**: four directions x
five leagues + one pooled candidate per direction.

## Direction A — over/under 2.5 with the round-1 Poisson model

Five league candidates plus one pooled candidate.

- Fit the same independent-Poisson team-strength model as round 1 for each
  division and date, with the same priors, tolerance and score grid.
- For each evaluation match compute the model probabilities `p_over` and
  `p_under = 1 - p_over` for total goals over/under 2.5 from the 0–20 goal
  grid.
- Market no-vig probabilities come from Bet365 `B365>2.5` and `B365<2.5`.
  Compute `p_model - p_market` for over and under; take the largest edge only
  if it is strictly positive. Ties break by higher model probability, then
  over before under. At most one pick per match.
- Take one unit at the selected side's Bet365 pre-closing price and evaluate
  CLV with the matching `B365C>2.5` / `B365C<2.5` closing price.

## Direction B — time-weighted Poisson, 1X2

Five league candidates plus one pooled candidate.

- Same model and walk-forward rule as round 1, but each training match receives
  weight `0.5 ** (ageDays / 365)`, where `ageDays` is the evaluation date minus
  the match date in days. Older matches therefore count less; the half-life is
  fixed at 365 days and is not tuned.
- The weights apply to both goals in the Poisson likelihood; the same Gaussian
  penalties, convergence rule and score grid apply. Teams with no prior match
  get the same prior.
- The 1X2 pick rule is the same as round 1: proportional no-vig from the three
  Bet365 pre-closing prices; take the largest strictly positive edge, tie break
  by model probability then home/draw/away; one unit at the pre-closing price;
  matching closing price for CLV.

## Direction C — Dixon–Coles low-score adjustment, 1X2

Five league candidates plus one pooled candidate.

- Start from the unweighted round-1 Poisson fit for the date.
- For each date, choose `rho` from the fixed grid `-0.15, -0.145, ..., 0.15`
  that maximises the sum of `log tau` over that league's earlier training
  matches, where the standard Dixon–Coles adjustment is
  - `tau(0,0) = 1 - lambda_home * lambda_away * rho`
  - `tau(0,1) = 1 + lambda_home * rho`
  - `tau(1,0) = 1 + lambda_away * rho`
  - `tau(1,1) = 1 - rho`
  - `tau(x,y) = 1` otherwise.
    A rho is admissible only if every tau for every training match is positive;
    among admissible values take the largest likelihood; ties go to the rho
    closest to zero. `rho=0` is always admissible and is the fallback. No
    additional prior or tuning is used.
- For each evaluation match, form the 0–20 score grid with the adjusted
  probabilities, normalise it, and compute home/draw/away probabilities. If
  the chosen rho gives a non-positive tau for that evaluation match, skip it
  (no pick) without repair. The pick rule, prices and gate are the same as
  round 1.
- This is a low-score adjustment only; it is not combined with time weights.

## Direction D — best-price execution with the baseline Poisson, 1X2

Five league candidates plus one pooled candidate.

- Use exactly the round-1 (unweighted) Poisson model, month-by-month date fit,
  and 1X2 selection rule against Bet365 no-vig probabilities.
- After selecting the outcome, take one unit at the best listed pre-closing
  price among the bookmakers for that outcome (`MaxH`, `MaxD` or `MaxA`), and
  use the matching best closing price (`MaxCH`, `MaxCD`, `MaxCA`) for CLV.
- This is an idealised line-shopping test: the source does not name the
  bookmaker behind a maximum, and it does not guarantee that price, a stake or
  account access was available. All six prices are present for all 3,504 top
  five evaluation matches.

## Pooled candidates

For each direction, the pooled candidate is the equal-weight union of all picks
from its five league candidates, one unit per pick; no league weights or
selection. Its halves are the same 2024/25 vs 2025/26 split.

## Gate and multiplicity control

Each of the 24 candidates must satisfy **all four** original conditions:

1. at least 100 settled picks;
2. mean pick-level log CLV > 0 with a percentile bootstrap 95% CI lower bound
   > 0 (10,000 resamples, seed `20261228`);
3. positive net paper ROI at **0% tax**;
4. non-negative ROI in both 2024/25 and 2025/26.

Statistical significance uses a **combined Holm–Bonferroni correction across all
53 candidates** tested so far: the 29 round-1 candidates plus these 24. The round-1 one-sided bootstrap p-values are read from the frozen
`research/data/expansion-screen-result.json` (SHA-256
`ceffa6b1418898afed8ee6b12bbc2062e75e2e19578f0209e396bcbd9258558b`) and are
unchanged. The round-2
p-value for each new candidate is `(1 + resampled means <= 0) / (1 + 10,000)`.
A candidate passes only when the combined Holm-adjusted p-value is < 0.05 and
all four conditions hold. Round-2-only Holm-adjusted p-values are reported for
transparency but never replace the combined gate.

**Verdict:** if no candidate passes, this round is **EXPANSION 2 — NO EDGE** and
stops. Do not add another candidate on these data. If one or more candidates
pass, they are leads only and must be tested unchanged on the untouched
2026-27 top-five data (the all-euro workbook downloaded on 2026-12-27), using
the same four conditions at 0% tax and the same chronological-half rule. No
Phase 3, deployment, account or stake follows from this screen.

## Result

**Run:** 2026-12-27, 21:33 Africa/Lagos. One execution of
`bun run scripts/expansion-round2-screen.ts`; 24 candidates were scored against
the frozen round-1 result above.

**Verdict: EXPANSION 2 — NO EDGE — stop this round.**

All 24 candidates had at least 100 settled picks (minimum 612). **None** had a
mean log CLV with a 95% bootstrap lower bound above zero, and none passed
all four gate conditions. No round-2-only Holm result and no combined
53-candidate Holm result was significant.

The closest signals:

- **Dixon–Coles, Serie A**: 760 picks, mean log CLV +0.620%, 95% CI
  -0.108% to +1.329%, uncorrected p 0.0476, but ROI -1.48% and 2025/26-only
  was positive while 2024/25 was -10.11%. It fails the CLV CI, ROI and
  both-halves conditions; its round-2 Holm p is 1.000.
- **Time-weighted Poisson, EPL**: 760 picks, mean log CLV +0.525%, 95% CI
  -0.146% to +1.206%, p 0.0646, ROI -10.03% — fails.
- **Over/under 2.5, EPL** had positive ROI (+1.38%) but mean log CLV
  +0.244% (CI -0.224% to +0.716%) and a negative 2024/25 half (-2.63%).
- **Best-price execution, Ligue 1** was the only candidate with positive
  ROI in both halves (+2.96% overall; +4.08% and +1.84%) but its mean log CLV
  was **-2.301%** (CI -3.151% to -1.459%). It fails on CLV and correction.

Pooled candidates all failed: over/under 2.5 ROI -4.37% / mean log CLV
-0.123%; time-weighted 1X2 -13.44% / -0.108%; Dixon–Coles 1X2 -10.40% /
+0.196%; best-price 1X2 -6.88% / -1.712%.

The fitted Dixon–Coles rho was always small (division averages -0.016 to
-0.131) and no evaluation match had to be skipped for a non-positive tau.

### All 24 round-2 candidates

ROI is at 0% tax. CLV CI is the uncorrected 95% percentile bootstrap
interval. p is the one-sided bootstrap p-value. Holm columns adjust first
within round 2 (24) and then across all 53 candidates tested in rounds 1-2.

| Candidate                                                   | Picks | ROI @0% | Mean log CLV | 95% CI             |      p | R2 Holm | Combined Holm |
| ----------------------------------------------------------- | ----: | ------: | -----------: | ------------------ | -----: | ------: | ------------: |
| E0 — English Premier League over/under 2.5 (Poisson)        |   760 |   1.38% |       0.244% | -0.224% to 0.716%  | 0.1549 |   1.000 |         1.000 |
| E0 — English Premier League 1X2 (365-day half-life Poisson) |   760 | -10.03% |       0.525% | -0.146% to 1.206%  | 0.0646 |   1.000 |         1.000 |
| E0 — English Premier League 1X2 (Dixon–Coles low-score)     |   760 | -13.61% |       0.320% | -0.332% to 0.971%  | 0.1723 |   1.000 |         1.000 |
| E0 — English Premier League 1X2 at best listed price        |   760 |  -8.90% |      -1.370% | -2.013% to -0.717% | 1.0000 |   1.000 |         1.000 |
| SP1 — Spanish La Liga over/under 2.5 (Poisson)              |   760 |  -1.68% |      -0.012% | -0.561% to 0.517%  | 0.5179 |   1.000 |         1.000 |
| SP1 — Spanish La Liga 1X2 (365-day half-life Poisson)       |   760 | -10.73% |      -0.183% | -0.878% to 0.510%  | 0.6933 |   1.000 |         1.000 |
| SP1 — Spanish La Liga 1X2 (Dixon–Coles low-score)           |   760 | -19.47% |       0.228% | -0.409% to 0.863%  | 0.2382 |   1.000 |         1.000 |
| SP1 — Spanish La Liga 1X2 at best listed price              |   760 | -12.76% |      -1.309% | -1.959% to -0.654% | 1.0000 |   1.000 |         1.000 |
| I1 — Italian Serie A over/under 2.5 (Poisson)               |   760 |  -8.32% |      -0.406% | -0.890% to 0.086%  | 0.9450 |   1.000 |         1.000 |
| I1 — Italian Serie A 1X2 (365-day half-life Poisson)        |   760 | -12.63% |      -0.191% | -0.941% to 0.568%  | 0.6956 |   1.000 |         1.000 |
| I1 — Italian Serie A 1X2 (Dixon–Coles low-score)            |   760 |  -1.48% |       0.620% | -0.108% to 1.329%  | 0.0476 |   1.000 |         1.000 |
| I1 — Italian Serie A 1X2 at best listed price               |   760 |  -1.88% |      -1.382% | -2.114% to -0.647% | 0.9996 |   1.000 |         1.000 |
| D1 — German Bundesliga over/under 2.5 (Poisson)             |   612 |  -7.29% |      -0.431% | -1.002% to 0.137%  | 0.9324 |   1.000 |         1.000 |
| D1 — German Bundesliga 1X2 (365-day half-life Poisson)      |   612 | -23.98% |      -0.544% | -1.294% to 0.218%  | 0.9213 |   1.000 |         1.000 |
| D1 — German Bundesliga 1X2 (Dixon–Coles low-score)          |   612 | -15.17% |      -0.375% | -1.079% to 0.328%  | 0.8574 |   1.000 |         1.000 |
| D1 — German Bundesliga 1X2 at best listed price             |   612 | -13.13% |      -2.459% | -3.170% to -1.757% | 1.0000 |   1.000 |         1.000 |
| F1 — French Ligue 1 over/under 2.5 (Poisson)                |   612 |  -7.04% |      -0.059% | -0.672% to 0.560%  | 0.5725 |   1.000 |         1.000 |
| F1 — French Ligue 1 1X2 (365-day half-life Poisson)         |   612 | -11.51% |      -0.263% | -1.198% to 0.692%  | 0.7033 |   1.000 |         1.000 |
| F1 — French Ligue 1 1X2 (Dixon–Coles low-score)             |   612 |  -1.47% |       0.048% | -0.801% to 0.891%  | 0.4587 |   1.000 |         1.000 |
| F1 — French Ligue 1 1X2 at best listed price                |   612 |   2.96% |      -2.301% | -3.151% to -1.459% | 1.0000 |   1.000 |         1.000 |
| Pooled top-five — over/under 2.5 (Poisson)                  |  3504 |  -4.37% |      -0.123% | -0.365% to 0.116%  | 0.8485 |   1.000 |         1.000 |
| Pooled top-five — 1X2 (365-day half-life Poisson)           |  3504 | -13.44% |      -0.108% | -0.445% to 0.231%  | 0.7301 |   1.000 |         1.000 |
| Pooled top-five — 1X2 (Dixon–Coles low-score)               |  3504 | -10.40% |       0.196% | -0.115% to 0.507%  | 0.1055 |   1.000 |         1.000 |
| Pooled top-five — 1X2 at best listed price                  |  3504 |  -6.88% |      -1.712% | -2.023% to -1.394% | 1.0000 |   1.000 |         1.000 |

### Interpretation

- Other markets and better models did not produce a gate pass. Positive ROI
  in one or two candidates did not survive the CLV/halves checks.
- The round-2 test is not independent confirmation: it uses the same
  2024/25-2025/26 outcomes that round 1 scored for four of the five leagues,
  and EPL 2024-26 for new 1X2 models. The combined 53-candidate correction is
  deliberately conservative; even without it, no round-2 candidate passed all
  four conditions.
- Per the pre-registration, this is NO EDGE for this round. No new candidate
  is added on these data, no 2026-27 confirmation is triggered because
  nothing passed, and no Phase 3, deployment, account or stake follows.
