import { ConvexError, v } from "convex/values";
import { mutation } from "./_generated/server";
import { cleanName, isDateKey, requireAdmin } from "./lib";
import { refreshDayTotal } from "./totals";

/** Days per call: the client sends a long history in batches so one mutation stays small. */
export const MAX_IMPORT_DAYS = 20;

/**
 * Brings past workouts from another app (Hevy) into the caller's solo group.
 * Each day becomes a published workout with the caller's sets in it, like a
 * workout built and logged here. A day that already has a workout is left
 * alone and counted as skipped, so importing the same file twice adds nothing.
 */
export const workouts = mutation({
  args: {
    groupId: v.id("groups"),
    days: v.array(
      v.object({
        date: v.string(),
        exercises: v.array(v.object({ name: v.string(), sets: v.array(v.object({ kg: v.number(), reps: v.number() })) })),
      }),
    ),
  },
  handler: async (ctx, args) => {
    const { userId, group } = await requireAdmin(ctx, args.groupId);
    if (group.solo !== true) throw new ConvexError("NOT_SOLO");
    if (args.days.length > MAX_IMPORT_DAYS) throw new ConvexError("TOO_MANY_DAYS");

    // Check everything before writing anything, so a bad row leaves no half-imported day.
    for (const day of args.days) {
      if (!isDateKey(day.date)) throw new ConvexError("BAD_DATE");
      if (day.exercises.length === 0 || day.exercises.length > 30) throw new ConvexError("NO_EXERCISES");
      for (const exercise of day.exercises) {
        cleanName(exercise.name, 40);
        if (exercise.sets.length < 1 || exercise.sets.length > 10) throw new ConvexError("BAD_SETS");
        for (const set of exercise.sets) {
          if (!(set.kg > 0 && set.kg <= 1000)) throw new ConvexError("BAD_KG");
          if (!(Number.isInteger(set.reps) && set.reps > 0 && set.reps <= 999)) throw new ConvexError("BAD_REPS");
        }
      }
    }

    let imported = 0;
    let skipped = 0;
    for (const day of args.days) {
      const existing = await ctx.db
        .query("workouts")
        .withIndex("by_group_date", (q) => q.eq("groupId", args.groupId).eq("date", day.date))
        .unique();
      if (existing !== null) {
        skipped++;
        continue;
      }
      const workoutId = await ctx.db.insert("workouts", { groupId: args.groupId, date: day.date, status: "published" });
      for (const [order, exercise] of day.exercises.entries()) {
        const exerciseId = await ctx.db.insert("exercises", { workoutId, name: cleanName(exercise.name, 40), sets: exercise.sets.length, order });
        for (const [setIndex, set] of exercise.sets.entries()) {
          await ctx.db.insert("setEntries", { workoutId, exerciseId, userId, setIndex, kg: set.kg, reps: set.reps });
        }
      }
      await refreshDayTotal(ctx, workoutId, userId);
      imported++;
    }
    return { imported, skipped };
  },
});
