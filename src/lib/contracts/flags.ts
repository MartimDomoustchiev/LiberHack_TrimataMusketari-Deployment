import "server-only";

/** Read the server-side opt-in for v3 features. */
export function isV3Enabled(): boolean {
  return process.env.FEATURE_V3 === "1";
}
