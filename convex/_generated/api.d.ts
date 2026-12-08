/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as auth from "../auth.js";
import type * as groups from "../groups.js";
import type * as history from "../history.js";
import type * as imports from "../imports.js";
import type * as invariants from "../invariants.js";
import type * as lib from "../lib.js";
import type * as maintenance from "../maintenance.js";
import type * as profile from "../profile.js";
import type * as ranking from "../ranking.js";
import type * as recap from "../recap.js";
import type * as sets from "../sets.js";
import type * as totals from "../totals.js";
import type * as users from "../users.js";
import type * as volume from "../volume.js";
import type * as workouts from "../workouts.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  auth: typeof auth;
  groups: typeof groups;
  history: typeof history;
  imports: typeof imports;
  invariants: typeof invariants;
  lib: typeof lib;
  maintenance: typeof maintenance;
  profile: typeof profile;
  ranking: typeof ranking;
  recap: typeof recap;
  sets: typeof sets;
  totals: typeof totals;
  users: typeof users;
  volume: typeof volume;
  workouts: typeof workouts;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {
  auth: import("@convex-dev/auth/_generated/component.js").ComponentApi<"auth">;
  authPasskey: import("@convex-dev/auth/components/passkey/_generated/component.js").ComponentApi<"authPasskey">;
  authUsername: import("@convex-dev/auth/components/username/_generated/component.js").ComponentApi<"authUsername">;
};
