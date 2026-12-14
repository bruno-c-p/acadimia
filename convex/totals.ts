import { v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { internal } from "./_generated/api";
import { internalMutation, internalQuery, type MutationCtx, type QueryCtx } from "./_generated/server";
import { cleanVolume, heavier } from "./volume";

type Best = { exerciseId: Id<"exercises">; name: string; kg: number; reps: number };

async function compute(ctx: Pick<QueryCtx, "db">, workoutId: Id<"workouts">, userId: Id<"users">) {
  const entries = await ctx.db
    .query("setEntries")
    .withIndex("by_workout_user", (q) => q.eq("workoutId", workoutId).eq("userId", userId))
    .collect();
  let volume = 0;
  const bests: Best[] = [];
  const names = new Map<string, string>();
  for (const entry of entries) {
    volume += entry.kg * entry.reps;
    const best = bests.find((item) => item.exerciseId === entry.exerciseId);
    if (best === undefined) {
      let name = names.get(entry.exerciseId);
      if (name === undefined) {
        name = (await ctx.db.get("exercises", entry.exerciseId))?.name ?? "";
        names.set(entry.exerciseId, name);
      }
      bests.push({ exerciseId: entry.exerciseId, name, kg: entry.kg, reps: entry.reps });
    } else if (heavier(entry, best)) Object.assign(best, { kg: entry.kg, reps: entry.reps });
  }
  return { volume: cleanVolume(volume), bests, sets: entries.length };
}

export async function sumMemberVolume(ctx: Pick<QueryCtx, "db">, groupId: Id<"groups">, userId: Id<"users">) {
  const rows = await ctx.db
    .query("dayTotals")
    .withIndex("by_group_user_date", (q) => q.eq("groupId", groupId).eq("userId", userId))
    .collect();
  return cleanVolume(rows.reduce((sum, row) => sum + row.volume, 0));
}

// Quem do grupo treinou nesse dia e quanto, da maior carga total pra menor.
export async function workoutPeople(ctx: Pick<QueryCtx, "db">, workout: Doc<"workouts">) {
  const members = await ctx.db.query("members").withIndex("by_group", (q) => q.eq("groupId", workout.groupId)).collect();
  const inGroup = new Set(members.map((member) => member.userId as string));
  const rows = await ctx.db.query("dayTotals").withIndex("by_workout_user", (q) => q.eq("workoutId", workout._id)).collect();
  return rows
    .filter((row) => inGroup.has(row.userId))
    .map((row) => ({ userId: row.userId, volume: row.volume }))
    .sort((a, b) => b.volume - a.volume || a.userId.localeCompare(b.userId));
}

export async function workoutVolumes(ctx: Pick<QueryCtx, "db">, workout: Doc<"workouts">) {
  return (await workoutPeople(ctx, workout)).map((person) => person.volume);
}

async function bumpMemberTotal(ctx: MutationCtx, groupId: Id<"groups">, userId: Id<"users">, delta: number) {
  const row = await ctx.db
    .query("memberTotals")
    .withIndex("by_group_user", (q) => q.eq("groupId", groupId).eq("userId", userId))
    .unique();
  if (row === null) await ctx.db.insert("memberTotals", { groupId, userId, volume: await sumMemberVolume(ctx, groupId, userId) });
  else if (delta !== 0) await ctx.db.patch("memberTotals", row._id, { volume: cleanVolume(row.volume + delta) });
}

async function refreshWorkoutRow(ctx: MutationCtx, workout: Doc<"workouts">) {
  const existing = await ctx.db.query("workoutTotals").withIndex("by_workout", (q) => q.eq("workoutId", workout._id)).unique();
  const people = await workoutPeople(ctx, workout);
  if (people.length === 0) {
    if (existing !== null) await ctx.db.delete("workoutTotals", existing._id);
    return;
  }
  const row = { groupId: workout.groupId, date: workout.date, workoutId: workout._id, volumes: people.map((person) => person.volume), people };
  if (existing === null) await ctx.db.insert("workoutTotals", row);
  else await ctx.db.patch("workoutTotals", existing._id, row);
}

// Joining, leaving or being removed only changes the summaries of the days
// that person has a total on, so only those are rebuilt.
export async function refreshMemberRows(ctx: MutationCtx, groupId: Id<"groups">, userId: Id<"users">) {
  const rows = await ctx.db
    .query("dayTotals")
    .withIndex("by_group_user_date", (q) => q.eq("groupId", groupId).eq("userId", userId))
    .collect();
  for (const row of rows) {
    const workout = await ctx.db.get("workouts", row.workoutId);
    if (workout !== null) await refreshWorkoutRow(ctx, workout);
  }
}

export async function refreshDayTotal(ctx: MutationCtx, workoutId: Id<"workouts">, userId: Id<"users">) {
  const workout = await ctx.db.get("workouts", workoutId);
  const existing = await ctx.db
    .query("dayTotals")
    .withIndex("by_workout_user", (q) => q.eq("workoutId", workoutId).eq("userId", userId))
    .unique();
  const { volume, bests, sets } = await compute(ctx, workoutId, userId);
  const groupId = workout?.groupId ?? existing?.groupId;
  if (workout === null || sets === 0) {
    if (existing !== null) await ctx.db.delete("dayTotals", existing._id);
  } else {
    const row = { groupId: workout.groupId, date: workout.date, workoutId, userId, volume, bests };
    if (existing === null) await ctx.db.insert("dayTotals", row);
    else await ctx.db.patch("dayTotals", existing._id, row);
  }
  if (groupId !== undefined) {
    const after = workout === null || sets === 0 ? 0 : volume;
    await bumpMemberTotal(ctx, groupId, userId, after - (existing?.volume ?? 0));
  }
  if (workout !== null) await refreshWorkoutRow(ctx, workout);
}

async function peopleIn(ctx: Pick<QueryCtx, "db">, workoutId: Id<"workouts">) {
  const rows = await ctx.db.query("dayTotals").withIndex("by_workout_user", (q) => q.eq("workoutId", workoutId)).collect();
  const entries = await ctx.db.query("setEntries").withIndex("by_workout", (q) => q.eq("workoutId", workoutId)).collect();
  return { rows, users: new Set([...rows, ...entries].map((item) => item.userId)) };
}

export async function refreshWorkoutTotals(ctx: MutationCtx, workoutId: Id<"workouts">) {
  for (const userId of (await peopleIn(ctx, workoutId)).users) await refreshDayTotal(ctx, workoutId, userId);
  const workout = await ctx.db.get("workouts", workoutId);
  if (workout !== null) await refreshWorkoutRow(ctx, workout);
  else {
    const orphan = await ctx.db.query("workoutTotals").withIndex("by_workout", (q) => q.eq("workoutId", workoutId)).unique();
    if (orphan !== null) await ctx.db.delete("workoutTotals", orphan._id);
  }
}

export const backfill = internalMutation({
  args: { cursor: v.optional(v.union(v.string(), v.null())) },
  handler: async (ctx, args) => {
    const page = await ctx.db.query("workouts").paginate({ cursor: args.cursor ?? null, numItems: 20 });
    for (const workout of page.page) await refreshWorkoutTotals(ctx, workout._id);
    if (!page.isDone) await ctx.scheduler.runAfter(0, internal.totals.backfill, { cursor: page.continueCursor });
    else await ctx.scheduler.runAfter(0, internal.totals.backfillMembers, {});
    return { workouts: page.page.length, done: page.isDone };
  },
});

export const backfillMembers = internalMutation({
  args: { cursor: v.optional(v.union(v.string(), v.null())) },
  handler: async (ctx, args) => {
    const page = await ctx.db.query("memberTotals").paginate({ cursor: args.cursor ?? null, numItems: 50 });
    for (const row of page.page) {
      const volume = await sumMemberVolume(ctx, row.groupId, row.userId);
      if (volume !== row.volume) await ctx.db.patch("memberTotals", row._id, { volume });
    }
    if (!page.isDone) await ctx.scheduler.runAfter(0, internal.totals.backfillMembers, { cursor: page.continueCursor });
    return { members: page.page.length, done: page.isDone };
  },
});

export const check = internalQuery({
  args: { cursor: v.optional(v.union(v.string(), v.null())) },
  handler: async (ctx, args) => {
    const page = await ctx.db.query("workouts").paginate({ cursor: args.cursor ?? null, numItems: 20 });
    const mismatches: { date: string; userId: Id<"users">; stored: number; actual: number }[] = [];
    for (const workout of page.page) {
      const { rows, users } = await peopleIn(ctx, workout._id);
      const stored = new Map(rows.map((row) => [row.userId as string, row]));
      for (const userId of users) {
        const actual = await compute(ctx, workout._id, userId);
        const row = stored.get(userId);
        const sameBests =
          row !== undefined &&
          row.bests.length === actual.bests.length &&
          actual.bests.every((best) =>
            row.bests.some((item) => item.exerciseId === best.exerciseId && item.name === best.name && item.kg === best.kg && item.reps === best.reps),
          );
        if ((row?.volume ?? 0) !== actual.volume || (actual.sets > 0 && !sameBests) || (actual.sets === 0 && row !== undefined)) {
          mismatches.push({ date: workout.date, userId, stored: row?.volume ?? 0, actual: actual.volume });
        }
      }
      const summary = await ctx.db.query("workoutTotals").withIndex("by_workout", (q) => q.eq("workoutId", workout._id)).unique();
      const people = await workoutPeople(ctx, workout);
      const expected = people.map((person) => person.volume);
      if (JSON.stringify(summary?.volumes ?? []) !== JSON.stringify(expected) || (summary !== null && JSON.stringify(summary.people) !== JSON.stringify(people))) {
        mismatches.push({ date: workout.date, userId: "workoutTotals" as Id<"users">, stored: summary?.volumes.length ?? 0, actual: expected.length });
      }
    }
    return { mismatches, cursor: page.continueCursor, done: page.isDone };
  },
});

export const checkMembers = internalQuery({
  args: { cursor: v.optional(v.union(v.string(), v.null())) },
  handler: async (ctx, args) => {
    const page = await ctx.db.query("memberTotals").paginate({ cursor: args.cursor ?? null, numItems: 50 });
    const mismatches: { groupId: Id<"groups">; userId: Id<"users">; stored: number; actual: number }[] = [];
    for (const row of page.page) {
      const actual = await sumMemberVolume(ctx, row.groupId, row.userId);
      if (Math.abs(actual - row.volume) > 1e-6) mismatches.push({ groupId: row.groupId, userId: row.userId, stored: row.volume, actual });
    }
    return { mismatches, cursor: page.continueCursor, done: page.isDone };
  },
});
