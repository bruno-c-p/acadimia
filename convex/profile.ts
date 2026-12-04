import { v } from "convex/values";
import { getAuthUserId } from "@convex-dev/auth/server";
import { query } from "./_generated/server";
import { getMembership } from "./lib";
import { exerciseKey } from "./sets";
import { workoutVolumes } from "./totals";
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

    // Rollups from totals.ts: my own row per day, and everyone's volumes per
    // workout, instead of every member's row for every day.
    const mineRows = await ctx.db
      .query("dayTotals")
      .withIndex("by_group_user_date", (q) => q.eq("groupId", args.groupId).eq("userId", userId).lte("date", args.today))
      .collect();
    const myTotals = new Map(mineRows.map((row) => [row.workoutId as string, row]));
    const summaries = await ctx.db
      .query("workoutTotals")
      .withIndex("by_group_date", (q) => q.eq("groupId", args.groupId).lte("date", args.today))
      .collect();
    const everyone = new Map(summaries.map((row) => [row.workoutId as string, row.volumes]));

    const days: { date: string; volume: number; position: number | null; people: number }[] = [];
    const records = new Map<string, { name: string; kg: number; reps: number; date: string }>();

    for (const workout of workouts) {
      if (workout.status !== "published") continue;
      const mine = myTotals.get(workout._id);
      // No summary row: nobody logged that day, or the backfill has not run yet.
      const volumes = (everyone.get(workout._id) ?? (await workoutVolumes(ctx, workout))).map(cleanVolume);
      // Rows stored before volumes were rounded compare the same as new ones.
      const volume = cleanVolume(mine?.volume ?? 0);
      // Ties share a place: 1 + how many people moved strictly more.
      const position = volume > 0 ? 1 + volumes.filter((other) => other > volume).length : null;
      days.push({ date: workout.date, volume, position, people: volumes.filter((other) => other > 0).length });

      if (mine === undefined) continue;
      for (const best of mine.bests) {
        const name = best.name || (await ctx.db.get("exercises", best.exerciseId))?.name;
        if (name === undefined) continue;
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
