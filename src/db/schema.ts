import { sql } from "drizzle-orm";
import {
	bigint,
	bigserial,
	boolean,
	check,
	doublePrecision,
	index,
	integer,
	jsonb,
	pgTable,
	text,
	uniqueIndex,
	uuid,
} from "drizzle-orm/pg-core";

export const events = pgTable(
	"events",
	{
		id: uuid("id").defaultRandom().primaryKey(),
		source: text("source").notNull(),
		sourceEventId: text("source_event_id").notNull(),
		competition: text("competition").notNull().default("EPL"),
		season: text("season").notNull(),
		kickoffAt: bigint("kickoff_at", { mode: "number" }).notNull(),
		homeTeam: text("home_team").notNull(),
		awayTeam: text("away_team").notNull(),
	},
	(table) => [
		uniqueIndex("events_source_event_unique").on(
			table.source,
			table.sourceEventId,
		),
		index("events_kickoff_at_idx").on(table.kickoffAt),
		check("events_kickoff_at_non_negative", sql`${table.kickoffAt} >= 0`),
	],
);

export const oddsSnapshots = pgTable(
	"odds_snapshots",
	{
		id: bigserial("id", { mode: "number" }).primaryKey(),
		eventId: uuid("event_id")
			.notNull()
			.references(() => events.id),
		source: text("source").notNull(),
		bookmaker: text("bookmaker").notNull(),
		market: text("market").notNull().default("1X2"),
		selection: text("selection").notNull(),
		decimalOdds: doublePrecision("decimal_odds").notNull(),
		observedAt: bigint("observed_at", { mode: "number" }),
		fetchedAt: bigint("fetched_at", { mode: "number" }).notNull(),
		isClosing: boolean("is_closing").notNull().default(false),
		closingBasis: text("closing_basis"),
		raw: jsonb("raw").notNull(),
	},
	(table) => [
		index("odds_snapshots_event_idx").on(table.eventId),
		index("odds_snapshots_lookup_idx").on(
			table.eventId,
			table.bookmaker,
			table.market,
			table.selection,
		),
		check("odds_snapshots_decimal_odds_gt_one", sql`${table.decimalOdds} > 1`),
		check(
			"odds_snapshots_selection_valid",
			sql`${table.selection} in ('home', 'draw', 'away')`,
		),
		check(
			"odds_snapshots_closing_basis_valid",
			sql`(not ${table.isClosing} and ${table.closingBasis} is null) or (${table.isClosing} and ${table.closingBasis} is not null and ${table.closingBasis} in ('provider_column', 'last_pre_kickoff'))`,
		),
		check(
			"odds_snapshots_observed_at_non_negative",
			sql`${table.observedAt} is null or ${table.observedAt} >= 0`,
		),
		check(
			"odds_snapshots_fetched_at_non_negative",
			sql`${table.fetchedAt} >= 0`,
		),
	],
);

export const results = pgTable(
	"results",
	{
		eventId: uuid("event_id")
			.primaryKey()
			.references(() => events.id),
		homeGoals: integer("home_goals").notNull(),
		awayGoals: integer("away_goals").notNull(),
		outcome: text("outcome").notNull(),
		source: text("source").notNull(),
		fetchedAt: bigint("fetched_at", { mode: "number" }).notNull(),
	},
	(table) => [
		check("results_home_goals_non_negative", sql`${table.homeGoals} >= 0`),
		check("results_away_goals_non_negative", sql`${table.awayGoals} >= 0`),
		check(
			"results_outcome_matches_score",
			sql`(${table.outcome} = 'home' and ${table.homeGoals} > ${table.awayGoals}) or (${table.outcome} = 'draw' and ${table.homeGoals} = ${table.awayGoals}) or (${table.outcome} = 'away' and ${table.homeGoals} < ${table.awayGoals})`,
		),
		check("results_fetched_at_non_negative", sql`${table.fetchedAt} >= 0`),
	],
);

export const ingestRuns = pgTable(
	"ingest_runs",
	{
		id: bigserial("id", { mode: "number" }).primaryKey(),
		source: text("source").notNull(),
		kind: text("kind").notNull(),
		status: text("status").notNull().default("running"),
		startedAt: bigint("started_at", { mode: "number" }).notNull(),
		finishedAt: bigint("finished_at", { mode: "number" }),
		rowsRead: integer("rows_read").notNull().default(0),
		rowsWritten: integer("rows_written").notNull().default(0),
		error: text("error"),
	},
	(table) => [
		index("ingest_runs_started_at_idx").on(table.startedAt),
		check(
			"ingest_runs_status_valid",
			sql`${table.status} in ('running', 'succeeded', 'failed')`,
		),
		check("ingest_runs_started_at_non_negative", sql`${table.startedAt} >= 0`),
		check(
			"ingest_runs_finished_at_valid",
			sql`${table.finishedAt} is null or ${table.finishedAt} >= ${table.startedAt}`,
		),
		check("ingest_runs_rows_read_non_negative", sql`${table.rowsRead} >= 0`),
		check(
			"ingest_runs_rows_written_non_negative",
			sql`${table.rowsWritten} >= 0`,
		),
	],
);

export type EventRow = typeof events.$inferSelect;
export type OddsSnapshotRow = typeof oddsSnapshots.$inferSelect;
export type ResultRow = typeof results.$inferSelect;
export type IngestRunRow = typeof ingestRuns.$inferSelect;
