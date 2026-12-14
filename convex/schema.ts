import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export default defineSchema({
  users: defineTable({}),

  groups: defineTable({
    name: v.string(),
    code: v.string(),
    adminId: v.id("users"),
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

  joinRequests: defineTable({
    groupId: v.id("groups"),
    userId: v.id("users"),
    nickname: v.string(),
  })
    .index("by_group", ["groupId"])
    .index("by_user", ["userId"])
    .index("by_group_user", ["groupId", "userId"]),

  workouts: defineTable({
    groupId: v.id("groups"),
    date: v.string(),
    status: v.union(v.literal("draft"), v.literal("published")),
  }).index("by_group_date", ["groupId", "date"]),

  exercises: defineTable({
    workoutId: v.id("workouts"),
    name: v.string(),
    sets: v.number(),
    order: v.number(),
  }).index("by_workout", ["workoutId"]),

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

  dayTotals: defineTable({
    groupId: v.id("groups"),
    date: v.string(),
    workoutId: v.id("workouts"),
    userId: v.id("users"),
    volume: v.number(),
    bests: v.array(v.object({ exerciseId: v.id("exercises"), name: v.optional(v.string()), kg: v.number(), reps: v.number() })),
  })
    .index("by_group_date", ["groupId", "date"])
    .index("by_workout_user", ["workoutId", "userId"])
    .index("by_group_user_date", ["groupId", "userId", "date"]),

  workoutTotals: defineTable({
    groupId: v.id("groups"),
    date: v.string(),
    workoutId: v.id("workouts"),
    volumes: v.array(v.number()),
    // Quanto cada pessoa do grupo levantou nesse treino. Opcional só até o
    // totals:backfill preencher as linhas antigas.
    people: v.optional(v.array(v.object({ userId: v.id("users"), volume: v.number() }))),
  })
    .index("by_group_date", ["groupId", "date"])
    .index("by_workout", ["workoutId"]),

  memberTotals: defineTable({
    groupId: v.id("groups"),
    userId: v.id("users"),
    volume: v.number(),
  }).index("by_group_user", ["groupId", "userId"]),
});
