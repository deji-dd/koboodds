import { defineConfig } from "drizzle-kit";

import { loadConfig } from "./src/config";

const { databaseUrl } = loadConfig();

export default defineConfig({
	schema: "./src/db/schema.ts",
	out: "./drizzle",
	dialect: "postgresql",
	dbCredentials: {
		url: databaseUrl,
	},
	strict: true,
	verbose: true,
});
