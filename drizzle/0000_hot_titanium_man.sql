CREATE TABLE "events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"source" text NOT NULL,
	"source_event_id" text NOT NULL,
	"competition" text DEFAULT 'EPL' NOT NULL,
	"season" text NOT NULL,
	"kickoff_at" bigint NOT NULL,
	"home_team" text NOT NULL,
	"away_team" text NOT NULL,
	CONSTRAINT "events_kickoff_at_non_negative" CHECK ("events"."kickoff_at" >= 0)
);
--> statement-breakpoint
CREATE TABLE "ingest_runs" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"source" text NOT NULL,
	"kind" text NOT NULL,
	"status" text DEFAULT 'running' NOT NULL,
	"started_at" bigint NOT NULL,
	"finished_at" bigint,
	"rows_read" integer DEFAULT 0 NOT NULL,
	"rows_written" integer DEFAULT 0 NOT NULL,
	"error" text,
	CONSTRAINT "ingest_runs_status_valid" CHECK ("ingest_runs"."status" in ('running', 'succeeded', 'failed')),
	CONSTRAINT "ingest_runs_started_at_non_negative" CHECK ("ingest_runs"."started_at" >= 0),
	CONSTRAINT "ingest_runs_finished_at_valid" CHECK ("ingest_runs"."finished_at" is null or "ingest_runs"."finished_at" >= "ingest_runs"."started_at"),
	CONSTRAINT "ingest_runs_rows_read_non_negative" CHECK ("ingest_runs"."rows_read" >= 0),
	CONSTRAINT "ingest_runs_rows_written_non_negative" CHECK ("ingest_runs"."rows_written" >= 0)
);
--> statement-breakpoint
CREATE TABLE "odds_snapshots" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"event_id" uuid NOT NULL,
	"source" text NOT NULL,
	"bookmaker" text NOT NULL,
	"market" text DEFAULT '1X2' NOT NULL,
	"selection" text NOT NULL,
	"decimal_odds" double precision NOT NULL,
	"observed_at" bigint,
	"fetched_at" bigint NOT NULL,
	"is_closing" boolean DEFAULT false NOT NULL,
	"closing_basis" text,
	"raw" jsonb NOT NULL,
	CONSTRAINT "odds_snapshots_decimal_odds_gt_one" CHECK ("odds_snapshots"."decimal_odds" > 1),
	CONSTRAINT "odds_snapshots_selection_valid" CHECK ("odds_snapshots"."selection" in ('home', 'draw', 'away')),
	CONSTRAINT "odds_snapshots_closing_basis_valid" CHECK ((not "odds_snapshots"."is_closing" and "odds_snapshots"."closing_basis" is null) or ("odds_snapshots"."is_closing" and "odds_snapshots"."closing_basis" is not null and "odds_snapshots"."closing_basis" in ('provider_column', 'last_pre_kickoff'))),
	CONSTRAINT "odds_snapshots_observed_at_non_negative" CHECK ("odds_snapshots"."observed_at" is null or "odds_snapshots"."observed_at" >= 0),
	CONSTRAINT "odds_snapshots_fetched_at_non_negative" CHECK ("odds_snapshots"."fetched_at" >= 0)
);
--> statement-breakpoint
CREATE TABLE "results" (
	"event_id" uuid PRIMARY KEY NOT NULL,
	"home_goals" integer NOT NULL,
	"away_goals" integer NOT NULL,
	"outcome" text NOT NULL,
	"source" text NOT NULL,
	"fetched_at" bigint NOT NULL,
	CONSTRAINT "results_home_goals_non_negative" CHECK ("results"."home_goals" >= 0),
	CONSTRAINT "results_away_goals_non_negative" CHECK ("results"."away_goals" >= 0),
	CONSTRAINT "results_outcome_matches_score" CHECK (("results"."outcome" = 'home' and "results"."home_goals" > "results"."away_goals") or ("results"."outcome" = 'draw' and "results"."home_goals" = "results"."away_goals") or ("results"."outcome" = 'away' and "results"."home_goals" < "results"."away_goals")),
	CONSTRAINT "results_fetched_at_non_negative" CHECK ("results"."fetched_at" >= 0)
);
--> statement-breakpoint
ALTER TABLE "odds_snapshots" ADD CONSTRAINT "odds_snapshots_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "results" ADD CONSTRAINT "results_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "events_source_event_unique" ON "events" USING btree ("source","source_event_id");--> statement-breakpoint
CREATE INDEX "events_kickoff_at_idx" ON "events" USING btree ("kickoff_at");--> statement-breakpoint
CREATE INDEX "ingest_runs_started_at_idx" ON "ingest_runs" USING btree ("started_at");--> statement-breakpoint
CREATE INDEX "odds_snapshots_event_idx" ON "odds_snapshots" USING btree ("event_id");--> statement-breakpoint
CREATE INDEX "odds_snapshots_lookup_idx" ON "odds_snapshots" USING btree ("event_id","bookmaker","market","selection");