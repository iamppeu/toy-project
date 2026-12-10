const STORAGE_KEY = "weekly-run-calendar:picks";
export const MAX_PICKS = 3;

export function loadPicks(): string[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]");
    return Array.isArray(parsed) ? parsed.filter((d): d is string => typeof d === "string") : [];
  } catch {
    return [];
  }
}

export function savePicks(picks: string[]): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(picks));
}
