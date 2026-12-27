# VALIDATION — Phase 2 pre-registration

**Pre-registered:** 2026-12-18, before scoring any candidate model.
**Status:** rules fixed before scoring; result FAIL — NO EDGE.
**Scope:** English Premier League, pre-match full-time 1X2, singles only.

This file fixes the one Phase 2 test. The rules below must not be changed after
seeing results. The result is appended in a separate section after the single
run; a failed gate means NO EDGE and a stop.

## Data

- **Source:** football-data.co.uk EPL season CSV files.
- **Seasons:** 2019/20, 2020/21, 2021/22, 2022/23, 2023/24. The five files
  contain 1,900 matches.
- **Bookmaker:** BetVictor, the Phase 0 recommended same-book pair.
- **Prices for a pick:** BetVictor pre-closing 1X2 columns `VCH`, `VCD`, `VCA`
  (home, draw, away).
- **Closing prices:** BetVictor closing columns `VCCH`, `VCCD`, `VCCA`, used
  only for evaluation and never as a model feature or pick input.
- **Results:** `FTHG`, `FTAG`, `FTR` from the same rows. `FTR` must be `H`, `D`
  or `A` and agree with the goals.
- A data audit before this file was written found all six BetVictor columns
  non-empty in all 1,900 rows, and no missing result. No model performance was
  calculated in that audit.
- Source dates and times are interpreted as Europe/London. A matchday is a
  source calendar date. For date `D`, the model is fitted using every match from
  2019/20 onward with source date strictly before `D`; all matches on `D` are
  predicted from that single fit. No result from date `D` is used until the
  next date's fit.

## Primary candidate

**A simple independent-Poisson team-strength model fitted to goals.** This is
the only model that can pass the Phase 2 gate.

For home team H and away team A, with team attack `a_i`, team defence `d_i`
(larger defence means more goals conceded), intercept `mu` (log goals), and
home advantage `gamma`:

```
log(lambda_home) = mu + gamma + a_H + d_A
log(lambda_away) = mu + a_A + d_H
Y_home ~ Poisson(lambda_home)
Y_away ~ Poisson(lambda_away), independent
```

The parameters maximise the sum of the two Poisson log-likelihoods over the
training matches plus these fixed Gaussian penalties:

- `a_i` and `d_i`: prior mean 0, standard deviation 0.35;
- `mu`: prior mean `log(1.30)`, standard deviation 0.50;
- `gamma`: prior mean `log(1.25)`, standard deviation 0.25.

All prior matches have equal weight; there is no time decay. Teams with no
prior top-flight match in the dataset receive the prior means, `a = d = 0`.
Team names are used exactly as in the source CSV; no outside ratings, xG,
injuries, lineups, market prices, or other data are added.

Fit by penalised iterated reweighted least squares (equivalently Newton updates)
until the largest absolute coefficient change is below `1e-8`, with a maximum
of 100 iterations. Do not tune any of these values after seeing any result.

Convert fitted expected goals to a score matrix over 0–20 goals for each side:
multiply the two independent Poisson probability masses, sum the probabilities
where home goals exceed away goals (home), are equal (draw), or are lower
(away), and normalise the matrix to sum to one. No Dixon–Coles adjustment, no
rounding before evaluation.

## Pick rule

For each evaluation match:

1. Compute proportional no-vig probabilities `q` from the three BetVictor
   pre-closing prices, in order home/draw/away.
2. Compute `edge_i = p_model_i - q_i` for all three outcomes.
3. Pick the outcome with the largest edge, but only if that edge is strictly
   greater than zero. If no outcome has positive edge, no pick. Ties break by
   higher `p_model`, then home, draw, away.
4. Record one unit at the selected outcome's pre-closing BetVictor price.
   At most one pick per match. Do not use the closing price to select, size or
   discard a pick.

## Evaluation and fixed gate

Evaluation is the two complete seasons **2022/23 and 2023/24** (760 matches).
These seasons are the chronological halves; every pick in 2022/23 and every pick
in 2023/24 must be considered. The model is refitted for each matchday only on
matches with an earlier source date, as specified above.

- Stake: 1 unit flat per pick; starting paper bankroll 100 units. No Kelly,
  chasing, or stake changes.
