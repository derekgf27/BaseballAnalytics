/**
 * Emergency switch: true skips sign-in and hides /login.
 * Keep false whenever the role-based RLS migration is applied: the database then only
 * serves signed-in staff, so with sign-in skipped every read and write is refused.
 */
export const LOGIN_TEMPORARILY_DISABLED = false;

/** When false, anyone can use the app without signing in. */
export function isAuthEnforced(): boolean {
  if (LOGIN_TEMPORARILY_DISABLED) return false;
  if (process.env.AUTH_DISABLED === "true") return false;
  return process.env.AUTH_REQUIRED === "true";
}
