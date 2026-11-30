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
    .index("by_exercise_user_set", ["exerciseId", "userId", "setIndex"]),
});
