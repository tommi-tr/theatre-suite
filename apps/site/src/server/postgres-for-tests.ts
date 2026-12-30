/**
 * For the tests only: answers the Neon driver like the HTTPS address of Neon, talking to a real
 * Postgres. So the statements of NeonStore run where they will run online, driver included.
 */
import { neonConfig } from "@neondatabase/serverless";
import pg from "pg";

/** From now on the driver talks to this Postgres. Gives the address to pass to NeonStore. */
export function usePostgres(url: string): string {
  const pool = new pg.Pool({ connectionString: url, max: 12, allowExitOnIdle: true });
  neonConfig.fetchFunction = async (_url: string, init: { body: string }) => {
    const { query, params } = JSON.parse(init.body) as { query: string; params: unknown[] };
    try {
      // Neon sends the values as text and the driver turns them into numbers and objects.
      const r = await pool.query({ text: query, values: params, rowMode: "array", types: { getTypeParser: () => (v: unknown) => v } } as unknown as pg.QueryArrayConfig);
      return Response.json({ command: r.command, rowCount: r.rowCount, rowAsArray: true, fields: r.fields, rows: r.rows });
    } catch (e) {
      const { message, code } = e as { message: string; code?: string };
      return Response.json({ message, code }, { status: 400 });
    }
  };
  return "postgresql://user:secret-password@db.test.neon.tech/prove";
}
