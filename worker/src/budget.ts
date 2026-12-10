/**
 * Budgets that every user shares. Open Food Facts allows 15 product reads a minute from one
 * server, and every app user reaches it through this Worker; label reads, which spend the OpenAI
 * key, and contributed labels, which fill the database, each have a daily total.
 *
 * Each use is a row in upstream_reads. Taking one is one statement, an insert that only happens
 * while fewer than `limit` were taken in the window, so two requests at the same moment can
 * never both take the last one.
 */

export const MINUTE_MS = 60_000;
export const DAY_MS = 86_400_000;

export type BudgetResult = { ok: true } | { ok: false; retryAfterSeconds: number };

export async function takeRead(db: D1Database, source: string, limit: number, now: number, windowMs = MINUTE_MS): Promise<BudgetResult> {
  const since = now - windowMs;
  const taken = await db
    .prepare(
      `INSERT INTO upstream_reads (source, at)
       SELECT ?1, ?2 WHERE (SELECT COUNT(*) FROM upstream_reads WHERE source = ?1 AND at > ?3) < ?4
       RETURNING at`,
    )
    .bind(source, now, since, limit)
    .first<{ at: number }>();
  if (taken) {
    // Keep the table small: uses older than the window no longer count.
    await db.prepare('DELETE FROM upstream_reads WHERE source = ?1 AND at <= ?2').bind(source, since).run();
    return { ok: true };
  }
  const oldest = await db
    .prepare('SELECT MIN(at) AS at FROM upstream_reads WHERE source = ?1 AND at > ?2')
    .bind(source, since)
    .first<{ at: number | null }>();
  const freeAt = (oldest?.at ?? now) + windowMs;
  return { ok: false, retryAfterSeconds: Math.max(1, Math.ceil((freeAt - now) / 1000)) };
}

/** A limit from a wrangler var: a whole number of zero or more, or `fallback` when it is not one. */
export function limitFrom(value: string | undefined, fallback: number): number {
  const n = Number(value);
  return value !== undefined && value.trim() !== '' && Number.isInteger(n) && n >= 0 ? n : fallback;
}
