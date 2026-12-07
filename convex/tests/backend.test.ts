/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { ConvexError } from "convex/values";
import { expect, test, vi } from "vitest";
import { api, internal } from "../_generated/api";
import type { Id } from "../_generated/dataModel";
import schema from "../schema";
import { dayStandings } from "../../src/lib/score";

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
  const { groupId, code } = await admin.mutation(api.groups.create, { name: "Os Marombas", nickname: "Nina" });
  await friend.mutation(api.groups.join, { code: code.toLowerCase(), nickname: "Dani" });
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
  await friend.mutation(api.groups.join, { code: invite, nickname: "Danizinha" });
  const day = await friend.query(api.workouts.forDate, { groupId, date: DATE });
  expect(day?.members.map((member) => member.nickname).sort()).toEqual(["Danizinha", "Nina"]);
  expect(await friend.query(api.groups.preview, { code: invite })).toEqual({ name: "Os Marombas", members: 2 });
});

test("a member can rename themselves in the group", async () => {
  const { friend, stranger, groupId } = await setup();
  expect(await friend.mutation(api.groups.rename, { groupId, nickname: "  Dani   Souza " })).toEqual({ nickname: "Dani Souza" });
  const day = await friend.query(api.workouts.forDate, { groupId, date: DATE });
  expect(day?.members.map((member) => member.nickname).sort()).toEqual(["Dani Souza", "Nina"]);
  expect(await code(friend.mutation(api.groups.rename, { groupId, nickname: "   " }))).toBe("NAME_REQUIRED");
  expect(await code(friend.mutation(api.groups.rename, { groupId, nickname: "x".repeat(17) }))).toBe("NAME_TOO_LONG");
  expect(await code(stranger.mutation(api.groups.rename, { groupId, nickname: "Intruso" }))).toBe("NOT_A_MEMBER");
});

