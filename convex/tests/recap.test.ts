/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { expect, test, vi } from "vitest";
import { api } from "../_generated/api";
import type { Id } from "../_generated/dataModel";
import schema from "../schema";

vi.mock("@convex-dev/auth/server", async (original) => ({
  ...(await original<typeof import("@convex-dev/auth/server")>()),
  getAuthUserId: async (ctx: { auth: { getUserIdentity: () => Promise<{ subject: string } | null> } }) =>
    (await ctx.auth.getUserIdentity())?.subject ?? null,
}));

const modules = import.meta.glob(["../**/*.ts", "!../tests/**"]);
const YEAR = { from: "2026-01-01", to: "2026-12-31" };

async function group() {
  const t = convexTest(schema, modules);
  const [adminId, friendId, strangerId] = await t.run(async (ctx) => [
    await ctx.db.insert("users", {}),
    await ctx.db.insert("users", {}),
    await ctx.db.insert("users", {}),
  ]);
  const as = (userId: Id<"users">) => t.withIdentity({ subject: userId });
  const [admin, friend, stranger] = [as(adminId), as(friendId), as(strangerId)];
  const { groupId, code } = await admin.mutation(api.groups.create, { name: "Os Marombas", nickname: "Nina" });
  await friend.mutation(api.groups.join, { code, nickname: "Dani" });
  const [request] = await admin.query(api.groups.requests, { groupId });
  await admin.mutation(api.groups.answer, { requestId: request.requestId, accept: true });

  async function day(date: string, plan: Record<string, { nina?: { kg: number; reps: number }[]; dani?: { kg: number; reps: number }[] }>, publish = true) {
    for (const [name, sets] of Object.entries(plan)) {
      const exerciseId = await admin.mutation(api.workouts.addExercise, { groupId, date, name, sets: 3 });
      if (publish) await admin.mutation(api.workouts.publish, { groupId, date });
      if (sets.nina) await admin.mutation(api.sets.save, { exerciseId, sets: sets.nina });
      if (sets.dani) await friend.mutation(api.sets.save, { exerciseId, sets: sets.dani });
    }
  }
  return { t, admin, friend, stranger, groupId, day };
}

test("the year recap adds up my volume, favorite exercise, heaviest lift, records and who trained most", async () => {
  const { admin, friend, stranger, groupId, day } = await group();
  await day("2025-12-20", { Supino: { nina: [{ kg: 40, reps: 10 }] } });
  await day("2026-03-02", { Supino: { nina: [{ kg: 40, reps: 8 }], dani: [{ kg: 30, reps: 10 }] }, Agachamento: { nina: [{ kg: 60, reps: 5 }] } });
  await day("2026-06-10", { "supino ": { nina: [{ kg: 45, reps: 8 }], dani: [{ kg: 32, reps: 10 }] } });
  await day("2026-11-30", { Supino: { nina: [{ kg: 50, reps: 5 }], dani: [{ kg: 34, reps: 10 }] }, Agachamento: { nina: [{ kg: 70, reps: 5 }] } });
  await day("2026-12-05", { Remada: { dani: [{ kg: 50, reps: 10 }] } });

  const mine = await admin.query(api.recap.get, { groupId, ...YEAR });
  expect(mine).toMatchObject({
    groupName: "Os Marombas",
    solo: false,
    volume: 320 + 300 + 360 + 250 + 350,
    days: 3,
    volumePosition: 1,
    favorite: { name: "Supino", days: 3 },
    heaviest: { name: "Agachamento", kg: 70, reps: 5, date: "2026-11-30" },
    records: 3,
    recordExercises: 2,
    bestDay: { date: "2026-03-02", volume: 620 },
    groupDays: 4,
  });
  expect(mine?.timeline.map((point) => point.date)).toEqual(["2026-03-02", "2026-06-10", "2026-11-30"]);
  expect(mine?.members).toEqual([
    { nickname: "Dani", isMe: false, days: 4, volume: 300 + 320 + 340 + 500 },
    { nickname: "Nina", isMe: true, days: 3, volume: 1580 },
  ]);
  expect(mine?.groupVolume).toBe(1580 + 1460);

  const hers = await friend.query(api.recap.get, { groupId, from: "2026-12-01", to: "2026-12-31" });
  expect(hers).toMatchObject({ days: 1, volume: 500, favorite: { name: "Remada", days: 1 }, records: 0, volumePosition: 1 });
  expect(hers?.members.map((member) => member.days)).toEqual([1, 0]);

  expect(await stranger.query(api.recap.get, { groupId, ...YEAR })).toBeNull();
  expect(await admin.query(api.recap.get, { groupId, from: "2026-12-31", to: "2026-01-01" })).toBeNull();
});

