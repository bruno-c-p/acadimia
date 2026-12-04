/// <reference types="vite/client" />
/**
 * Model-based property tests for the backend, each tied to bugs that shipped:
 * - PR #6: saving only some sets. A skipped set is not stored and never
 *   shifts the next one; saving again replaces (the offline queue resends).
 * - PR #19 (stale ranking): Ranking and Perfil read `dayTotals`, which must
 *   follow every change to the raw sets, or the ranking shows old numbers.
 * - PR #19 (backfill): the backfill must rebuild the totals from any state,
 *   and running it again changes nothing.
 * - PR #20: editing an exercise can't drop sets already logged.
 *
 * fast-check plays random sequences of saves, admin fixes, invalid saves,
 * exercise edits and removals against a model, and checks after every step.
 */
import { convexTest } from "convex-test";
import { ConvexError } from "convex/values";
import fc from "fast-check";
import { expect, test, vi } from "vitest";
import { api, internal } from "../_generated/api";
import type { Id } from "../_generated/dataModel";
import schema from "../schema";

vi.mock("@convex-dev/auth/server", async (original) => ({
  ...(await original<typeof import("@convex-dev/auth/server")>()),
  getAuthUserId: async (ctx: { auth: { getUserIdentity: () => Promise<{ subject: string } | null> } }) =>
    (await ctx.auth.getUserIdentity())?.subject ?? null,
}));

const modules = import.meta.glob(["../**/*.ts", "!../tests/**"]);
const DATES = ["2026-11-29", "2026-11-30"];
const SETS = 3;

type Set = { kg: number; reps: number } | null;
type Who = "admin" | "friend";

async function setup() {
  const t = convexTest(schema, modules);
  const [adminId, friendId] = await t.run(async (ctx) => [await ctx.db.insert("users", {}), await ctx.db.insert("users", {})]);
  const users = { admin: t.withIdentity({ subject: adminId }), friend: t.withIdentity({ subject: friendId }) };
  const ids = { admin: adminId, friend: friendId };
  const { groupId, code } = await users.admin.mutation(api.groups.create, { name: "Os Monstros", nickname: "Rafa" });
  await users.friend.mutation(api.groups.join, { code, nickname: "Duda" });
  const [request] = await users.admin.query(api.groups.requests, { groupId });
  await users.admin.mutation(api.groups.answer, { requestId: request.requestId, accept: true });
  const exercises: Id<"exercises">[] = [];
  for (const date of DATES) {
    for (const name of ["Supino", "Agachamento"]) {
      exercises.push(await users.admin.mutation(api.workouts.addExercise, { groupId, date, name, sets: SETS }));
    }
    await users.admin.mutation(api.workouts.publish, { groupId, date });
  }
  return { t, users, ids, groupId, exercises };
}

async function errorCode(promise: Promise<unknown>) {
  try {
    await promise;
    return null;
  } catch (error) {
    if (error instanceof ConvexError) return error.data as string;
    throw error;
  }
}

const set: fc.Arbitrary<Set> = fc.option(
  fc.record({ kg: fc.integer({ min: 1, max: 400 }).map((kg) => kg * 2.5), reps: fc.integer({ min: 1, max: 30 }) }),
  { nil: null, freq: 3 },
);
const sets = fc.array(set, { maxLength: SETS });

type Step =
  | { kind: "save"; who: Who; exercise: number; sets: Set[] }
  | { kind: "adminFixesFriend"; exercise: number; sets: Set[] }
  | { kind: "badSave"; who: Who; exercise: number; sets: Set[]; bad: "kg" | "reps" | "tooMany" }
  | { kind: "editSets"; exercise: number; count: number }
  | { kind: "remove"; exercise: number };

const who = fc.constantFrom<Who>("admin", "friend");
const exercise = fc.nat(3);
const step: fc.Arbitrary<Step> = fc.oneof(
  { arbitrary: fc.record({ kind: fc.constant("save" as const), who, exercise, sets }), weight: 6 },
  { arbitrary: fc.record({ kind: fc.constant("adminFixesFriend" as const), exercise, sets }), weight: 2 },
  { arbitrary: fc.record({ kind: fc.constant("badSave" as const), who, exercise, sets, bad: fc.constantFrom("kg" as const, "reps" as const, "tooMany" as const) }), weight: 1 },
  { arbitrary: fc.record({ kind: fc.constant("editSets" as const), exercise, count: fc.integer({ min: 1, max: 5 }) }), weight: 1 },
  { arbitrary: fc.record({ kind: fc.constant("remove" as const), exercise }), weight: 1 },
);

