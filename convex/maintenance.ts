import { v } from "convex/values";
import { internalMutation } from "./_generated/server";
import { refreshWorkoutTotals } from "./totals";

/**
 * One-off cleanup after partial saves were allowed. Before that, a set could
 * only be skipped by typing 1 kg x 1 rep, so those rows are not real sets.
 * Now a set that was not done has no row at all, so they are deleted.
 *
 * Internal: runs only from the dashboard or the CLI, never from the app.
 *   npx convex run --prod maintenance:clearBypassSets '{"dryRun": true}'
 *   npx convex run --prod maintenance:clearBypassSets '{"dryRun": false}'
 * With dryRun it changes nothing and only reports what it would delete.
 * Remove this file once it has run in production.
 */
export const clearBypassSets = internalMutation({
  args: { dryRun: v.boolean() },
  handler: async (ctx, args) => {
    const all = await ctx.db.query("setEntries").collect();
    const bypass = all.filter((entry) => entry.kg === 1 && entry.reps === 1);

    // For the report: rows that look like a skip but are not exactly 1 x 1 are left alone.
    const nearMisses = all.filter((entry) => !(entry.kg === 1 && entry.reps === 1) && entry.kg <= 1 && entry.reps <= 1).length;

    // How many (member, exercise) pairs had every set at 1 x 1, i.e. the whole exercise skipped.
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
      volumeRemovedKg: bypass.length, // each row was 1 kg x 1 rep
      nearMissesLeftAlone: nearMisses,
    };
  },
});
