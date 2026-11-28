import { vi } from "vitest";
import {
  cleanAttempt, cleanAttemptId, reviewAttempt, reviewAttemptId, reviewCreatedAt, reviewLesson, reviewTestId,
} from "./review-lesson";

export const reviewOwnerId = "71c2af2c-28b7-49fc-9e43-adecb44844e1";
type Row = Record<string, unknown>;
type ErrorCode = { code: string };
type QueryResult = { data: Row | Row[] | null; error: ErrorCode | null };
const earlierAttempt = "earlier-attempt";
const currentLesson = "current-lesson";

function result(data: QueryResult["data"] = null, error: ErrorCode | null = null): QueryResult {
  return { data, error };
}

function field(row: Row, key: string): unknown {
  const [column, property] = key.split("->>");
  const value = row[column];
  if (!property) return value;
  return value && typeof value === "object" ? (value as Row)[property] : undefined;
}

/** Mock the PostgREST filters and uniqueness used by the review actions. */
export function reviewDatabase() {
  const earlier = reviewLesson("en", ["range", "mean"]);
  const current = reviewLesson("en");
  const missing: Record<string, string> = {};
  const tables: Record<string, Row[]> = {
    lesson_attempts: [
      { id: earlierAttempt, lesson_id: "earlier-lesson", created_at: "2026-11-10T12:00:00.000Z" },
      { id: reviewAttemptId, lesson_id: currentLesson, results: reviewAttempt, created_at: reviewCreatedAt },
      { id: cleanAttemptId, lesson_id: "clean-lesson", results: cleanAttempt, created_at: reviewCreatedAt },
    ],
    path_lessons: [
      {
        id: "earlier-lesson", sort_order: 1, step_id: "step", lang: "en",
        concepts: earlier.concepts, lesson_content: earlier,
      },
      {
        id: currentLesson, sort_order: 2, step_id: "step", lang: "en",
        concepts: current.concepts, lesson_content: current,
      },
      {
        id: "clean-lesson", sort_order: 1, step_id: "clean-step", lang: "en",
        concepts: current.concepts, lesson_content: current,
      },
    ],
    mentor_reviews: [{ attempt_id: earlierAttempt, weak_concepts: ["range", "mean"] }],
    review_tests: [{
      id: "earlier-review", attempt_id: earlierAttempt, results: {
        answers: [{
          concept: "mean", correct: true, questionId: "1-first", chosen: 2,
          answeredAt: "2026-11-11T12:00:00.000Z",
        }],
        evidence: "done",
      },
    }],
    skill_evidence: [],
  };

  for (const rows of Object.values(tables)) {
    for (const row of rows) row.user_id = reviewOwnerId;
  }
  const insertEvidence = vi.fn((items: Row[]) => {
    tables.skill_evidence.push(...structuredClone(items));
    return result();
  });

  function from(table: string) {
    const filters: ((row: Row) => boolean)[] = [];
    let write: ((rows: Row[]) => QueryResult) | undefined;
    function execute(one: boolean): QueryResult {
      if (missing[table]) return result(null, { code: missing[table] });
      const rows = tables[table].filter((row) => filters.every((filter) => filter(row)));
      return structuredClone(write ? write(rows) : result(one ? rows[0] ?? null : rows));
    }
    const query = {
      select: () => query,
      eq: (key: string, value: unknown) => {
        filters.push((row) => field(row, key) === value);
        return query;
      },
      is: (key: string, value: unknown) => query.eq(key, value),
      in: (key: string, values: unknown[]) => {
        filters.push((row) => values.includes(row[key]));
        return query;
      },
      order: () => query,
      returns: () => query,
      single: async () => execute(true),
      maybeSingle: async () => execute(true),
      then: (resolve: (value: QueryResult) => void) => resolve(execute(false)),
      insert: (value: Row | Row[]) => {
        write = () => {
          if (table === "skill_evidence" && Array.isArray(value)) return insertEvidence(value);
          const row = { ...value, id: reviewTestId, results: null, passed: false } as Row;
          if (tables[table].some(({ attempt_id }) => attempt_id === row.attempt_id)) {
            return result(null, { code: "23505" });
          }
          tables[table].push(structuredClone(row));
          return result(row);
        };
        return query;
      },
      update: (value: Row) => {
        write = (rows) => {
          if (!rows[0]) return result();
          Object.assign(rows[0], structuredClone(value));
          return result(rows[0]);
        };
        return query;
      },
      delete: () => {
        write = (rows) => {
          tables[table] = tables[table].filter((row) => !rows.includes(row));
          return result();
        };
        return query;
      },
    };
    return query;
  }
  return { from, tables, missing, insertEvidence };
}