/** What the database should hold: exercises with their set count, and every stored set. */
type Model = { sets: Map<string, number>; entries: Map<string, { kg: number; reps: number }> };
const entryKey = (userId: string, exerciseId: string, setIndex: number) => `${userId}|${exerciseId}|${setIndex}`;

function applySave(model: Model, userId: string, exerciseId: string, saved: Set[]) {
  const count = model.sets.get(exerciseId)!;
  for (let setIndex = 0; setIndex < count; setIndex++) {
    const value = saved[setIndex] ?? null;
    if (value === null) model.entries.delete(entryKey(userId, exerciseId, setIndex));
    else model.entries.set(entryKey(userId, exerciseId, setIndex), value);
  }
}

async function run(env: Awaited<ReturnType<typeof setup>>, model: Model, current: Step) {
  const { users, ids, exercises } = env;
  const exerciseId = exercises[current.exercise];
  const exists = model.sets.has(exerciseId);
  if (current.kind === "save" || current.kind === "adminFixesFriend") {
    const caller = current.kind === "save" ? users[current.who] : users.admin;
    const target = current.kind === "save" ? ids[current.who] : ids.friend;
    const result = await errorCode(
      caller.mutation(api.sets.save, { exerciseId, sets: current.sets, ...(current.kind === "adminFixesFriend" ? { userId: ids.friend } : {}) }),
    );
    if (!exists) return expect(result).toBe("EXERCISE_NOT_FOUND");
    if (current.sets.length > model.sets.get(exerciseId)!) return expect(result).toBe("TOO_MANY_SETS");
    expect(result).toBeNull();
    applySave(model, target, exerciseId, current.sets);
  } else if (current.kind === "badSave") {
    const bad: Set[] =
      current.bad === "kg"
        ? [...current.sets, { kg: 0, reps: 10 }]
        : current.bad === "reps"
          ? [...current.sets, { kg: 50, reps: 2.5 }]
          : Array.from({ length: 11 }, () => null);
    const result = await errorCode(users[current.who].mutation(api.sets.save, { exerciseId, sets: bad }));
    expect(result).not.toBeNull(); // refused, and the model is unchanged: a refused save changes nothing
  } else if (current.kind === "editSets") {
    const result = await errorCode(users.admin.mutation(api.workouts.updateExercise, { exerciseId, name: "Supino", sets: current.count }));
    if (!exists) return expect(result).toBe("EXERCISE_NOT_FOUND");
    const highest = Math.max(-1, ...[...model.entries.keys()].filter((key) => key.split("|")[1] === exerciseId).map((key) => Number(key.split("|")[2])));
    if (current.count <= highest) return expect(result).toBe("SETS_ALREADY_LOGGED");
    expect(result).toBeNull();
    model.sets.set(exerciseId, current.count);
  } else {
    // Exercises come two per day (see setup): the last one left on a published day stays.
    const day = Math.floor(current.exercise / 2);
    const left = exercises.slice(day * 2, day * 2 + 2).filter((id) => model.sets.has(id)).length;
    if (exists && left === 1) return expect(await errorCode(users.admin.mutation(api.workouts.removeExercise, { exerciseId }))).toBe("LAST_EXERCISE");
    expect(await errorCode(users.admin.mutation(api.workouts.removeExercise, { exerciseId }))).toBeNull();
    model.sets.delete(exerciseId);
    for (const key of [...model.entries.keys()]) if (key.split("|")[1] === exerciseId) model.entries.delete(key);
  }
}

