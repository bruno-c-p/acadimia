import { ConvexError, v } from "convex/values";
import type { Id } from "./_generated/dataModel";
import { mutation, query, type QueryCtx } from "./_generated/server";
import { getAuthUserId } from "@convex-dev/auth/server";
import { cleanName, getMembership, isDateKey, requireAdmin } from "./lib";
import { refreshWorkoutTotals } from "./totals";

/** A real calendar day as YYYY-MM-DD: the regex alone let "2026-02-30" create a workout nobody's phone ever opens. */
function checkDate(date: string) {
  if (!isDateKey(date)) throw new ConvexError("BAD_DATE");
}

async function findWorkout(ctx: Pick<QueryCtx, "db">, groupId: Id<"groups">, date: string) {
  return await ctx.db
    .query("workouts")
    .withIndex("by_group_date", (q) => q.eq("groupId", groupId).eq("date", date))
    .unique();
}

/**
 * The workout of one day with everything the screens need: exercises, every
 * member's sets and the member list. Clients compute volume (kg x reps) and
 * the ranking from this, and the subscription keeps the scoreboard live.
 * Members only see published workouts; the admin also sees the draft.
 * Returns null (instead of throwing) when the caller is signed out or not in
 * the group, because a live subscription outlives a sign-out for a moment.
 */
export const forDate = query({
  args: { groupId: v.id("groups"), date: v.string() },
  handler: async (ctx, args) => {
    checkDate(args.date);
    const userId = await getAuthUserId(ctx);
    if (userId === null) return null;
    const group = await ctx.db.get("groups", args.groupId);
    if (group === null || (await getMembership(ctx, args.groupId, userId)) === null) return null;
    const isAdmin = group.adminId === userId;

    const memberRows = await ctx.db.query("members").withIndex("by_group", (q) => q.eq("groupId", args.groupId)).collect();
    const members = memberRows.map((row) => ({ userId: row.userId, nickname: row.nickname, isMe: row.userId === userId, isAdmin: row.userId === group.adminId }));

    // Members never see a draft; for them it is the same as no workout yet.
    const found = await findWorkout(ctx, args.groupId, args.date);
    const workout = found !== null && (found.status === "published" || isAdmin) ? found : null;

    const exerciseRows = workout === null ? [] : await ctx.db.query("exercises").withIndex("by_workout", (q) => q.eq("workoutId", workout._id)).collect();
    const entryRows = workout === null ? [] : await ctx.db.query("setEntries").withIndex("by_workout", (q) => q.eq("workoutId", workout._id)).collect();

    return {
      group: { name: group.name, code: group.code },
      isAdmin,
      members,
      workout: workout === null ? null : { workoutId: workout._id, date: workout.date, status: workout.status },
      exercises: exerciseRows.sort((a, b) => a.order - b.order).map((e) => ({ exerciseId: e._id, name: e.name, sets: e.sets })),
      entries: entryRows.map((s) => ({ exerciseId: s.exerciseId, userId: s.userId, setIndex: s.setIndex, kg: s.kg, reps: s.reps })),
    };
  },
});

/** Admin: which days between two dates (inclusive) already have a workout, and its status. */
export const planned = query({
  args: { groupId: v.id("groups"), from: v.string(), to: v.string() },
  handler: async (ctx, args) => {
    checkDate(args.from);
    checkDate(args.to);
    const userId = await getAuthUserId(ctx);
    if (userId === null) return [];
    const group = await ctx.db.get("groups", args.groupId);
    if (group === null || group.adminId !== userId) return [];
    const workouts = await ctx.db
      .query("workouts")
      .withIndex("by_group_date", (q) => q.eq("groupId", args.groupId).gte("date", args.from).lte("date", args.to))
      .collect();
    return workouts.map((workout) => ({ date: workout.date, status: workout.status }));
  },
});

