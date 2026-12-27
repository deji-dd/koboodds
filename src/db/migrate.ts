import { fileURLToPath } from "node:url";

import { migrate } from "drizzle-orm/postgres-js/migrator";

import { loadConfig } from "../config";
import { createDatabase } from "./client";

const config = loadConfig();
const { client, db } = createDatabase(config.databaseUrl);

try {
	await migrate(db, {
		migrationsFolder: fileURLToPath(new URL("../../drizzle", import.meta.url)),
	});
	console.log("Database migrations applied.");
} finally {
	await client.end();
}
