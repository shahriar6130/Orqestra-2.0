import { describe, expect, it } from "vitest";
import { createClient } from "@/server/db";
import { DEFAULT_POLICY } from "@/lib/hr-policy";
import { loadCompileCases, type Reference } from "../../../evals/compile/cases";
import { seedCompileFixtures } from "../../../evals/compile/fixtures";
import { referenceIds } from "../../../evals/compile/reference";
import { buildWhere, matchingSubjectIds } from "./query";

const url = process.env.COMPILE_FIXTURE_TEST_DATABASE_URL;
if (url) {
  const parsed = new URL(url);
  if (!["localhost", "127.0.0.1", "::1", "[::1]"].includes(parsed.hostname) || !parsed.pathname.startsWith("/orqestra_eval")) {
    throw new Error("Compiler fixture tests require a dedicated local orqestra_eval database.");
  }
}

describe.skipIf(!url)("compiler evaluation fixtures", () => {
  it("compares each reference against a known match and excludes boundary or negative records", async () => {
    const client = createClient(url!);
    const rollback = new Error("ROLLBACK_FIXTURES");
    const now = new Date("2026-12-13T06:00:00.000Z");
    try {
      await expect(client.$transaction(async (tx) => {
        const fixtures = await seedCompileFixtures(tx, now);
        for (const [reference, id] of Object.entries(fixtures) as [Reference, string][]) {
          const item = loadCompileCases().find((entry) => entry.reference === reference)!;
          if (item.expected === "reject") throw new Error("Expected a reference spec");
          const actual = await matchingSubjectIds(tx, item.expected.source, buildWhere(item.expected, DEFAULT_POLICY, new Set(), now));
          const expected = await referenceIds(tx, reference, now, DEFAULT_POLICY, new Set());
          expect(expected, reference).toContain(id);
          expect(actual, reference).toEqual(expected);
          expect(actual, reference).toEqual([id]);
        }
        throw rollback;
      }, { timeout: 30_000 })).rejects.toBe(rollback);
    } finally { await client.$disconnect(); }
  });
});
