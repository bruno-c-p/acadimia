import { ConvexError, v } from "convex/values";
import { mutation } from "./_generated/server";
import { requireMember } from "./lib";
import { refreshDayTotal } from "./totals";

/**
 * Saves the caller's sets for one exercise. `sets[i]` is the i-th set of the
 * exercise, or null for a set the member did not do: that set is not stored
 * (and a value saved for it before is removed), so it counts zero volume.
 * Missing entries at the end are the same as null. Saving again replaces the
 * previous values, so the offline queue can safely resend the same call.
 */
export const save = mutation({
  args: {
    exerciseId: v.id("exercises"),
    sets: v.array(v.union(v.null(), v.object({ kg: v.number(), reps: v.number() }))),
  },
  handler: async (ctx, args) => {
    const exercise = await ctx.db.get("exercises", args.exerciseId);
    if (exercise === null) throw new ConvexError("EXERCISE_NOT_FOUND");
    const workout = await ctx.db.get("workouts", exercise.workoutId);
    if (workout === null) throw new ConvexError("WORKOUT_NOT_FOUND");
    const { userId } = await requireMember(ctx, workout.groupId);
    if (workout.status !== "published") throw new ConvexError("WORKOUT_NOT_PUBLISHED");

    if (args.sets.length > exercise.sets) throw new ConvexError("TOO_MANY_SETS");
    for (const set of args.sets) {
      if (set === null) continue;
      if (!(set.kg > 0 && set.kg <= 1000)) throw new ConvexError("BAD_KG");
      if (!(Number.isInteger(set.reps) && set.reps > 0 && set.reps <= 999)) throw new ConvexError("BAD_REPS");
    }

    for (let setIndex = 0; setIndex < exercise.sets; setIndex++) {
      const set = args.sets[setIndex] ?? null;
      const existing = await ctx.db
        .query("setEntries")
        .withIndex("by_exercise_user_set", (q) =>
          q.eq("exerciseId", args.exerciseId).eq("userId", userId).eq("setIndex", setIndex),
        )
        .unique();
      if (set === null) {
        if (existing !== null) await ctx.db.delete("setEntries", existing._id);
      } else if (existing !== null) {
        await ctx.db.patch("setEntries", existing._id, { kg: set.kg, reps: set.reps });
      } else {
        await ctx.db.insert("setEntries", { workoutId: workout._id, exerciseId: args.exerciseId, userId, setIndex, kg: set.kg, reps: set.reps });
      }
    }
    await refreshDayTotal(ctx, workout._id, userId);
    return null;
  },
});