- A win returns profit `(pre-closing decimal odds - 1) * (1 - tax)`. A loss is
  `-1`. Use `WITHHOLDING_TAX_RATE=0.05` for this screen; it is the repository
  default. Tax is applied to profit only. No tax research or adjustment is
  part of Phase 2.
- ROI: sum of realised paper profit divided by total units staked.
- CLV for a pick: `log(taken pre-closing odds / same-selection closing odds)`.
  Positive means the taken price beat the close.
- Bootstrap: 10,000 non-parametric resamples of the pick-level log CLV values
  with replacement, seeded with `20261218`; report the 2.5th and 97.5th
  percentiles. The lower bound must be greater than zero.
- Also report, descriptively, the mean implied-probability difference
  `1/odds_close - 1/odds_taken`; it does not replace the log-CLV gate.

**Pass requires all four, out of sample:**

1. at least 100 settled picks;
2. mean log CLV > 0 with bootstrap 95% CI lower bound > 0;
3. net paper ROI after tax > 0;
4. ROI is non-negative in both 2022/23 and 2023/24.

If any condition fails, the answer is **NO EDGE — stop**. Do not start another
candidate model on this data and do not retune the primary. If all pass, report
to the owner and wait for explicit Phase 3 approval.

## Baselines (descriptive only, never gate candidates)

These use the same evaluation matches and pre-closing prices where applicable.
They do not get retried and cannot replace the primary.

- **Market no-vig:** proportional no-vig probabilities from the pre-closing
  BetVictor prices. Report log loss and Brier score; no picks are implied.
- **Always-home:** one unit on home in every evaluation match at the
  pre-closing home price.
- **Favourite:** one unit on the shortest pre-closing price (ties: home, draw,
  away) in every evaluation match.
- **Elo side baseline:** start every team at 1500; home advantage 65; K = 20;
  expected home score `1 / (1 + 10^((R_away - (R_home + 65))/400))`; update with
  actual score 1/0.5/0 after each match date. On each matchday, pick home if
  `R_home + 65 > R_away`, otherwise away, at the pre-closing price. This is a
  side-selection baseline, not a 1X2 probability model.

For each baseline that makes picks, report pick count, ROI after tax and mean
log CLV. No baseline changes the gate result.

## Result

**Run:** 2026-12-18. **FAIL — NO EDGE. Stop.**

The fixed screen used 1,900 historical matches, 237 walk-forward matchday fits,
and 760 evaluation matches (380 in each season). All 760 matches produced a
primary pick. No pre-registered rule was changed.

### Primary candidate

| Criterion                                          | Observed                                  | Pass?  |
| -------------------------------------------------- | ----------------------------------------- | ------ |
| At least 100 settled picks                         | 760                                       | yes    |
| Mean log CLV > 0, bootstrap 95% CI lower bound > 0 | mean -0.019676; CI -0.027017 to -0.012197 | **no** |
| Net paper ROI after tax > 0                        | -12.3218%                                 | **no** |
| Non-negative ROI in both seasons                   | 2022/23: -15.5966%; 2023/24: -9.0471%     | **no** |

- Total paper profit: **-93.646 units** (1-unit flat stakes; starting bankroll
  100, ending bankroll 6.354 units).
- Mean implied-probability difference (descriptive):
  **-0.005246**.
- Bootstrap: 10,000 pick-level resamples, seed `20261218`, 95% percentile
  interval.

### Baselines

These are descriptive only and do not change the gate result.

| Baseline      | Picks | ROI after tax | Mean log CLV |
| ------------- | ----: | ------------: | -----------: |
| Market no-vig |     — |             — |            — |
| Always-home   |   760 |      -2.2719% |    -0.011605 |
| Favourite     |   760 |      -2.8984% |    -0.011117 |
| Elo side      |   760 |      -1.6538% |    -0.012525 |

Market no-vig probability scores: log loss **0.937399**, Brier **0.553333**.

### Conclusion

The pre-registered primary failed the CLV, ROI and both-halves conditions. This
is **NO EDGE — stop**. Do not retune this model, do not use the same data for
another candidate, and do not start Phase 3. No deploy workflow, account, stake
or real-money work followed from this result.

---

**Follow-up (2026-12-27):** the owner approved a separate expansion screen on
new data (other leagues/sports). It also failed its pre-registered gate. See
`docs/EXPANSION.md`. The Phase 2 result above is unchanged.