/** Everything the database says agrees with the model, and the stored totals with the raw sets. */
async function checkAgainst(env: Awaited<ReturnType<typeof setup>>, model: Model) {
  const { t, users, groupId } = env;
  const stored = await t.run(async (ctx) => (await ctx.db.query("setEntries").collect()).map((row) => [entryKey(row.userId, row.exerciseId, row.setIndex), { kg: row.kg, reps: row.reps }] as const));
  expect(new Map(stored)).toEqual(model.entries);
  expect(stored).toHaveLength(model.entries.size); // one row per set, no duplicates

  // No set is stored past the exercise's set count.
  for (const [key] of stored) expect(Number(key.split("|")[2])).toBeLessThan(model.sets.get(key.split("|")[1])!);

  // The stored totals match a fresh sum of the raw sets...
  expect((await t.query(internal.totals.check, {})).mismatches).toEqual([]);
  expect((await t.query(internal.totals.checkMembers, {})).mismatches).toEqual([]);
  // ...and the ranking the app shows is that sum.
  const expected = new Map<string, number>([[env.ids.admin, 0], [env.ids.friend, 0]]);
  for (const [key, value] of model.entries) expected.set(key.split("|")[0], expected.get(key.split("|")[0])! + value.kg * value.reps);
  const rows = (await users.friend.query(api.ranking.totals, { groupId }))!;
  expect(new Map(rows.map((row) => [row.userId as string, row.volume]))).toEqual(expected);
}

function freshModel(exercises: Id<"exercises">[]): Model {
  return { sets: new Map(exercises.map((id) => [id as string, SETS])), entries: new Map() };
}

test("stored sets follow every save by index, and the ranking totals never go stale", async () => {
  await fc.assert(
    fc.asyncProperty(fc.array(step, { minLength: 1, maxLength: 12 }), async (steps) => {
      const env = await setup();
      const model = freshModel(env.exercises);
      for (const current of steps) {
        await run(env, model, current);
        await checkAgainst(env, model);
      }
    }),
    { numRuns: 100 },
  );
});

test("saving the same sets twice is the same as saving them once (the offline queue resends)", async () => {
  await fc.assert(
    fc.asyncProperty(who, exercise, sets, sets, async (person, index, first, second) => {
      const env = await setup();
      const exerciseId = env.exercises[index];
      await env.users[person].mutation(api.sets.save, { exerciseId, sets: first });
      await env.users[person].mutation(api.sets.save, { exerciseId, sets: second });
      const once = await env.t.run(async (ctx) => (await ctx.db.query("setEntries").collect()).map(({ setIndex, kg, reps }) => ({ setIndex, kg, reps })));
      await env.users[person].mutation(api.sets.save, { exerciseId, sets: second });
      const twice = await env.t.run(async (ctx) => (await ctx.db.query("setEntries").collect()).map(({ setIndex, kg, reps }) => ({ setIndex, kg, reps })));
      expect(twice).toEqual(once);
    }),
    { numRuns: 30 },
  );
});

type Damage = { kind: "delete" | "wrongVolume" | "wrongBest"; at: number };
const damage: fc.Arbitrary<Damage> = fc.record({ kind: fc.constantFrom("delete" as const, "wrongVolume" as const, "wrongBest" as const), at: fc.nat(10) });

test("the backfill rebuilds the totals from any damage, and running it again changes nothing", async () => {
  await fc.assert(
    fc.asyncProperty(fc.array(step, { minLength: 1, maxLength: 10 }), fc.array(damage, { maxLength: 6 }), async (steps, damages) => {
      const env = await setup();
      const model = freshModel(env.exercises);
      for (const current of steps) await run(env, model, current);

      // Totals from before they existed, or broken by a bug: rows missing or wrong.
      await env.t.run(async (ctx) => {
        for (const hit of damages) {
          const rows = await ctx.db.query("dayTotals").collect();
          if (rows.length === 0) break;
          const row = rows[hit.at % rows.length];
          if (hit.kind === "delete") await ctx.db.delete("dayTotals", row._id);
          else if (hit.kind === "wrongVolume") await ctx.db.patch("dayTotals", row._id, { volume: row.volume + 1 });
          else await ctx.db.patch("dayTotals", row._id, { bests: row.bests.map((best) => ({ ...best, kg: best.kg + 1 })) });
        }
      });

      vi.useFakeTimers();
      try {
        await env.t.mutation(internal.totals.backfill, {});
        await env.t.finishAllScheduledFunctions(vi.runAllTimers);
      } finally {
        vi.useRealTimers();
      }
      await checkAgainst(env, model);

      const before = await env.t.run(async (ctx) => (await ctx.db.query("dayTotals").collect()).map(({ _creationTime: _c, ...row }) => row));
      await env.t.mutation(internal.totals.backfill, {});
      const after = await env.t.run(async (ctx) => (await ctx.db.query("dayTotals").collect()).map(({ _creationTime: _c, ...row }) => row));
      expect(after).toEqual(before);
    }),
    { numRuns: 30 },
  );
});
