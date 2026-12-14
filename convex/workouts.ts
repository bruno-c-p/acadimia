import { ConvexError, v } from "convex/values";
import type { Id } from "./_generated/dataModel";
import { mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server";
import { getAuthUserId } from "@convex-dev/auth/server";
import { cleanName, exercisesOf, getMembership, isDateKey, isGroupAdmin, requireAdmin } from "./lib";
import { refreshWorkoutTotals } from "./totals";
import { exerciseKey } from "./volume";

function checkDate(date: string) {
  if (!isDateKey(date)) throw new ConvexError("BAD_DATE");
}

async function findWorkout(ctx: Pick<QueryCtx, "db">, groupId: Id<"groups">, date: string) {
  return await ctx.db
    .query("workouts")
    .withIndex("by_group_date", (q) => q.eq("groupId", groupId).eq("date", date))
    .unique();
}

function checkSets(sets: number) {
  if (!Number.isInteger(sets) || sets < 1 || sets > 10) throw new ConvexError("BAD_SETS");
}

async function draftFor(ctx: MutationCtx, groupId: Id<"groups">, date: string) {
  const workout = await findWorkout(ctx, groupId, date);
  const solo = (await ctx.db.get("groups", groupId))?.solo === true;
  const workoutId = workout?._id ?? (await ctx.db.insert("workouts", { groupId, date, status: solo ? "published" : "draft" }));
  const existing = await exercisesOf(ctx, workoutId);
  return { workoutId, nextOrder: (existing.at(-1)?.order ?? -1) + 1 };
}

async function requireExerciseAdmin(ctx: MutationCtx, exerciseId: Id<"exercises">) {
  const exercise = await ctx.db.get("exercises", exerciseId);
  if (exercise === null) throw new ConvexError("EXERCISE_NOT_FOUND");
  const workout = await ctx.db.get("workouts", exercise.workoutId);
  if (workout === null) throw new ConvexError("WORKOUT_NOT_FOUND");
  await requireAdmin(ctx, workout.groupId);
  return { exercise, workout };
}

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

    const found = await findWorkout(ctx, args.groupId, args.date);
    const workout = found !== null && (found.status === "published" || isAdmin) ? found : null;

    const exerciseRows = workout === null ? [] : await exercisesOf(ctx, workout._id);
    const entryRows = workout === null ? [] : await ctx.db.query("setEntries").withIndex("by_workout", (q) => q.eq("workoutId", workout._id)).collect();

    return {
      group: { name: group.name, code: group.code, solo: group.solo === true },
      isAdmin,
      members,
      workout: workout === null ? null : { workoutId: workout._id, date: workout.date, status: workout.status },
      exercises: exerciseRows.map((e) => ({ exerciseId: e._id, name: e.name, sets: e.sets })),
      entries: entryRows.map((s) => ({ exerciseId: s.exerciseId, userId: s.userId, setIndex: s.setIndex, kg: s.kg, reps: s.reps })),
    };
  },
});

export const planned = query({
  args: { groupId: v.id("groups"), from: v.string(), to: v.string() },
  handler: async (ctx, args) => {
    checkDate(args.from);
    checkDate(args.to);
    if (!(await isGroupAdmin(ctx, args.groupId))) return [];
    const workouts = await ctx.db
      .query("workouts")
      .withIndex("by_group_date", (q) => q.eq("groupId", args.groupId).gte("date", args.from).lte("date", args.to))
      .collect();
    return workouts.map((workout) => ({ date: workout.date, status: workout.status }));
  },
});

export const addExercise = mutation({
  args: { groupId: v.id("groups"), date: v.string(), name: v.string(), sets: v.number() },
  handler: async (ctx, args) => {
    checkDate(args.date);
    await requireAdmin(ctx, args.groupId);
    const name = cleanName(args.name, 40);
    checkSets(args.sets);
    const { workoutId, nextOrder } = await draftFor(ctx, args.groupId, args.date);
    return await ctx.db.insert("exercises", { workoutId, name, sets: args.sets, order: nextOrder });
  },
});

export const removeExercise = mutation({
  args: { exerciseId: v.id("exercises") },
  handler: async (ctx, args) => {
    if ((await ctx.db.get("exercises", args.exerciseId)) === null) return null;
    const { workout } = await requireExerciseAdmin(ctx, args.exerciseId);
    const solo = (await ctx.db.get("groups", workout.groupId))?.solo === true;
    if (workout.status === "published" && !solo) {
      const siblings = await ctx.db.query("exercises").withIndex("by_workout", (q) => q.eq("workoutId", workout._id)).take(2);
      if (siblings.length <= 1) throw new ConvexError("LAST_EXERCISE");
    }

    const entries = await ctx.db
      .query("setEntries")
      .withIndex("by_exercise_user_set", (q) => q.eq("exerciseId", args.exerciseId))
      .collect();
    for (const entry of entries) await ctx.db.delete("setEntries", entry._id);
    await ctx.db.delete("exercises", args.exerciseId);
    if (solo && (await ctx.db.query("exercises").withIndex("by_workout", (q) => q.eq("workoutId", workout._id)).first()) === null) {
      await ctx.db.delete("workouts", workout._id);
    }
    await refreshWorkoutTotals(ctx, workout._id);
    return null;
  },
});

