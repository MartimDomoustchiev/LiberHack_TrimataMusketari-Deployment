import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * A tiny in-memory stand-in for a Supabase client, for tests: no network, no database.
 * Each table answers every query with the configured `{ data, error }` (or throws), and every query's table and
 * filters are logged, so tests can check that only the user's own rows are asked for.
 */
export type FakeTable = { data?: unknown; error?: { code: string; message?: string } | null; throws?: boolean };
export type QueryLog = { table: string; op: string; filters: [string, unknown][]; payload?: unknown; columns?: string; limit?: number; order?: [string, boolean][] };

export function fakeSupabase(tables: Record<string, FakeTable | ((log: QueryLog) => FakeTable)>) {
  const log: QueryLog[] = [];
  const client = {
    from(table: string) {
      const entry: QueryLog = { table, op: "select", filters: [] };
      log.push(entry);
      const result = () => {
        const spec = tables[table];
        const t: FakeTable = typeof spec === "function" ? spec(entry) : (spec ?? { error: { code: "PGRST205" } });
        if (t.throws) return Promise.reject(new Error("network down"));
        return Promise.resolve({ data: t.data ?? null, error: t.error ?? null });
      };
      const b: Record<string, unknown> = {};
      const chain = (fn?: (...args: unknown[]) => void) => (...args: unknown[]) => {
        fn?.(...args);
        return b;
      };
      b.select = chain((columns) => {
        entry.columns = columns as string;
      });
      b.eq = chain((c, v) => entry.filters.push([c as string, v]));
      b.in = chain((c, v) => entry.filters.push([c as string, v]));
      b.is = chain((c, v) => entry.filters.push([c as string, v]));
      b.ilike = chain((c, v) => entry.filters.push([`${c as string}:ilike`, v]));
      b.not = chain((c, op, v) => entry.filters.push([`${c as string}:not.${op as string}`, v]));
      b.order = chain((c, o) => (entry.order = [...(entry.order ?? []), [c as string, (o as { ascending?: boolean } | undefined)?.ascending !== false]]));
      b.limit = chain((n) => (entry.limit = n as number));
      b.insert = chain((p) => {
        entry.op = "insert";
        entry.payload = p;
      });
      b.update = chain((p) => {
        entry.op = "update";
        entry.payload = p;
      });
      b.upsert = chain((p) => {
        entry.op = "upsert";
        entry.payload = p;
      });
      b.delete = chain(() => {
        entry.op = "delete";
      });
      b.maybeSingle = () => result();
      b.single = () => result();
      b.then = (onOk: (v: unknown) => unknown, onErr: (e: unknown) => unknown) => result().then(onOk, onErr);
      return b;
    },
  };
  return { client: client as unknown as SupabaseClient, log };
}
