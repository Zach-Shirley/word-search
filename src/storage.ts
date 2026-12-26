// Saved settings and records. Browsers can block storage; then the game still plays, it just doesn't remember.
export function load(key: string): string | null { try { return localStorage.getItem(key); } catch { return null; } }
export function save(key: string, value: string) { try { localStorage.setItem(key, value); } catch { /* not saved */ } }
