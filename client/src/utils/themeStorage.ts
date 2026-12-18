const THEME_KEY = 'llm-chart-maker:theme';

type Warn = (message: string, error?: unknown) => void;

export function loadSavedTheme(warn?: Warn): string | null {
  try {
    return localStorage.getItem(THEME_KEY);
  } catch (storageErr) {
    warn?.('Failed to read saved theme', storageErr);
    return null;
  }
}

export function saveTheme(theme: string, warn?: Warn): void {
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch (storageErr) {
    warn?.('Failed to persist theme', storageErr);
  }
}
