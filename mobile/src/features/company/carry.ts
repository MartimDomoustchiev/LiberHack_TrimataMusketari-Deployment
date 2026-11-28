// A message from the listing form for the "My company" screen it returns to ("Listing published."), like
// carryFeedback in features/progress.
let carried: string | null = null;

export function carryNotice(key: 'published' | 'saved') {
  carried = key;
}

/** Returns the waiting message once, then forgets it. */
export function consumeCarried(): string | null {
  const key = carried;
  carried = null;
  return key;
}
