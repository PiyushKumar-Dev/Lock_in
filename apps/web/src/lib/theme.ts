export type Theme = 'light' | 'dark';

export const currentTheme = (): Theme =>
  document.documentElement.classList.contains('dark') ? 'dark' : 'light';

export function setTheme(t: Theme) {
  document.documentElement.classList.toggle('dark', t === 'dark');
  try {
    localStorage.setItem('lockin-theme', t);
  } catch {
    /* private mode */
  }
}
