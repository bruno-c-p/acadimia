import { ConvexError, v } from "convex/values";
import { getAuthUserId } from "@convex-dev/auth/server";
import { mutation, query } from "./_generated/server";
import { cleanName, getMembership, groupByCode, isGroupAdmin, requireAdmin, requireMember, requireUser } from "./lib";
import { refreshGroupRows, refreshWorkoutTotals } from "./totals";

// No 0/O or 1/I, so a code read out loud at the gym is unambiguous.
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function randomCode(): string {
  let code = "";
  for (let i = 0; i < 6; i++) {
    code += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
  }
  return code;
}

/** Creates a group. The caller becomes its admin and first member. */
export const create = mutation({
  args: { name: v.string(), nickname: v.string() },
  handler: async (ctx, args) => {
    const userId = await requireUser(ctx);
    const name = cleanName(args.name, 24);
    const nickname = cleanName(args.nickname, 16);

    let code = randomCode();
    while ((await groupByCode(ctx, code)) !== null) code = randomCode();

    const groupId = await ctx.db.insert("groups", { name, code, adminId: userId });
    await ctx.db.insert("members", { groupId, userId, nickname });
    return { groupId, code };
  },
});

/**
 * Creates the caller's solo group: a group of one to train alone, with
 * nobody to join it. Each person has at most one; calling again returns it.
 */
export const createSolo = mutation({
  args: { nickname: v.string() },
  handler: async (ctx, args) => {
    const userId = await requireUser(ctx);
    const nickname = cleanName(args.nickname, 16);
    const memberships = await ctx.db.query("members").withIndex("by_user", (q) => q.eq("userId", userId)).collect();
    for (const membership of memberships) {
      const group = await ctx.db.get("groups", membership.groupId);
      if (group?.solo === true) return { groupId: group._id };
    }

    let code = randomCode();
    while ((await groupByCode(ctx, code)) !== null) code = randomCode();
    const groupId = await ctx.db.insert("groups", { name: "Treino solo", code, adminId: userId, solo: true });
    await ctx.db.insert("members", { groupId, userId, nickname });
    return { groupId };
  },
});

/**
 * Asks to join a group by invite code. The admin has to accept before the
 * person becomes a member. Asking again, or asking when already a member,
 * just updates the nickname.
 */
export const join = mutation({
  args: { code: v.string(), nickname: v.string() },
  handler: async (ctx, args) => {
    const userId = await requireUser(ctx);
    const nickname = cleanName(args.nickname, 16);
    const group = await groupByCode(ctx, args.code);
    // A solo group has a code only because every group does: nobody joins it.
    if (group === null || group.solo === true) throw new ConvexError("GROUP_NOT_FOUND");

    const existing = await getMembership(ctx, group._id, userId);
    if (existing !== null) {
      await ctx.db.patch("members", existing._id, { nickname });
      return { groupId: group._id, pending: false };
    }
    const request = await ctx.db
      .query("joinRequests")
      .withIndex("by_group_user", (q) => q.eq("groupId", group._id).eq("userId", userId))
      .unique();
    if (request !== null) {
      await ctx.db.patch("joinRequests", request._id, { nickname });
    } else {
      await ctx.db.insert("joinRequests", { groupId: group._id, userId, nickname });
    }
    return { groupId: group._id, pending: true };
  },
});

/** Changes the name the caller goes by in one group (Perfil > Editar nome). */
export const rename = mutation({
  args: { groupId: v.id("groups"), nickname: v.string() },
  handler: async (ctx, args) => {
    const { membership } = await requireMember(ctx, args.groupId);
    const nickname = cleanName(args.nickname, 16);
    await ctx.db.patch("members", membership._id, { nickname });
    return { nickname };
  },
});

/** The caller's requests still waiting for an admin. Empty when signed out. */
export const waiting = query({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (userId === null) return [];
    const requests = await ctx.db.query("joinRequests").withIndex("by_user", (q) => q.eq("userId", userId)).collect();
    const waiting = [];
    for (const request of requests) {
      const group = await ctx.db.get("groups", request.groupId);
      if (group !== null) waiting.push({ groupId: group._id, name: group.name });
    }
    return waiting;
  },
});

/** Withdraws the caller's own request to join a group. */
export const cancelRequest = mutation({
  args: { groupId: v.id("groups") },
  handler: async (ctx, args) => {
    const userId = await requireUser(ctx);
    const request = await ctx.db
      .query("joinRequests")
      .withIndex("by_group_user", (q) => q.eq("groupId", args.groupId).eq("userId", userId))
      .unique();
    if (request !== null) await ctx.db.delete("joinRequests", request._id);
    return null;
  },
});

/** Admin: who is waiting to get into the group. Empty for everyone else. */
export const requests = query({
  args: { groupId: v.id("groups") },
  handler: async (ctx, args) => {
    if (!(await isGroupAdmin(ctx, args.groupId))) return [];
    const rows = await ctx.db.query("joinRequests").withIndex("by_group", (q) => q.eq("groupId", args.groupId)).collect();
    return rows.map((row) => ({ requestId: row._id, nickname: row.nickname }));
  },
});

