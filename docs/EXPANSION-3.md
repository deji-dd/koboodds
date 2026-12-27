# EXPANSION 3 — sharp-book value (Betfair Exchange / Pinnacle as the fair price)

**Pre-registered:** 2026-12-27, after rounds 1 and 2 failed and **before any
round-3 candidate was scored**.
**Status:** COMPLETE — one candidate passed the screen; fresh-data confirmation is in `docs/EXPANSION-3-CONFIRM.md`.
**Owner decision:** asked whether there was any further direction. This is the
next distinct direction, authorised as a new research screen by the continuing
owner request to test other directions.

This is not a retune of the previous models. The idea is different: do not use
my Poisson/Elo estimates as the truth. Use a **sharp market's pre-closing
no-vig probabilities** as the fair price, and take the other listed bookmaker's
price only when it is a positive expected-value outlier. This tests whether a
soft bookmaker (or the best listed price) is slow relative to a sharper market.

## Data and sample

- **Leagues (same top five):** EPL (`E0`), La Liga (`SP1`), Serie A (`I1`),
  Bundesliga (`D1`), Ligue 1 (`F1`). Same seven-season football-data.co.uk
  workbooks, evaluation 2024/25 and 2025/26.
- **Sharp references:**
  - **Betfair Exchange pre-closing 1X2** (`BFEH`, `BFED`, `BFEA`) for the sharp
    probability. BFE fields exist only in 2024/25 and 2025/26. The strict
    eligibility rule is a valid result plus complete BFE pre-closing, BFE
    closing, B365 pre-closing, B365 closing, and best-price pre/closing fields
    for the price path being tested. This leaves **3,393 of 3,504** top-five
    matches — 111 rows are dropped because the exchange fields are missing
    (all in April–May 2026). No repair or imputation.
  - **Pinnacle pre-closing 1X2** (`PSH`, `PSD`, `PSA`). Pinnacle fields are
    complete for 2024/25 (`1,752` top-five matches) but mostly absent in
    2025/26 and the provider warns its public feed was unreliable after July 2025. Pinnacle-reference candidates therefore use **2024/25 only**.
- **Price sources:**
  - `B365`: B365 pre-closing price (`B365H/D/A`), closing `B365CH/CD/CA`.
  - `best`: the maximum (best) listed pre-closing price (`MaxH/D/A`), closing
    `MaxCH/CD/CA`, as in round 2. This is an idealised line-shopping price; the
    source does not identify the bookmaker or guarantee availability.
- **Tax:** 0% — the owner's stated Nigerian betting tax position.
- **Sole evaluation objective:** one unit per pick at the selected price.
  CLV is `log(price_taken / closing_price_for_same_outcome)` from the same
  price source. Closing prices are evaluation only, never a feature.

## Candidate rule

Four sharp-reference x price-source families, each with five league candidates
plus one pooled candidate: **4 x (5 + 1) = 24 candidates**.

For each eligible match:

1. Convert the sharp reference's three pre-closing prices to `q_home`,
   `q_draw`, `q_away` with proportional no-vig (`q_i = (1/o_i) / sum(1/o_j)`).
2. For each outcome, compute expected value `EV_i = q_i * price_i`, where
   `price_i` is that family's price source (B365 or best listed).
3. Pick the outcome with the largest EV. Select it only if the largest EV is
   strictly greater than 1. Tie-break: higher `q_i`, then home, draw, away.
   At most one pick per match; no pick is a valid result.
4. Record one unit at that outcome's pre-closing price. A win returns
   `price_taken - 1`; a loss is `-1` (0% tax). Compute CLV against the same
   outcome's closing price in the same price source.

The four families are:

- **BFE → B365** — exchange fair probability, take B365 price.
- **BFE → best** — exchange fair probability, take best listed price.
- **Pinnacle → B365** — Pinnacle fair probability, take B365 price.
- **Pinnacle → best** — Pinnacle fair probability, take best listed price.

The **pooled** candidate for a family is the union of that family's five league
pick sets, one unit per pick, with no league weighting. For the BFE families
the chronological halves are the 2024/25 and 2025/26 seasons. For the Pinnacle
families (2024/25 only), halves are the earliest and latest half of that
league's eligible matches by `(date, time, home, away)`; the pooled Pinnacle
halves are defined the same way over all five leagues together.

## Gate and multiplicity control

Every candidate must satisfy all four conditions:

1. at least 100 settled picks;
2. mean log CLV > 0 with a percentile bootstrap 95% CI lower bound > 0
   (10,000 resamples, seed `20261229`);
3. positive net paper ROI at **0% tax**;
4. non-negative ROI in both chronological halves.

