import { setupConvexAuth } from "@convex-dev/auth/server";
import { setupUsernamePasskey } from "@convex-dev/auth/methods/username-passkey/server";
import { components, internal } from "./_generated/api";

// Passkeys are permanently bound to RP_ID (the site's domain). Set RP_ID and
// SITE_URL on the production deployment BEFORE anyone registers:
//   npx convex env set SITE_URL https://your-domain
//   npx convex env set RP_ID your-domain
// SITE_URL may list several origins, comma-separated, when the app answers on
// more than one domain. The extra domains must also be listed in
// public/.well-known/webauthn (WebAuthn related origins) so that browsers let
// them use passkeys of RP_ID.
const SITE_URL = (process.env.SITE_URL ?? "http://localhost:5173")
  .split(",")
  .map((origin) => origin.trim())
  .filter((origin) => origin.length > 0);
const RP_ID = process.env.RP_ID ?? "localhost";

const auth = setupConvexAuth({ component: components.auth });
export const { signOut, refreshSession, isAuthenticated } = auth;

export const {
  startSignInWithUsernamePasskey,
  startAutofillSignInWithUsernamePasskey,
  finishSignUpWithUsernamePasskey,
  finishSignInWithUsernamePasskey,
} = setupUsernamePasskey(auth, {
  component: components.authPasskey,
  usernameComponent: components.authUsername,
  rpId: RP_ID,
  origin: SITE_URL.length === 1 ? SITE_URL[0] : SITE_URL,
  rpName: "Acadimia",
}).attachUserCallbacks({ createUser: internal.users.createUser });
