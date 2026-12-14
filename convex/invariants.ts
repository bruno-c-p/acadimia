import { v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { internalQuery, type QueryCtx } from "./_generated/server";
import { isDateKey } from "./lib";
import { cleanVolume } from "./volume";

export type Tables = {
  groups: Doc<"groups">[];
  members: Doc<"members">[];
  joinRequests: Doc<"joinRequests">[];
  workouts: Doc<"workouts">[];
  exercises: Doc<"exercises">[];
  setEntries: Doc<"setEntries">[];
  dayTotals: Doc<"dayTotals">[];
  workoutTotals: Doc<"workoutTotals">[];
  memberTotals: Doc<"memberTotals">[];
};

function expectedTotal(entries: Doc<"setEntries">[]) {
  let volume = 0;
  const bests = new Map<string, { kg: number; reps: number }>();
  for (const entry of entries) {
    volume += entry.kg * entry.reps;
    const best = bests.get(entry.exerciseId);
    if (best === undefined || entry.kg > best.kg || (entry.kg === best.kg && entry.reps > best.reps)) bests.set(entry.exerciseId, { kg: entry.kg, reps: entry.reps });
  }
  return { volume: cleanVolume(volume), bests };
}

export const CODE = /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/;

function duplicates<T>(rows: T[], key: (row: T) => string): string[] {
  const seen = new Set<string>();
  const dupes = new Set<string>();
  for (const row of rows) {
    const k = key(row);
    if (seen.has(k)) dupes.add(k);
    seen.add(k);
  }
  return [...dupes];
}

export function findViolations(t: Tables): string[] {
  const out: string[] = [];
  const groups = new Map(t.groups.map((row) => [row._id as string, row]));
  const workouts = new Map(t.workouts.map((row) => [row._id as string, row]));
  const exercises = new Map(t.exercises.map((row) => [row._id as string, row]));
  const memberKey = (groupId: string, userId: string) => `${groupId}/${userId}`;
  const memberships = new Set(t.members.map((row) => memberKey(row.groupId, row.userId)));

  for (const group of t.groups) {
    if (!memberships.has(memberKey(group._id, group.adminId))) out.push(`ADMIN_NOT_MEMBER ${group._id}`);
    if (!CODE.test(group.code)) out.push(`BAD_CODE ${group._id}`);
  }
  for (const code of duplicates(t.groups, (row) => row.code)) out.push(`DUPLICATE_CODE ${code}`);

  const soloGroups = new Set(t.groups.filter((row) => row.solo === true).map((row) => row._id as string));
  for (const group of t.groups) {
    if (group.solo !== true) continue;
    const people = t.members.filter((row) => row.groupId === group._id);
    if (people.length !== 1 || people[0].userId !== group.adminId) out.push(`SOLO_NOT_ALONE ${group._id}`);
    if (t.joinRequests.some((row) => row.groupId === group._id)) out.push(`SOLO_REQUEST ${group._id}`);
  }
  for (const k of duplicates(
    t.members.filter((row) => soloGroups.has(row.groupId)),
    (row) => row.userId,
  ))
    out.push(`TWO_SOLO ${k}`);

  for (const k of duplicates(t.members, (row) => memberKey(row.groupId, row.userId))) out.push(`DUPLICATE_MEMBER ${k}`);
  for (const k of duplicates(t.joinRequests, (row) => memberKey(row.groupId, row.userId))) out.push(`DUPLICATE_REQUEST ${k}`);
  for (const row of t.members) if (!groups.has(row.groupId)) out.push(`ORPHAN_MEMBER ${row._id}`);
  for (const row of t.joinRequests) {
    if (!groups.has(row.groupId)) out.push(`ORPHAN_REQUEST ${row._id}`);
    if (memberships.has(memberKey(row.groupId, row.userId))) out.push(`REQUEST_FROM_MEMBER ${row._id}`);
  }

  for (const k of duplicates(t.workouts, (row) => `${row.groupId}/${row.date}`)) out.push(`DUPLICATE_WORKOUT ${k}`);
  for (const row of t.workouts) {
    if (!groups.has(row.groupId)) out.push(`ORPHAN_WORKOUT ${row._id}`);
    if (!isDateKey(row.date)) out.push(`BAD_DATE ${row._id}`);
    if (soloGroups.has(row.groupId) && row.status !== "published") out.push(`SOLO_DRAFT ${row._id}`);
  }

  for (const row of t.workouts) {
    if (row.status === "published" && !t.exercises.some((exercise) => exercise.workoutId === row._id)) out.push(`PUBLISHED_EMPTY ${row._id}`);
  }

  for (const row of t.exercises) {
    if (!workouts.has(row.workoutId)) out.push(`ORPHAN_EXERCISE ${row._id}`);
    if (!Number.isInteger(row.sets) || row.sets < 1 || row.sets > 10) out.push(`BAD_SET_COUNT ${row._id}`);
  }
  for (const k of duplicates(t.exercises, (row) => `${row.workoutId}/${row.order}`)) out.push(`DUPLICATE_ORDER ${k}`);

  for (const k of duplicates(t.setEntries, (row) => `${row.exerciseId}/${row.userId}/${row.setIndex}`)) out.push(`DUPLICATE_SET ${k}`);
  for (const row of t.setEntries) {
    const exercise = exercises.get(row.exerciseId);
    const workout = workouts.get(row.workoutId);
    if (exercise === undefined || workout === undefined) {
      out.push(`ORPHAN_SET ${row._id}`);
      continue;
    }
    if (exercise.workoutId !== row.workoutId) out.push(`SET_WRONG_WORKOUT ${row._id}`);
    if (!Number.isInteger(row.setIndex) || row.setIndex < 0 || row.setIndex >= exercise.sets) out.push(`SET_OUT_OF_RANGE ${row._id}`);
    if (workout.status !== "published") out.push(`SET_ON_DRAFT ${row._id}`);
    if (!(row.kg > 0 && row.kg <= 1000)) out.push(`BAD_KG ${row._id}`);
    if (!(Number.isInteger(row.reps) && row.reps > 0 && row.reps <= 999)) out.push(`BAD_REPS ${row._id}`);
  }

  for (const k of duplicates(t.dayTotals, (row) => `${row.workoutId}/${row.userId}`)) out.push(`DUPLICATE_TOTAL ${k}`);
  const entriesBy = new Map<string, Doc<"setEntries">[]>();
  for (const entry of [...t.setEntries].sort((a, b) => a._creationTime - b._creationTime)) {
    const k = `${entry.workoutId}/${entry.userId}`;
    entriesBy.set(k, [...(entriesBy.get(k) ?? []), entry]);
  }
  const totalsBy = new Map(t.dayTotals.map((row) => [`${row.workoutId}/${row.userId}`, row]));
  for (const k of entriesBy.keys()) if (!totalsBy.has(k)) out.push(`MISSING_TOTAL ${k}`);
  for (const row of t.dayTotals) {
    const k = `${row.workoutId}/${row.userId}`;
    const workout = workouts.get(row.workoutId);
    const entries = entriesBy.get(k);
    if (workout === undefined || entries === undefined) {
      out.push(`STALE_TOTAL ${row._id}`);
      continue;
    }
    if (row.groupId !== workout.groupId || row.date !== workout.date) out.push(`TOTAL_WRONG_DAY ${row._id}`);
    const fresh = expectedTotal(entries);
    if (row.volume !== fresh.volume) out.push(`WRONG_VOLUME ${row._id}`);
    const sameBests =
      row.bests.length === fresh.bests.size &&
      row.bests.every((item) => fresh.bests.get(item.exerciseId)?.kg === item.kg && fresh.bests.get(item.exerciseId)?.reps === item.reps);
    if (!sameBests) out.push(`WRONG_BESTS ${row._id}`);
    for (const item of row.bests) {
      if (item.name !== undefined && item.name !== exercises.get(item.exerciseId)?.name) out.push(`STALE_BEST_NAME ${row._id}`);
    }
  }

  for (const k of duplicates(t.workoutTotals, (row) => row.workoutId)) out.push(`DUPLICATE_WORKOUT_TOTAL ${k}`);
  const summaries = new Map(t.workoutTotals.map((row) => [row.workoutId as string, row]));
  for (const workout of t.workouts) {
    const people = t.dayTotals
      .filter((row) => row.workoutId === workout._id && memberships.has(memberKey(workout.groupId, row.userId)))
      .map((row) => ({ userId: row.userId, volume: row.volume }))
      .sort((a, b) => b.volume - a.volume || a.userId.localeCompare(b.userId));
    const volumes = people.map((person) => person.volume);
    const summary = summaries.get(workout._id);
    if (JSON.stringify(summary?.volumes ?? []) !== JSON.stringify(volumes)) out.push(`WRONG_WORKOUT_TOTAL ${workout._id}`);
    if (summary?.people !== undefined && JSON.stringify(summary.people) !== JSON.stringify(people)) out.push(`WRONG_WORKOUT_PEOPLE ${workout._id}`);
    if (summary !== undefined && (summary.groupId !== workout.groupId || summary.date !== workout.date)) out.push(`WORKOUT_TOTAL_WRONG_DAY ${summary._id}`);
  }
  for (const row of t.workoutTotals) if (!workouts.has(row.workoutId)) out.push(`STALE_WORKOUT_TOTAL ${row._id}`);

  for (const k of duplicates(t.memberTotals, (row) => memberKey(row.groupId, row.userId))) out.push(`DUPLICATE_MEMBER_TOTAL ${k}`);
  const dayRowsOf = new Map<string, number[]>();
  for (const row of t.dayTotals) dayRowsOf.set(memberKey(row.groupId, row.userId), [...(dayRowsOf.get(memberKey(row.groupId, row.userId)) ?? []), row.volume]);
  for (const row of t.memberTotals) {
    if (!groups.has(row.groupId)) out.push(`ORPHAN_MEMBER_TOTAL ${row._id}`);
    const sum = cleanVolume((dayRowsOf.get(memberKey(row.groupId, row.userId)) ?? []).reduce((a, b) => a + b, 0));
    if (row.volume !== sum) out.push(`WRONG_MEMBER_TOTAL ${row._id}`);
  }
  return out;
}

async function groupTables(ctx: Pick<QueryCtx, "db">, group: Doc<"groups">): Promise<Tables> {
  const groupId: Id<"groups"> = group._id;
  const workouts = await ctx.db.query("workouts").withIndex("by_group_date", (q) => q.eq("groupId", groupId)).collect();
  const tables: Tables = {
    groups: [group],
    members: await ctx.db.query("members").withIndex("by_group", (q) => q.eq("groupId", groupId)).collect(),
    joinRequests: await ctx.db.query("joinRequests").withIndex("by_group", (q) => q.eq("groupId", groupId)).collect(),
    workouts,
    exercises: [],
    setEntries: [],
    dayTotals: [],
    workoutTotals: [],
    memberTotals: await ctx.db.query("memberTotals").withIndex("by_group_user", (q) => q.eq("groupId", groupId)).collect(),
  };
  for (const workout of workouts) {
    tables.exercises.push(...(await ctx.db.query("exercises").withIndex("by_workout", (q) => q.eq("workoutId", workout._id)).collect()));
    tables.setEntries.push(...(await ctx.db.query("setEntries").withIndex("by_workout", (q) => q.eq("workoutId", workout._id)).collect()));
    tables.dayTotals.push(...(await ctx.db.query("dayTotals").withIndex("by_workout_user", (q) => q.eq("workoutId", workout._id)).collect()));
    tables.workoutTotals.push(...(await ctx.db.query("workoutTotals").withIndex("by_workout", (q) => q.eq("workoutId", workout._id)).collect()));
  }
  return tables;
}

async function soloGroupsOf(ctx: Pick<QueryCtx, "db">, userId: Id<"users">) {
  let count = 0;
  for (const membership of await ctx.db.query("members").withIndex("by_user", (q) => q.eq("userId", userId)).collect()) {
    if ((await ctx.db.get("groups", membership.groupId))?.solo === true) count++;
  }
  return count;
}

export const check = internalQuery({
  args: { cursor: v.optional(v.union(v.string(), v.null())) },
  handler: async (ctx, args) => {
    const page = await ctx.db.query("groups").paginate({ cursor: args.cursor ?? null, numItems: 5 });
    const violations: string[] = [];
    for (const group of page.page) {
      violations.push(...findViolations(await groupTables(ctx, group)));
      if (group.solo === true && (await soloGroupsOf(ctx, group.adminId)) > 1) violations.push(`TWO_SOLO ${group.adminId}`);
    }
    return { groups: page.page.length, violations, cursor: page.continueCursor, done: page.isDone };
  },
});
