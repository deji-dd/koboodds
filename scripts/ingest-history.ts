import { readFileSync } from "node:fs";
import { join } from "node:path";

import { and, count, eq } from "drizzle-orm";

import { loadConfig } from "../src/config";
import { createDatabase, type Database } from "../src/db/client";
import { events, ingestRuns, oddsSnapshots, results } from "../src/db/schema";
import {
	HISTORICAL_SEASONS,
	parseFootballDataSeasonCsv,
} from "../src/odds/football-data";

const SOURCE = "football-data.co.uk";
const BOOKMAKER = "betvictor";
const DATA_DIRECTORY = "research/data/epl";
const EXPECTED_MATCHES = HISTORICAL_SEASONS.length * 380;
const BATCH_SIZE = 250;

async function ingest(db: Database): Promise<void> {
	const matches = HISTORICAL_SEASONS.flatMap(({ code, label }) => {
		const path = join(DATA_DIRECTORY, `E0-${code}.csv`);
		return parseFootballDataSeasonCsv(readFileSync(path, "utf8"), label);
	});
	if (matches.length !== EXPECTED_MATCHES) {
		throw new Error(
			`Expected ${EXPECTED_MATCHES} historical matches, found ${matches.length}`,
		);
	}
	if (
		new Set(matches.map((match) => match.sourceEventId)).size !== matches.length
	) {
		throw new Error("Historical data contains duplicate source event IDs");
	}

	const startedAt = Date.now();
	const [run] = await db
		.insert(ingestRuns)
		.values({
			source: SOURCE,
			kind: "historical",
			status: "running",
			startedAt,
		})
		.returning({ id: ingestRuns.id });
	if (run === undefined) {
		throw new Error("Could not create ingest run");
	}

	try {
		await db.transaction(async (tx) => {
			const eventRows = matches.map((match) => ({
				source: SOURCE,
				sourceEventId: match.sourceEventId,
				competition: "EPL",
				season: match.season,
				kickoffAt: match.kickoffAt,
				homeTeam: match.homeTeam,
				awayTeam: match.awayTeam,
			}));
			for (let start = 0; start < eventRows.length; start += BATCH_SIZE) {
				await tx
					.insert(events)
					.values(eventRows.slice(start, start + BATCH_SIZE))
					.onConflictDoNothing();
			}

			const storedEvents = await tx
				.select({ id: events.id, sourceEventId: events.sourceEventId })
				.from(events)
				.where(eq(events.source, SOURCE));
			const eventIdBySourceId = new Map(
				storedEvents.map((event) => [event.sourceEventId, event.id]),
			);
			if (eventIdBySourceId.size !== matches.length) {
				throw new Error(
					`Expected ${matches.length} stored events, found ${eventIdBySourceId.size}`,
				);
			}

			const resultRows = matches.map((match) => {
				const eventId = eventIdBySourceId.get(match.sourceEventId);
				if (eventId === undefined) {
					throw new Error(`Missing event id for ${match.sourceEventId}`);
				}
				return {
					eventId,
					homeGoals: match.homeGoals,
					awayGoals: match.awayGoals,
					outcome: match.outcome,
					source: SOURCE,
					fetchedAt: startedAt,
				};
			});
			for (let start = 0; start < resultRows.length; start += BATCH_SIZE) {
				await tx
					.insert(results)
					.values(resultRows.slice(start, start + BATCH_SIZE))
					.onConflictDoNothing();
			}

			const existingOdds = await tx
				.select({ value: count() })
				.from(oddsSnapshots)
				.where(
					and(
						eq(oddsSnapshots.source, SOURCE),
						eq(oddsSnapshots.bookmaker, BOOKMAKER),
					),
				);
			const existingOddsCount = existingOdds[0]?.value ?? 0;
			const expectedOdds = matches.length * 6;
			if (existingOddsCount === 0) {
				const snapshotRows = matches.flatMap((match) => {
					const eventId = eventIdBySourceId.get(match.sourceEventId);
					if (eventId === undefined) {
						throw new Error(`Missing event id for ${match.sourceEventId}`);
					}
					return (["home", "draw", "away"] as const).flatMap(
						(selection, selectionIndex) => [
							{
								eventId,
								source: SOURCE,
								bookmaker: BOOKMAKER,
								market: "1X2",
								selection,
								decimalOdds: match.preClosingOdds[selectionIndex]!,
								observedAt: null,
								fetchedAt: startedAt,
								isClosing: false,
								closingBasis: null,
								raw: match.raw,
							},
							{
								eventId,
								source: SOURCE,
								bookmaker: BOOKMAKER,
								market: "1X2",
								selection,
								decimalOdds: match.closingOdds[selectionIndex]!,
								observedAt: null,
								fetchedAt: startedAt,
								isClosing: true,
								closingBasis: "provider_column",
								raw: match.raw,
							},
						],
					);
				});
				for (let start = 0; start < snapshotRows.length; start += BATCH_SIZE) {
					await tx
						.insert(oddsSnapshots)
						.values(snapshotRows.slice(start, start + BATCH_SIZE));
				}
			} else if (existingOddsCount !== expectedOdds) {
				throw new Error(
					`Partial historical odds already present: ${existingOddsCount}/${expectedOdds}`,
				);
			}

			await tx
				.update(ingestRuns)
				.set({
					status: "succeeded",
					finishedAt: Date.now(),
					rowsRead: matches.length,
					rowsWritten: matches.length,
				})
				.where(eq(ingestRuns.id, run.id));
		});
	} catch (error) {
		await db
			.update(ingestRuns)
			.set({
				status: "failed",
				finishedAt: Date.now(),
				error: (error instanceof Error ? error.message : String(error)).slice(
					0,
					2000,
				),
			})
			.where(eq(ingestRuns.id, run.id));
		throw error;
	}

	const counts = await db
		.select({ value: count() })
		.from(oddsSnapshots)
		.where(
			and(
				eq(oddsSnapshots.source, SOURCE),
				eq(oddsSnapshots.bookmaker, BOOKMAKER),
			),
		);
	console.log(
		`Ingested ${matches.length} matches, ${counts[0]?.value ?? 0} BetVictor odds rows, run ${run.id}.`,
	);
}

const config = loadConfig();
const { client, db } = createDatabase(config.databaseUrl);
try {
	await ingest(db);
} finally {
	await client.end();
}
