// Saved-state migrations. Pure: no DOM. Beta 0.7 data must always load.
import { newPracticeEvents } from './practice.js';

export const SCHEMA_VERSION = 2;

/**
 * Bring a saved compass-beta-v1 object up to schemaVersion 2 without losing anything.
 * v1 (beta 0.7) had no schemaVersion, equityLog, practice or prefs.
 */
export function migrateState(saved) {
  if (!saved || typeof saved !== 'object') return saved;
  const s = { ...saved };
  if (!(s.schemaVersion >= 2)) {
    s.equityLog = Array.isArray(s.equityLog) ? s.equityLog : [];
    s.practice = { events: { ...newPracticeEvents(), ...(s.practice?.events || {}) } };
    s.prefs = { reducedMotion: 'system', ...(s.prefs || {}) };
    s.missions = { bt: false, ...(s.missions || {}) };
    s.schemaVersion = 2;
  }
  return s;
}
