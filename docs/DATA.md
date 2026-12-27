# DATA — Phase 0 research

**Status: COMPLETE — Phase 0 gate PASS. Phase 1 was subsequently approved and
completed; current state is in `AGENTS.md`.**
**Checked:** 2026-12-18. Scope: EPL, pre-match, full-time 1X2 only.
**Budget:** free tiers only. No money was spent and no bookmaker account exists.
**Tax:** verification deferred at the owner's request. Nothing here is tax or legal advice.

The question here is not whether a model is profitable. It is whether permitted,
usable EPL data exists at all. The owner reviewed this report and approved Phase
1, which is now complete.

## Gate result

**PASS.** The two required legs exist and have been validated:

- **Historical:** football-data.co.uk supplies free EPL results plus closing 1X2
  odds for all three outcomes. Its terms permit private, non-commercial use by an
  individual, using manual downloads or at most light automated downloads twice
  per week.
- **Live:** The Odds API's free Starter plan covers current EPL 1X2 odds with
  timestamps and bookmaker identity. Its terms permit storing the data and using
  it for research and analytical tools; reselling the raw feed is prohibited.

No paid data, bookmaker account, or manual odds process is needed to pass this
gate. The owner added a free The Odds API key to the gitignored
`.env.development`; I used it for one live request on 18 December 2026. That
returned 20 EPL events and confirmed BetVictor 1X2 odds for all 20. The response
headers showed 499 of the 500 monthly credits remaining.

## Sources checked

