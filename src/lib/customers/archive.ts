// Removed (archived) customers: customers.archived_at is set (migration 0031). They are hidden from the
// Customers list, dashboard counts and pickers, but kept for Reports.

type QueryResult = { error: { message?: string } | null };

/** True when the error only means migration 0031 has not been run yet (no archived_at column). */
export function missingArchiveColumn(error: { message?: string } | null | undefined): boolean {
  return !!error && /archived_at/i.test(String(error.message ?? ""));
}

/** Runs a customers query with the "not removed" filter; if the database has no archived_at column
 *  yet, runs it again without the filter so pages keep working before the migration. */
export async function notArchived<R extends QueryResult>(build: (hideRemoved: boolean) => PromiseLike<R>): Promise<R> {
  const r = await build(true);
  if (missingArchiveColumn(r.error)) return build(false);
  return r;
}
