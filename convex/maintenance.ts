import { v } from "convex/values";
import { internalMutation } from "./_generated/server";
import { refreshWorkoutTotals } from "./totals";

export const clearBypassSets = internalMutation({
  args: { dryRun: v.boolean() },
  handler: async (ctx, args) => {
    const all = await ctx.db.query("setEntries").collect();
    const bypass = all.filter((entry) => entry.kg === 1 && entry.reps === 1);

    const nearMisses = all.filter((entry) => !(entry.kg === 1 && entry.reps === 1) && entry.kg <= 1 && entry.reps <= 1).length;

    const groups = new Map<string, { bypass: number; total: number }>();
    for (const entry of all) {
      const key = `${entry.userId}:${entry.exerciseId}`;
      const group = groups.get(key) ?? { bypass: 0, total: 0 };
      group.total += 1;
      if (entry.kg === 1 && entry.reps === 1) group.bypass += 1;
      groups.set(key, group);
    }
    const pairs = [...groups.values()].filter((group) => group.bypass > 0);

    if (!args.dryRun) {
      for (const entry of bypass) await ctx.db.delete("setEntries", entry._id);
      for (const workoutId of new Set(bypass.map((entry) => entry.workoutId))) await refreshWorkoutTotals(ctx, workoutId);
    }

    return {
      dryRun: args.dryRun,
      totalRows: all.length,
      rowsToDelete: bypass.length,
      membersAffected: new Set(bypass.map((entry) => entry.userId)).size,
      workoutsAffected: new Set(bypass.map((entry) => entry.workoutId)).size,
      exercisesPartlySkipped: pairs.filter((group) => group.bypass < group.total).length,
      exercisesFullySkipped: pairs.filter((group) => group.bypass === group.total).length,
      volumeRemovedKg: bypass.length,
      nearMissesLeftAlone: nearMisses,
    };
  },
});
