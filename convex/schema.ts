import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export default defineSchema({
  // Auth accounts. The passkey username lives in the auth components; the
  // name shown on the scoreboard is the per-group `members.nickname`.
  users: defineTable({}),

  groups: defineTable({
    name: v.string(),
    code: v.string(), // 6-char invite code
    adminId: v.id("users"),
    // A group of one for training alone: nobody can join it, workouts are
    // live as soon as they have an exercise and there is no ranking.
    solo: v.optional(v.boolean()),
  }).index("by_code", ["code"]),

  members: defineTable({
    groupId: v.id("groups"),
    userId: v.id("users"),
    nickname: v.string(),
  })
    .index("by_group", ["groupId"])
    .index("by_user", ["userId"])
    .index("by_group_user", ["groupId", "userId"]),

  // Someone typed the group's code and is waiting for the admin to let them in.
  joinRequests: defineTable({
    groupId: v.id("groups"),
    userId: v.id("users"),
    nickname: v.string(),
  })
    .index("by_group", ["groupId"])
    .index("by_user", ["userId"])
    .index("by_group_user", ["groupId", "userId"]),

  // One workout per group per day. `date` is YYYY-MM-DD in the group's local time.
  workouts: defineTable({
    groupId: v.id("groups"),
    date: v.string(),
    status: v.union(v.literal("draft"), v.literal("published")),
  }).index("by_group_date", ["groupId", "date"]),

  exercises: defineTable({
    workoutId: v.id("workouts"),
    name: v.string(),
    sets: v.number(), // how many sets everyone must log
    order: v.number(),
  }).index("by_workout", ["workoutId"]),

  // One row per member per exercise per set. Volume = kg * reps, summed.
  setEntries: defineTable({
    workoutId: v.id("workouts"),
    exerciseId: v.id("exercises"),
    userId: v.id("users"),
    setIndex: v.number(),
    kg: v.number(),
    reps: v.number(),
  })
    .index("by_workout", ["workoutId"])
    .index("by_exercise_user_set", ["exerciseId", "userId", "setIndex"])
    .index("by_workout_user", ["workoutId", "userId"]),

  // Per member per workout: volume that day and heaviest set per exercise,
  // kept in step with setEntries by convex/totals.ts so Ranking and Perfil
  // read one row per person per day instead of every set ever logged.
  // A member with no sets in a workout has no row.
  dayTotals: defineTable({
    groupId: v.id("groups"),
    date: v.string(),
    workoutId: v.id("workouts"),
    userId: v.id("users"),
    volume: v.number(),
    // `name` is the exercise's name, so Perfil needs no lookup per record.
    // Rows written before it existed lack it until `totals:backfill` runs.
    bests: v.array(v.object({ exerciseId: v.id("exercises"), name: v.optional(v.string()), kg: v.number(), reps: v.number() })),
  })
    .index("by_group_date", ["groupId", "date"])
    .index("by_workout_user", ["workoutId", "userId"])
    .index("by_group_user_date", ["groupId", "userId", "date"]),

  // Per workout: every member's volume that day, so Perfil can place you
  // without reading everyone's dayTotals. No row when nobody logged a set.
  workoutTotals: defineTable({
    groupId: v.id("groups"),
    date: v.string(),
    workoutId: v.id("workouts"),
    volumes: v.array(v.number()),
  })
    .index("by_group_date", ["groupId", "date"])
    .index("by_workout", ["workoutId"]),

  // Per member per group: all-time volume, the sum of their dayTotals, so the
  // all-time ranking reads one row per person instead of one per person per day.
  memberTotals: defineTable({
    groupId: v.id("groups"),
    userId: v.id("users"),
    volume: v.number(),
  }).index("by_group_user", ["groupId", "userId"]),
});
