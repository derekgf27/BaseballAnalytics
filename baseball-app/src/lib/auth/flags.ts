/**
 * Temporary: skip sign-in and hide /login.
 * Set to false when you want AUTH_REQUIRED to take effect again.
 */
export const LOGIN_TEMPORARILY_DISABLED = true;

/** When false, anyone can use the app without signing in. */
export function isAuthEnforced(): boolean {
  if (LOGIN_TEMPORARILY_DISABLED) return false;
  if (process.env.AUTH_DISABLED === "true") return false;
  return process.env.AUTH_REQUIRED === "true";
}
