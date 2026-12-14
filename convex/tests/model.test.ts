/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { ConvexError } from "convex/values";
import fc from "fast-check";
import { expect, test, vi } from "vitest";
import { api, internal } from "../_generated/api";
import type { Id } from "../_generated/dataModel";
import { findViolations, type Tables } from "../invariants";
import { isDateKey } from "../lib";
import { cleanVolume } from "../volume";
import schema from "../schema";
import { dayStandings } from "../../src/lib/score";

vi.mock("@convex-dev/auth/server", async (original) => ({
  ...(await original<typeof import("@convex-dev/auth/server")>()),
  getAuthUserId: async (ctx: { auth: { getUserIdentity: () => Promise<{ subject: string } | null> } }) =>
    (await ctx.auth.getUserIdentity())?.subject ?? null,
}));

const modules = import.meta.glob(["../**/*.ts", "!../tests/**"]);
const DATES = ["2026-11-30", "2026-12-01", "2026-12-02"];

async function snapshot(t: ReturnType<typeof convexTest>): Promise<Tables> {
  return await t.run(async (ctx) => ({
    groups: await ctx.db.query("groups").collect(),
    members: await ctx.db.query("members").collect(),
    joinRequests: await ctx.db.query("joinRequests").collect(),
    workouts: await ctx.db.query("workouts").collect(),
    exercises: await ctx.db.query("exercises").collect(),
    setEntries: await ctx.db.query("setEntries").collect(),
    dayTotals: await ctx.db.query("dayTotals").collect(),
    workoutTotals: await ctx.db.query("workoutTotals").collect(),
    memberTotals: await ctx.db.query("memberTotals").collect(),
  }));
}

const setArb = fc.oneof(
  { weight: 1, arbitrary: fc.constant(null) },
  { weight: 4, arbitrary: fc.record({ kg: fc.constantFrom(0.5, 20, 22.5, 33.3, 60, 99.9, 100.25, 0.1, 1000), reps: fc.integer({ min: 1, max: 15 }) }) },
  { weight: 1, arbitrary: fc.record({ kg: fc.constantFrom(-5, 0, 1001, Number.NaN), reps: fc.constantFrom(0, 1.5, 1000, 8) }) },
);

const OPS = [
  "create", "createSolo", "join", "answer", "cancel", "rename", "leave", "remove", "transfer",
  "add", "removeExercise", "update", "move", "copy", "publish", "save", "saveOther",
  "solo", "import",
] as const;

const stepArb = fc.record({
  actor: fc.nat(3),
  asAdmin: fc.boolean(),
  op: fc.constantFrom(...OPS, "save", "save"),
  a: fc.nat(20),
  b: fc.nat(20),
  flag: fc.boolean(),
  sets: fc.array(setArb, { maxLength: 11 }),
});

const pick = <T>(rows: T[], n: number): T | undefined => (rows.length === 0 ? undefined : rows[n % rows.length]);

