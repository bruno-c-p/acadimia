import { v } from "convex/values";
import { getAuthUserId } from "@convex-dev/auth/server";
import { query } from "./_generated/server";
import { getMembership } from "./lib";

/**
 * The signed-in member's numbers in one group: every published workout up to
 * `today` (YYYY-MM-DD, the phone's date) with their volume and place that day,
 * plus the heaviest set they ever logged per exercise name.
 * Returns null when the caller is signed out or not in the group.
 */
export const mine = query({
  args: { groupId: v.id("groups"), today: v.string() },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (userId === null) return null;
    const group = await ctx.db.get("groups", args.groupId);
    const membership = await getMembership(ctx, args.groupId, userId);
    if (group === null || membership === null) return null;

    const workouts = await ctx.db
      .query("workouts")
      .withIndex("by_group_date", (q) => q.eq("groupId", args.groupId).lte("date", args.today))
      .collect();

    const days: { date: string; volume: number; position: number | null; people: number }[] = [];
    const records = new Map<string, { name: string; kg: number; reps: number; date: string }>();

    for (const workout of workouts) {
      if (workout.status !== "published") continue;
      const entries = await ctx.db.query("setEntries").withIndex("by_workout", (q) => q.eq("workoutId", workout._id)).collect();
      const volumes = new Map<string, number>();
      for (const entry of entries) volumes.set(entry.userId, (volumes.get(entry.userId) ?? 0) + entry.kg * entry.reps);
      const volume = volumes.get(userId) ?? 0;
      // Ties share a place: 1 + how many people moved strictly more.
      const position = volume > 0 ? 1 + [...volumes.values()].filter((other) => other > volume).length : null;
      days.push({ date: workout.date, volume, position, people: [...volumes.values()].filter((other) => other > 0).length });

      const mine = entries.filter((entry) => entry.userId === userId);
      if (mine.length === 0) continue;
      const exercises = await ctx.db.query("exercises").withIndex("by_workout", (q) => q.eq("workoutId", workout._id)).collect();
      const names = new Map(exercises.map((exercise) => [exercise._id as string, exercise.name]));
      for (const entry of mine) {
        const name = names.get(entry.exerciseId);
        if (name === undefined) continue;
        const key = name.toLocaleLowerCase("pt-BR");
        const best = records.get(key);
        if (best === undefined || entry.kg > best.kg || (entry.kg === best.kg && entry.reps > best.reps)) {
          records.set(key, { name, kg: entry.kg, reps: entry.reps, date: workout.date });
        }
      }
    }

    return {
      nickname: membership.nickname,
      isAdmin: group.adminId === userId,
      groupName: group.name,
      days: days.sort((a, b) => a.date.localeCompare(b.date)),
      records: [...records.values()].sort((a, b) => b.kg - a.kg || a.name.localeCompare(b.name)),
    };
  },
});
