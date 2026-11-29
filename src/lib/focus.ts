/**
 * The game pages: the path, the lessons and the boss interviews. There the site's menu and tabs are hidden, and only an
 * exit button shows, as if the person were inside the game. Pure, so the rule is unit-tested.
 */
const GAME_PAGES = /^\/(path|learn|interview)(\/|$)/;

export function isGamePage(pathname: string): boolean {
  return GAME_PAGES.test(pathname);
}
