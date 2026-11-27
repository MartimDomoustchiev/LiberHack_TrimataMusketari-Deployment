/**
 * A password can be set without the current one only right after a password-reset link was used.
 * The link sets this short-lived cookie; the reset page and updatePassword both require it, so an
 * ordinary signed-in session can't change the password that way (Settings asks for the current one).
 */
export const RECOVERY_COOKIE = "pw_recovery";
export const RECOVERY_MAX_AGE = 15 * 60;

export const recoveryCookieOptions = {
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/",
  maxAge: RECOVERY_MAX_AGE,
};
