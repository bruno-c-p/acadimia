/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { ConvexError } from "convex/values";
import { expect, test, vi } from "vitest";
import { api, internal } from "../_generated/api";
import type { Id } from "../_generated/dataModel";
import schema from "../schema";

// Sessions live in the auth component, which these tests do not run. Here the
// identity's subject is the user id itself.
vi.mock("@convex-dev/auth/server", async (original) => ({
  ...(await original<typeof import("@convex-dev/auth/server")>()),
  getAuthUserId: async (ctx: { auth: { getUserIdentity: () => Promise<{ subject: string } | null> } }) =>
    (await ctx.auth.getUserIdentity())?.subject ?? null,
}));

const modules = import.meta.glob(["../**/*.ts", "!../tests/**"]);
const DATE = "2026-11-30";

async function setup() {
  const t = convexTest(schema, modules);
  const [adminId, friendId, strangerId] = await t.run(async (ctx) => [
    await ctx.db.insert("users", {}),
    await ctx.db.insert("users", {}),
    await ctx.db.insert("users", {}),
  ]);
  const as = (userId: Id<"users">) => t.withIdentity({ subject: userId });
  const admin = as(adminId);
  const friend = as(friendId);
  const stranger = as(strangerId);
  const { groupId, code } = await admin.mutation(api.groups.create, { name: "Os Monstros", nickname: "Rafa" });
  await friend.mutation(api.groups.join, { code: code.toLowerCase(), nickname: "Duda" });
  const [request] = await admin.query(api.groups.requests, { groupId });
  await admin.mutation(api.groups.answer, { requestId: request.requestId, accept: true });
  return { t, admin, friend, stranger, groupId, code };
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

test("joining twice only changes the nickname", async () => {
  const { friend, groupId, code: invite } = await setup();
  await friend.mutation(api.groups.join, { code: invite, nickname: "Dudinha" });
  const day = await friend.query(api.workouts.forDate, { groupId, date: DATE });
  expect(day?.members.map((member) => member.nickname).sort()).toEqual(["Dudinha", "Rafa"]);
  expect(await friend.query(api.groups.preview, { code: invite })).toEqual({ name: "Os Monstros", members: 2 });
});

test("a member can rename themselves in the group", async () => {
  const { friend, stranger, groupId } = await setup();
  expect(await friend.mutation(api.groups.rename, { groupId, nickname: "  Duda   Silva " })).toEqual({ nickname: "Duda Silva" });
  const day = await friend.query(api.workouts.forDate, { groupId, date: DATE });
  expect(day?.members.map((member) => member.nickname).sort()).toEqual(["Duda Silva", "Rafa"]);
  expect(await code(friend.mutation(api.groups.rename, { groupId, nickname: "   " }))).toBe("NAME_REQUIRED");
  expect(await code(friend.mutation(api.groups.rename, { groupId, nickname: "x".repeat(17) }))).toBe("NAME_TOO_LONG");
  expect(await code(stranger.mutation(api.groups.rename, { groupId, nickname: "Intruso" }))).toBe("NOT_A_MEMBER");
});

test("the code only asks to join; the admin decides", async () => {
  const { admin, friend, stranger, groupId, code: invite } = await setup();
  expect(await stranger.mutation(api.groups.join, { code: invite, nickname: "Caio" })).toEqual({ groupId, pending: true });
  await stranger.mutation(api.groups.join, { code: invite, nickname: "Caião" }); // asking again keeps one request
  expect(await stranger.query(api.workouts.forDate, { groupId, date: DATE })).toBeNull();
  expect(await stranger.query(api.groups.waiting, {})).toEqual([{ groupId, name: "Os Monstros" }]);

  expect(await friend.query(api.groups.requests, { groupId })).toEqual([]);
  const pending = await admin.query(api.groups.requests, { groupId });
  expect(pending.map((request) => request.nickname)).toEqual(["Caião"]);
  expect(await code(friend.mutation(api.groups.answer, { requestId: pending[0].requestId, accept: true }))).toBe("NOT_ADMIN");

  await admin.mutation(api.groups.answer, { requestId: pending[0].requestId, accept: false });
  expect(await stranger.query(api.groups.waiting, {})).toEqual([]);
  expect(await stranger.query(api.groups.mine, {})).toEqual([]);

  await stranger.mutation(api.groups.join, { code: invite, nickname: "Caio" });
  const [again] = await admin.query(api.groups.requests, { groupId });
  await admin.mutation(api.groups.answer, { requestId: again.requestId, accept: true });
  expect((await stranger.query(api.workouts.forDate, { groupId, date: DATE }))?.members).toHaveLength(3);

  await stranger.mutation(api.groups.join, { code: invite, nickname: "Tito" });
  await stranger.mutation(api.groups.cancelRequest, { groupId }); // already in: nothing to cancel, nickname changed
  expect(await admin.query(api.groups.requests, { groupId })).toEqual([]);
});

test("only the admin builds and publishes the workout", async () => {
  const { admin, friend, groupId } = await setup();
  expect(await code(friend.mutation(api.workouts.addExercise, { groupId, date: DATE, name: "Supino", sets: 3 }))).toBe("NOT_ADMIN");
  expect(await code(admin.mutation(api.workouts.publish, { groupId, date: DATE }))).toBe("WORKOUT_NOT_FOUND");
  await admin.mutation(api.workouts.addExercise, { groupId, date: DATE, name: "Supino", sets: 3 });
  expect(await code(friend.mutation(api.workouts.publish, { groupId, date: DATE }))).toBe("NOT_ADMIN");
  expect(await friend.query(api.workouts.planned, { groupId, from: DATE, to: DATE })).toEqual([]);
  expect(await admin.query(api.workouts.planned, { groupId, from: DATE, to: DATE })).toEqual([{ date: DATE, status: "draft" }]);
});

test("a draft is invisible to members until published", async () => {
  const { admin, friend, groupId } = await setup();
  const exerciseId = await admin.mutation(api.workouts.addExercise, { groupId, date: DATE, name: "Supino", sets: 2 });
  expect((await friend.query(api.workouts.forDate, { groupId, date: DATE }))?.workout).toBeNull();
  expect((await admin.query(api.workouts.forDate, { groupId, date: DATE }))?.workout?.status).toBe("draft");
  const sets = [{ kg: 50, reps: 10 }, { kg: 50, reps: 10 }];
  expect(await code(friend.mutation(api.sets.save, { exerciseId, sets }))).toBe("WORKOUT_NOT_PUBLISHED");
  await admin.mutation(api.workouts.publish, { groupId, date: DATE });
  expect((await friend.query(api.workouts.forDate, { groupId, date: DATE }))?.exercises).toHaveLength(1);
});

test("people outside the group see and save nothing", async () => {
  const { admin, stranger, groupId } = await setup();
  const exerciseId = await admin.mutation(api.workouts.addExercise, { groupId, date: DATE, name: "Supino", sets: 1 });
  await admin.mutation(api.workouts.publish, { groupId, date: DATE });
  expect(await stranger.query(api.workouts.forDate, { groupId, date: DATE })).toBeNull();
  expect(await stranger.query(api.ranking.totals, { groupId })).toBeNull();
  expect(await code(stranger.mutation(api.sets.save, { exerciseId, sets: [{ kg: 50, reps: 10 }] }))).toBe("NOT_A_MEMBER");
});

test("sets can be left undone, each one needs weight and reps, and saving again replaces", async () => {
  const { admin, friend, groupId } = await setup();
  const exerciseId = await admin.mutation(api.workouts.addExercise, { groupId, date: DATE, name: "Supino", sets: 3 });
  await admin.mutation(api.workouts.publish, { groupId, date: DATE });
  type Set = { kg: number; reps: number } | null;
  const save = (sets: Set[]) => code(friend.mutation(api.sets.save, { exerciseId, sets }));
  const mine = async () =>
    (await friend.query(api.workouts.forDate, { groupId, date: DATE }))?.entries
      .map((entry) => [entry.setIndex, entry.kg, entry.reps])
      .sort();

  expect(await save([{ kg: 0, reps: 10 }])).toBe("BAD_KG");
  expect(await save([{ kg: 50, reps: 2.5 }])).toBe("BAD_REPS");
  expect(await save([null, null, null, null])).toBe("TOO_MANY_SETS");

  // Only the first set done: the missing ones at the end count as undone.
  expect(await save([{ kg: 50, reps: 10 }])).toBe("NO_ERROR");
  expect(await mine()).toEqual([[0, 50, 10]]);

  // Skipping the middle set keeps the third in its place.
  expect(await save([{ kg: 60, reps: 10 }, null, { kg: 60, reps: 8 }])).toBe("NO_ERROR");
  expect(await save([{ kg: 60, reps: 10 }, null, { kg: 60, reps: 8 }])).toBe("NO_ERROR"); // the offline queue resends
  expect(await mine()).toEqual([[0, 60, 10], [2, 60, 8]]);

  // A set that was saved and is now blank is removed.
  expect(await save([null, null, { kg: 60, reps: 8 }])).toBe("NO_ERROR");
  expect(await mine()).toEqual([[2, 60, 8]]);
});

test("the cleanup deletes only 1 kg x 1 rep sets, and its dry run changes nothing", async () => {
  const { t, admin, friend, groupId } = await setup();
  const exerciseId = await admin.mutation(api.workouts.addExercise, { groupId, date: DATE, name: "Supino", sets: 4 });
  await admin.mutation(api.workouts.publish, { groupId, date: DATE });
  await friend.mutation(api.sets.save, { exerciseId, sets: [{ kg: 1, reps: 1 }, { kg: 50, reps: 5 }, { kg: 1, reps: 1 }, { kg: 0.5, reps: 1 }] });

  const dry = await t.mutation(internal.maintenance.clearBypassSets, { dryRun: true });
  expect(dry).toMatchObject({ totalRows: 4, rowsToDelete: 2, membersAffected: 1, exercisesPartlySkipped: 1, nearMissesLeftAlone: 1 });
  expect(await t.run((ctx) => ctx.db.query("setEntries").collect())).toHaveLength(4);

  await t.mutation(internal.maintenance.clearBypassSets, { dryRun: false });
  const left = await t.run((ctx) => ctx.db.query("setEntries").collect());
  expect(left.map((entry) => entry.setIndex).sort()).toEqual([1, 3]);
});

test("the ranking adds up published workouts in the period only", async () => {
  const { admin, friend, groupId } = await setup();
  const monday = await admin.mutation(api.workouts.addExercise, { groupId, date: DATE, name: "Supino", sets: 1 });
  await admin.mutation(api.workouts.publish, { groupId, date: DATE });
  const lastWeek = await admin.mutation(api.workouts.addExercise, { groupId, date: "2026-11-23", name: "Terra", sets: 1 });
  await admin.mutation(api.workouts.publish, { groupId, date: "2026-11-23" });
  await admin.mutation(api.workouts.addExercise, { groupId, date: "2026-12-01", name: "Rosca", sets: 1 }); // draft

  await friend.mutation(api.sets.save, { exerciseId: monday, sets: [{ kg: 50, reps: 10 }] });
  await friend.mutation(api.sets.save, { exerciseId: lastWeek, sets: [{ kg: 100, reps: 5 }] });
  await admin.mutation(api.sets.save, { exerciseId: monday, sets: [{ kg: 40, reps: 10 }] });

  const volumes = async (range: { from?: string; to?: string }) =>
    Object.fromEntries((await friend.query(api.ranking.totals, { groupId, ...range }))!.map((row) => [row.nickname, row.volume]));
  expect(await volumes({ from: "2026-11-30", to: "2026-12-06" })).toEqual({ Rafa: 400, Duda: 500 });
  expect(await volumes({})).toEqual({ Rafa: 400, Duda: 1000 });
});

test("removing an exercise removes its sets", async () => {
  const { t, admin, friend, groupId } = await setup();
  const exerciseId = await admin.mutation(api.workouts.addExercise, { groupId, date: DATE, name: "Supino", sets: 1 });
  await admin.mutation(api.workouts.publish, { groupId, date: DATE });
  await friend.mutation(api.sets.save, { exerciseId, sets: [{ kg: 50, reps: 10 }] });
  expect(await code(friend.mutation(api.workouts.removeExercise, { exerciseId }))).toBe("NOT_ADMIN");
  await admin.mutation(api.workouts.removeExercise, { exerciseId });
  expect(await t.run((ctx) => ctx.db.query("setEntries").collect())).toEqual([]);
});

test("profile: my days, places and records in the group", async () => {
  const { admin, friend, stranger, groupId } = await setup();
  const plan = async (date: string, name: string) => {
    const exerciseId = await admin.mutation(api.workouts.addExercise, { groupId, date, name, sets: 2 });
    await admin.mutation(api.workouts.publish, { groupId, date });
    return exerciseId;
  };
  const first = await plan("2026-11-30", "Supino");
  const second = await plan("2026-12-01", "supino");
  await plan("2026-12-05", "Agachamento"); // after "today": left out
  await friend.mutation(api.sets.save, { exerciseId: first, sets: [{ kg: 60, reps: 10 }, { kg: 70, reps: 8 }] });
  await admin.mutation(api.sets.save, { exerciseId: first, sets: [{ kg: 100, reps: 10 }] });
  await friend.mutation(api.sets.save, { exerciseId: second, sets: [{ kg: 70, reps: 10 }] });

  const profile = await friend.query(api.profile.mine, { groupId, today: "2026-12-02" });
  expect(profile?.nickname).toBe("Duda");
  expect(profile?.days).toEqual([
    { date: "2026-11-30", volume: 1160, position: 1, people: 2 },
    { date: "2026-12-01", volume: 700, position: 1, people: 1 },
  ]);
  expect(profile?.records).toEqual([{ name: "supino", kg: 70, reps: 10, date: "2026-12-01" }]);
  expect(await stranger.query(api.profile.mine, { groupId, today: "2026-12-02" })).toBeNull();
});

test("a member can leave; the admin must pass the admin first", async () => {
  const { admin, friend, stranger, groupId } = await setup();
  expect(await code(admin.mutation(api.groups.leave, { groupId }))).toBe("ADMIN_MUST_TRANSFER");
  expect(await code(stranger.mutation(api.groups.leave, { groupId }))).toBe("NOT_A_MEMBER");
  expect(await friend.mutation(api.groups.leave, { groupId })).toEqual({ deleted: false });
  expect(await friend.query(api.groups.mine, {})).toEqual([]);
  expect(await friend.query(api.workouts.forDate, { groupId, date: DATE })).toBeNull();
  expect((await admin.query(api.workouts.forDate, { groupId, date: DATE }))?.members.map((m) => m.nickname)).toEqual(["Rafa"]);
});

test("the last one out takes the group with them", async () => {
  const { t, admin, friend, groupId, code: invite } = await setup();
  const exerciseId = await admin.mutation(api.workouts.addExercise, { groupId, date: DATE, name: "Supino", sets: 1 });
  await admin.mutation(api.workouts.publish, { groupId, date: DATE });
  await friend.mutation(api.sets.save, { exerciseId, sets: [{ kg: 50, reps: 10 }] });
  await friend.mutation(api.groups.leave, { groupId });
  expect(await admin.mutation(api.groups.leave, { groupId })).toEqual({ deleted: true });
  const left = await t.run(async (ctx) => ({
    groups: (await ctx.db.query("groups").collect()).length,
    workouts: (await ctx.db.query("workouts").collect()).length,
    exercises: (await ctx.db.query("exercises").collect()).length,
    sets: (await ctx.db.query("setEntries").collect()).length,
  }));
  expect(left).toEqual({ groups: 0, workouts: 0, exercises: 0, sets: 0 });
  expect(await friend.query(api.groups.preview, { code: invite })).toBeNull();
});

test("the admin removes members and passes the admin", async () => {
  const { admin, friend, stranger, groupId, code: invite } = await setup();
  const [adminRow, friendRow] = await admin.query(api.workouts.forDate, { groupId, date: DATE }).then((day) => day!.members);
  expect(await code(friend.mutation(api.groups.removeMember, { groupId, userId: adminRow.userId }))).toBe("NOT_ADMIN");
  expect(await code(admin.mutation(api.groups.removeMember, { groupId, userId: adminRow.userId }))).toBe("CANNOT_REMOVE_SELF");
  expect(await code(friend.mutation(api.groups.transferAdmin, { groupId, userId: friendRow.userId }))).toBe("NOT_ADMIN");

  // A stranger is not a member, so neither action reaches them.
  await stranger.mutation(api.groups.join, { code: invite, nickname: "Caio" });
  const [request] = await admin.query(api.groups.requests, { groupId });
  await admin.mutation(api.groups.answer, { requestId: request.requestId, accept: true });
  const caio = (await admin.query(api.workouts.forDate, { groupId, date: DATE }))!.members.find((m) => m.nickname === "Caio")!;
  await admin.mutation(api.groups.removeMember, { groupId, userId: caio.userId });
  expect(await stranger.query(api.groups.mine, {})).toEqual([]);
  expect(await code(admin.mutation(api.groups.transferAdmin, { groupId, userId: caio.userId }))).toBe("MEMBER_NOT_FOUND");
  expect(await code(admin.mutation(api.groups.removeMember, { groupId, userId: caio.userId }))).toBe("MEMBER_NOT_FOUND");

  await admin.mutation(api.groups.transferAdmin, { groupId, userId: friendRow.userId });
  expect((await friend.query(api.groups.mine, {}))[0].isAdmin).toBe(true);
  expect((await admin.query(api.groups.mine, {}))[0].isAdmin).toBe(false);
  expect(await code(admin.mutation(api.workouts.addExercise, { groupId, date: DATE, name: "Supino", sets: 3 }))).toBe("NOT_ADMIN");
  // No longer admin, so the old admin can now leave.
  expect(await admin.mutation(api.groups.leave, { groupId })).toEqual({ deleted: false });
});