test("random sequences of every mutation never break an invariant", { timeout: 120_000 }, async () => {
  const succeeded = new Map<string, number>();
  await fc.assert(
    fc.asyncProperty(fc.array(stepArb, { minLength: 5, maxLength: 40, size: "max" }), async (steps) => {
      const t = convexTest(schema, modules);
      const users = await t.run(async (ctx) => Promise.all([0, 1, 2, 3].map(() => ctx.db.insert("users", {}))));
      const as = (i: number) => t.withIdentity({ subject: users[i] });

      const { groupId: firstGroup, code } = await as(0).mutation(api.groups.create, { name: "G", nickname: "A" });
      for (const i of [1, 2, 3]) await as(i).mutation(api.groups.join, { code, nickname: `M${i}` });
      for (const request of (await as(0).query(api.groups.requests, { groupId: firstGroup })).slice(0, 2)) {
        await as(0).mutation(api.groups.answer, { requestId: request.requestId, accept: true });
      }
      const first = await as(0).mutation(api.workouts.addExercise, { groupId: firstGroup, date: DATES[0], name: "Supino", sets: 3 });
      await as(0).mutation(api.workouts.addExercise, { groupId: firstGroup, date: DATES[0], name: "Agachamento", sets: 2 });
      await as(0).mutation(api.workouts.publish, { groupId: firstGroup, date: DATES[0] });
      await as(1).mutation(api.sets.save, { exerciseId: first, sets: [{ kg: 40, reps: 10 }, null, { kg: 42.5, reps: 8 }] });
      await as(3).mutation(api.groups.createSolo, { nickname: "S" });

      for (const step of steps) {
        const db = await snapshot(t);
        const group = pick(db.groups, step.a);
        const exercise = pick(db.exercises, step.a);
        const workoutOf = (id: Id<"workouts">) => db.workouts.find((row) => row._id === id);
        const touched =
          ["removeExercise", "update", "move", "save", "saveOther"].includes(step.op) && exercise !== undefined
            ? db.groups.find((row) => row._id === workoutOf(exercise.workoutId)?.groupId)
            : step.op === "answer"
              ? db.groups.find((row) => row._id === pick(db.joinRequests, step.a)?.groupId)
              : step.op === "publish"
                ? db.groups.find((row) => row._id === pick(db.workouts, step.a)?.groupId)
                : group;
        const actor = step.asAdmin && touched !== undefined ? users.indexOf(touched.adminId) : step.actor;
        const me = as(actor);
        const groupId = group?._id;
        const date = step.b === 20 ? "2026-02-30" : DATES[step.b % DATES.length];
        const call = async (): Promise<unknown> => {
          switch (step.op) {
            case "create":
              return me.mutation(api.groups.create, { name: "G", nickname: "N" });
            case "createSolo":
              return me.mutation(api.groups.createSolo, { nickname: "S" });
            case "join":
              return group && me.mutation(api.groups.join, { code: group.code, nickname: "N" });
            case "answer": {
              const request = pick(db.joinRequests, step.a);
              return request && me.mutation(api.groups.answer, { requestId: request._id, accept: step.flag });
            }
            case "cancel":
              return groupId && me.mutation(api.groups.cancelRequest, { groupId });
            case "rename":
              return groupId && me.mutation(api.groups.rename, { groupId, nickname: "R" });
            case "leave":
              return groupId && me.mutation(api.groups.leave, { groupId });
            case "remove":
              return groupId && me.mutation(api.groups.removeMember, { groupId, userId: users[step.b % 4] });
            case "transfer":
              return groupId && me.mutation(api.groups.transferAdmin, { groupId, userId: users[step.b % 4] });
            case "add":
              return groupId && me.mutation(api.workouts.addExercise, { groupId, date, name: "Supino", sets: 1 + (step.b % 4) });
            case "removeExercise":
              return exercise && me.mutation(api.workouts.removeExercise, { exerciseId: exercise._id });
            case "update":
              return exercise && me.mutation(api.workouts.updateExercise, { exerciseId: exercise._id, name: "Remada", sets: 1 + (step.b % 4) });
            case "move":
              return exercise && me.mutation(api.workouts.moveExercise, { exerciseId: exercise._id, direction: step.flag ? "up" : "down" });
            case "copy":
              return groupId && me.mutation(api.workouts.copyFrom, { groupId, date, fromDate: DATES[step.a % DATES.length] });
            case "publish": {
              const workout = pick(db.workouts, step.a);
              return workout && me.mutation(api.workouts.publish, { groupId: workout.groupId, date: workout.date });
            }
            case "save":
              return exercise && me.mutation(api.sets.save, { exerciseId: exercise._id, sets: step.sets });
            case "solo":
              return me.mutation(api.groups.createSolo, { nickname: "S" });
            case "import": {
              const done = step.sets.filter((set) => set !== null);
              const days = [{ date, exercises: [{ name: step.flag ? "Supino" : "supino ", sets: done.length > 0 ? done : [{ kg: 20, reps: 5 }] }] }];
              if (step.b % 2 === 1) days.push({ date: DATES[(step.b + 1) % DATES.length], exercises: [{ name: "Agachamento", sets: [{ kg: 60, reps: 5 }] }] });
              return groupId && me.mutation(api.imports.workouts, { groupId, days });
            }
            case "saveOther":
              return exercise && workoutOf(exercise.workoutId) && me.mutation(api.sets.save, { exerciseId: exercise._id, userId: users[step.b % 4], sets: step.sets });
          }
        };
        try {
          const r = await call();
          if (r !== undefined) succeeded.set(step.op, (succeeded.get(step.op) ?? 0) + 1);
        } catch (error) {
          if (!(error instanceof ConvexError)) throw error;
        }
        const violations = findViolations(await snapshot(t));
        if (violations.length > 0) throw new Error(`after ${step.op}: ${violations.join(", ")}`);
      }

      const report = await t.query(internal.invariants.check, {});
      expect(report.violations).toEqual([]);

      const final = await snapshot(t);
      for (const group of final.groups) {
        for (const member of final.members.filter((row) => row.groupId === group._id)) {
          const viewer = t.withIdentity({ subject: member.userId });
          const profile = await viewer.query(api.profile.mine, { groupId: group._id, today: DATES[DATES.length - 1] });
          const allTime = await viewer.query(api.ranking.totals, { groupId: group._id });
          let sum = 0;
          for (const date of DATES) {
            const day = await viewer.query(api.workouts.forDate, { groupId: group._id, date });
            if (day === null || day.workout === null || day.workout.status !== "published") continue;
            const board = dayStandings(day).find((row) => row.isMe)!;
            const listed = profile!.days.find((row) => row.date === date)!;
            expect({ date, volume: listed.volume, position: listed.position }).toEqual({ date, volume: board.volume, position: board.position });
            expect(listed.people).toBe(dayStandings(day).filter((row) => row.volume > 0).length);
            sum += board.volume;
          }
          expect(allTime!.find((row) => row.isMe)!.volume).toBe(cleanVolume(sum));

          const recap = await viewer.query(api.recap.get, { groupId: group._id, from: DATES[0], to: DATES[DATES.length - 1] });
          expect(recap!.volume).toBe(cleanVolume(sum));
          expect(recap!.days).toBe(profile!.days.filter((row) => row.volume > 0).length);
          expect(recap!.members.map((row) => row.nickname).sort()).toEqual(final.members.filter((row) => row.groupId === group._id).map((row) => row.nickname).sort());
          expect(recap!.groupVolume).toBe(cleanVolume(recap!.members.reduce((total, row) => total + row.volume, 0)));
          expect(recap!.groupDays).toBe(new Set(profile!.days.filter((row) => row.people > 0).map((row) => row.date)).size);

          for (const record of profile!.records) {
            const history = await viewer.query(api.history.exercise, { groupId: group._id, name: record.name, today: DATES[DATES.length - 1] });
            expect(history!.record).toEqual({ kg: record.kg, reps: record.reps, date: record.date });
            for (const session of history!.sessions) expect(session.volume).toBeLessThanOrEqual(profile!.days.find((row) => row.date === session.date)?.volume ?? 0);
          }
        }
      }
    }),
    { numRuns: 300 },
  );
  expect([...succeeded.keys()].sort()).toEqual([...OPS].sort());
});

