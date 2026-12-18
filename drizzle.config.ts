import { defineConfig } from "drizzle-kit";

export default defineConfig({
	schema: "./packages/db/src/schema.ts",
	out: "./drizzle",
	dialect: "postgresql",
	dbCredentials: {
		url:
			process.env.DATABASE_URL ??
			"postgres://koboodds:koboodds@localhost:5432/koboodds",
	},
	strict: true,
	verbose: true,
});
