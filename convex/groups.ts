import { ConvexError, v } from "convex/values";
import { getAuthUserId } from "@convex-dev/auth/server";
import { mutation, query } from "./_generated/server";
import { cleanName, getMembership, requireUser } from "./lib";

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
    while ((await ctx.db.query("groups").withIndex("by_code", (q) => q.eq("code", code)).unique()) !== null) {
      code = randomCode();
    }

    const groupId = await ctx.db.insert("groups", { name, code, adminId: userId });
    await ctx.db.insert("members", { groupId, userId, nickname });
    return { groupId, code };
  },
});

/** Joins a group by invite code. Joining twice just updates the nickname. */
export const join = mutation({
  args: { code: v.string(), nickname: v.string() },
  handler: async (ctx, args) => {
    const userId = await requireUser(ctx);
    const nickname = cleanName(args.nickname, 16);
    const code = args.code.trim().toUpperCase();

    const group = await ctx.db.query("groups").withIndex("by_code", (q) => q.eq("code", code)).unique();
    if (group === null) throw new ConvexError("GROUP_NOT_FOUND");

    const existing = await getMembership(ctx, group._id, userId);
    if (existing !== null) {
      await ctx.db.patch("members", existing._id, { nickname });
    } else {
      await ctx.db.insert("members", { groupId: group._id, userId, nickname });
    }
    return { groupId: group._id };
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
    const code = args.code.trim().toUpperCase();
    const group = await ctx.db.query("groups").withIndex("by_code", (q) => q.eq("code", code)).unique();
    if (group === null) return null;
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
      });
    }
    return groups;
  },
});

