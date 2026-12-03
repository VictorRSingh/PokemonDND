import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as authSchema from "./schema/auth";
import * as gameSchema from "./schema/game";
import * as campaignSchema from "./schema/campaigns";
import * as adventureSchema from "./schema/adventures";
const schema = { ...authSchema, ...gameSchema, ...campaignSchema, ...adventureSchema };

// Namespace the development cache to avoid reusing another module's pool.
// Only reuse a pool if its connection configuration matches the current environment.
const globalForDb = globalThis as unknown as {
  pokemonDndPool?: { connectionString: string; pool: Pool };
};

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error("DATABASE_URL is required for PostgreSQL.");
}

const cached = globalForDb.pokemonDndPool;
const pool =
  cached?.connectionString === connectionString
    ? cached.pool
    : new Pool({ connectionString, connectionTimeoutMillis: 5000 });

if (process.env.NODE_ENV !== "production") {
  globalForDb.pokemonDndPool = { connectionString, pool };
}

export const db = drizzle(pool, { schema });