/** Admin: adds an exercise to the day's workout, creating the draft if needed. */
export const addExercise = mutation({
  args: { groupId: v.id("groups"), date: v.string(), name: v.string(), sets: v.number() },
  handler: async (ctx, args) => {
    checkDate(args.date);
    await requireAdmin(ctx, args.groupId);
    const name = cleanName(args.name, 40);
    if (!Number.isInteger(args.sets) || args.sets < 1 || args.sets > 10) throw new ConvexError("BAD_SETS");

    const workout = await findWorkout(ctx, args.groupId, args.date);
    const workoutId = workout?._id ?? (await ctx.db.insert("workouts", { groupId: args.groupId, date: args.date, status: "draft" }));
    const existing = await ctx.db.query("exercises").withIndex("by_workout", (q) => q.eq("workoutId", workoutId)).collect();
    const order = existing.reduce((max, e) => Math.max(max, e.order), -1) + 1;
    return await ctx.db.insert("exercises", { workoutId, name, sets: args.sets, order });
  },
});

/** Admin: removes an exercise and every set logged for it. Never the last one of a published workout. */
export const removeExercise = mutation({
  args: { exerciseId: v.id("exercises") },
  handler: async (ctx, args) => {
    const exercise = await ctx.db.get("exercises", args.exerciseId);
    if (exercise === null) return null;
    const workout = await ctx.db.get("workouts", exercise.workoutId);
    if (workout === null) throw new ConvexError("WORKOUT_NOT_FOUND");
    await requireAdmin(ctx, workout.groupId);
    // A published workout always has something to do: the last exercise can only be swapped, not removed.
    if (workout.status === "published") {
      const siblings = await ctx.db.query("exercises").withIndex("by_workout", (q) => q.eq("workoutId", workout._id)).take(2);
      if (siblings.length <= 1) throw new ConvexError("LAST_EXERCISE");
    }

    const entries = await ctx.db
      .query("setEntries")
      .withIndex("by_exercise_user_set", (q) => q.eq("exerciseId", args.exerciseId))
      .collect();
    for (const entry of entries) await ctx.db.delete("setEntries", entry._id);
    await ctx.db.delete("exercises", args.exerciseId);
    await refreshWorkoutTotals(ctx, workout._id);
    return null;
  },
});

/**
 * Admin: fixes an exercise's name or set count. Sets already logged stay; the
 * count can't go below the highest set someone already logged, so nothing is lost.
 */
export const updateExercise = mutation({
  args: { exerciseId: v.id("exercises"), name: v.string(), sets: v.number() },
  handler: async (ctx, args) => {
    const exercise = await ctx.db.get("exercises", args.exerciseId);
    if (exercise === null) throw new ConvexError("EXERCISE_NOT_FOUND");
    const workout = await ctx.db.get("workouts", exercise.workoutId);
    if (workout === null) throw new ConvexError("WORKOUT_NOT_FOUND");
    await requireAdmin(ctx, workout.groupId);
    const name = cleanName(args.name, 40);
    if (!Number.isInteger(args.sets) || args.sets < 1 || args.sets > 10) throw new ConvexError("BAD_SETS");

    if (args.sets < exercise.sets) {
      const entries = await ctx.db
        .query("setEntries")
        .withIndex("by_exercise_user_set", (q) => q.eq("exerciseId", args.exerciseId))
        .collect();
      if (entries.some((entry) => entry.setIndex >= args.sets)) throw new ConvexError("SETS_ALREADY_LOGGED");
    }
    await ctx.db.patch("exercises", args.exerciseId, { name, sets: args.sets });
    return null;
  },
});

