# EXPANSION 4 — horse racing: consensus fair price vs best listed opening price

**Pre-registered:** 2026-12-27, after the EPL sharp-book lead, **before any
racing outcome was scored**.
**Status:** COMPLETE — gate FAILED — **NO EDGE** in this round.

The owner asked whether the new sharp-book-value idea had been tested on horse
racing. It had not. This is that test.

## Data

- Two free monthly samples from the PuntersEdge Australian racing
  closing-line archive: September 2026 and October 2026 (CC BY 4.0; credit
  "PuntersEdge Australian racing closing-line sample (puntersedge.online)",
  September/October 2026).
- One row per race/runner/bookmaker. Fields used: `race_id`, `category`,
  `runner_key`, `runner_name`, `bookmaker_key`, `open_win_price`,
  `open_is_baseline`, `close_win_price`, `finish_position`, `result_status`,
  `consensus_open_price`.
- **Categories:** `horse` (thoroughbred) and `harness` are the two horse-racing
  candidates. Greyhound racing is a different animal/sport and is excluded.
- **Eligibility (fixed before scoring):**
  - `result_status` is `final` for the race and exactly one runner has
    `finish_position = 1`;
  - every runner has a non-empty `consensus_open_price`;
  - the sum over runners of `1 / consensus_open_price` is between 0.99 and
    1.001 (the fields are otherwise not a coherent full field);
  - every runner has at least three distinct bookmakers with
    `open_is_baseline = true`.

  After these filters: September 2026 = **723 thoroughbred races + 835 harness
  races**; October 2026 = **1,439 thoroughbred + 1,179 harness**.

- Prices are decimal. No money is staked and no real money is involved.
- These are opening prices observed in the 60-minute capture window, not
  closing prices. Closing fields are evaluation only.

## Rule — same idea, adapted to a many-runner win market

For each eligible race:

1. Fair probability for runner i: `q_i = (1 / consensus_open_price_i) / sum_j
(1 / consensus_open_price_j)`. This is the field-normalised consensus of
   the archive bookmakers. **This is consensus, not Betfair Exchange**, so this
   is the closest available test of the sharp-book idea for racing, not a
   literal copy of the EPL exchange rule.
2. Best offered opening price `p_i`: maximum `open_win_price` among that
   runner's `open_is_baseline = true` bookmaker rows. (At least three such
   bookmakers are required above.)
3. `EV_i = q_i * p_i`. Take the runner with the largest EV only if that EV is
   strictly greater than 1 (ties: higher q, then runner_key). At most one runner
   per race.
4. Record one unit at `p_i`. Closing price for CLV is the maximum
   `close_win_price` among the **same baseline bookmakers** for that runner.
   CLV = `log(p_i / closing_price)`.
5. A win returns `p_i - 1`; a loss is `-1`. Tax is **0%** (owner's stated
   position).

Candidate family (3): **thoroughbred**, **harness**, and **all horse racing**
(union of both; one pick per race already ensures no duplicate race). The
chronological halves are the September and October 2026 releases.

## Gate and multiplicity

Each candidate must satisfy all four original conditions:

1. at least 100 settled picks;
2. mean log CLV > 0 with a 10,000-resample percentile bootstrap 95% CI lower
   bound > 0 (seed `20261231`);
3. positive net paper ROI at 0% tax;
4. non-negative ROI in both September and October 2026.

Because there have already been 77 tested candidates, statistical significance
uses **Holm–Bonferroni across all 80 candidates**: the 77 frozen round-1/2/3
one-sided p-values plus these three. A racing candidate passes only if all
four conditions hold and its combined Holm-adjusted p-value is < 0.05.
The separate three-candidate Holm adjustment is reported too, but never
replaces the combined gate.

If no candidate passes: **EXPANSION 4 — NO EDGE — stop this round**. If one
passes, it is a lead needing an untouched confirmation sample; no Phase 3,
bet placement, account or real money follows from passing a screen.

The result is a test of the idea on racing, not a change to the live EPL alert
bot. The live bot is not silently retargeted by this document.

## Result

**Run:** 2026-12-27, 23:02 Africa/Lagos. One execution of
`bun run scripts/expansion-round4-racing-screen.ts` over the two frozen PuntersEdge months.

**Verdict: EXPANSION 4 — NO EDGE — stop this round.**

| Candidate                                                                      | Eligible races | Picks | Wins | ROI @0% | Mean log CLV | 95% CI             |      p | Combined Holm |
| ------------------------------------------------------------------------------ | -------------: | ----: | ---: | ------: | -----------: | ------------------ | -----: | ------------: |
| Thoroughbred racing — consensus fair, best opening price                       |           2162 |    53 |    2 | -58.49% |       4.305% | -7.957% to 17.122% | 0.2497 |         1.000 |
| Harness racing — consensus fair, best opening price                            |           2014 |    11 |    6 |  40.45% |      33.858% | -0.153% to 71.594% | 0.0259 |         1.000 |
| All horse racing (thoroughbred + harness) — consensus fair, best opening price |           4176 |    64 |    8 | -41.48% |       9.384% | -2.501% to 22.213% | 0.0651 |         1.000 |

No candidate passed. All three were below the 100-pick minimum: thoroughbred
53 picks, harness 11, all horse racing 64. Only the small harness sample had a
positive ROI (+40.45%, six wins from 11), but it fails the sample-size and
both-halves conditions; thoroughbred and all-horse both lost money. Mean log
CLV was positive for all three but every 95% CI included zero. Racing-only
Holm values were 0.250, 0.078 and 0.130; none survived the combined 80-test
Holm correction (all 1.000).

**How to read this:** the sharp-book idea was not a foregone conclusion on
racing, and this is its first direct screen — but the pre-registered version
does not support it. The test was underpowered because the rule produces very
few qualifying races: it takes at most one runner per race. Before that
constraint there were 300 runner-level quotes with EV > 1 across the 4,176
eligible races, but a rule that backs multiple runners in one race is a
different pre-registration and was not tested here. Nor is this proof that no
racing strategy can work; it is a failed pre-registered attempt.

No live bot change, no bet, no phase-3 work follows. The EPL alert bot remains
the same unconfirmed lead.
