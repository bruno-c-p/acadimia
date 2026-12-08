import { v } from "convex/values";
import { getAuthUserId } from "@convex-dev/auth/server";
import type { Doc, Id } from "./_generated/dataModel";
import { query, type QueryCtx } from "./_generated/server";
import { getMembership } from "./lib";
import { exerciseKey } from "./sets";
import { cleanVolume } from "./volume";

const SESSIONS = 12;

type Point = { date: string; exerciseId: Id<"exercises">; name: string; kg: number; reps: number };

export function heavier(a: { kg: number; reps: number }, b: { kg: number; reps: number }) {
  return a.kg > b.kg || (a.kg === b.kg && a.reps > b.reps);
}

export async function myDays(ctx: QueryCtx, groupId: Id<"groups">, userId: Id<"users">, before: string, inclusive: boolean) {
  const rows = await ctx.db
    .query("dayTotals")
    .withIndex("by_group_user_date", (q) => {
      const scoped = q.eq("groupId", groupId).eq("userId", userId);
      return inclusive ? scoped.lte("date", before) : scoped.lt("date", before);
    })
    .collect();
  const names = new Map<string, string>();
  const points: Point[] = [];
  for (const row of rows) {
    for (const best of row.bests) {
      let name = best.name || names.get(best.exerciseId);
      if (!name) {
        name = (await ctx.db.get("exercises", best.exerciseId))?.name ?? "";
        names.set(best.exerciseId, name);
      }
      if (name === "") continue;
      points.push({ date: row.date, exerciseId: best.exerciseId, name, kg: best.kg, reps: best.reps });
    }
  }
  return points;
}

export const records = query({
  args: { groupId: v.id("groups"), date: v.string() },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (userId === null || (await getMembership(ctx, args.groupId, userId)) === null) return [];
    const today = await ctx.db
      .query("workouts")
      .withIndex("by_group_date", (q) => q.eq("groupId", args.groupId).eq("date", args.date))
      .unique();
    if (today === null) return [];
    const exercises = await ctx.db.query("exercises").withIndex("by_workout", (q) => q.eq("workoutId", today._id)).collect();
    const bests = new Map<string, { kg: number; reps: number; date: string }>();
    for (const point of await myDays(ctx, args.groupId, userId, args.date, false)) {
      const key = exerciseKey(point.name);
      const current = bests.get(key);
      if (current === undefined || heavier(point, current)) bests.set(key, { kg: point.kg, reps: point.reps, date: point.date });
    }
    return exercises.flatMap((exercise: Doc<"exercises">) => {
      const best = bests.get(exerciseKey(exercise.name));
      return best === undefined ? [] : [{ exerciseId: exercise._id, ...best }];
    });
  },
});

export const exercise = query({
  args: { groupId: v.id("groups"), name: v.string(), today: v.string() },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (userId === null || (await getMembership(ctx, args.groupId, userId)) === null) return null;
    const key = exerciseKey(args.name);
    const byDate = new Map<string, Point>();
    for (const point of await myDays(ctx, args.groupId, userId, args.today, true)) {
      if (exerciseKey(point.name) !== key) continue;
      const current = byDate.get(point.date);
      if (current === undefined || heavier(point, current)) byDate.set(point.date, point);
    }
    const points = [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
    let record: { kg: number; reps: number; date: string } | null = null;
    for (const point of points) if (record === null || heavier(point, record)) record = { kg: point.kg, reps: point.reps, date: point.date };

    const sessions = [];
    for (const point of points.slice(-SESSIONS).reverse()) {
      const entries = await ctx.db
        .query("setEntries")
        .withIndex("by_exercise_user_set", (q) => q.eq("exerciseId", point.exerciseId).eq("userId", userId))
        .collect();
      const sets = entries.sort((a, b) => a.setIndex - b.setIndex).map((entry) => ({ kg: entry.kg, reps: entry.reps }));
      sessions.push({ date: point.date, sets, volume: cleanVolume(sets.reduce((sum, set) => sum + set.kg * set.reps, 0)) });
    }

    return {
      name: points.at(-1)?.name ?? args.name,
      points: points.map(({ date, kg, reps }) => ({ date, kg, reps })),
      record,
      sessions,
    };
  },
});