Statistical significance is a **Holm–Bonferroni correction across all 77
candidates** tested so far: 29 from round 1 plus 24 from round 2 plus these 24.
The round-1 and round-2 one-sided bootstrap p-values are read from their frozen
result files and are not changed (SHA-256: round 1
`ceffa6b1418898afed8ee6b12bbc2062e75e2e19578f0209e396bcbd9258558b`; round 2
`51677491d432020e7a8c3ae3b83df7fe79075d31203473436b3539faf63df9a9`). A round-3 candidate passes only when the
combined Holm-adjusted p-value is < 0.05 and all four conditions hold. Round-3
only Holm values, and the transcript of the combined step, are reported for
transparency but never replace the combined gate.

Because this direction uses the same evaluation seasons as rounds 1-2, it is
exploratory, not independent confirmation. If nothing passes: **EXPANSION 3 —
NO EDGE — stop this round**. If a candidate passes, it is only a lead; it must
be confirmed unchanged on untouched data with a new pre-registered check. No
Phase 3, deployment, account or stake follows from a screen pass.

## Result

**Run:** 2026-12-27, 21:40 Africa/Lagos. One execution of
`bun run scripts/expansion-round3-screen.ts`.

**Verdict: LEAD — requires independent confirmation.** This is the first
candidate to pass the full gate after correcting for every test in rounds 1-3,
but it is a lead, not a confirmed edge.

**The passing candidate: `sharp:exchange-best:E0`.** Betfair Exchange
pre-closing no-vig probabilities used as the fair price, taking the best
listed price (maximum across the listed bookmakers) in EPL 2024/25-2025/26:

- 360 picks from 738 eligible EPL matches (260 of the 360 selections were
  draws); zero settlement issues.
- Net paper ROI at 0% tax: **+9.99%** (+35.98 units on 360 one-unit picks).
- Mean log CLV: **+1.842%**, 95% bootstrap CI **+1.137% to +2.537%**.
- Both season halves positive: 2024/25 **+8.72%**, 2025/26 **+13.01%**.
- `p = 0.0001`; round-3 Holm p 0.0024; **combined 77-candidate Holm p 0.0077**.

This was not a lone league signal in the screening round: all five
exchange-fair → best-price league candidates had a positive CLV confidence
interval lower bound, and eight of 24 round-3 candidates survived the combined
correction on CLV. But only this EPL candidate also passed the ROI and
both-halves conditions. The BFE→B365 variants usually selected too few picks
(except the pooled variant, 95, still below 100). Pinnacle-fair variants did
not pass the full gate.

### Why to be cautious

- **The best price is idealised.** `MaxH/MaxD/MaxA` is the maximum listed
  price; the source does not identify the bookmaker, limit, or account
  access. Round 3 is a price-screen, not evidence that the exact prices were
  simultaneously stakeable.
- The screen return is concentrated in draws (199 picks, +17.75% ROI) and
  away wins (71, +13.58%); home picks lost (90, -9.99%). This is fragile.
- It uses the same 2024/25-2025/26 data that rounds 1-2 explored. The
  combined 77-candidate Holm correction is the protection; it is not an
  independent holdout. Fresh 2026/27 confirmation is next.
- No real-money, account, staking or Phase 3 conclusion follows.

### All 24 round-3 candidates

ROI at 0% tax. CLV CI is the uncorrected 95% percentile interval. The last
column applies the four original gate conditions _and_ the combined 77-test
Holm correction.

