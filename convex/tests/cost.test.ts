/// <reference types="vite/client" />
// Read cost of the queries the app keeps open, on a group with a year of history.
// Convex bills and rate-limits by documents and bytes read, and re-runs a query
// every time a document it read changes, so these numbers are what each phone pays.
import { convexTest } from "convex-test";
import { afterAll, beforeAll, expect, test, vi } from "vitest";
import { TransactionMetricsTracker } from "../../node_modules/convex-test/dist/transactionMetrics.js";
import { api, internal } from "../_generated/api";
import type { Id } from "../_generated/dataModel";
import schema from "../schema";

vi.mock("@convex-dev/auth/server", async (original) => ({
  ...(await original<typeof import("@convex-dev/auth/server")>()),
  getAuthUserId: async (ctx: { auth: { getUserIdentity: () => Promise<{ subject: string } | null> } }) =>
    (await ctx.auth.getUserIdentity())?.subject ?? null,
}));

const modules = import.meta.glob(["../**/*.ts", "!../tests/**"]);

const MEMBERS = 12;
const DAYS = 365;
const EXERCISES = ["Supino reto", "Agachamento", "Remada curvada", "Desenvolvimento", "Rosca direta", "Leg press", "Terra", "Puxada"];

const counters = { docs: 0, bytes: 0, ranges: 0 };
const proto = TransactionMetricsTracker.prototype as unknown as Record<string, (...args: number[]) => void>;
const original = { trackRead: proto.trackRead, trackIndexRange: proto.trackIndexRange };
proto.trackRead = function (this: unknown, size: number) {
  counters.docs++;
  counters.bytes += size;
  return original.trackRead.call(this, size);
};
proto.trackIndexRange = function (this: unknown) {
  counters.ranges++;
  return original.trackIndexRange.call(this);
};

function dateKey(daysAgo: number) {
  const d = new Date(Date.UTC(2026, 11, 4) - daysAgo * 86400000);
  return d.toISOString().slice(0, 10);
}
const TODAY = dateKey(0);
const WEEK = { from: dateKey(3), to: dateKey(-3) };

let t: ReturnType<typeof convexTest>;
let me: ReturnType<ReturnType<typeof convexTest>["withIdentity"]>;
let groupId: Id<"groups">;
let todayExercise: Id<"exercises">;

beforeAll(async () => {
  t = convexTest(schema, modules);
  const users = await t.run(async (ctx) => Promise.all(Array.from({ length: MEMBERS }, () => ctx.db.insert("users", {}))));
  me = t.withIdentity({ subject: users[0] });
  ({ groupId } = await me.mutation(api.groups.create, { name: "Os Marombas", nickname: "U0" }));
  await t.run(async (ctx) => {
    for (const [i, userId] of users.entries()) if (i > 0) await ctx.db.insert("members", { groupId, userId, nickname: `U${i}` });
    for (let ago = DAYS - 1; ago >= 0; ago--) {
      if (ago % 7 === 5 || ago % 7 === 6) continue; // weekends off
      const date = dateKey(ago);
      const workoutId = await ctx.db.insert("workouts", { groupId, date, status: "published" });
      for (let e = 0; e < 6; e++) {
        const name = EXERCISES[(ago + e) % EXERCISES.length];
        const exerciseId = await ctx.db.insert("exercises", { workoutId, name, sets: 4, order: e });
        if (ago === 0 && e === 0) todayExercise = exerciseId;
      }
    }
  });
  // Everyone logs most days. Written straight to the tables (the mutation is far
  // too slow in convex-test for 60k sets); the rollups match what totals.ts writes.
  await t.run(async (ctx) => {
    let seed = 7;
    const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const workouts = await ctx.db.query("workouts").collect();
    const allExercises = await ctx.db.query("exercises").collect();
    const allTime = new Map<Id<"users">, number>();
    for (const workout of workouts) {
      const exercises = allExercises.filter((exercise) => exercise.workoutId === workout._id);
      const volumes: number[] = [];
      for (const userId of users) {
        if (rand() < 0.2) continue;
        let volume = 0;
        const bests = [];
        for (const exercise of exercises) {
          let best = { kg: 0, reps: 0 };
          for (let setIndex = 0; setIndex < 4; setIndex++) {
            const kg = 20 + Math.round(rand() * 80);
            const reps = 8 + Math.round(rand() * 4);
            await ctx.db.insert("setEntries", { workoutId: workout._id, exerciseId: exercise._id, userId, setIndex, kg, reps });
            volume += kg * reps;
            if (kg > best.kg || (kg === best.kg && reps > best.reps)) best = { kg, reps };
          }
          bests.push({ exerciseId: exercise._id, name: exercise.name, ...best });
        }
        await ctx.db.insert("dayTotals", { groupId, date: workout.date, workoutId: workout._id, userId, volume, bests });
        volumes.push(volume);
        allTime.set(userId, (allTime.get(userId) ?? 0) + volume);
      }
      if (volumes.length > 0) await ctx.db.insert("workoutTotals", { groupId, date: workout.date, workoutId: workout._id, volumes: volumes.sort((a, b) => b - a) });
    }
    for (const [userId, volume] of allTime) await ctx.db.insert("memberTotals", { groupId, userId, volume });
  });
  expect((await t.query(internal.totals.checkMembers, {})).mismatches).toEqual([]);
}, 600_000);

type Row = { name: string; docs: number; kb: number; ranges: number; ms: number };
const rows: Row[] = [];

async function measure(name: string, run: () => Promise<unknown>) {
  await run(); // warm up
  Object.assign(counters, { docs: 0, bytes: 0, ranges: 0 });
  const start = performance.now();
  await run();
  const row = { name, docs: counters.docs, kb: Math.round(counters.bytes / 102.4) / 10, ranges: counters.ranges, ms: Math.round((performance.now() - start) * 10) / 10 };
  rows.push(row);
  return row;
}

afterAll(() => {
  console.log(`\nRead cost with ${MEMBERS} members and ${DAYS} days of history:`);
  console.table(rows);
});

test("Hoje: today's workout", async () => {
  await measure("workouts.forDate (Hoje)", () => me.query(api.workouts.forDate, { groupId, date: TODAY }));
});

test("Hoje: last loads", async () => {
  await measure("sets.lastLoads (Hoje)", () => me.query(api.sets.lastLoads, { groupId, date: TODAY }));
});

test("Ranking: week", async () => {
  await measure("ranking.totals semana", () => me.query(api.ranking.totals, { groupId, ...WEEK }));
});

// Budgets: a year of history must not make these grow with the number of days.
// Before the rollups, the all-time ranking read 2,820 documents (1.7 MB) and
// Perfil 4,129 documents (1.9 MB) in 1,324 separate lookups.
test("Ranking: all time reads one row per member", async () => {
  const row = await measure("ranking.totals geral", () => me.query(api.ranking.totals, { groupId }));
  expect(row.docs).toBeLessThanOrEqual(3 * MEMBERS);
});

test("Perfil reads only your own days and one summary per workout", async () => {
  const row = await measure("profile.mine (Perfil)", () => me.query(api.profile.mine, { groupId, today: TODAY }));
  expect(row.docs).toBeLessThanOrEqual(3 * DAYS);
  expect(row.ranges).toBeLessThan(10);
});

test("groups.mine", async () => {
  await measure("groups.mine", () => me.query(api.groups.mine, {}));
});

test("saving a set", async () => {
  const row = await measure("sets.save (mutation)", () => me.mutation(api.sets.save, { exerciseId: todayExercise, sets: [{ kg: 50, reps: 10 }] }));
  expect(row.docs).toBeLessThan(100);
});
