import { ConvexError } from "convex/values";
import { getAuthUserId } from "@convex-dev/auth/server";
import type { Id } from "./_generated/dataModel";
import type { MutationCtx, QueryCtx } from "./_generated/server";

type Ctx = QueryCtx | MutationCtx;

export async function requireUser(ctx: Ctx): Promise<Id<"users">> {
  const userId = await getAuthUserId(ctx);
  if (userId === null) throw new ConvexError("NOT_SIGNED_IN");
  return userId;
}

export async function getMembership(ctx: Ctx, groupId: Id<"groups">, userId: Id<"users">) {
  return await ctx.db
    .query("members")
    .withIndex("by_group_user", (q) => q.eq("groupId", groupId).eq("userId", userId))
    .unique();
}

/** The caller must belong to the group. Returns the caller, the group and the membership. */
export async function requireMember(ctx: Ctx, groupId: Id<"groups">) {
  const userId = await requireUser(ctx);
  const group = await ctx.db.get("groups", groupId);
  if (group === null) throw new ConvexError("GROUP_NOT_FOUND");
  const membership = await getMembership(ctx, groupId, userId);
  if (membership === null) throw new ConvexError("NOT_A_MEMBER");
  return { userId, group, membership };
}

/** Whether the caller is signed in and is the group's admin. For queries that answer empty to everyone else. */
export async function isGroupAdmin(ctx: Ctx, groupId: Id<"groups">): Promise<boolean> {
  const userId = await getAuthUserId(ctx);
  if (userId === null) return false;
  const group = await ctx.db.get("groups", groupId);
  return group !== null && group.adminId === userId;
}

/** The caller must be the admin of the group. */
export async function requireAdmin(ctx: Ctx, groupId: Id<"groups">) {
  const result = await requireMember(ctx, groupId);
  if (result.group.adminId !== result.userId) throw new ConvexError("NOT_ADMIN");
  return result;
}

export function cleanName(value: string, max: number): string {
  const name = value.trim().replace(/\s+/g, " ");
  if (name.length === 0) throw new ConvexError("NAME_REQUIRED");
  if (name.length > max) throw new ConvexError("NAME_TOO_LONG");
  return name;
}

/** YYYY-MM-DD that names a real calendar day ("2026-02-30" does not). */
export function isDateKey(date: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const [year, month, day] = date.split("-").map(Number);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  return parsed.getUTCFullYear() === year && parsed.getUTCMonth() === month - 1 && parsed.getUTCDate() === day;
}

export async function groupByCode(ctx: Ctx, code: string) {
  return await ctx.db.query("groups").withIndex("by_code", (q) => q.eq("code", code.trim().toUpperCase())).unique();
}

/** A workout's exercises, in the order the admin set. */
export async function exercisesOf(ctx: Ctx, workoutId: Id<"workouts">) {
  const rows = await ctx.db.query("exercises").withIndex("by_workout", (q) => q.eq("workoutId", workoutId)).collect();
  return rows.sort((a, b) => a.order - b.order);
}