export const updateExercise = mutation({
  args: { exerciseId: v.id("exercises"), name: v.string(), sets: v.number() },
  handler: async (ctx, args) => {
    const { exercise, workout } = await requireExerciseAdmin(ctx, args.exerciseId);
    const name = cleanName(args.name, 40);
    checkSets(args.sets);

    if (args.sets < exercise.sets) {
      const entries = await ctx.db
        .query("setEntries")
        .withIndex("by_exercise_user_set", (q) => q.eq("exerciseId", args.exerciseId))
        .collect();
      if (entries.some((entry) => entry.setIndex >= args.sets)) throw new ConvexError("SETS_ALREADY_LOGGED");
    }
    await ctx.db.patch("exercises", args.exerciseId, { name, sets: args.sets });
    if (name !== exercise.name) await refreshWorkoutTotals(ctx, workout._id);
    return null;
  },
});

export const moveExercise = mutation({
  args: { exerciseId: v.id("exercises"), direction: v.union(v.literal("up"), v.literal("down")) },
  handler: async (ctx, args) => {
    const { workout } = await requireExerciseAdmin(ctx, args.exerciseId);
    const list = await exercisesOf(ctx, workout._id);
    const from = list.findIndex((e) => e._id === args.exerciseId);
    const to = args.direction === "up" ? from - 1 : from + 1;
    if (to < 0 || to >= list.length) return null;
    [list[from], list[to]] = [list[to], list[from]];
    for (const [index, item] of list.entries()) {
      if (item.order !== index) await ctx.db.patch("exercises", item._id, { order: index });
    }
    return null;
  },
});

export const recent = query({
  args: { groupId: v.id("groups"), before: v.string() },
  handler: async (ctx, args) => {
    checkDate(args.before);
    if (!(await isGroupAdmin(ctx, args.groupId))) return [];
    const workouts = await ctx.db
      .query("workouts")
      .withIndex("by_group_date", (q) => q.eq("groupId", args.groupId).lt("date", args.before))
      .order("desc")
      .take(8);
    const result = [];
    for (const workout of workouts) {
      const exercises = await exercisesOf(ctx, workout._id);
      if (exercises.length > 0) result.push({ date: workout.date, exercises: exercises.map((e) => ({ name: e.name, sets: e.sets })) });
    }
    return result;
  },
});

const NAME_LOOKBACK_WORKOUTS = 60;

export const exerciseNames = query({
  args: { groupId: v.id("groups") },
  handler: async (ctx, args) => {
    if (!(await isGroupAdmin(ctx, args.groupId))) return [];
    const workouts = await ctx.db
      .query("workouts")
      .withIndex("by_group_date", (q) => q.eq("groupId", args.groupId))
      .order("desc")
      .take(NAME_LOOKBACK_WORKOUTS);
    const seen = new Map<string, { name: string; uses: number; first: number }>();
    for (const workout of workouts) {
      const exercises = await ctx.db.query("exercises").withIndex("by_workout", (q) => q.eq("workoutId", workout._id)).collect();
      for (const exercise of exercises) {
        const key = exerciseKey(exercise.name);
        const found = seen.get(key);
        if (found === undefined) seen.set(key, { name: exercise.name, uses: 1, first: seen.size });
        else found.uses++;
      }
    }
    return [...seen.values()].sort((a, b) => b.uses - a.uses || a.first - b.first).map((item) => item.name);
  },
});

export const copyFrom = mutation({
  args: { groupId: v.id("groups"), date: v.string(), fromDate: v.string() },
  handler: async (ctx, args) => {
    checkDate(args.date);
    checkDate(args.fromDate);
    await requireAdmin(ctx, args.groupId);
    if (args.date === args.fromDate) throw new ConvexError("SAME_DAY");
    const source = await findWorkout(ctx, args.groupId, args.fromDate);
    if (source === null) throw new ConvexError("WORKOUT_NOT_FOUND");
    const sourceExercises = await exercisesOf(ctx, source._id);
    if (sourceExercises.length === 0) throw new ConvexError("NO_EXERCISES");

    const { workoutId, nextOrder } = await draftFor(ctx, args.groupId, args.date);
    let order = nextOrder;
    for (const exercise of sourceExercises) {
      await ctx.db.insert("exercises", { workoutId, name: exercise.name, sets: exercise.sets, order: order++ });
    }
    return sourceExercises.length;
  },
});

export const publish = mutation({
  args: { groupId: v.id("groups"), date: v.string() },
  handler: async (ctx, args) => {
    checkDate(args.date);
    await requireAdmin(ctx, args.groupId);
    const workout = await findWorkout(ctx, args.groupId, args.date);
    if (workout === null) throw new ConvexError("WORKOUT_NOT_FOUND");
    if ((await exercisesOf(ctx, workout._id)).length === 0) throw new ConvexError("NO_EXERCISES");
    await ctx.db.patch("workouts", workout._id, { status: "published" });
    return null;
  },
});