test("a month without workouts comes back empty and drafts don't count", async () => {
  const { t, admin, groupId, day } = await group();
  await day("2026-10-10", { Supino: { nina: [{ kg: 50, reps: 10 }] } });
  expect((await admin.query(api.recap.get, { groupId, from: "2026-10-01", to: "2026-10-31" }))?.volume).toBe(500);
  await t.run(async (ctx) => {
    for (const workout of await ctx.db.query("workouts").collect()) await ctx.db.patch("workouts", workout._id, { status: "draft" });
  });
  const empty = await admin.query(api.recap.get, { groupId, from: "2026-10-01", to: "2026-10-31" });
  expect(empty).toMatchObject({ volume: 0, days: 0, volumePosition: null, favorite: null, heaviest: null, records: 0, bestDay: null, groupVolume: 0 });
});

test("solo works the same, with the imported history counting as before", async () => {
  const t = convexTest(schema, modules);
  const meId = await t.run((ctx) => ctx.db.insert("users", {}));
  const me = t.withIdentity({ subject: meId });
  const { groupId } = await me.mutation(api.groups.createSolo, { nickname: "Bruno" });
  for (const [date, kg] of [["2026-01-05", 100], ["2026-01-12", 105], ["2026-01-19", 100]] as const) {
    const exerciseId = await me.mutation(api.workouts.addExercise, { groupId, date, name: "Terra", sets: 1 });
    await me.mutation(api.sets.save, { exerciseId, sets: [{ kg, reps: 3 }] });
  }
  const recap = await me.query(api.recap.get, { groupId, from: "2026-01-01", to: "2026-01-31" });
  expect(recap).toMatchObject({ solo: true, days: 3, volume: 915, records: 1, heaviest: { kg: 105, date: "2026-01-12" }, members: [{ nickname: "Bruno", isMe: true, days: 3 }] });
});

test("someone who left counts neither in the group's total nor in its ranking", async () => {
  const { admin, groupId, day } = await group();
  await day("2026-11-30", { Supino: { nina: [{ kg: 40, reps: 10 }], dani: [{ kg: 30, reps: 10 }] } });
  await day("2026-12-01", { Remada: { dani: [{ kg: 50, reps: 10 }] } });
  const dani = (await admin.query(api.workouts.forDate, { groupId, date: "2026-12-01" }))!.members.find((member) => !member.isMe)!.userId;
  await admin.mutation(api.groups.removeMember, { groupId, userId: dani });

  const recap = await admin.query(api.recap.get, { groupId, ...YEAR });
  expect(recap?.members.map((member) => member.nickname)).toEqual(["Nina"]);
  expect(recap).toMatchObject({ groupVolume: 400, groupDays: 1 });
});

test("rows saved before the per-person summary existed give the same recap", async () => {
  const { t, admin, friend, groupId, day } = await group();
  await day("2026-03-02", { Supino: { nina: [{ kg: 40, reps: 8 }], dani: [{ kg: 30, reps: 10 }] } });
  await day("2026-11-30", { Supino: { nina: [{ kg: 50, reps: 5 }], dani: [{ kg: 34, reps: 10 }] }, Agachamento: { nina: [{ kg: 70, reps: 5 }] } });
  const before = [await admin.query(api.recap.get, { groupId, ...YEAR }), await friend.query(api.recap.get, { groupId, ...YEAR })];

  await t.run(async (ctx) => {
    for (const row of await ctx.db.query("workoutTotals").collect()) {
      expect(row.people?.length).toBeGreaterThan(0);
      await ctx.db.replace("workoutTotals", row._id, { groupId: row.groupId, date: row.date, workoutId: row.workoutId, volumes: row.volumes });
    }
  });
  expect([await admin.query(api.recap.get, { groupId, ...YEAR }), await friend.query(api.recap.get, { groupId, ...YEAR })]).toEqual(before);
});
