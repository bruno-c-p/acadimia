import { v } from "convex/values";
import type { Id } from "./_generated/dataModel";
import { internal } from "./_generated/api";
import { cleanVolume } from "./volume";
import { internalMutation, internalQuery, type MutationCtx, type QueryCtx } from "./_generated/server";

/**
 * Ranking and Perfil read `dayTotals`: one row per member per workout with the
 * volume (kg x reps) they moved that day and their heaviest set per exercise.
 * Summing raw sets on every read grows with every set ever logged and would
 * hit Convex's read limit in a few months; these rows grow one per person per day.
 *
 * Any code that inserts, changes or deletes `setEntries` must call one of the
 * refresh helpers below in the same mutation, or the totals go stale.
 */

type Best = { exerciseId: Id<"exercises">; kg: number; reps: number };

/** Volume and heaviest set per exercise of one member's sets in one workout. Pure, so the invariant checker shares it. */
export function totalsOf(entries: { exerciseId: Id<"exercises">; kg: number; reps: number }[]) {
  let volume = 0;
  const bests: Best[] = [];
  for (const entry of entries) {
    volume += entry.kg * entry.reps;
    const best = bests.find((item) => item.exerciseId === entry.exerciseId);
    if (best === undefined) bests.push({ exerciseId: entry.exerciseId, kg: entry.kg, reps: entry.reps });
    else if (entry.kg > best.kg || (entry.kg === best.kg && entry.reps > best.reps)) Object.assign(best, { kg: entry.kg, reps: entry.reps });
  }
  return { volume: cleanVolume(volume), bests, sets: entries.length };
}

/** What the row for one member in one workout should hold, from their sets. */
async function compute(ctx: Pick<QueryCtx, "db">, workoutId: Id<"workouts">, userId: Id<"users">) {
  const entries = await ctx.db
    .query("setEntries")
    .withIndex("by_workout_user", (q) => q.eq("workoutId", workoutId).eq("userId", userId))
    .collect();
  return totalsOf(entries);
}

/** Recomputes one member's total for one workout. Call after changing their sets. */
export async function refreshDayTotal(ctx: MutationCtx, workoutId: Id<"workouts">, userId: Id<"users">) {
  const workout = await ctx.db.get("workouts", workoutId);
  const existing = await ctx.db
    .query("dayTotals")
    .withIndex("by_workout_user", (q) => q.eq("workoutId", workoutId).eq("userId", userId))
    .unique();
  const { volume, bests, sets } = await compute(ctx, workoutId, userId);
  if (workout === null || sets === 0) {
    if (existing !== null) await ctx.db.delete("dayTotals", existing._id);
    return;
  }
  const row = { groupId: workout.groupId, date: workout.date, workoutId, userId, volume, bests };
  if (existing === null) await ctx.db.insert("dayTotals", row);
  else await ctx.db.patch("dayTotals", existing._id, row);
}

/** Recomputes everyone's total for one workout. Call after a change that touches several people's sets. */
export async function refreshWorkoutTotals(ctx: MutationCtx, workoutId: Id<"workouts">) {
  const users = new Set<Id<"users">>();
  const rows = await ctx.db.query("dayTotals").withIndex("by_workout_user", (q) => q.eq("workoutId", workoutId)).collect();
  for (const row of rows) users.add(row.userId);
  const entries = await ctx.db.query("setEntries").withIndex("by_workout", (q) => q.eq("workoutId", workoutId)).collect();
  for (const entry of entries) users.add(entry.userId);
  for (const userId of users) await refreshDayTotal(ctx, workoutId, userId);
}

/**
 * Fills `dayTotals` from the sets already logged, a page of workouts at a
 * time (each page schedules the next). Safe to run again: it recomputes.
 * Internal: run once after deploying, from the dashboard or the CLI:
 *   npx convex run --prod totals:backfill '{}'
 * then check with:
 *   npx convex run --prod totals:check '{}'
 */
export const backfill = internalMutation({
  args: { cursor: v.optional(v.union(v.string(), v.null())) },
  handler: async (ctx, args) => {
    const page = await ctx.db.query("workouts").paginate({ cursor: args.cursor ?? null, numItems: 20 });
    for (const workout of page.page) await refreshWorkoutTotals(ctx, workout._id);
    if (!page.isDone) await ctx.scheduler.runAfter(0, internal.totals.backfill, { cursor: page.continueCursor });
    return { workouts: page.page.length, done: page.isDone };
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
          actual.bests.every((best) => row.bests.some((item) => item.exerciseId === best.exerciseId && item.kg === best.kg && item.reps === best.reps));
        if ((row?.volume ?? 0) !== actual.volume || (actual.sets > 0 && !sameBests) || (actual.sets === 0 && row !== undefined)) {
          mismatches.push({ date: workout.date, userId, stored: row?.volume ?? 0, actual: actual.volume });
        }
      }
    }
    return { mismatches, cursor: page.continueCursor, done: page.isDone };
  },
});
