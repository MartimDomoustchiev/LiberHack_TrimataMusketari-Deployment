/**
 * Lessons are opened from their nodes on the Map (src/screens/index.tsx), so the quiz adds no row to the
 * Profile hub. The lesson route is /lesson/<stepId>/<lessonNo> (src/app/(more)/lesson/[stepId]/[lessonNo].tsx).
 */
export const entries: readonly { route: string; icon: string; label: { bg: string; en: string } }[] = [];
