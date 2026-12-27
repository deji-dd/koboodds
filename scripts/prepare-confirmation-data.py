#!/usr/bin/env python3
"""Convert the fresh 2026/27 all-league workbook for the EPL confirmation screen.

This is the same field mapping as scripts/prepare-expansion-data.py, but for the
single in-progress 2026/27 workbook downloaded on 2026-12-27. The output is
research/data/all-euro-matches-2026-2027.jsonl.
"""

from __future__ import annotations

import importlib.util
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT / "research" / "data"
WORKBOOK = DATA_DIR / "all-euro-data-2026-2027.xlsx"
OUTPUT = DATA_DIR / "all-euro-matches-2026-2027.jsonl"

spec = importlib.util.spec_from_file_location(
	"prepare_expansion_data", ROOT / "scripts" / "prepare-expansion-data.py"
)
if spec is None or spec.loader is None:
	raise SystemExit("could not load prepare-expansion-data.py")
prepare = importlib.util.module_from_spec(spec)
spec.loader.exec_module(prepare)


def main() -> None:
	archive, shared_strings, sheets = prepare.read_workbook(WORKBOOK)
	output_rows: list[dict] = []
	for sheet_name, target in sheets:
		rows = prepare.read_sheet(archive, shared_strings, target)
		headers = [header.strip() for header in rows[0]]
		missing = [
			column for column in prepare.REQUIRED_COLUMNS if column not in headers
		]
		if missing:
			raise ValueError(f"{sheet_name} missing columns: {missing}")
		index = {header: i for i, header in enumerate(headers)}
		for source_row in rows[1:]:
			if not any(value.strip() for value in source_row):
				continue
			raw = {
				header: source_row[i] if i < len(source_row) else ""
				for header, i in index.items()
			}
			home_goals = prepare.parse_number(raw["FTHG"])
			away_goals = prepare.parse_number(raw["FTAG"])
			ftr = raw["FTR"].strip()
			outcome = prepare.OUTCOME_FROM_FTR.get(ftr)
			home_goals_int = (
				int(home_goals)
				if home_goals is not None and home_goals.is_integer()
				else None
			)
			away_goals_int = (
				int(away_goals)
				if away_goals is not None and away_goals.is_integer()
				else None
			)
			consistent = (
				outcome is not None
				and home_goals_int is not None
				and away_goals_int is not None
				and (
					(outcome == "home" and home_goals_int > away_goals_int)
					or (outcome == "draw" and home_goals_int == away_goals_int)
					or (outcome == "away" and home_goals_int < away_goals_int)
				)
			)
			if not consistent:
				outcome = None
				home_goals_int = None
				away_goals_int = None
			output_rows.append(
				{
					"season": "2026-2027",
					"division": sheet_name,
					"date": prepare.parse_date(raw["Date"]),
					"time": prepare.parse_time(raw["Time"]),
					"homeTeam": raw["HomeTeam"].strip(),
					"awayTeam": raw["AwayTeam"].strip(),
					"homeGoals": home_goals_int,
					"awayGoals": away_goals_int,
					"outcome": outcome,
					"pre": prepare.parse_odds(raw, ["B365H", "B365D", "B365A"]),
					"closing": prepare.parse_odds(
						raw, ["B365CH", "B365CD", "B365CA"]
					),
					**{
						key: prepare.parse_odds(raw, columns)
						for key, columns in prepare.EXTRA_ODDS_COLUMNS.items()
					},
				}
			)

	with OUTPUT.open("w", encoding="utf-8") as handle:
		for row in output_rows:
			handle.write(json.dumps(row, ensure_ascii=False) + "\n")
	print(f"wrote {len(output_rows)} rows to {OUTPUT.relative_to(ROOT)}")


if __name__ == "__main__":
	main()