test("the code only asks to join; the admin decides", async () => {
  const { admin, friend, stranger, groupId, code: invite } = await setup();
  expect(await stranger.mutation(api.groups.join, { code: invite, nickname: "Beto" })).toEqual({ groupId, pending: true });
  await stranger.mutation(api.groups.join, { code: invite, nickname: "Betão" }); // asking again keeps one request
  expect(await stranger.query(api.workouts.forDate, { groupId, date: DATE })).toBeNull();
  expect(await stranger.query(api.groups.waiting, {})).toEqual([{ groupId, name: "Os Marombas" }]);

  expect(await friend.query(api.groups.requests, { groupId })).toEqual([]);
  const pending = await admin.query(api.groups.requests, { groupId });
  expect(pending.map((request) => request.nickname)).toEqual(["Betão"]);
  expect(await code(friend.mutation(api.groups.answer, { requestId: pending[0].requestId, accept: true }))).toBe("NOT_ADMIN");

  await admin.mutation(api.groups.answer, { requestId: pending[0].requestId, accept: false });
  expect(await stranger.query(api.groups.waiting, {})).toEqual([]);
  expect(await stranger.query(api.groups.mine, {})).toEqual([]);

  await stranger.mutation(api.groups.join, { code: invite, nickname: "Beto" });
  const [again] = await admin.query(api.groups.requests, { groupId });
  await admin.mutation(api.groups.answer, { requestId: again.requestId, accept: true });
  expect((await stranger.query(api.workouts.forDate, { groupId, date: DATE }))?.members).toHaveLength(3);

  await stranger.mutation(api.groups.join, { code: invite, nickname: "Zeca" });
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

test("a member fixes their own sets from a past day; only the admin fixes someone else's", async () => {
  const { t, admin, friend, stranger, groupId, code: invite } = await setup();
  const lastWeek = "2026-11-23";
  const exerciseId = await admin.mutation(api.workouts.addExercise, { groupId, date: lastWeek, name: "Supino", sets: 2 });
  await admin.mutation(api.workouts.publish, { groupId, date: lastWeek });
  const entries = async () =>
    (await admin.query(api.workouts.forDate, { groupId, date: lastWeek }))?.entries
      .map((entry) => [entry.userId, entry.setIndex, entry.kg, entry.reps])
      .sort();
  const friendId = (await friend.query(api.workouts.forDate, { groupId, date: lastWeek }))!.members.find((member) => member.isMe)!.userId;
  const adminId = (await admin.query(api.workouts.forDate, { groupId, date: lastWeek }))!.members.find((member) => member.isMe)!.userId;

  // Typo on the day, fixed days later by the person themselves.
  await friend.mutation(api.sets.save, { exerciseId, sets: [{ kg: 500, reps: 10 }, { kg: 50, reps: 10 }] });
  await friend.mutation(api.sets.save, { exerciseId, sets: [{ kg: 50, reps: 10 }, { kg: 50, reps: 10 }] });
  // Passing your own id is the same as leaving it out.
  await friend.mutation(api.sets.save, { exerciseId, userId: friendId, sets: [{ kg: 55, reps: 10 }, { kg: 50, reps: 10 }] });
  expect(await entries()).toEqual([[friendId, 0, 55, 10], [friendId, 1, 50, 10]]);

  // A member can't touch anyone else's sets.
  expect(await code(friend.mutation(api.sets.save, { exerciseId, userId: adminId, sets: [{ kg: 1, reps: 1 }] }))).toBe("NOT_ADMIN");

  // The admin corrects one set and clears the other.
  await admin.mutation(api.sets.save, { exerciseId, userId: friendId, sets: [{ kg: 52.5, reps: 10 }, null] });
  expect(await entries()).toEqual([[friendId, 0, 52.5, 10]]);
  expect(await code(admin.mutation(api.sets.save, { exerciseId, userId: friendId, sets: [{ kg: 0, reps: 10 }] }))).toBe("BAD_KG");

  // Only people in the group: someone who just asked to join doesn't count.
  await stranger.mutation(api.groups.join, { code: invite, nickname: "Beto" });
  const strangerId = await t.run(async (ctx) => (await ctx.db.query("joinRequests").first())!.userId);
  expect(await code(admin.mutation(api.sets.save, { exerciseId, userId: strangerId, sets: [{ kg: 50, reps: 10 }] }))).toBe("MEMBER_NOT_FOUND");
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
  expect(await volumes({ from: "2026-11-30", to: "2026-12-06" })).toEqual({ Nina: 400, Dani: 500 });
  expect(await volumes({})).toEqual({ Nina: 400, Dani: 1000 });
});

test("removing an exercise removes its sets", async () => {
  const { t, admin, friend, groupId } = await setup();
  const exerciseId = await admin.mutation(api.workouts.addExercise, { groupId, date: DATE, name: "Supino", sets: 1 });
  const other = await admin.mutation(api.workouts.addExercise, { groupId, date: DATE, name: "Remada", sets: 1 });
  await admin.mutation(api.workouts.publish, { groupId, date: DATE });
  await friend.mutation(api.sets.save, { exerciseId, sets: [{ kg: 50, reps: 10 }] });
  expect(await code(friend.mutation(api.workouts.removeExercise, { exerciseId }))).toBe("NOT_ADMIN");
  await admin.mutation(api.workouts.removeExercise, { exerciseId });
  expect(await t.run((ctx) => ctx.db.query("setEntries").collect())).toEqual([]);
  // A published workout never ends up empty: the last exercise stays.
  expect(await code(admin.mutation(api.workouts.removeExercise, { exerciseId: other }))).toBe("LAST_EXERCISE");
});

test("a draft can lose all its exercises", async () => {
  const { admin, groupId } = await setup();
  const exerciseId = await admin.mutation(api.workouts.addExercise, { groupId, date: DATE, name: "Supino", sets: 1 });
  expect(await code(admin.mutation(api.workouts.removeExercise, { exerciseId }))).toBe("NO_ERROR");
});

test("editing an exercise keeps its sets and can't drop sets already logged", async () => {
  const { t, admin, friend, groupId } = await setup();
  const exerciseId = await admin.mutation(api.workouts.addExercise, { groupId, date: DATE, name: "Supno", sets: 3 });
  await admin.mutation(api.workouts.publish, { groupId, date: DATE });
  await friend.mutation(api.sets.save, { exerciseId, sets: [{ kg: 50, reps: 10 }, { kg: 50, reps: 8 }] });

  expect(await code(friend.mutation(api.workouts.updateExercise, { exerciseId, name: "Supino", sets: 3 }))).toBe("NOT_ADMIN");
  await admin.mutation(api.workouts.updateExercise, { exerciseId, name: "  Supino   reto ", sets: 4 });
  expect(await code(admin.mutation(api.workouts.updateExercise, { exerciseId, name: "Supino reto", sets: 1 }))).toBe("SETS_ALREADY_LOGGED");
  await admin.mutation(api.workouts.updateExercise, { exerciseId, name: "Supino reto", sets: 2 });

  const day = await friend.query(api.workouts.forDate, { groupId, date: DATE });
  expect(day?.exercises).toEqual([{ exerciseId, name: "Supino reto", sets: 2 }]);
  expect((await t.run((ctx) => ctx.db.query("setEntries").collect())).length).toBe(2);
});

test("the admin reorders exercises with up and down", async () => {
  const { admin, friend, groupId } = await setup();
  const a = await admin.mutation(api.workouts.addExercise, { groupId, date: DATE, name: "A", sets: 3 });
  await admin.mutation(api.workouts.addExercise, { groupId, date: DATE, name: "B", sets: 3 });
  const c = await admin.mutation(api.workouts.addExercise, { groupId, date: DATE, name: "C", sets: 3 });
  const names = async () => (await admin.query(api.workouts.forDate, { groupId, date: DATE }))?.exercises.map((e) => e.name);

  await admin.mutation(api.workouts.moveExercise, { exerciseId: c, direction: "up" });
  expect(await names()).toEqual(["A", "C", "B"]);
  await admin.mutation(api.workouts.moveExercise, { exerciseId: a, direction: "down" });
  expect(await names()).toEqual(["C", "A", "B"]);
  await admin.mutation(api.workouts.moveExercise, { exerciseId: c, direction: "up" }); // already first
  expect(await names()).toEqual(["C", "A", "B"]);
  expect(await code(friend.mutation(api.workouts.moveExercise, { exerciseId: a, direction: "up" }))).toBe("NOT_ADMIN");
});

test("copying another day brings its exercises but nobody's sets", async () => {
  const { t, admin, friend, groupId } = await setup();
  const before = "2026-11-27";
  const supino = await admin.mutation(api.workouts.addExercise, { groupId, date: before, name: "Supino", sets: 4 });
  await admin.mutation(api.workouts.addExercise, { groupId, date: before, name: "Remada", sets: 3 });
  await admin.mutation(api.workouts.publish, { groupId, date: before });
  await friend.mutation(api.sets.save, { exerciseId: supino, sets: [{ kg: 50, reps: 10 }] });
  await admin.mutation(api.workouts.addExercise, { groupId, date: DATE, name: "Agachamento", sets: 5 });

  expect(await friend.query(api.workouts.recent, { groupId, before: DATE })).toEqual([]);
  expect(await admin.query(api.workouts.recent, { groupId, before: DATE })).toEqual([
    { date: before, exercises: [{ name: "Supino", sets: 4 }, { name: "Remada", sets: 3 }] },
  ]);
  expect(await code(friend.mutation(api.workouts.copyFrom, { groupId, date: DATE, fromDate: before }))).toBe("NOT_ADMIN");
  expect(await admin.mutation(api.workouts.copyFrom, { groupId, date: DATE, fromDate: before })).toBe(2);

  const day = await admin.query(api.workouts.forDate, { groupId, date: DATE });
  expect(day?.workout?.status).toBe("draft");
  expect(day?.exercises.map((e) => `${e.name} ${e.sets}`)).toEqual(["Agachamento 5", "Supino 4", "Remada 3"]);
  expect(day?.entries).toEqual([]);
  expect((await t.run((ctx) => ctx.db.query("setEntries").collect())).length).toBe(1);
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
  expect(profile?.nickname).toBe("Dani");
  expect(profile?.days).toEqual([
    { date: "2026-11-30", volume: 1160, position: 1, people: 2 },
    { date: "2026-12-01", volume: 700, position: 1, people: 1 },
  ]);
  expect(profile?.records).toEqual([{ name: "supino", kg: 70, reps: 10, date: "2026-12-01" }]);
  expect(await stranger.query(api.profile.mine, { groupId, today: "2026-12-02" })).toBeNull();
});

test("profile: the same exercise typed with or without accents is one record; people who left don't take places", async () => {
  const { admin, friend, groupId } = await setup();
  const plan = async (date: string, name: string) => {
    const exerciseId = await admin.mutation(api.workouts.addExercise, { groupId, date, name, sets: 1 });
    await admin.mutation(api.workouts.publish, { groupId, date });
    return exerciseId;
  };
  const first = await plan("2026-11-30", "Elevação lateral");
  const second = await plan("2026-12-01", "elevacao lateral");
  await admin.mutation(api.sets.save, { exerciseId: first, sets: [{ kg: 10, reps: 12 }] });
  await admin.mutation(api.sets.save, { exerciseId: second, sets: [{ kg: 12, reps: 10 }] });
  await friend.mutation(api.sets.save, { exerciseId: first, sets: [{ kg: 50, reps: 12 }] });
  await friend.mutation(api.groups.leave, { groupId });

  const profile = await admin.query(api.profile.mine, { groupId, today: "2026-12-02" });
  expect(profile?.records).toEqual([{ name: "elevacao lateral", kg: 12, reps: 10, date: "2026-12-01" }]);
  // Dani moved more on the 30th but is out of the group: the day's board says 1st of 1, and so does Perfil.
  expect(profile?.days[0]).toEqual({ date: "2026-11-30", volume: 120, position: 1, people: 1 });
});

test("stored day totals follow every save, edit and removal, and the backfill rebuilds them", async () => {
  const { t, admin, friend, groupId } = await setup();
  const supino = await admin.mutation(api.workouts.addExercise, { groupId, date: DATE, name: "Supino", sets: 3 });
  const remada = await admin.mutation(api.workouts.addExercise, { groupId, date: DATE, name: "Remada", sets: 2 });
  await admin.mutation(api.workouts.publish, { groupId, date: DATE });
  const ranking = async () =>
    Object.fromEntries((await friend.query(api.ranking.totals, { groupId }))!.map((row) => [row.nickname, row.volume]));

  await friend.mutation(api.sets.save, { exerciseId: supino, sets: [{ kg: 60, reps: 10 }, { kg: 62.5, reps: 8 }] });
  await friend.mutation(api.sets.save, { exerciseId: remada, sets: [{ kg: 40, reps: 12 }] });
  await admin.mutation(api.sets.save, { exerciseId: supino, sets: [{ kg: 80, reps: 5 }] });
  expect(await ranking()).toEqual({ Dani: 600 + 500 + 480, Nina: 400 });

  // Editing a set and blanking another.
  await friend.mutation(api.sets.save, { exerciseId: supino, sets: [{ kg: 70, reps: 10 }, null] });
  expect(await ranking()).toEqual({ Dani: 700 + 480, Nina: 400 });

  // Removing an exercise takes its volume out of everyone's total.
  await admin.mutation(api.workouts.removeExercise, { exerciseId: remada });
  expect(await ranking()).toEqual({ Dani: 700, Nina: 400 });

  // Blanking everything leaves no row at all.
  await admin.mutation(api.sets.save, { exerciseId: supino, sets: [] });
  expect(await ranking()).toEqual({ Dani: 700, Nina: 0 });
  expect(await t.run((ctx) => ctx.db.query("dayTotals").collect())).toHaveLength(1);
  expect((await t.query(internal.totals.check, {})).mismatches).toEqual([]);

  // Data from before the totals existed: the check spots it, the backfill fixes it.
  const before = await friend.query(api.profile.mine, { groupId, today: DATE });
  await t.run(async (ctx) => {
    for (const row of await ctx.db.query("dayTotals").collect()) await ctx.db.delete("dayTotals", row._id);
  });
  // The missing day row, and the workout summary that no longer matches it.
  expect((await t.query(internal.totals.check, {})).mismatches).toHaveLength(2);
  vi.useFakeTimers();
  expect(await t.mutation(internal.totals.backfill, {})).toEqual({ workouts: 1, done: true });
  await t.finishAllScheduledFunctions(vi.runAllTimers);
  vi.useRealTimers();
  expect((await t.query(internal.totals.check, {})).mismatches).toEqual([]);
  expect((await t.query(internal.totals.checkMembers, {})).mismatches).toEqual([]);
  expect(await ranking()).toEqual({ Dani: 700, Nina: 0 });
  expect(await friend.query(api.profile.mine, { groupId, today: DATE })).toEqual(before);
});

test("the backfill walks every page of workouts", async () => {
  const { t, admin, friend, groupId } = await setup();
  for (let day = 1; day <= 25; day++) {
    const date = `2026-10-${String(day).padStart(2, "0")}`;
    const exerciseId = await admin.mutation(api.workouts.addExercise, { groupId, date, name: "Supino", sets: 1 });
    await admin.mutation(api.workouts.publish, { groupId, date });
    await friend.mutation(api.sets.save, { exerciseId, sets: [{ kg: day, reps: 10 }] });
  }
  await t.run(async (ctx) => {
    for (const row of await ctx.db.query("dayTotals").collect()) await ctx.db.delete("dayTotals", row._id);
  });
  vi.useFakeTimers();
  await t.mutation(internal.totals.backfill, {});
  await t.finishAllScheduledFunctions(vi.runAllTimers);
  vi.useRealTimers();
  expect(await t.run((ctx) => ctx.db.query("dayTotals").collect())).toHaveLength(25);
  const rows = await friend.query(api.ranking.totals, { groupId });
  expect(rows?.find((row) => row.nickname === "Dani")?.volume).toBe(10 * (25 * 26) / 2);
  expect((await t.query(internal.totals.checkMembers, {})).mismatches).toEqual([]);
});

test("Perfil shows a renamed exercise's record under the new name", async () => {
  const { admin, friend, groupId } = await setup();
  const exerciseId = await admin.mutation(api.workouts.addExercise, { groupId, date: DATE, name: "Supino", sets: 2 });
  await admin.mutation(api.workouts.publish, { groupId, date: DATE });
  await friend.mutation(api.sets.save, { exerciseId, sets: [{ kg: 60, reps: 8 }, { kg: 70, reps: 5 }] });
  await admin.mutation(api.workouts.updateExercise, { exerciseId, name: "Supino reto", sets: 2 });
  const profile = await friend.query(api.profile.mine, { groupId, today: DATE });
  expect(profile?.records).toEqual([{ name: "Supino reto", kg: 70, reps: 5, date: DATE }]);
  expect(profile?.days).toEqual([{ date: DATE, volume: 60 * 8 + 70 * 5, position: 1, people: 1 }]);
});

test("a member can leave; the admin must pass the admin first", async () => {
  const { admin, friend, stranger, groupId } = await setup();
  expect(await code(admin.mutation(api.groups.leave, { groupId }))).toBe("ADMIN_MUST_TRANSFER");
  expect(await code(stranger.mutation(api.groups.leave, { groupId }))).toBe("NOT_A_MEMBER");
  expect(await friend.mutation(api.groups.leave, { groupId })).toEqual({ deleted: false });
  expect(await friend.query(api.groups.mine, {})).toEqual([]);
  expect(await friend.query(api.workouts.forDate, { groupId, date: DATE })).toBeNull();
  expect((await admin.query(api.workouts.forDate, { groupId, date: DATE }))?.members.map((m) => m.nickname)).toEqual(["Nina"]);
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
    totals: (await ctx.db.query("dayTotals").collect()).length,
    workoutTotals: (await ctx.db.query("workoutTotals").collect()).length,
    memberTotals: (await ctx.db.query("memberTotals").collect()).length,
  }));
  expect(left).toEqual({ groups: 0, workouts: 0, exercises: 0, sets: 0, totals: 0, workoutTotals: 0, memberTotals: 0 });
  expect(await friend.query(api.groups.preview, { code: invite })).toBeNull();
});

