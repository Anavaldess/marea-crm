import postgres from "postgres";

/**
 * One Postgres connection pool, server-side only. DATABASE_URL never reaches the browser
 * (it has no NEXT_PUBLIC_ prefix). On Supabase use the "Transaction pooler" connection
 * string (port 6543); prepared statements are off because that pooler does not support them.
 */
declare global { var __sql: ReturnType<typeof postgres> | undefined; }

export function db() {
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is not set");
  if (!globalThis.__sql) {
    globalThis.__sql = postgres(process.env.DATABASE_URL, {
      prepare: false,
      max: 5,
      idle_timeout: 20,
      ssl: /localhost|127\.0\.0\.1/.test(process.env.DATABASE_URL) ? false : "require",
      types: { bigint: postgres.BigInt },
      transform: { value: { from: (v: unknown) => (typeof v === "bigint" ? Number(v) : v) } },
    });
  }
  return globalThis.__sql;
}
export type Sql = ReturnType<typeof db>;
