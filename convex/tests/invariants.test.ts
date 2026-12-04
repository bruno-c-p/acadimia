// Static checks over the Convex source. These replace rules that used to live
// only in prose (README, comments), so a change that breaks them fails `npm test`.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "vitest";

const DIR = join(import.meta.dirname, "..");
const KINDS = ["query", "mutation", "action", "internalQuery", "internalMutation", "internalAction"] as const;
type Kind = (typeof KINDS)[number];
type Fn = { file: string; name: string; kind: Kind; body: string };

/** Drops comments so a commented-out call does not count. */
function stripComments(source: string) {
  return source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");
}

/** Every `export const name = kind({ ... })` in convex/*.ts, with its source up to the next top-level statement. */
function convexFunctions(): Fn[] {
  const fns: Fn[] = [];
  for (const file of readdirSync(DIR).filter((f) => f.endsWith(".ts"))) {
    const lines = readFileSync(join(DIR, file), "utf8").split("\n");
    for (let i = 0; i < lines.length; i++) {
      const match = /^export const (\w+) = (\w+)\(/.exec(lines[i]);
      if (match === null || !(KINDS as readonly string[]).includes(match[2])) continue;
      let end = i + 1;
      while (end < lines.length && !/^\S/.test(lines[end])) end++;
      fns.push({ file, name: match[1], kind: match[2] as Kind, body: stripComments(lines.slice(i, end + 1).join("\n")) });
    }
  }
  return fns;
}

const fns = convexFunctions();
const label = (fn: Fn) => `${fn.file.replace(/\.ts$/, "")}:${fn.name}`;

test("the scanner finds the Convex functions", () => {
  expect(fns.map(label)).toEqual(expect.arrayContaining(["sets:save", "workouts:publish", "ranking:totals", "totals:backfill"]));
});

describe("every public function checks who is calling", () => {
  // isGroupAdmin (lib.ts) and requireExerciseAdmin (workouts.ts) wrap the checks below; the test after the loop holds them to it.
  const AUTH = /\b(getAuthUserId|requireUser|requireMember|requireAdmin|isGroupAdmin|requireExerciseAdmin)\(/;
  for (const fn of fns.filter((fn) => fn.kind === "query" || fn.kind === "mutation" || fn.kind === "action")) {
    test(label(fn), () => {
      expect(AUTH.test(fn.body), `${label(fn)} is public but never checks who is calling`).toBe(true);
    });
  }
  test("the wrapper helpers check the caller themselves", () => {
    const helper = (file: string, name: string) => {
      const source = stripComments(readFileSync(join(DIR, file), "utf8"));
      const start = source.indexOf(`function ${name}(`);
      expect(start, `${name} not found in ${file}`).toBeGreaterThan(-1);
      return source.slice(start, source.indexOf("\n}\n", start));
    };
    expect(helper("lib.ts", "isGroupAdmin")).toMatch(/\bgetAuthUserId\(/);
    expect(helper("workouts.ts", "requireExerciseAdmin")).toMatch(/\brequireAdmin\(/);
  });
});

describe("whatever writes sets refreshes the stored day totals in the same function", () => {
  const WRITES_SETS = /ctx\.db\.(insert|patch|replace|delete)\(\s*"setEntries"/;
  const REFRESHES = /\b(refreshDayTotal|refreshWorkoutTotals)\(/;
  for (const fn of fns.filter((fn) => WRITES_SETS.test(fn.body))) {
    test(label(fn), () => {
      expect(REFRESHES.test(fn.body), `${label(fn)} writes setEntries without calling refreshDayTotal or refreshWorkoutTotals`).toBe(true);
    });
  }
});

test("only Convex functions write sets (no helper that could skip the refresh)", () => {
  const offenders: string[] = [];
  for (const file of readdirSync(DIR).filter((f) => f.endsWith(".ts"))) {
    const source = stripComments(readFileSync(join(DIR, file), "utf8"));
    const inFns = fns.filter((fn) => fn.file === file).reduce((n, fn) => n + (fn.body.match(/ctx\.db\.(insert|patch|replace|delete)\(\s*"setEntries"/g)?.length ?? 0), 0);
    const total = source.match(/ctx\.db\.(insert|patch|replace|delete)\(\s*"setEntries"/g)?.length ?? 0;
    if (total !== inFns) offenders.push(file);
  }
  expect(offenders, "move these setEntries writes into an exported Convex function that also refreshes totals").toEqual([]);
});