| Source                                                      | Intended use                        | Cost                                            | Decision                                                       |
| ----------------------------------------------------------- | ----------------------------------- | ----------------------------------------------- | -------------------------------------------------------------- |
| [football-data.co.uk](https://football-data.co.uk/data.php) | Historical results and closing odds | Free                                            | **Use** for historical data                                    |
| [The Odds API](https://the-odds-api.com/liveapi/guides/v4/) | Current pre-match odds snapshots    | Free Starter: 500 credits/month                 | **Use** for live snapshots                                     |
| [Odds-API.io](https://odds-api.io/pricing)                  | Alternative historical/live feed    | Paid plans from $65/month; new free keys paused | Reject under the free-only budget                              |
| [API-Football](https://www.api-football.com/)               | Possible live fallback              | Free plan advertised                            | Not fully checked; official docs blocked from this environment |

## Historical source — football-data.co.uk

| Field                     | Finding                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Provider / URL            | Football-Data, [England data files](https://football-data.co.uk/englandm.php). EPL CSV: `https://football-data.co.uk/mmz4281/<season>/E0.csv`.                                                                                                                                                                                                                                                                                                                                                               |
| Terms / licence           | [Data page](https://football-data.co.uk/data.php), [contact/fair-use policy](https://football-data.co.uk/contact.php), [disclaimer](https://football-data.co.uk/disclaimer.php). Use is intended for private individuals for personal betting or academic research. It explicitly allows private, non-commercial tools using the data files, via manual download or at most light automated download **twice per week maximum**. Commercial use and AI data-training products are not permitted. No API key. |
| Cost                      | Free. No payment or account.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| Rate limits               | No key or request quota. The stated limit is at most two automated downloads per week; manual download is allowed. Fetch the CSV files directly rather than scraping HTML pages.                                                                                                                                                                                                                                                                                                                             |
| History depth             | 32 seasons of results from 1993/94 on the site. Betting odds cover 27 seasons. Full closing columns begin in 2019/20; Pinnacle-only closing odds go back to 2012/13.                                                                                                                                                                                                                                                                                                                                         |
| Fields                    | `Div`, `Date`, `Time`, `HomeTeam`, `AwayTeam`, `FTHG`, `FTAG`, `FTR`, half-time score, match stats, pre-closing odds, closing odds and market average/maximum columns. Closing columns use a `C` suffix, for example `B365CH`, `B365CD`, `B365CA`.                                                                                                                                                                                                                                                           |
| EPL 1X2 coverage          | Yes. The `E0.csv` files contain all 380 matches for each completed season sampled; 2026/27 had 150 played matches on 16 December 2026.                                                                                                                                                                                                                                                                                                                                                                       |
| Closing odds available?   | Yes, as provider-supplied closing columns, for several bookmakers. There is no closing flag or observation timestamp on those columns.                                                                                                                                                                                                                                                                                                                                                                       |
| Freshness / delay         | Files are updated at least twice weekly on the site; the England page was last updated 16 December 2026. No live odds.                                                                                                                                                                                                                                                                                                                                                                                       |
| Known gaps                | No stable match ID. No recorded observation time for the closing snapshot. No documented timezone for `Time`. Team names are abbreviated and differ from other providers. Bookmaker columns change between seasons. Pinnacle columns are explicitly warned to be unreliable from July 2025 onward.                                                                                                                                                                                                           |
| Programmatic use allowed? | Yes for this private, non-commercial analysis, within the two-downloads-per-week limit. This is not a licence for a commercial product or AI training.                                                                                                                                                                                                                                                                                                                                                       |
| Decision                  | **Use.** Download batched season CSV files at most twice per week. Keep the dataset private.                                                                                                                                                                                                                                                                                                                                                                                                                 |

### Sample inspection

On 2026-12-18 I downloaded nine EPL season files: 2018/19 and 2019/20 through
2026/27. That is 3,190 rows. I did not build an ingest pipeline or keep the
downloads in the repository. The 2026/27 file is an in-progress season.

- All 3,190 rows had `FTHG`, `FTAG` and `FTR`. `FTR` was only `H`, `D` or `A`.
- The sample had no duplicate `(season, Date, HomeTeam, AwayTeam)` keys.
- All three B365 closing odds were present for all 2,810 rows from 2019/20
  onward; 2018/19 uses an older file without those columns. No sampled B365
  closing price was `<= 1`.
- All three Betfair Exchange closing odds (`BFECH`/`BFECD`/`BFECA`) were present
  for 888 rows: 2024/25, 2025/26 and the current 2026/27 file. They are absent in
  earlier sampled seasons.
- Dates and times are stored as text, for example `09/08/2019` and `20:00`. The
  timezone is not stated in the site notes; do not assume it is UTC.

### Closing coverage in the sample

Rows are matches with a non-empty closing home price. Counts are out of 380 per
completed season and 150 for 2026/27 on 16 December.

| Closing bookmaker | 2019/20–2023/24 | 2024/25 | 2025/26 | 2026/27 so far |
| ----------------- | --------------: | ------: | ------: | -------------: |
| B365              | 380 each season |     380 |     380 |            150 |
| Betfair Exchange  |          absent |     380 |     358 |            150 |
| BetVictor         | 380 each season |  absent |  absent |         absent |
| William Hill      | 380 each season |     289 |  absent |         absent |
| Pinnacle          | 380 each season |     380 |     210 |         absent |
| Betfred           |          absent |  absent |     372 |            147 |

B365 is the only sampled bookmaker with complete closing coverage across every
season from 2019/20 to the current file. The football-data notes warn that
Pinnacle's public odds feed became unreliable on 23 July 2025 and its prices are
no longer included in the site's market averages.

## Live source — The Odds API

| Field                     | Finding                                                                                                                                                                                                                                                                                                                  |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Provider / URL            | [The Odds API v4](https://the-odds-api.com/liveapi/guides/v4/); [EPL coverage page](https://the-odds-api.com/sports/epl-odds.html).                                                                                                                                                                                      |
| Terms / licence           | [Terms and conditions](https://the-odds-api.com/terms-and-conditions.html), last updated 31 August 2026. Permitted uses include storing data indefinitely, using it for research and analytical tools, and calculating derived values. Reselling or redistributing the raw feed is prohibited. Keep the API key private. |
| Cost                      | Free **Starter** plan: 500 credits per month. The page lists historical odds and some bookmakers as paid-only. No paid plan is approved.                                                                                                                                                                                 |
| Rate limits               | Monthly credit quota. Cost is markets × regions: one `h2h` market and one region/bookmaker group costs 1 credit. Up to 10 named bookmakers counts as one region. Historical odds cost 10 per region per market and require a paid plan.                                                                                  |
| History depth             | Current/upcoming EPL only on the free plan. Historical snapshots exist on paid plans from June 2020, at 5-minute intervals since September 2022; we do not need that paid history because football-data supplies the historical closing odds.                                                                            |
| Fields                    | Event `id`, `sport_key`, `commence_time`, home and away team names; per bookmaker `key`, `title`, `last_update`; markets with `key`, `last_update`, and outcomes with team name or `Draw` and decimal `price`.                                                                                                           |
| EPL 1X2 coverage          | Yes. The official EPL page says current odds for live and upcoming matches are available on all plans, including the free plan. `soccer_epl` with market `h2h` is the 1X2 market. The UK bookmaker list includes `betfair_ex_uk`, `betvictor`, `betfred_uk`, `williamhill` and others; `bet365` is not in the UK list.   |
| Closing odds available?   | No closing flag in the current feed. For forward evaluation we must record the last successful pre-kickoff snapshot ourselves. A historical endpoint exists but is paid and not needed for Phase 2.                                                                                                                      |
| Freshness / delay         | Featured pre-match markets update about every 60 seconds; exchanges about every 20 seconds. Each bookmaker also carries its own `last_update`. Actual coverage and freshness vary by bookmaker. The delays are not a guarantee of exact closing prices.                                                                  |
| Known gaps                | No same-book coverage for B365 through the UK/EPL list. The live sample confirms current BetVictor coverage, but bookmaker availability and field coverage can change. `last_update` is not the time we fetched the snapshot; store our own UTC fetch time as well. The API may return fewer or no prices for an event.  |
| Programmatic use allowed? | Yes. Store snapshots and derived analysis; do not expose the key or resell the raw feed.                                                                                                                                                                                                                                 |
| Decision                  | **Use** for current pre-match snapshots. The live sample succeeded. Do not subscribe to a paid plan.                                                                                                                                                                                                                     |

### Live sample on 2026-12-18

One request to `GET /v4/sports/soccer_epl/odds/?regions=uk&markets=h2h&oddsFormat=decimal`
returned 20 EPL events with commence times from 19 to 27 December 2026.
`betvictor` appeared on all 20 with a three-outcome `h2h` market. The UK
response contained 21 bookmakers, including `betfair_ex_uk` on 20 events and
`williamhill` on 20. Bet365 was not present. Betfair Exchange also returned
`h2h_lay`; use only the `h2h` back prices when comparing with football-data's
B365 or BetVictor closing columns. The API key was sent in the request header
and is not recorded in this report.

## Bookmaker alignment

The owner prefers the same bookmaker for historical closing prices and live
prices, but this is a preference rather than a confirmed gate requirement. The
sample shows a real tradeoff:

- **B365 — best historical coverage, no live match.** B365 closing odds cover all
  2,810 sampled matches from 2019/20 onward. It is not in The Odds API's UK
  bookmaker list, so using it for history means cross-book evaluation or a
  different live provider.
- **BetVictor — validated aligned pair.** Closing columns cover all five completed
  seasons 2019/20–2023/24 (1,900 matches), then disappear from football-data.
  The live sample returned `betvictor` for all 20 current EPL events, each with a
  three-outcome `h2h` market.
- **Betfair Exchange — possible aligned pair, but short history.** Closing columns
  are present for 2024/25 and 2025/26 (738 matches after gaps) and the current
  season; `betfair_ex_uk` is a listed live key. No earlier closing history exists
  in the sampled files.
- **Pinnacle — avoid as the primary.** It has full closing data through 2024/25,
  but football-data explicitly warns its prices became unreliable in July 2025.
- **William Hill — no current history.** Closing data ends in 2024/25 and is
  already incomplete that season.

**Recommended primary pair: BetVictor.** It is the only tested option with both
multi-season closing history and confirmed current EPL coverage. If five seasons
are too few, B365 remains the strongest historical dataset, but using it means
documented cross-book evaluation. Do not silently mix books: record the
bookmaker on every price.

## Proposed handling rules

- Phase 2 historical closing price: the provider's closing column for the chosen
  bookmaker (for example, B365's `B365CH`/`B365CD`/`B365CA`). It has no timestamp,
  so we cannot claim it is the last observed pre-kickoff price.
- Phase 3 forward closing price: the last successful snapshot before
  `commence_time`, stored with both the bookmaker's `last_update` and our fetch
  time. Never use an after-kickoff price as a feature.
- Those are two different closing definitions. The pre-registration must say so;
  do not compare them as if they were identical.
- A snapshot is immutable. Store the raw response plus normalised fields: event
  id, season, kickoff UTC epoch ms, home, away, bookmaker, market, selection,
  decimal price, observed_at UTC epoch ms, source, and fetch/quota metadata.
- `last_update` is not `observed_at`. Record both on live data.
- Use the full-time result at 90 minutes, not extra time or penalties. Confirm
  that historical `FTR` and our parser use the same rule.
- Do not assume the site's match times are UTC. Resolve their timezone before
  storing kickoff as UTC epoch milliseconds.
- The website's two-downloads-per-week limit governs football-data automation.
  The Odds API's 500-credit monthly limit governs polling. Budget both before
  writing any worker.

## Phase 0 answers

1. **Historical results and closing 1X2 odds:** football-data.co.uk EPL CSV files.
   Results go back to 1993/94; full closing columns start 2019/20. B365 closing
   odds are complete in the sampled 2019/20–2025/26 files (2,660 completed
   matches) and present for the 2026/27 file in progress.
2. **Current pre-match EPL 1X2:** The Odds API `GET /v4/sports/soccer_epl/odds`
   with `markets=h2h` and decimal odds, on the free Starter plan. A single
   bookmaker group costs 1 credit per request. The live sample confirmed
   BetVictor on all 20 current events.
3. **Closing definition:** Phase 2 uses football-data's supplied closing columns;
   Phase 3 uses the last successful snapshot before kickoff from The Odds API.
   The definitions differ because the historical source has no snapshot
   timestamp or closing flag. This must be documented before Phase 2.
4. **Legal/tax notes:** Deferred at the owner's request. No real money may be
   staked. Before any real-money decision, verify licensing and tax with current
   official sources and, if needed, a qualified adviser.
5. **Biggest quality risks:** incomplete or changing bookmaker columns; Pinnacle
   unreliability; no stable shared event IDs; abbreviated team names; unverified
   timezone; no historical closing timestamp; The Odds API free-tier quota and
   bookmaker coverage; using a bookmaker's stale `last_update`; and mixing
   different closing definitions or bookmakers in CLV calculations.
6. **Proceed?** **Yes — Phase 0 gate PASS.** The owner approved Phase 1 after
   reviewing this report. No application code existed at the Phase 0 gate.

## Addendum — expansion data checked 2026-12-27

- **football-data.co.uk all-league workbooks.** Seven free `all-euro-data-*.xlsx`
  files (2019/20–2025/26) covering 22 divisions. Same provider, terms and
  download-fair-use rules as above. Audit: 53,332 rows; 50,672 non-EPL rows;
  Bet365's pre-closing and closing 1X2 columns are present. After filtering to
  rows with a valid result and all six Bet365 odds > 1, the 2024/25–2025/26
  evaluation window has 14,540 non-EPL matches. Used by the expansion screen.
  Local preparation: `scripts/prepare-expansion-data.py`.
- **Pinnacle 2024-25 free season** from
  `github.com/minmaxxxer/pinnacle-historical-odds`, data CC BY 4.0. 20,401
  events in 38 competitions, with opening price, closing price and results.
  Non-soccer: NFL, NBA, MLB, NHL, ATP and WTA; 10,153 valid non-soccer events
  after dropping five tennis rows with invalid prices. No paid seasons were
  bought. Used only for the cross-sport expansion family.
- **Other markets in the same workbooks:** Bet365 over/under 2.5 (`B365>2.5`,
  `B365<2.5`, and closing columns) and the best listed 1X2 price (`MaxH`,
  `MaxD`, `MaxA`, and closing `MaxC*`) are complete for the top-five 2024/25
  and 2025/26 sample used in round 2. See `docs/EXPANSION-2.md`.
- **Round 3 data:** the 2024/25-2025/26 top-five workbooks also carry
  Betfair Exchange (`BFEH/D/A` and closing `BFECH/D/CA`) and Pinnacle
  (`PSH/D/A` and closing `PSCH/D/A`) 1X2 fields. Betfair Exchange is complete
  in 2024/25 and 2025/26 except 111 rows in the final months of 2025/26;
  Pinnacle is complete in 2024/25 but mostly absent in 2025/26. The fresh
  2026/27 workbook (downloaded 2026-12-27, in progress) is used only for the
  pre-registered confirmation; 3,453 of 3,488 rows have the required
  exchange/best fields. See `docs/EXPANSION-3.md`,
  `docs/EXPANSION-3-CONFIRM.md` and `scripts/prepare-confirmation-data.py`.
- **Horse racing** — a free, CC BY 4.0 monthly Australian racing sample exists
  (PuntersEdge). It is not in the expansion family because it needs a separate
  multi-runner model and pre-registration. No horse-racing claim is made.
- **Owner tax statement (2026-12-27):** the owner states that no withholding
  tax applies to their Nigerian betting. This is not a legal conclusion by this
  repo. The frozen screen was re-scored at 0% tax: the verdict is unchanged.
  See the tax-sensitivity note in `docs/EXPANSION.md`.
- Full rules and result: `docs/EXPANSION.md`.
