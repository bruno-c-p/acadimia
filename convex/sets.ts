import { ConvexError, v } from "convex/values";
import { getAuthUserId } from "@convex-dev/auth/server";
import type { Id } from "./_generated/dataModel";
import { mutation, query } from "./_generated/server";
import { getMembership, requireMember } from "./lib";
import { refreshDayTotal } from "./totals";

const LOOKBACK_WORKOUTS = 60;

export function exerciseKey(name: string): string {
  return name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().replace(/\s+/g, " ").toLowerCase();
}

export const lastLoads = query({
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

    const wanted = new Map<string, Id<"exercises">[]>();
    for (const exercise of exercises) {
      const key = exerciseKey(exercise.name);
      wanted.set(key, [...(wanted.get(key) ?? []), exercise._id]);
    }
    const loads: { exerciseId: Id<"exercises">; date: string; kg: (number | null)[]; reps: (number | null)[] }[] = [];
    const earlier = ctx.db
      .query("workouts")
      .withIndex("by_group_date", (q) => q.eq("groupId", args.groupId).lt("date", args.date))
      .order("desc");
    let looked = 0;
    for await (const workout of earlier) {
      if (wanted.size === 0 || looked++ >= LOOKBACK_WORKOUTS) break;
      if (workout.status !== "published") continue;
      const past = await ctx.db.query("exercises").withIndex("by_workout", (q) => q.eq("workoutId", workout._id)).collect();
      for (const exercise of past) {
        const key = exerciseKey(exercise.name);
        const todayIds = wanted.get(key);
        if (todayIds === undefined) continue;
        const sets = await ctx.db
          .query("setEntries")
          .withIndex("by_exercise_user_set", (q) => q.eq("exerciseId", exercise._id).eq("userId", userId))
          .collect();
        if (sets.length === 0) continue;
        const byIndex = Array.from({ length: Math.max(...sets.map((set) => set.setIndex)) + 1 }, (_, i) => sets.find((set) => set.setIndex === i));
        const kg = byIndex.map((set) => set?.kg ?? null);
        const reps = byIndex.map((set) => set?.reps ?? null);
        for (const exerciseId of todayIds) loads.push({ exerciseId, date: workout.date, kg, reps });
        wanted.delete(key);
      }
    }
    return loads;
  },
});

export const save = mutation({
  args: {
    exerciseId: v.id("exercises"),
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
    await refreshDayTotal(ctx, workout._id, userId);
    return null;
  },
});
