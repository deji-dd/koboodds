#!/usr/bin/env python3
"""Build the compact pre-registered racing-screen input from PuntersEdge samples."""
from __future__ import annotations

import collections
import csv
import gzip
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT / "research" / "data"
OUTPUT = DATA_DIR / "racing-screen-input.json"
SOURCES = [
	("2026-09", DATA_DIR / "au-racing-2026-09.csv.gz"),
	("2026-10", DATA_DIR / "au-racing-2026-10.csv.gz"),
]
CATEGORIES = {"horse", "harness"}


def truthy(value: str) -> bool:
	return value.strip().lower() == "true"


def main() -> None:
	races = []
	skipped = collections.Counter()
	for month, path in SOURCES:
		with gzip.open(path, "rt", encoding="utf-8", newline="") as handle:
			rows = list(csv.DictReader(handle))

		by_race = collections.defaultdict(list)
		for row in rows:
			if row["category"] in CATEGORIES:
				by_race[row["race_id"]].append(row)

		month_keep = collections.Counter()
		for race_id, race_rows in by_race.items():
			category = race_rows[0]["category"]
			if not all(row["result_status"] == "final" for row in race_rows):
				skipped["not_final"] += 1
				continue
			winners = {
				row["runner_key"]
				for row in race_rows
				if row["finish_position"].strip() == "1"
			}
			if len(winners) != 1:
				skipped["not_single_winner"] += 1
				continue

			runner_rows: dict[str, list[dict[str, str]]] = collections.defaultdict(list)
			for row in race_rows:
				runner_rows[row["runner_key"]].append(row)

			if any(
				not rows_for_runner[0]["consensus_open_price"].strip()
				for rows_for_runner in runner_rows.values()
			):
				skipped["missing_consensus_open"] += 1
				continue
			try:
				consensus_sum = sum(
					1 / float(rows_for_runner[0]["consensus_open_price"])
					for rows_for_runner in runner_rows.values()
				)
			except (ValueError, ZeroDivisionError):
				skipped["bad_consensus_open"] += 1
				continue
			if not 0.99 <= consensus_sum <= 1.001:
				skipped["consensus_sum_out_of_range"] += 1
				continue

			baseline_by_runner: dict[str, set[str]] = collections.defaultdict(set)
			for row in race_rows:
				if truthy(row["open_is_baseline"]):
					baseline_by_runner[row["runner_key"]].add(row["bookmaker_key"])
			if any(len(baseline_by_runner[key]) < 3 for key in runner_rows):
				skipped["fewer_than_3_baseline_bookmakers"] += 1
				continue

			runners = []
			for runner_key, rows_for_runner in runner_rows.items():
				baseline_rows = [
					row for row in rows_for_runner if truthy(row["open_is_baseline"])
				]
				best_open_row = max(
					baseline_rows,
					key=lambda row: (float(row["open_win_price"]), row["bookmaker_key"]),
				)
				best_close_row = max(
					baseline_rows,
					key=lambda row: (float(row["close_win_price"]), row["bookmaker_key"]),
				)
				runners.append(
					{
						"runnerKey": runner_key,
						"runnerName": rows_for_runner[0]["runner_name"],
						"consensusOpenPrice": float(
							rows_for_runner[0]["consensus_open_price"]
						),
						"bestOpenPrice": float(best_open_row["open_win_price"]),
						"bestOpenBookmaker": best_open_row["bookmaker_key"],
						"bestClosePrice": float(best_close_row["close_win_price"]),
						"won": runner_key in winners,
						"baselineBookmakers": len(baseline_by_runner[runner_key]),
					}
				)
			runners.sort(key=lambda item: item["runnerKey"])
			races.append(
				{
					"month": month,
					"category": category,
					"raceId": race_id,
					"startTime": race_rows[0]["start_time"],
					"runners": runners,
				}
			)
			month_keep[category] += 1
		print(month, dict(month_keep), "skipped:", dict(skipped))

	races.sort(key=lambda item: (item["month"], item["startTime"], item["raceId"]))
	OUTPUT.write_text(json.dumps(races, separators=(",", ":")) + "\n")
	print("wrote", len(races), "races to", OUTPUT.relative_to(ROOT))


if __name__ == "__main__":
	main()
