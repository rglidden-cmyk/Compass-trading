// Saved-state migrations. Pure: no DOM. Beta 0.7 data must always load.
export const SCHEMA_VERSION = 3;

/**
 * Bring a saved compass-beta-v1 object up to schemaVersion 2 without losing anything.
 * v1 (beta 0.7) had no schemaVersion, equityLog or prefs.
 * v3 drops the Academy and drills (train, practice): Compass is now a quant trading console.
 */
export function migrateState(saved) {
  if (!saved || typeof saved !== 'object') return saved;
  const s = { ...saved };
  if (!(s.schemaVersion >= 2)) {
    s.equityLog = Array.isArray(s.equityLog) ? s.equityLog : [];
    s.prefs = { reducedMotion: 'system', ...(s.prefs || {}) };
    s.missions = { bt: false, ...(s.missions || {}) };
    s.schemaVersion = 2;
  }
  if (s.schemaVersion < 3) {
    delete s.train;
    delete s.practice;
    s.schemaVersion = 3;
  }
  return s;
}
