import { v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { internal } from "./_generated/api";
import { internalMutation, internalQuery, type MutationCtx, type QueryCtx } from "./_generated/server";

/**
 * Ranking and Perfil never sum raw sets. They read rollups kept here:
 * - `dayTotals`: one row per member per workout, with the volume (kg x reps)
 *   they moved that day and their heaviest set per exercise.
 * - `workoutTotals`: one row per workout with everyone's volume that day.
 * - `memberTotals`: one row per member per group with their all-time volume.
 * Summing raw sets on every read grows with every set ever logged; these grow
 * one row per person per day at most, and the all-time ranking one per person.
 *
 * Any code that inserts, changes or deletes `setEntries`, or renames an
 * exercise, must call one of the refresh helpers below in the same mutation,
 * or the totals go stale.
 */

type Best = { exerciseId: Id<"exercises">; name: string; kg: number; reps: number };

/** Volumes are sums of kg x reps with decimal kg; keep float noise out of running totals. */
function clean(volume: number): number {
  return Math.round(volume * 1e6) / 1e6;
}

/** What the row for one member in one workout should hold, from their sets. */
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
    } else if (entry.kg > best.kg || (entry.kg === best.kg && entry.reps > best.reps)) Object.assign(best, { kg: entry.kg, reps: entry.reps });
  }
  return { volume, bests, sets: entries.length };
}

/** A member's all-time volume in a group, summed from their dayTotals. */
export async function sumMemberVolume(ctx: Pick<QueryCtx, "db">, groupId: Id<"groups">, userId: Id<"users">) {
  const rows = await ctx.db
    .query("dayTotals")
    .withIndex("by_group_user_date", (q) => q.eq("groupId", groupId).eq("userId", userId))
    .collect();
  return clean(rows.reduce((sum, row) => sum + row.volume, 0));
}

/** Everyone's volume in one workout, from dayTotals. */
export async function workoutVolumes(ctx: Pick<QueryCtx, "db">, workoutId: Id<"workouts">) {
  const rows = await ctx.db.query("dayTotals").withIndex("by_workout_user", (q) => q.eq("workoutId", workoutId)).collect();
  return rows.map((row) => row.volume);
}

/** Moves a member's all-time total by `delta`, or sums it from scratch if it has no row yet. */
async function bumpMemberTotal(ctx: MutationCtx, groupId: Id<"groups">, userId: Id<"users">, delta: number) {
  const row = await ctx.db
    .query("memberTotals")
    .withIndex("by_group_user", (q) => q.eq("groupId", groupId).eq("userId", userId))
    .unique();
  if (row === null) await ctx.db.insert("memberTotals", { groupId, userId, volume: await sumMemberVolume(ctx, groupId, userId) });
  else if (delta !== 0) await ctx.db.patch("memberTotals", row._id, { volume: clean(row.volume + delta) });
}

/** Rewrites one workout's row of everyone's volumes from its dayTotals. */
async function refreshWorkoutRow(ctx: MutationCtx, workout: Doc<"workouts">) {
  const existing = await ctx.db.query("workoutTotals").withIndex("by_workout", (q) => q.eq("workoutId", workout._id)).unique();
  const volumes = (await workoutVolumes(ctx, workout._id)).sort((a, b) => b - a);
  if (volumes.length === 0) {
    if (existing !== null) await ctx.db.delete("workoutTotals", existing._id);
    return;
  }
  const row = { groupId: workout.groupId, date: workout.date, workoutId: workout._id, volumes };
  if (existing === null) await ctx.db.insert("workoutTotals", row);
  else await ctx.db.patch("workoutTotals", existing._id, row);
}

/** Recomputes one member's total for one workout. Call after changing their sets. */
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

/** Recomputes everyone's total for one workout. Call after a change that touches several people's sets. */
export async function refreshWorkoutTotals(ctx: MutationCtx, workoutId: Id<"workouts">) {
  const users = new Set<Id<"users">>();
  const rows = await ctx.db.query("dayTotals").withIndex("by_workout_user", (q) => q.eq("workoutId", workoutId)).collect();
  for (const row of rows) users.add(row.userId);
  const entries = await ctx.db.query("setEntries").withIndex("by_workout", (q) => q.eq("workoutId", workoutId)).collect();
  for (const entry of entries) users.add(entry.userId);
  for (const userId of users) await refreshDayTotal(ctx, workoutId, userId);
  const workout = await ctx.db.get("workouts", workoutId);
  if (workout !== null) await refreshWorkoutRow(ctx, workout);
  else {
    const orphan = await ctx.db.query("workoutTotals").withIndex("by_workout", (q) => q.eq("workoutId", workoutId)).unique();
    if (orphan !== null) await ctx.db.delete("workoutTotals", orphan._id);
  }
}

/**
 * Fills `dayTotals`, `workoutTotals` and `memberTotals` from the sets already
 * logged, a page of workouts at a time (each page schedules the next). Safe
 * to run again: it recomputes. Reads stay correct before it runs (they fall
 * back to summing dayTotals), only slower.
 * Internal: run once after deploying, from the dashboard or the CLI:
 *   npx convex run --prod totals:backfill '{}'
 * then check with:
 *   npx convex run --prod totals:check '{}'
 *   npx convex run --prod totals:checkMembers '{}'
 */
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

/**
 * Last step of the backfill: sums every stored all-time total again from
 * dayTotals, since the running totals only move by the change of each refresh.
 */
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

/**
 * Compares the stored totals with a fresh sum of the raw sets, for one page
 * of workouts. Returns the mismatches; empty means the totals are right.
 * Pass the returned cursor back in until `done` is true.
 */
export const check = internalQuery({
  args: { cursor: v.optional(v.union(v.string(), v.null())) },
  handler: async (ctx, args) => {
    const page = await ctx.db.query("workouts").paginate({ cursor: args.cursor ?? null, numItems: 20 });
    const mismatches: { date: string; userId: Id<"users">; stored: number; actual: number }[] = [];
    for (const workout of page.page) {
      const users = new Set<Id<"users">>();
      const rows = await ctx.db.query("dayTotals").withIndex("by_workout_user", (q) => q.eq("workoutId", workout._id)).collect();
      const stored = new Map(rows.map((row) => [row.userId as string, row]));
      for (const row of rows) users.add(row.userId);
      const entries = await ctx.db.query("setEntries").withIndex("by_workout", (q) => q.eq("workoutId", workout._id)).collect();
      for (const entry of entries) users.add(entry.userId);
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
      const expected = rows.map((row) => row.volume).sort((a, b) => b - a);
      if (JSON.stringify(summary?.volumes ?? []) !== JSON.stringify(expected)) {
        mismatches.push({ date: workout.date, userId: "workoutTotals" as Id<"users">, stored: summary?.volumes.length ?? 0, actual: expected.length });
      }
    }
    return { mismatches, cursor: page.continueCursor, done: page.isDone };
  },
});

/**
 * Compares each stored all-time total with a fresh sum of that member's
 * dayTotals, a page of memberTotals rows at a time. Empty means they match.
 */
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
