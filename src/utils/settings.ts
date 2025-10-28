export type AdminSettings = {
  siteName: string;
  building: string;
  warnDbv: number;
  alarmDbv: number;
  quietStart: string;
  quietEnd: string;
};
const KEY = 'nguard.settings';
export function loadSettings(): AdminSettings | null {
  try { const raw = localStorage.getItem(KEY); return raw ? JSON.parse(raw) as AdminSettings : null; } catch { return null; }
}
export function saveSettings(s: AdminSettings){ try { localStorage.setItem(KEY, JSON.stringify(s)); } catch {} }
