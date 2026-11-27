/**
 * Anonymous mode: a young person or mentor who turns it on is shown as an anonymous profile
 * (no name, no photo) to everyone else. They still see their own real name and photo.
 * Employers are always shown by company name, so the flag does not apply to them.
 */
type Identity = { id: string; role?: string; full_name: string; avatar_url?: string | null; is_anonymous?: boolean };

export function isAnonymousTo(p: Identity, viewerId: string): boolean {
  return Boolean(p.is_anonymous) && p.role !== "employer" && p.id !== viewerId;
}

/** The name to show for someone. `anonLabel` replaces it when they are anonymous to the viewer. */
export function shownName(p: Identity, viewerId: string, anonLabel: string, fallback = p.full_name): string {
  return isAnonymousTo(p, viewerId) ? anonLabel : fallback;
}

/** The photo to show, or null (use initials) when there is none or it is hidden. */
export function shownAvatar(p: Identity, viewerId: string): string | null {
  return isAnonymousTo(p, viewerId) ? null : (p.avatar_url ?? null);
}