| Candidate                                                               | Picks | ROI @0% | Mean log CLV | 95% CI             |       p | Combined Holm | Passed                                |
| ----------------------------------------------------------------------- | ----: | ------: | -----------: | ------------------ | ------: | ------------: | ------------------------------------- |
| E0 — English Premier League — Betfair Exchange fair → B365 price        |    17 |  69.12% |       5.084% | 1.536% to 8.518%   | 0.00240 |        0.1560 | no — picks, Holm                      |
| E0 — English Premier League — Betfair Exchange fair → best listed price |   360 |   9.99% |       1.842% | 1.137% to 2.537%   | 0.00010 |        0.0077 | **PASS**                              |
| E0 — English Premier League — Pinnacle fair → B365 price                |    31 | -24.74% |       4.062% | 0.608% to 7.296%   | 0.01160 |        0.7191 | no — picks, ROI, halves, Holm         |
| E0 — English Premier League — Pinnacle fair → best listed price         |   272 | -13.29% |      -0.036% | -1.151% to 1.060%  | 0.52075 |        1.0000 | no — CLV CI, ROI, halves, Holm        |
| SP1 — Spanish La Liga — Betfair Exchange fair → B365 price              |    22 | -20.00% |       2.544% | -1.556% to 5.677%  | 0.09709 |        1.0000 | no — picks, CLV CI, ROI, halves, Holm |
| SP1 — Spanish La Liga — Betfair Exchange fair → best listed price       |   398 | -16.29% |       1.866% | 0.821% to 2.736%   | 0.00060 |        0.0420 | no — ROI, halves                      |
| SP1 — Spanish La Liga — Pinnacle fair → B365 price                      |    47 | -24.04% |       5.308% | 1.793% to 9.226%   | 0.00130 |        0.0884 | no — picks, ROI, halves, Holm         |
| SP1 — Spanish La Liga — Pinnacle fair → best listed price               |   287 |  -4.75% |      -0.044% | -1.389% to 1.293%  | 0.51815 |        1.0000 | no — CLV CI, ROI, halves, Holm        |
| I1 — Italian Serie A — Betfair Exchange fair → B365 price               |    26 |  55.88% |       6.323% | 1.257% to 10.773%  | 0.00840 |        0.5291 | no — picks, Holm                      |
| I1 — Italian Serie A — Betfair Exchange fair → best listed price        |   448 |   5.59% |       3.334% | 2.627% to 4.090%   | 0.00010 |        0.0077 | no — halves                           |
| I1 — Italian Serie A — Pinnacle fair → B365 price                       |    43 |  -2.72% |       6.644% | 2.605% to 10.731%  | 0.00030 |        0.0213 | no — picks, ROI, halves               |
| I1 — Italian Serie A — Pinnacle fair → best listed price                |   285 | -13.19% |       1.746% | 0.611% to 2.907%   | 0.00160 |        0.1072 | no — ROI, halves, Holm                |
| D1 — German Bundesliga — Betfair Exchange fair → B365 price             |     9 | -51.89% |       3.466% | 1.082% to 5.972%   | 0.00200 |        0.1320 | no — picks, ROI, halves, Holm         |
| D1 — German Bundesliga — Betfair Exchange fair → best listed price      |   321 |   0.88% |       2.130% | 1.345% to 2.953%   | 0.00010 |        0.0077 | no — halves                           |
| D1 — German Bundesliga — Pinnacle fair → B365 price                     |    20 |  83.25% |       4.792% | -1.459% to 11.084% | 0.06479 |        1.0000 | no — picks, CLV CI, halves, Holm      |
| D1 — German Bundesliga — Pinnacle fair → best listed price              |   238 |  14.52% |       0.322% | -1.077% to 1.638%  | 0.32377 |        1.0000 | no — CLV CI, halves, Holm             |
| F1 — French Ligue 1 — Betfair Exchange fair → B365 price                |    21 |   7.76% |       2.476% | -1.461% to 6.326%  | 0.10349 |        1.0000 | no — picks, CLV CI, halves, Holm      |
| F1 — French Ligue 1 — Betfair Exchange fair → best listed price         |   314 | -17.55% |       1.202% | 0.334% to 2.062%   | 0.00390 |        0.2496 | no — ROI, halves, Holm                |
| F1 — French Ligue 1 — Pinnacle fair → B365 price                        |    39 | -15.95% |       2.049% | -2.064% to 5.882%  | 0.15508 |        1.0000 | no — picks, CLV CI, ROI, halves, Holm |
| F1 — French Ligue 1 — Pinnacle fair → best listed price                 |   244 |  -7.97% |      -0.412% | -1.752% to 0.878%  | 0.73573 |        1.0000 | no — CLV CI, ROI, halves, Holm        |
| Pooled top-five — Betfair Exchange fair → B365 price                    |    95 |  19.83% |       4.105% | 2.113% to 5.943%   | 0.00020 |        0.0144 | no — picks                            |
| Pooled top-five — Betfair Exchange fair → best listed price             |  1841 |  -3.05% |       2.151% | 1.788% to 2.521%   | 0.00010 |        0.0077 | no — ROI, halves                      |
| Pooled top-five — Pinnacle fair → B365 price                            |   180 |  -5.39% |       4.649% | 2.845% to 6.504%   | 0.00010 |        0.0077 | no — ROI, halves                      |
| Pooled top-five — Pinnacle fair → best listed price                     |  1326 |  -5.45% |       0.340% | -0.231% to 0.898%  | 0.12489 |        1.0000 | no — CLV CI, ROI, halves, Holm        |

**Follow-up:** the fresh-data confirmation result is in
`docs/EXPANSION-3-CONFIRM.md`.

## Post-screen diagnostic — named bookmakers only (not a gate test)

After the result above I checked one obvious weakness: the `Max*` price does
not name the bookmaker. I re-ran the EPL rule using only the individually named
bookmaker columns in the workbook (not the aggregated `Max*`/`Avg*` columns),
taking the best pre-closing price among those named books and their matching
closing prices.

This is a post-hoc robustness check on the same data, not an independent
confirmation or an addition to the gate:

- 216 picks (vs 360 on the `Max*` version)
- ROI **+11.14%** at 0% tax
- mean log CLV **+3.856%**
- 2024/25 **+11.76%**, 2025/26 **+6.85%**

So the lead is not purely an artefact of an anonymous maximum price. It is
still unconfirmed, and the named-book subset selection was chosen after seeing
the screen, so it cannot upgrade the verdict by itself.
