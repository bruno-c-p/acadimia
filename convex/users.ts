import { v } from "convex/values";
import { getAuthUserId } from "@convex-dev/auth/server";
import { internalMutation, query } from "./_generated/server";

export const createUser = internalMutation({
  args: {
    method: v.object({
      name: v.literal("usernamePasskey"),
      profile: v.object({}),
    }),
  },
  returns: v.id("users"),
  handler: async (ctx) => {
    return await ctx.db.insert("users", {});
  },
});

/** Who is signed in, or null. The phone's offline queue uses it to send sets only as the account that typed them. */
export const me = query({
  args: {},
  handler: async (ctx) => await getAuthUserId(ctx),
});
