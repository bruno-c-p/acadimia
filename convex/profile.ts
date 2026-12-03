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

    // One row per person per day (see totals.ts), not every set ever logged.
    const totals = await ctx.db
      .query("dayTotals")
      .withIndex("by_group_date", (q) => q.eq("groupId", args.groupId).lte("date", args.today))
      .collect();
    const byWorkout = new Map<string, typeof totals>();
    for (const total of totals) byWorkout.set(total.workoutId, [...(byWorkout.get(total.workoutId) ?? []), total]);

    const days: { date: string; volume: number; position: number | null; people: number }[] = [];
    const records = new Map<string, { name: string; kg: number; reps: number; date: string }>();

    for (const workout of workouts) {
      if (workout.status !== "published") continue;
      const everyone = byWorkout.get(workout._id) ?? [];
      const volumes = everyone.map((total) => total.volume);
      const mine = everyone.find((total) => total.userId === userId);
      const volume = mine?.volume ?? 0;
      // Ties share a place: 1 + how many people moved strictly more.
      const position = volume > 0 ? 1 + volumes.filter((other) => other > volume).length : null;
      days.push({ date: workout.date, volume, position, people: volumes.filter((other) => other > 0).length });

      if (mine === undefined) continue;
      for (const best of mine.bests) {
        const exercise = await ctx.db.get("exercises", best.exerciseId);
        if (exercise === null) continue;
        const name = exercise.name;
        const key = name.toLocaleLowerCase("pt-BR");
        const record = records.get(key);
        if (record === undefined || best.kg > record.kg || (best.kg === record.kg && best.reps > record.reps)) {
          records.set(key, { name, kg: best.kg, reps: best.reps, date: workout.date });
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
