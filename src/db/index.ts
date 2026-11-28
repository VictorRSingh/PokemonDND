import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as authSchema from "./schema/auth";
import * as gameSchema from "./schema/game";
import * as campaignSchema from "./schema/campaigns";
import * as adventureSchema from "./schema/adventures";
const schema = { ...authSchema, ...gameSchema, ...campaignSchema, ...adventureSchema };

const globalForDb = globalThis as unknown as {
  pool: Pool | undefined;
};

const pool =
  globalForDb.pool ??
  new Pool({
    connectionString: process.env.DATABASE_URL,
  });

if (process.env.NODE_ENV !== "production") {
  globalForDb.pool = pool;
}

export const db = drizzle(pool, { schema });