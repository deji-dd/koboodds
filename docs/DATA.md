# DATA — Phase 0 research

**Status: NOT STARTED.** Fill this in before writing application code.
See `docs/PLAN.md` §4 and §8 (Phase 0).

This file records what odds data exists, whether we may use it, and on what
terms. Do not assume any provider's answer: check the source and link it.

## Sources to check

- `football-data.co.uk` — historical results and closing odds CSVs (free).
- The Odds API (or another permitted live-odds provider).
- Anything else the owner approves.

## For each source, record

| Field                                    | What to write              |
| ---------------------------------------- | -------------------------- |
| Provider / URL                           |                            |
| Terms / licence link                     |                            |
| Cost (and whether the owner approved it) |                            |
| Rate limits                              |                            |
| History depth                            |                            |
| Fields available                         |                            |
| EPL 1X2 coverage                         |                            |
| Closing odds available?                  |                            |
| Freshness / delay                        |                            |
| Known gaps                               |                            |
| Programmatic use allowed?                |                            |
| Decision                                 | use / reject / needs owner |

## Questions the Phase 0 report must answer

1. Where do we get historical EPL results plus closing odds for all three
   outcomes? How many seasons, how many matches, how many bookmakers?
2. Where do we get current pre-match EPL 1X2 odds with timestamps and bookmaker
   identity? How often can we poll within the free/approved tier?
3. How will "closing odds" be defined: provider closing flag, or last snapshot
   before kickoff?
4. What are the legal/tax facts for the owner (age, licensed bookmaker, 5%
   withholding on winnings for residents)? Cite an official source.
5. What are the biggest quality risks (missing odds, stale prices, margin
   outliers, league/team name mapping)?
6. Can we proceed to Phase 1, or is this a stop?

## Decision (fill in)

- Historical odds source:
- Current odds source:
- Closing odds definition:
- Legal/tax notes:
- Residual risks:
- Phase 0 gate: PASS / FAIL (with reason):
