# EXPANSION 3 — confirmation on untouched 2026/27 data

**Pre-registered:** 2026-12-27, after the round-3 screen found one passing
candidate and **before any 2026/27 outcome was scored**.
**Status:** COMPLETE — primary confirmation FAILED; **NOT CONFIRMED**.

Round 3 found one candidate that passed the combined 77-test gate:
`sharp:exchange-best:E0`. It used Betfair Exchange pre-closing no-vig
probabilities as the fair price and took the best listed pre-closing price when
that had expected value > 1. On EPL 2024/25-2025/26 it had 360 picks, ROI
+9.99% at 0% tax, mean log CLV +1.842% (95% CI +1.137% to +2.647%), and both
season halves positive (8.72% and 13.01%). Its combined Holm p was 0.0077.

That is a lead, not yet a confirmed edge. This is the pre-registered fresh-data
check.

## Untouched data

- Source: football-data.co.uk `all-euro-data-2026-2027.xlsx`, downloaded
  2026-12-27, an **in-progress season**. All matches in the workbook at that
  moment are eligible; no later data.
- All 22 divisions: 3,488 rows; 3,453 have a valid result and complete
  Betfair-Exchange pre/closing and best-price pre/closing fields. The exchange
  and best fields are present and complete for all 744 top-five matches and
  for the 3,453 usable rows overall.
- The 900 candidate selections in this fresh data were fixed by the same rule
  using only pre-closing prices; no outcome was used to count them.
- Tax: **0%**, the owner's stated position. Stake: one unit flat. No
  accumulators.

## Tests fixed before scoring

### Primary: direction replication across all 22 divisions

Apply the same **exchange-fair → best-listed-price** rule, with no tuning, to
the pooled 2026/27 data (all 22 divisions; 3,453 eligible matches). The rule is
unchanged:

1. proportional no-vig probabilities from Betfair Exchange pre-closing 1X2
   (`BFEH`, `BFED`, `BFEA`);
2. for each outcome compute `EV = q * best_pre_price` using `MaxH`, `MaxD`,
   `MaxA`;
3. pick the outcome with the largest EV only if EV > 1 (ties: higher q, then
   home, draw, away); one unit at that best pre-closing price;
4. CLV versus the same outcome's closing best price (`MaxCH`, `MaxCD`, `MaxCA`).

The 2026/27 evaluation window is split into two chronological halves by sorting
the primary candidate's eligible picks by `(date, time, division, home, away)`
and taking the first floor(n/2) as the first half and the rest as the second.
The primary candidate passes only if all four original conditions hold on this
fresh data: at least 100 picks; mean log CLV > 0 with a 10,000-resample
percentile bootstrap 95% CI lower bound > 0 (seed `20261230`); ROI > 0 at 0%
tax; and both halves non-negative. This is a single pre-registered confirmation
test; no new multiple-testing allowance is spent on other variants.

### Secondary, descriptive: exact EPL candidate

Score the exact round-3 `sharp:exchange-best:E0` rule on the 160 EPL 2026/27
matches (38 selections before outcomes). The original minimum is 100 picks, so
this cannot be a formal gate pass; the same four statistics will be reported
descriptively. The top-five pooled version (203 selections) is also reported
descriptively. No claim of confirmation can come from these two alone.

### Decision

- If the primary 22-division pooled candidate passes all four conditions:
  **CONFIRMED LEAD** — report it to the owner. This is still paper-only; no
  Phase 3, deployment, account, real money or automatic bet is authorised.
- Otherwise: **NOT CONFIRMED — no edge**. The round-3 hit is recorded as an
  unconfirmed single-family finding, not a strategy.
- No additional candidate will be selected after the 2026/27 results are seen.
  Any further check needs a new pre-registration.

## Result

**Run:** 2026-12-27. One execution of `bun run scripts/expansion-round3-confirm.ts`.

**Verdict: NOT CONFIRMED — no confirmed edge.** The pre-registered primary
all-division pooled check failed its both-halves gate despite positive overall
ROI and CLV. The secondary top-five result was strongly positive but was
pre-registered as descriptive, so it cannot be promoted to confirmation now.

### Primary: all 22 divisions pooled, 2026/27

- 3,453 eligible matches → **900 picks**.
- ROI at 0% tax: **+5.20%** (+46.79 units).
- Mean log CLV: **+2.145%**, 95% CI **+1.519% to +2.778%**.
- Chronological half ROIs: **-4.44%** and **+14.83%**.
- Pick count, CLV and ROI pass; **the non-negative first half condition fails**.
- Therefore: full gate not passed; NOT CONFIRMED.

### Secondary, descriptive

| Candidate                                                        | Eligible | Picks | ROI @0% | Mean log CLV | 95% CI            | First half | Second half |
| ---------------------------------------------------------------- | -------: | ----: | ------: | -----------: | ----------------- | ---------: | ----------: |
| EPL — exchange fair, best listed price (2026/27 exact candidate) |      160 |    38 |  -5.24% |       7.521% | 3.832% to 11.618% |      0.47% |     -10.95% |
| Top-five pooled — exchange fair, best listed price (2026/27)     |      744 |   203 |  23.79% |       4.738% | 3.323% to 6.233%  |      8.01% |      39.42% |

- **Exact EPL candidate (2026/27):** 38 picks — below the 100-pick gate — ROI
  -5.24%, mean log CLV +7.52%, halves +0.47% / -10.95%. It is too small and
  did not reproduce the positive ROI.
- **Top-five pooled (2026/27):** 203 picks, ROI +23.79%, mean log CLV +4.738%,
  CI +3.323% to +6.233%, halves +8.01% / +39.42%. It meets all four conditions,
  but the pre-registration labels this secondary/descriptive only; it cannot
  override the primary result.

### Reading

The sharp-book direction is still the most credible lead we have: the original
EPL screen passed all 77-test-corrected gates at +9.99% ROI, and the 2026/27
top-five pooled subset is strongly positive. But the pre-registered broad
confirmation fails its stability check, and the exact EPL candidate lost money
on the small fresh sample. This is **not enough to call an edge**, and I will
not retroactively switch the primary to the secondary because it looked better.

No new candidate was selected after seeing 2026/27. A further attempt would
need a new pre-registered question and fresh data; no Phase 3, account, stake,
deployment or real money is authorised.
