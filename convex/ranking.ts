import { v } from "convex/values";
import { query } from "./_generated/server";
import { myMembership } from "./lib";
import { sumMemberVolume } from "./totals";
import { cleanVolume } from "./volume";

export const totals = query({
  args: { groupId: v.id("groups"), from: v.optional(v.string()), to: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const membership = await myMembership(ctx, args.groupId);
    if (membership === null) return null;
    const userId = membership.userId;

    const members = await ctx.db.query("members").withIndex("by_group", (q) => q.eq("groupId", args.groupId)).collect();
    const volumes = new Map<string, number>();
    if (args.from === undefined && args.to === undefined) {
      for (const member of members) {
        const row = await ctx.db
          .query("memberTotals")
          .withIndex("by_group_user", (q) => q.eq("groupId", args.groupId).eq("userId", member.userId))
          .unique();
        volumes.set(member.userId, row?.volume ?? (await sumMemberVolume(ctx, args.groupId, member.userId)));
      }
    } else {
      const range = { from: args.from ?? "0000-00-00", to: args.to ?? "9999-99-99" };
      const workouts = await ctx.db
        .query("workouts")
        .withIndex("by_group_date", (q) => q.eq("groupId", args.groupId).gte("date", range.from).lte("date", range.to))
        .collect();
      const published = new Set(workouts.filter((workout) => workout.status === "published").map((workout) => workout._id as string));
      const totals = await ctx.db
        .query("dayTotals")
        .withIndex("by_group_date", (q) => q.eq("groupId", args.groupId).gte("date", range.from).lte("date", range.to))
        .collect();
      for (const total of totals) if (published.has(total.workoutId)) volumes.set(total.userId, (volumes.get(total.userId) ?? 0) + total.volume);
    }

    return members.map((member) => ({
      userId: member.userId,
      nickname: member.nickname,
      isMe: member.userId === userId,
      volume: cleanVolume(volumes.get(member.userId) ?? 0),
    }));
  },
});
