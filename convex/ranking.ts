import { v } from "convex/values";
import { getAuthUserId } from "@convex-dev/auth/server";
import { query } from "./_generated/server";
import { getMembership } from "./lib";

/**
 * Total volume (kg x reps) per member over published workouts between two
 * dates, inclusive (YYYY-MM-DD). Omit both for the all-time ranking.
 * Returns null when the caller is signed out or not in the group.
 */
export const totals = query({
  args: { groupId: v.id("groups"), from: v.optional(v.string()), to: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (userId === null) return null;
    if ((await getMembership(ctx, args.groupId, userId)) === null) return null;

    const workouts = await ctx.db
      .query("workouts")
      .withIndex("by_group_date", (q) =>
        q.eq("groupId", args.groupId).gte("date", args.from ?? "0000-00-00").lte("date", args.to ?? "9999-99-99"),
      )
      .collect();

    const volumes = new Map<string, number>();
    for (const workout of workouts) {
      if (workout.status !== "published") continue;
      const entries = await ctx.db.query("setEntries").withIndex("by_workout", (q) => q.eq("workoutId", workout._id)).collect();
      for (const entry of entries) {
        volumes.set(entry.userId, (volumes.get(entry.userId) ?? 0) + entry.kg * entry.reps);
      }
    }

    const members = await ctx.db.query("members").withIndex("by_group", (q) => q.eq("groupId", args.groupId)).collect();
    return members.map((member) => ({
      userId: member.userId,
      nickname: member.nickname,
      isMe: member.userId === userId,
      volume: volumes.get(member.userId) ?? 0,
    }));
  },
});
