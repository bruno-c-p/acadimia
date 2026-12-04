import { v } from "convex/values";
import { getAuthUserId } from "@convex-dev/auth/server";
import { query } from "./_generated/server";
import { getMembership } from "./lib";
import { exerciseKey } from "./sets";
import { cleanVolume } from "./volume";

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
    // Only people still in the group are ranked, like on the day's board: the
    // sets of someone who left stay stored but no longer push anyone down.
    const members = await ctx.db.query("members").withIndex("by_group", (q) => q.eq("groupId", args.groupId)).collect();
    const inGroup = new Set(members.map((member) => member.userId as string));
    const byWorkout = new Map<string, typeof totals>();
    for (const total of totals) if (inGroup.has(total.userId)) byWorkout.set(total.workoutId, [...(byWorkout.get(total.workoutId) ?? []), total]);

    const days: { date: string; volume: number; position: number | null; people: number }[] = [];
    const records = new Map<string, { name: string; kg: number; reps: number; date: string }>();

    for (const workout of workouts) {
      if (workout.status !== "published") continue;
      const everyone = byWorkout.get(workout._id) ?? [];
      // Rows stored before volumes were rounded compare the same as new ones.
      const volumes = everyone.map((total) => cleanVolume(total.volume));
      const mine = everyone.find((total) => total.userId === userId);
      const volume = cleanVolume(mine?.volume ?? 0);
      // Ties share a place: 1 + how many people moved strictly more.
      const position = volume > 0 ? 1 + volumes.filter((other) => other > volume).length : null;
      days.push({ date: workout.date, volume, position, people: volumes.filter((other) => other > 0).length });

      if (mine === undefined) continue;
      for (const best of mine.bests) {
        const exercise = await ctx.db.get("exercises", best.exerciseId);
        if (exercise === null) continue;
        const name = exercise.name;
        // Same rule as the weight suggestions: "Elevação" and "elevacao" are one exercise, one record.
        const key = exerciseKey(name);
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