/** Admin: swaps an exercise with the one above or below it. */
export const moveExercise = mutation({
  args: { exerciseId: v.id("exercises"), direction: v.union(v.literal("up"), v.literal("down")) },
  handler: async (ctx, args) => {
    const exercise = await ctx.db.get("exercises", args.exerciseId);
    if (exercise === null) throw new ConvexError("EXERCISE_NOT_FOUND");
    const workout = await ctx.db.get("workouts", exercise.workoutId);
    if (workout === null) throw new ConvexError("WORKOUT_NOT_FOUND");
    await requireAdmin(ctx, workout.groupId);

    const list = (await ctx.db.query("exercises").withIndex("by_workout", (q) => q.eq("workoutId", workout._id)).collect()).sort(
      (a, b) => a.order - b.order,
    );
    const from = list.findIndex((e) => e._id === args.exerciseId);
    const to = args.direction === "up" ? from - 1 : from + 1;
    if (to < 0 || to >= list.length) return null;
    [list[from], list[to]] = [list[to], list[from]];
    // Renumber the whole list, which also repairs any duplicate orders.
    for (const [index, item] of list.entries()) {
      if (item.order !== index) await ctx.db.patch("exercises", item._id, { order: index });
    }
    return null;
  },
});

/** Admin: the last days before `before` that had a workout, to copy exercises from. */
export const recent = query({
  args: { groupId: v.id("groups"), before: v.string() },
  handler: async (ctx, args) => {
    checkDate(args.before);
    const userId = await getAuthUserId(ctx);
    if (userId === null) return [];
    const group = await ctx.db.get("groups", args.groupId);
    if (group === null || group.adminId !== userId) return [];
    const workouts = await ctx.db
      .query("workouts")
      .withIndex("by_group_date", (q) => q.eq("groupId", args.groupId).lt("date", args.before))
      .order("desc")
      .take(8);
    const result = [];
    for (const workout of workouts) {
      const exercises = (await ctx.db.query("exercises").withIndex("by_workout", (q) => q.eq("workoutId", workout._id)).collect()).sort(
        (a, b) => a.order - b.order,
      );
      if (exercises.length > 0) result.push({ date: workout.date, exercises: exercises.map((e) => ({ name: e.name, sets: e.sets })) });
    }
    return result;
  },
});

/**
 * Admin: appends the exercises of another day's workout to this day's,
 * creating the draft if needed. Only the plan is copied, never anyone's sets.
 */
export const copyFrom = mutation({
  args: { groupId: v.id("groups"), date: v.string(), fromDate: v.string() },
  handler: async (ctx, args) => {
    checkDate(args.date);
    checkDate(args.fromDate);
    await requireAdmin(ctx, args.groupId);
    if (args.date === args.fromDate) throw new ConvexError("SAME_DAY");
    const source = await findWorkout(ctx, args.groupId, args.fromDate);
    if (source === null) throw new ConvexError("WORKOUT_NOT_FOUND");
    const sourceExercises = (await ctx.db.query("exercises").withIndex("by_workout", (q) => q.eq("workoutId", source._id)).collect()).sort(
      (a, b) => a.order - b.order,
    );
    if (sourceExercises.length === 0) throw new ConvexError("NO_EXERCISES");

    const workout = await findWorkout(ctx, args.groupId, args.date);
    const workoutId = workout?._id ?? (await ctx.db.insert("workouts", { groupId: args.groupId, date: args.date, status: "draft" }));
    const existing = await ctx.db.query("exercises").withIndex("by_workout", (q) => q.eq("workoutId", workoutId)).collect();
    let order = existing.reduce((max, e) => Math.max(max, e.order), -1) + 1;
    for (const exercise of sourceExercises) {
      await ctx.db.insert("exercises", { workoutId, name: exercise.name, sets: exercise.sets, order: order++ });
    }
    return sourceExercises.length;
  },
});

/** Admin: makes the day's workout visible to the group. */
export const publish = mutation({
  args: { groupId: v.id("groups"), date: v.string() },
  handler: async (ctx, args) => {
    checkDate(args.date);
    await requireAdmin(ctx, args.groupId);
    const workout = await findWorkout(ctx, args.groupId, args.date);
    if (workout === null) throw new ConvexError("WORKOUT_NOT_FOUND");
    const exercises = await ctx.db.query("exercises").withIndex("by_workout", (q) => q.eq("workoutId", workout._id)).collect();
    if (exercises.length === 0) throw new ConvexError("NO_EXERCISES");
    await ctx.db.patch("workouts", workout._id, { status: "published" });
    return null;
  },
});