test("the checker catches each kind of broken row", async () => {
  const t = convexTest(schema, modules);
  const [adminId, friendId] = await t.run(async (ctx) => [await ctx.db.insert("users", {}), await ctx.db.insert("users", {})]);
  const admin = t.withIdentity({ subject: adminId });
  const { groupId } = await admin.mutation(api.groups.create, { name: "G", nickname: "A" });
  const exerciseId = await admin.mutation(api.workouts.addExercise, { groupId, date: DATES[0], name: "Supino", sets: 2 });
  await admin.mutation(api.workouts.publish, { groupId, date: DATES[0] });
  await admin.mutation(api.sets.save, { exerciseId, sets: [{ kg: 50, reps: 10 }] });
  expect(findViolations(await snapshot(t))).toEqual([]);

  await t.run(async (ctx) => {
    const total = (await ctx.db.query("dayTotals").first())!;
    await ctx.db.patch("dayTotals", total._id, { volume: total.volume + 1 });
    await ctx.db.patch("groups", groupId, { adminId: friendId });
    const workoutId = (await ctx.db.query("workouts").first())!._id;
    await ctx.db.insert("setEntries", { workoutId, exerciseId, userId: friendId, setIndex: 2, kg: 50, reps: 10 });
  });
  const found = findViolations(await snapshot(t)).map((line) => line.split(" ")[0]);
  expect(found).toEqual(expect.arrayContaining(["ADMIN_NOT_MEMBER", "WRONG_VOLUME", "SET_OUT_OF_RANGE", "MISSING_TOTAL"]));
});

test("the checker catches a solo group that stopped being solo", async () => {
  const t = convexTest(schema, modules);
  const [meId, otherId] = await t.run(async (ctx) => [await ctx.db.insert("users", {}), await ctx.db.insert("users", {})]);
  const me = t.withIdentity({ subject: meId });
  const { groupId } = await me.mutation(api.groups.createSolo, { nickname: "S" });
  await me.mutation(api.workouts.addExercise, { groupId, date: DATES[0], name: "Supino", sets: 2 });
  expect(findViolations(await snapshot(t))).toEqual([]);

  await t.run(async (ctx) => {
    await ctx.db.insert("members", { groupId, userId: otherId, nickname: "X" });
    await ctx.db.insert("joinRequests", { groupId, userId: otherId, nickname: "X" });
    const workout = (await ctx.db.query("workouts").first())!;
    await ctx.db.patch("workouts", workout._id, { status: "draft" });
    const second = await ctx.db.insert("groups", { name: "Treino solo", code: "ZZZZZZ", adminId: meId, solo: true });
    await ctx.db.insert("members", { groupId: second, userId: meId, nickname: "S" });
  });
  const found = findViolations(await snapshot(t)).map((line) => line.split(" ")[0]);
  expect(found).toEqual(expect.arrayContaining(["SOLO_NOT_ALONE", "SOLO_REQUEST", "SOLO_DRAFT", "TWO_SOLO"]));
  const report = await t.query(internal.invariants.check, {});
  expect(report.violations.map((line) => line.split(" ")[0])).toContain("TWO_SOLO");
});

test("calendar day keys", () => {
  expect(isDateKey("2026-12-04")).toBe(true);
  expect(isDateKey("2028-02-29")).toBe(true);
  expect(isDateKey("2026-02-29")).toBe(false);
  expect(isDateKey("2026-13-01")).toBe(false);
  expect(isDateKey("2026-1-01")).toBe(false);
});
