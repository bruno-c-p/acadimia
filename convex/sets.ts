import { ConvexError, v } from "convex/values";
import { mutation } from "./_generated/server";
import { getMembership, requireMember } from "./lib";

/**
 * Saves one member's sets for one exercise, on any day: a typo from last week
 * can be fixed too. By default the sets are the caller's; the group's admin
 * can pass `userId` to correct (or clear) another member's sets.
 * `sets[i]` is the i-th set of the exercise, or null for a set the member did not do: that set is not stored
 * (and a value saved for it before is removed), so it counts zero volume.
 * Missing entries at the end are the same as null. Saving again replaces the
 * previous values, so the offline queue can safely resend the same call.
 */
export const save = mutation({
  args: {
    exerciseId: v.id("exercises"),
    /** Whose sets. Left out (or the caller's own id) means the caller's. */
    userId: v.optional(v.id("users")),
    sets: v.array(v.union(v.null(), v.object({ kg: v.number(), reps: v.number() }))),
  },
  handler: async (ctx, args) => {
    const exercise = await ctx.db.get("exercises", args.exerciseId);
    if (exercise === null) throw new ConvexError("EXERCISE_NOT_FOUND");
    const workout = await ctx.db.get("workouts", exercise.workoutId);
    if (workout === null) throw new ConvexError("WORKOUT_NOT_FOUND");
    const caller = await requireMember(ctx, workout.groupId);
    const userId = args.userId ?? caller.userId;
    if (userId !== caller.userId) {
      if (caller.group.adminId !== caller.userId) throw new ConvexError("NOT_ADMIN");
      if ((await getMembership(ctx, workout.groupId, userId)) === null) throw new ConvexError("MEMBER_NOT_FOUND");
    }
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
    return null;
  },
});