/** Admin: lets the person in, or turns the request down. */
export const answer = mutation({
  args: { requestId: v.id("joinRequests"), accept: v.boolean() },
  handler: async (ctx, args) => {
    const request = await ctx.db.get("joinRequests", args.requestId);
    if (request === null) throw new ConvexError("REQUEST_NOT_FOUND");
    await requireAdmin(ctx, request.groupId);
    if (args.accept && (await getMembership(ctx, request.groupId, request.userId)) === null) {
      await ctx.db.insert("members", { groupId: request.groupId, userId: request.userId, nickname: request.nickname });
      // Someone let back in gets their old days' places back.
      await refreshGroupRows(ctx, request.groupId);
    }
    await ctx.db.delete("joinRequests", request._id);
    return null;
  },
});

/**
 * What the join screen shows under the code field before joining: the group's
 * name and how many people are in. Null when the code matches nothing.
 */
export const preview = query({
  args: { code: v.string() },
  handler: async (ctx, args) => {
    if ((await getAuthUserId(ctx)) === null) return null;
    const group = await groupByCode(ctx, args.code);
    if (group === null || group.solo === true) return null;
    const members = await ctx.db.query("members").withIndex("by_group", (q) => q.eq("groupId", group._id)).collect();
    return { name: group.name, members: members.length };
  },
});

/** Groups the caller belongs to. Empty when signed out. */
export const mine = query({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (userId === null) return [];
    const memberships = await ctx.db.query("members").withIndex("by_user", (q) => q.eq("userId", userId)).collect();
    const groups = [];
    for (const membership of memberships) {
      const group = await ctx.db.get("groups", membership.groupId);
      if (group === null) continue;
      groups.push({
        groupId: group._id,
        name: group.name,
        code: group.code,
        nickname: membership.nickname,
        isAdmin: group.adminId === userId,
        solo: group.solo === true,
      });
    }
    return groups;
  },
});

/**
 * Leaves the group. The admin has to pass the admin to someone else first,
 * unless nobody else is in: then the group goes away with everything in it.
 * The sets someone logged stay, so they come back if they are let in again.
 */
export const leave = mutation({
  args: { groupId: v.id("groups") },
  handler: async (ctx, args) => {
    const { userId, group, membership } = await requireMember(ctx, args.groupId);
    const members = await ctx.db.query("members").withIndex("by_group", (q) => q.eq("groupId", args.groupId)).collect();
    if (group.adminId === userId && members.length > 1) throw new ConvexError("ADMIN_MUST_TRANSFER");
    await ctx.db.delete("members", membership._id);
    if (members.length > 1) {
      await refreshGroupRows(ctx, args.groupId);
      return { deleted: false };
    }

    // Last one out: nobody can see this group again, so nothing of it is kept.
    const workouts = await ctx.db.query("workouts").withIndex("by_group_date", (q) => q.eq("groupId", args.groupId)).collect();
    for (const workout of workouts) {
      const entries = await ctx.db.query("setEntries").withIndex("by_workout", (q) => q.eq("workoutId", workout._id)).collect();
      for (const entry of entries) await ctx.db.delete("setEntries", entry._id);
      await refreshWorkoutTotals(ctx, workout._id);
      const exercises = await ctx.db.query("exercises").withIndex("by_workout", (q) => q.eq("workoutId", workout._id)).collect();
      for (const exercise of exercises) await ctx.db.delete("exercises", exercise._id);
      await ctx.db.delete("workouts", workout._id);
    }
    const requests = await ctx.db.query("joinRequests").withIndex("by_group", (q) => q.eq("groupId", args.groupId)).collect();
    for (const request of requests) await ctx.db.delete("joinRequests", request._id);
    const totals = await ctx.db.query("memberTotals").withIndex("by_group_user", (q) => q.eq("groupId", args.groupId)).collect();
    for (const total of totals) await ctx.db.delete("memberTotals", total._id);
    await ctx.db.delete("groups", args.groupId);
    return { deleted: true };
  },
});

/** Admin: takes someone out of the group. They can ask to join again with the code. */
export const removeMember = mutation({
  args: { groupId: v.id("groups"), userId: v.id("users") },
  handler: async (ctx, args) => {
    const { userId } = await requireAdmin(ctx, args.groupId);
    if (args.userId === userId) throw new ConvexError("CANNOT_REMOVE_SELF");
    const target = await getMembership(ctx, args.groupId, args.userId);
    if (target === null) throw new ConvexError("MEMBER_NOT_FOUND");
    await ctx.db.delete("members", target._id);
    await refreshGroupRows(ctx, args.groupId);
    return null;
  },
});

/** Admin: makes another member the admin. The caller stays in as a regular member. */
export const transferAdmin = mutation({
  args: { groupId: v.id("groups"), userId: v.id("users") },
  handler: async (ctx, args) => {
    const { userId } = await requireAdmin(ctx, args.groupId);
    if (args.userId === userId) return null;
    if ((await getMembership(ctx, args.groupId, args.userId)) === null) throw new ConvexError("MEMBER_NOT_FOUND");
    await ctx.db.patch("groups", args.groupId, { adminId: args.userId });
    return null;
  },
});