test("the admin removes members and passes the admin", async () => {
  const { admin, friend, stranger, groupId, code: invite } = await setup();
  const [adminRow, friendRow] = await admin.query(api.workouts.forDate, { groupId, date: DATE }).then((day) => day!.members);
  expect(await code(friend.mutation(api.groups.removeMember, { groupId, userId: adminRow.userId }))).toBe("NOT_ADMIN");
  expect(await code(admin.mutation(api.groups.removeMember, { groupId, userId: adminRow.userId }))).toBe("CANNOT_REMOVE_SELF");
  expect(await code(friend.mutation(api.groups.transferAdmin, { groupId, userId: friendRow.userId }))).toBe("NOT_ADMIN");

  // A stranger is not a member, so neither action reaches them.
  await stranger.mutation(api.groups.join, { code: invite, nickname: "Beto" });
  const [request] = await admin.query(api.groups.requests, { groupId });
  await admin.mutation(api.groups.answer, { requestId: request.requestId, accept: true });
  const caio = (await admin.query(api.workouts.forDate, { groupId, date: DATE }))!.members.find((m) => m.nickname === "Beto")!;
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

test("last loads: my weights from the last time the same exercise showed up", async () => {
  const { admin, friend, stranger, groupId } = await setup();
  const add = async (date: string, name: string, sets: number) => {
    const exerciseId = await admin.mutation(api.workouts.addExercise, { groupId, date, name, sets });
    return exerciseId;
  };
  const older = await add("2026-11-20", "Supino reto", 3);
  await admin.mutation(api.workouts.publish, { groupId, date: "2026-11-20" });
  const newer = await add("2026-11-25", "supino  RETO", 2);
  const squat = await add("2026-11-25", "Agachamento", 3);
  await admin.mutation(api.workouts.publish, { groupId, date: "2026-11-25" });
  await friend.mutation(api.sets.save, { exerciseId: older, sets: [{ kg: 40, reps: 10 }, { kg: 40, reps: 10 }, { kg: 45, reps: 8 }] });
  await friend.mutation(api.sets.save, { exerciseId: newer, sets: [null, { kg: 50, reps: 8 }] });
  await admin.mutation(api.sets.save, { exerciseId: squat, sets: [{ kg: 100, reps: 5 }] });

  const bench = await add(DATE, "Supino Reto", 3);
  const today = await add(DATE, "Agachamento", 3);
  await add(DATE, "Remada", 3);
  await admin.mutation(api.workouts.publish, { groupId, date: DATE });

  expect(await friend.query(api.sets.lastLoads, { groupId, date: DATE })).toEqual([{ exerciseId: bench, date: "2026-11-25", kg: [null, 50] }]);
  expect(await admin.query(api.sets.lastLoads, { groupId, date: DATE })).toEqual([{ exerciseId: today, date: "2026-11-25", kg: [100] }]);
  expect(await stranger.query(api.sets.lastLoads, { groupId, date: DATE })).toEqual([]);
});

test("volumes that read the same on screen tie everywhere: 33,3 kg x 3 and 99,9 kg x 1", async () => {
  const { admin, friend, groupId } = await setup();
  const exerciseId = await admin.mutation(api.workouts.addExercise, { groupId, date: DATE, name: "Supino", sets: 3 });
  await admin.mutation(api.workouts.publish, { groupId, date: DATE });
  await admin.mutation(api.sets.save, { exerciseId, sets: [{ kg: 33.3, reps: 1 }, { kg: 33.3, reps: 1 }, { kg: 33.3, reps: 1 }] });
  await friend.mutation(api.sets.save, { exerciseId, sets: [{ kg: 99.9, reps: 1 }] });

  const ranking = await admin.query(api.ranking.totals, { groupId });
  expect(ranking?.map((row) => row.volume)).toEqual([99.9, 99.9]);
  for (const who of [admin, friend]) {
    const profile = await who.query(api.profile.mine, { groupId, today: DATE });
    expect(profile?.days).toEqual([{ date: DATE, volume: 99.9, position: 1, people: 2 }]);
  }
  const day = await admin.query(api.workouts.forDate, { groupId, date: DATE });
  expect(dayStandings(day!).map((row) => row.position)).toEqual([1, 1]);
});
