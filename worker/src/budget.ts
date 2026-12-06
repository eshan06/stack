/**
 * Budgets for upstream reads that every user shares. Open Food Facts allows 15 product reads
 * a minute from one server, and every app user reaches it through this Worker.
 *
 * Each read is a row in upstream_reads. Taking a read is one statement, an insert that only
 * happens while fewer than `limit` reads were made in the last minute, so two lookups at the
 * same moment can never both take the last read.
 */

const WINDOW_MS = 60_000;

export type BudgetResult = { ok: true } | { ok: false; retryAfterSeconds: number };

export async function takeRead(db: D1Database, source: string, limit: number, now: number): Promise<BudgetResult> {
  const since = now - WINDOW_MS;
  const taken = await db
    .prepare(
      `INSERT INTO upstream_reads (source, at)
       SELECT ?1, ?2 WHERE (SELECT COUNT(*) FROM upstream_reads WHERE source = ?1 AND at > ?3) < ?4
       RETURNING at`,
    )
    .bind(source, now, since, limit)
    .first<{ at: number }>();
  if (taken) {
    // Keep the table small: reads older than the window no longer count.
    await db.prepare('DELETE FROM upstream_reads WHERE source = ?1 AND at <= ?2').bind(source, since).run();
    return { ok: true };
  }
  const oldest = await db
    .prepare('SELECT MIN(at) AS at FROM upstream_reads WHERE source = ?1 AND at > ?2')
    .bind(source, since)
    .first<{ at: number | null }>();
  const freeAt = (oldest?.at ?? now) + WINDOW_MS;
  return { ok: false, retryAfterSeconds: Math.max(1, Math.ceil((freeAt - now) / 1000)) };
}
