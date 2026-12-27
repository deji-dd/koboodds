#!/usr/bin/env python3
"""Convert football-data.co.uk all-league workbooks into one research JSONL file.

The workbooks are the seven `all-euro-data-*.xlsx` files downloaded from
football-data.co.uk for 2019/20 through 2025/26. This is a local research
preparation script, not an application path. It expects the workbooks under
research/data/ and writes research/data/all-euro-matches.jsonl.
"""

from __future__ import annotations

import datetime
import json
import re
import sys
import xml.etree.ElementTree as ET
import zipfile
from pathlib import Path


ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT / "research" / "data"
OUTPUT = DATA_DIR / "all-euro-matches.jsonl"

NS = "{http://schemas.openxmlformats.org/spreadsheetml/2006/main}"
REL = "{http://schemas.openxmlformats.org/officeDocument/2006/relationships}"

REQUIRED_COLUMNS = [
	"Div",
	"Date",
	"Time",
	"HomeTeam",
	"AwayTeam",
	"FTHG",
	"FTAG",
	"FTR",
	"B365H",
	"B365D",
	"B365A",
	"B365CH",
	"B365CD",
	"B365CA",
	"B365>2.5",
	"B365<2.5",
	"B365C>2.5",
	"B365C<2.5",
	"MaxH",
	"MaxD",
	"MaxA",
	"MaxCH",
	"MaxCD",
	"MaxCA",
]
OUTCOME_FROM_FTR = {"H": "home", "D": "draw", "A": "away"}
ODDS_COLUMNS = [
	("pre", ["B365H", "B365D", "B365A"]),
	("closing", ["B365CH", "B365CD", "B365CA"]),
]
EXTRA_ODDS_COLUMNS = {
	"ou25": ["B365>2.5", "B365<2.5"],
	"closingOu25": ["B365C>2.5", "B365C<2.5"],
	"best": ["MaxH", "MaxD", "MaxA"],
	"closingBest": ["MaxCH", "MaxCD", "MaxCA"],
	"exchange": ["BFEH", "BFED", "BFEA"],
	"closingExchange": ["BFECH", "BFECD", "BFECA"],
	"pinnacle": ["PSH", "PSD", "PSA"],
	"closingPinnacle": ["PSCH", "PSCD", "PSCA"],
}
EXPECTED_SEASON_LABELS = [
	"2019-2020",
	"2020-2021",
	"2021-2022",
	"2022-2023",
	"2023-2024",
	"2024-2025",
	"2025-2026",
]


def column_index(cell_ref: str) -> int:
	letters = re.match(r"[A-Z]+", cell_ref).group(0)
	index = 0
	for letter in letters:
		index = index * 26 + ord(letter) - 64
	return index - 1


def read_workbook(path: Path):
	archive = zipfile.ZipFile(path)
	shared_strings: list[str] = []
	if "xl/sharedStrings.xml" in archive.namelist():
		root = ET.fromstring(archive.read("xl/sharedStrings.xml"))
		for item in root.findall(NS + "si"):
			shared_strings.append("".join(t.text or "" for t in item.iter(NS + "t")))

	workbook = ET.fromstring(archive.read("xl/workbook.xml"))
	rels = ET.fromstring(archive.read("xl/_rels/workbook.xml.rels"))
	relationship_targets = {item.get("Id"): item.get("Target") for item in rels}
	sheets: list[tuple[str, str]] = []
	for sheet in workbook.find(NS + "sheets"):
		target = relationship_targets[sheet.get(REL + "id")]
		if not target.startswith("xl/"):
			target = "xl/" + target.lstrip("/")
		sheets.append((sheet.get("name"), target))
	return archive, shared_strings, sheets


def read_sheet(archive, shared_strings: list[str], target: str) -> list[list[str]]:
	root = ET.fromstring(archive.read(target))
	sheet_data = root.find(NS + "sheetData")
	rows: list[list[str]] = []
	for row in sheet_data:
		values: dict[int, str] = {}
		maximum_index = -1
		for cell in row:
			index = column_index(cell.get("r"))
			kind = cell.get("t")
			value_node = cell.find(NS + "v")
			value = ""
			if kind == "s":
				value = (
					shared_strings[int(value_node.text)]
					if value_node is not None and value_node.text is not None
					else ""
				)
			elif kind == "inlineStr":
				inline = cell.find(NS + "is")
				value = (
					"".join(t.text or "" for t in inline.iter(NS + "t"))
					if inline is not None
					else ""
				)
			elif value_node is not None and value_node.text is not None:
				value = value_node.text
			values[index] = value
			maximum_index = max(maximum_index, index)
		rows.append([values.get(i, "") for i in range(maximum_index + 1)])
	return rows


