// "Modo bombero": the red theme, remembered per device in a cookie so the
// server paints the page in the right colour from the first byte.

export const THEME_COOKIE = "navexpress-theme";
export const FIRE_THEME = "bombero";
const ONE_YEAR = 60 * 60 * 24 * 365;

export function isFireTheme(value: string | undefined | null): boolean {
  return value === FIRE_THEME;
}

// Client only: switch the page now and remember it for the next visits.
export function applyTheme(fire: boolean) {
  const root = document.documentElement;
  if (fire) root.dataset.theme = FIRE_THEME;
  else delete root.dataset.theme;
  document.cookie = fire
    ? `${THEME_COOKIE}=${FIRE_THEME}; path=/; max-age=${ONE_YEAR}; samesite=lax`
    : `${THEME_COOKIE}=; path=/; max-age=0; samesite=lax`;
}
