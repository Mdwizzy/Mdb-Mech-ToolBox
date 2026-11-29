export type SavedCalculation = {
  id: string;
  tool_name: string;
  expression: string;
  result: string;
  created_at: string;
};

const keyFor = (userId: string, area: string) => `mech-workspace:${userId}:${area}`;

function readJson<T>(key: string, fallback: T): T {
  try {
    const value = localStorage.getItem(key);
    return value ? (JSON.parse(value) as T) : fallback;
  } catch {
    return fallback;
  }
}

export function readWorkspaceList(userId: string, area: 'favorites' | 'recent'): string[] {
  const current = readJson<string[] | null>(keyFor(userId, area), null);
  if (current) return current;
  // One-time migration from the browser-only keys used before workspace data
  // was account-scoped, preserving the current user's existing saved items.
  let legacy: string[] = [];
  if (area === 'favorites') legacy = readJson<string[]>('toolbox-favorites', []);
  else {
    try { legacy = JSON.parse(sessionStorage.getItem('toolbox-recent') || '[]'); } catch { legacy = []; }
  }
  if (legacy.length) {
    writeWorkspaceList(userId, area, legacy);
    if (area === 'favorites') {
      try { localStorage.removeItem('toolbox-favorites'); } catch { /* storage may be unavailable */ }
    } else {
      try { sessionStorage.removeItem('toolbox-recent'); } catch { /* storage may be unavailable */ }
    }
  }
  return legacy;
}

export function writeWorkspaceList(userId: string, area: 'favorites' | 'recent', values: string[]): void {
  try {
    localStorage.setItem(keyFor(userId, area), JSON.stringify([...new Set(values)].slice(0, area === 'recent' ? 8 : 100)));
  } catch {
    // The app can continue to use Supabase when browser storage is unavailable.
  }
}

export function readWorkspaceCalculations(userId: string): SavedCalculation[] {
  const stored = readJson<SavedCalculation[] | null>(keyFor(userId, 'calculations'), null);
  if (stored) return stored;

  // Carry forward calculator history from earlier app builds.
  let legacy: string[] = [];
  try { legacy = JSON.parse(sessionStorage.getItem('mech-calc-history') || '[]'); } catch { legacy = []; }
  const migrated = legacy.map((entry, index) => {
    const split = entry.lastIndexOf(' = ');
    return {
      id: `legacy-${index}`,
      tool_name: 'Scientific Calculator',
      expression: split < 0 ? entry : entry.slice(0, split),
      result: split < 0 ? '' : entry.slice(split + 3),
      created_at: new Date(Date.now() - index).toISOString(),
    };
  });
  if (migrated.length) {
    try {
      localStorage.setItem(keyFor(userId, 'calculations'), JSON.stringify(migrated));
      sessionStorage.removeItem('mech-calc-history');
    } catch { /* storage may be unavailable */ }
  }
  return migrated;
}

export function writeWorkspaceCalculation(userId: string, calculation: Omit<SavedCalculation, 'id' | 'created_at'>): SavedCalculation[] {
  const existing = readWorkspaceCalculations(userId);
  const key = (row: Pick<SavedCalculation, 'tool_name' | 'expression' | 'result'>) => `${row.tool_name}\u0000${row.expression}\u0000${row.result}`;
  const item: SavedCalculation = {
    ...calculation,
    id: `local-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    created_at: new Date().toISOString(),
  };
  const next = [item, ...existing.filter((row) => key(row) !== key(item))].slice(0, 50);
  try {
    localStorage.setItem(keyFor(userId, 'calculations'), JSON.stringify(next));
    sessionStorage.setItem('mech-calc-history', JSON.stringify(next.map((row) => `${row.expression} = ${row.result}`)));
  } catch {
    // Preserve the in-memory calculation even when browser storage is disabled.
  }
  return next;
}

export function clearWorkspaceCalculations(userId: string, toolName?: string): void {
  try {
    if (!toolName) localStorage.removeItem(keyFor(userId, 'calculations'));
    else {
      const kept = readWorkspaceCalculations(userId).filter((row) => row.tool_name !== toolName);
      localStorage.setItem(keyFor(userId, 'calculations'), JSON.stringify(kept));
    }
    let sessionHistory: string[] = [];
    try { sessionHistory = JSON.parse(sessionStorage.getItem('mech-calc-history') || '[]'); } catch { sessionHistory = []; }
    const keptSession = toolName === 'Scientific Calculator' ? [] : sessionHistory;
    if (keptSession.length) sessionStorage.setItem('mech-calc-history', JSON.stringify(keptSession));
    else sessionStorage.removeItem('mech-calc-history');
  } catch {
    // Ignore unavailable browser storage.
  }
}

export function mergeWorkspaceCalculations(cloud: SavedCalculation[], local: SavedCalculation[]): SavedCalculation[] {
  const key = (row: Pick<SavedCalculation, 'tool_name' | 'expression' | 'result'>) => `${row.tool_name}\u0000${row.expression}\u0000${row.result}`;
  const merged = new Map<string, SavedCalculation>();
  for (const row of [...cloud, ...local]) {
    const rowKey = key(row);
    const previous = merged.get(rowKey);
    if (!previous || (row.id.startsWith('local-') && !previous.id.startsWith('local-'))) merged.set(rowKey, row);
  }
  return [...merged.values()].sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at)).slice(0, 50);
}
