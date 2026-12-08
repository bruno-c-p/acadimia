/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { expect, test, vi } from "vitest";
import { api } from "../_generated/api";
import schema from "../schema";

vi.mock("@convex-dev/auth/server", async (original) => ({
  ...(await original<typeof import("@convex-dev/auth/server")>()),
  getAuthUserId: async (ctx: { auth: { getUserIdentity: () => Promise<{ subject: string } | null> } }) =>
    (await ctx.auth.getUserIdentity())?.subject ?? null,
}));

const modules = import.meta.glob(["../**/*.ts", "!../tests/**"]);

async function setup() {
  const t = convexTest(schema, modules);
  const [meId, otherId] = await t.run(async (ctx) => [await ctx.db.insert("users", {}), await ctx.db.insert("users", {})]);
  const me = t.withIdentity({ subject: meId });
  const other = t.withIdentity({ subject: otherId });
  const { groupId } = await me.mutation(api.groups.createSolo, { nickname: "Bruno" });
  async function log(date: string, name: string, sets: { kg: number; reps: number }[]) {
    const exerciseId = await me.mutation(api.workouts.addExercise, { groupId, date, name, sets: Math.max(1, sets.length) });
    await me.mutation(api.sets.save, { exerciseId, sets });
    return exerciseId;
  }
  return { me, other, groupId, log };
}

test("an exercise's history has one point per day with its heaviest set, matched by name regardless of accents and case", async () => {
  const { me, groupId, log } = await setup();
  await log("2026-11-01", "Supino reto", [{ kg: 40, reps: 10 }, { kg: 50, reps: 6 }]);
  await log("2026-11-05", "supino  RETO", [{ kg: 50, reps: 8 }]);
  await log("2026-11-05", "Agachamento", [{ kg: 80, reps: 5 }]);
  await log("2026-11-09", "Supíno reto", [{ kg: 47.5, reps: 10 }, { kg: 47.5, reps: 9 }]);

  const history = await me.query(api.history.exercise, { groupId, name: "Supino Reto", today: "2026-12-01" });
  expect(history?.name).toBe("Supíno reto");
  expect(history?.points).toEqual([
    { date: "2026-11-01", kg: 50, reps: 6 },
    { date: "2026-11-05", kg: 50, reps: 8 },
    { date: "2026-11-09", kg: 47.5, reps: 10 },
  ]);
  expect(history?.record).toEqual({ date: "2026-11-05", kg: 50, reps: 8 });
  expect(history?.sessions.map((session) => session.date)).toEqual(["2026-11-09", "2026-11-05", "2026-11-01"]);
  expect(history?.sessions[0]).toEqual({ date: "2026-11-09", volume: 902.5, sets: [{ kg: 47.5, reps: 10 }, { kg: 47.5, reps: 9 }] });
});

test("days after today stay out of the history", async () => {
  const { me, groupId, log } = await setup();
  await log("2026-11-01", "Remada", [{ kg: 30, reps: 10 }]);
  await log("2026-11-20", "Remada", [{ kg: 35, reps: 10 }]);
  const history = await me.query(api.history.exercise, { groupId, name: "Remada", today: "2026-11-10" });
  expect(history?.points.map((point) => point.date)).toEqual(["2026-11-01"]);
});

test("records for today's exercises come only from earlier days", async () => {
  const { me, groupId, log } = await setup();
  await log("2026-11-01", "Supino", [{ kg: 60, reps: 8 }]);
  await log("2026-11-03", "Supino", [{ kg: 60, reps: 10 }]);
  const todayId = await log("2026-11-05", "supino", [{ kg: 100, reps: 1 }]);
  await me.mutation(api.workouts.addExercise, { groupId, date: "2026-11-05", name: "Rosca", sets: 3 });

  expect(await me.query(api.history.records, { groupId, date: "2026-11-05" })).toEqual([
    { exerciseId: todayId, date: "2026-11-03", kg: 60, reps: 10 },
  ]);
  expect(await me.query(api.history.records, { groupId, date: "2026-11-30" })).toEqual([]);
});

test("someone outside the group sees nothing", async () => {
  const { other, groupId, log } = await setup();
  await log("2026-11-01", "Supino", [{ kg: 60, reps: 8 }]);
  expect(await other.query(api.history.exercise, { groupId, name: "Supino", today: "2026-12-01" })).toBeNull();
  expect(await other.query(api.history.records, { groupId, date: "2026-11-01" })).toEqual([]);
});