def parse_date(raw: str) -> str:
	raw = raw.strip()
	if not raw:
		raise ValueError("missing date")
	try:
		serial = float(raw)
		if serial > 20000:
			return (
				datetime.date(1899, 12, 30) + datetime.timedelta(days=int(serial))
			).isoformat()
	except ValueError:
		pass
	for date_format in ("%d/%m/%Y", "%d/%m/%y", "%Y-%m-%d", "%d-%m-%Y"):
		try:
			return datetime.datetime.strptime(raw, date_format).date().isoformat()
		except ValueError:
			pass
	raise ValueError(f"unrecognised date: {raw!r}")


def parse_time(raw: str) -> str:
	raw = raw.strip()
	if not raw:
		return ""
	try:
		serial = float(raw)
	except ValueError:
		return raw[:5]
	if 0 <= serial < 1:
		minutes = round(serial * 24 * 60)
		return f"{minutes // 60:02d}:{minutes % 60:02d}"
	return raw[:5]


def parse_number(raw: str) -> float | None:
	raw = raw.strip()
	if not raw:
		return None
	try:
		return float(raw)
	except ValueError:
		return None


def parse_odds(raw: dict[str, str], columns: list[str]) -> list[float] | None:
	values = [parse_number(raw.get(column, "")) for column in columns]
	if any(value is None for value in values):
		return None
	if any(value <= 1 for value in values if value is not None):
		return None
	return [float(value) for value in values if value is not None]


def main() -> None:
	workbooks = [
		DATA_DIR / f"all-euro-data-{label}.xlsx" for label in EXPECTED_SEASON_LABELS
	]
	missing_workbooks = [str(path) for path in workbooks if not path.exists()]
	if missing_workbooks:
		raise SystemExit(f"missing workbooks: {missing_workbooks}")

	output_rows: list[dict] = []
	for workbook_path in workbooks:
		label = workbook_path.name.removeprefix("all-euro-data-").removesuffix(
			".xlsx"
		)
		archive, shared_strings, sheets = read_workbook(workbook_path)
		for sheet_name, target in sheets:
			rows = read_sheet(archive, shared_strings, target)
			headers = [header.strip() for header in rows[0]]
			missing = [column for column in REQUIRED_COLUMNS if column not in headers]
			if missing:
				raise ValueError(
					f"{workbook_path.name} {sheet_name} missing columns: {missing}"
				)
			index = {header: i for i, header in enumerate(headers)}
			for source_row in rows[1:]:
				if not any(value.strip() for value in source_row):
					continue
				raw = {
					header: source_row[i] if i < len(source_row) else ""
					for header, i in index.items()
				}
				home_goals = parse_number(raw["FTHG"])
				away_goals = parse_number(raw["FTAG"])
				ftr = raw["FTR"].strip()
				outcome = OUTCOME_FROM_FTR.get(ftr)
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
						"season": label,
						"division": sheet_name,
						"date": parse_date(raw["Date"]),
						"time": parse_time(raw["Time"]),
						"homeTeam": raw["HomeTeam"].strip(),
						"awayTeam": raw["AwayTeam"].strip(),
						"homeGoals": home_goals_int,
						"awayGoals": away_goals_int,
						"outcome": outcome,
						"pre": parse_odds(raw, ODDS_COLUMNS[0][1]),
						"closing": parse_odds(raw, ODDS_COLUMNS[1][1]),
						**{
							key: parse_odds(raw, columns)
							for key, columns in EXTRA_ODDS_COLUMNS.items()
						},
					}
				)

	with OUTPUT.open("w", encoding="utf-8") as handle:
		for row in output_rows:
			handle.write(json.dumps(row, ensure_ascii=False) + "\n")

	print(f"wrote {len(output_rows)} rows to {OUTPUT.relative_to(ROOT)}")
	non_epl = [row for row in output_rows if row["division"] != "E0"]
	print(f"non-EPL rows: {len(non_epl)}")
	print(f"non-EPL rows with valid results: {sum(row['outcome'] is not None for row in non_epl)}")
	evaluation = [
		row for row in non_epl if row["season"] in ("2024-2025", "2025-2026")
	]
	print(f"non-EPL evaluation rows: {len(evaluation)}")
	print(
		"non-EPL evaluation rows with valid result and complete B365 pair: "
		+ str(
			sum(
				row["outcome"] is not None
				and row["pre"] is not None
				and row["closing"] is not None
				for row in evaluation
			)
		)
	)


if __name__ == "__main__":
	try:
		main()
	except Exception as error:  # noqa: BLE001 - one-off research script
		print(f"error: {error}", file=sys.stderr)
		raise
