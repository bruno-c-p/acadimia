/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { ConvexError } from "convex/values";
import { expect, test, vi } from "vitest";
import { api } from "../_generated/api";
import schema from "../schema";

vi.mock("@convex-dev/auth/server", async (original) => ({
  ...(await original<typeof import("@convex-dev/auth/server")>()),
  getAuthUserId: async (ctx: { auth: { getUserIdentity: () => Promise<{ subject: string } | null> } }) =>
    (await ctx.auth.getUserIdentity())?.subject ?? null,
}));

const modules = import.meta.glob(["../**/*.ts", "!../tests/**"]);
const DATE = "2026-12-07";

async function setup() {
  const t = convexTest(schema, modules);
  const [meId, otherId] = await t.run(async (ctx) => [await ctx.db.insert("users", {}), await ctx.db.insert("users", {})]);
  const me = t.withIdentity({ subject: meId });
  const other = t.withIdentity({ subject: otherId });
  const { groupId } = await me.mutation(api.groups.createSolo, { nickname: "Bruno" });
  return { t, me, other, groupId };
}

async function code(promise: Promise<unknown>) {
  try {
    await promise;
  } catch (error) {
    if (error instanceof ConvexError) return error.data;
    throw error;
  }
  return "NO_ERROR";
}

test("a solo group is one per person, and nobody can find or join it by code", async () => {
  const { t, me, other, groupId } = await setup();
  expect((await me.mutation(api.groups.createSolo, { nickname: "Bruno" })).groupId).toBe(groupId);
  const groups = await me.query(api.groups.mine, {});
  expect(groups).toEqual([expect.objectContaining({ groupId, solo: true, isAdmin: true })]);
  const groupCode = (await t.run((ctx) => ctx.db.get("groups", groupId)))!.code;
  expect(await other.query(api.groups.preview, { code: groupCode })).toBeNull();
  expect(await code(other.mutation(api.groups.join, { code: groupCode, nickname: "Intruso" }))).toBe("GROUP_NOT_FOUND");
});

test("alone, an exercise added is ready to log at once, and the day can be emptied", async () => {
  const { me, groupId } = await setup();
  const exerciseId = await me.mutation(api.workouts.addExercise, { groupId, date: DATE, name: "Supino", sets: 3 });
  const day = await me.query(api.workouts.forDate, { groupId, date: DATE });
  expect(day?.group.solo).toBe(true);
  expect(day?.workout?.status).toBe("published");
  await me.mutation(api.sets.save, { exerciseId, sets: [{ kg: 40, reps: 10 }] });
  await me.mutation(api.workouts.removeExercise, { exerciseId });
  expect((await me.query(api.workouts.forDate, { groupId, date: DATE }))?.exercises).toEqual([]);
});

test("importing creates logged days with totals, skips days already there, and only works in a solo group", async () => {
  const { me, other, groupId } = await setup();
  await me.mutation(api.workouts.addExercise, { groupId, date: "2026-12-04", name: "Leg press", sets: 3 });
  const days = [
    { date: "2026-12-03", exercises: [{ name: "Supino reto (barra)", sets: [{ kg: 60, reps: 10 }, { kg: 62.5, reps: 8 }] }, { name: "Crossover", sets: [{ kg: 20, reps: 12 }] }] },
    { date: "2026-12-04", exercises: [{ name: "Leg press", sets: [{ kg: 120, reps: 10 }] }] },
  ];
  expect(await me.mutation(api.imports.workouts, { groupId, days })).toEqual({ imported: 1, skipped: 1 });
  expect(await me.mutation(api.imports.workouts, { groupId, days })).toEqual({ imported: 0, skipped: 2 });

  const day = await me.query(api.workouts.forDate, { groupId, date: "2026-12-03" });
  expect(day?.workout?.status).toBe("published");
  expect(day?.exercises.map((e) => [e.name, e.sets])).toEqual([["Supino reto (barra)", 2], ["Crossover", 1]]);
  expect(day?.entries).toHaveLength(3);

  const profile = await me.query(api.profile.mine, { groupId, today: DATE });
  expect(profile?.days.find((d) => d.date === "2026-12-03")?.volume).toBe(60 * 10 + 62.5 * 8 + 20 * 12);
  expect(profile?.records.find((r) => r.name === "Supino reto (barra)")).toMatchObject({ kg: 62.5, reps: 8 });

  const { groupId: shared } = await other.mutation(api.groups.create, { name: "Galera", nickname: "Dani" });
  expect(await code(other.mutation(api.imports.workouts, { groupId: shared, days }))).toBe("NOT_SOLO");
  expect(await code(other.mutation(api.imports.workouts, { groupId, days }))).toBe("NOT_A_MEMBER");
});

test("a bad row stops the whole batch before anything is written", async () => {
  const { me, groupId } = await setup();
  const days = [
    { date: "2026-12-01", exercises: [{ name: "Remada", sets: [{ kg: 50, reps: 10 }] }] },
    { date: "2026-12-02", exercises: [{ name: "Remada", sets: [{ kg: 0, reps: 10 }] }] },
  ];
  expect(await code(me.mutation(api.imports.workouts, { groupId, days }))).toBe("BAD_KG");
  expect((await me.query(api.workouts.forDate, { groupId, date: "2026-12-01" }))?.workout).toBeNull();
});

test("removing the last exercise of a solo day removes the day, so it doesn't count as a workout", async () => {
  const { t, me, groupId } = await setup();
  const exerciseId = await me.mutation(api.workouts.addExercise, { groupId, date: DATE, name: "Supino", sets: 2 });
  await me.mutation(api.sets.save, { exerciseId, sets: [{ kg: 40, reps: 10 }] });
  await me.mutation(api.workouts.removeExercise, { exerciseId });
  expect((await me.query(api.profile.mine, { groupId, today: DATE }))?.days).toEqual([]);
  expect(await t.run(async (ctx) => [await ctx.db.query("workouts").collect(), await ctx.db.query("dayTotals").collect(), await ctx.db.query("workoutTotals").collect()])).toEqual([[], [], []]);
  expect((await me.query(api.ranking.totals, { groupId }))?.[0].volume).toBe(0);
});
