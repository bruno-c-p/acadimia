import { v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { internalQuery, type QueryCtx } from "./_generated/server";
import { isDateKey } from "./lib";
import { totalsOf } from "./totals";

/**
 * The rules the rest of the backend relies on without checking them on every
 * read. `findViolations` checks them over a set of rows; the model test in
 * tests/invariants.test.ts runs it after every step of random sequences of
 * mutations, and `check` below runs it over production, a page of groups at a time.
 *
 * Deliberately NOT an invariant (by design, see groups.leave/removeMember):
 * a set's owner is a current member: sets of someone who left or was removed stay.
 */

export type Tables = {
  groups: Doc<"groups">[];
  members: Doc<"members">[];
  joinRequests: Doc<"joinRequests">[];
  workouts: Doc<"workouts">[];
  exercises: Doc<"exercises">[];
  setEntries: Doc<"setEntries">[];
  dayTotals: Doc<"dayTotals">[];
};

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

/** Every broken rule, as a short code and the ids involved. Empty means everything holds. */
export function findViolations(t: Tables): string[] {
  const out: string[] = [];
  const groups = new Map(t.groups.map((row) => [row._id as string, row]));
  const workouts = new Map(t.workouts.map((row) => [row._id as string, row]));
  const exercises = new Map(t.exercises.map((row) => [row._id as string, row]));
  const memberKey = (groupId: string, userId: string) => `${groupId}/${userId}`;
  const memberships = new Set(t.members.map((row) => memberKey(row.groupId, row.userId)));

  // Groups: exactly one admin, who is a member; codes are unique and readable out loud.
  for (const group of t.groups) {
    if (!memberships.has(memberKey(group._id, group.adminId))) out.push(`ADMIN_NOT_MEMBER ${group._id}`);
    if (!CODE.test(group.code)) out.push(`BAD_CODE ${group._id}`);
  }
  for (const code of duplicates(t.groups, (row) => row.code)) out.push(`DUPLICATE_CODE ${code}`);

  // Members and requests: one row per person per group, and never both at once.
  for (const k of duplicates(t.members, (row) => memberKey(row.groupId, row.userId))) out.push(`DUPLICATE_MEMBER ${k}`);
  for (const k of duplicates(t.joinRequests, (row) => memberKey(row.groupId, row.userId))) out.push(`DUPLICATE_REQUEST ${k}`);
  for (const row of t.members) if (!groups.has(row.groupId)) out.push(`ORPHAN_MEMBER ${row._id}`);
  for (const row of t.joinRequests) {
    if (!groups.has(row.groupId)) out.push(`ORPHAN_REQUEST ${row._id}`);
    if (memberships.has(memberKey(row.groupId, row.userId))) out.push(`REQUEST_FROM_MEMBER ${row._id}`);
  }

  // Workouts: one per group per real day.
  for (const k of duplicates(t.workouts, (row) => `${row.groupId}/${row.date}`)) out.push(`DUPLICATE_WORKOUT ${k}`);
  for (const row of t.workouts) {
    if (!groups.has(row.groupId)) out.push(`ORPHAN_WORKOUT ${row._id}`);
    if (!isDateKey(row.date)) out.push(`BAD_DATE ${row._id}`);
  }

  // A published workout always has at least one exercise.
  for (const row of t.workouts) {
    if (row.status === "published" && !t.exercises.some((exercise) => exercise.workoutId === row._id)) out.push(`PUBLISHED_EMPTY ${row._id}`);
  }

  // Exercises: 1 to 10 sets, distinct positions in their workout.
  for (const row of t.exercises) {
    if (!workouts.has(row.workoutId)) out.push(`ORPHAN_EXERCISE ${row._id}`);
    if (!Number.isInteger(row.sets) || row.sets < 1 || row.sets > 10) out.push(`BAD_SET_COUNT ${row._id}`);
  }
  for (const k of duplicates(t.exercises, (row) => `${row.workoutId}/${row.order}`)) out.push(`DUPLICATE_ORDER ${k}`);

  // Sets: inside the exercise's set count, on a published workout, sane values, one row per slot.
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

  // Day totals: exactly one row per person per workout with sets, equal to a fresh sum of those sets.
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
    const fresh = totalsOf(entries);
    if (row.volume !== fresh.volume) out.push(`WRONG_VOLUME ${row._id}`);
    const sameBests =
      row.bests.length === fresh.bests.length &&
      fresh.bests.every((best) => row.bests.some((item) => item.exerciseId === best.exerciseId && item.kg === best.kg && item.reps === best.reps));
    if (!sameBests) out.push(`WRONG_BESTS ${row._id}`);
  }
  return out;
}

/** All rows that belong to one group. */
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
  };
  for (const workout of workouts) {
    tables.exercises.push(...(await ctx.db.query("exercises").withIndex("by_workout", (q) => q.eq("workoutId", workout._id)).collect()));
    tables.setEntries.push(...(await ctx.db.query("setEntries").withIndex("by_workout", (q) => q.eq("workoutId", workout._id)).collect()));
    tables.dayTotals.push(...(await ctx.db.query("dayTotals").withIndex("by_workout_user", (q) => q.eq("workoutId", workout._id)).collect()));
  }
  return tables;
}

/**
 * Read-only: checks every rule above for one page of groups. Pass the returned
 * cursor back in until `done` is true. Empty `violations` means the data holds.
 *   npx convex run --prod invariants:check '{}'
 */
export const check = internalQuery({
  args: { cursor: v.optional(v.union(v.string(), v.null())) },
  handler: async (ctx, args) => {
    const page = await ctx.db.query("groups").paginate({ cursor: args.cursor ?? null, numItems: 5 });
    const violations: string[] = [];
    for (const group of page.page) violations.push(...findViolations(await groupTables(ctx, group)));
    return { groups: page.page.length, violations, cursor: page.continueCursor, done: page.isDone };
  },
});
