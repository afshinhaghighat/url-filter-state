import type { HistoryAdapter } from 'url-filter-state';

/**
 * A custom HistoryAdapter over window.history that also remembers every entry it created, so the demo can draw
 * the real history stack. It is a small example of writing your own adapter: four methods, nothing else.
 */
export interface TimelineEntry {
  search: string;
  op: 'load' | 'push' | 'replace';
  writes: number;
}

interface Snapshot {
  entries: TimelineEntry[];
  index: number;
}

const KEY = 'ufs-demo-timeline';
const listeners = new Set<() => void>();

function readStore(): Snapshot | null {
  try {
    const raw = sessionStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as Snapshot) : null;
  } catch {
    return null;
  }
}

function writeStore(s: Snapshot) {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* storage unavailable: the timeline simply resets on reload */
  }
}

const stateIndex = (): number | undefined => {
  const st = window.history.state as { ufsIndex?: number } | null;
  return typeof st?.ufsIndex === 'number' ? st.ufsIndex : undefined;
};

let snapshot: Snapshot;
{
  const stored = readStore();
  const idx = stateIndex();
  if (stored && idx !== undefined && stored.entries[idx]?.search === window.location.search) {
    snapshot = { ...stored, index: idx };
  } else {
    const index = idx ?? 0;
    const entries: TimelineEntry[] = stored?.entries.slice(0, index) ?? [];
    while (entries.length < index) entries.push({ search: '?', op: 'load', writes: 0 });
    entries[index] = { search: window.location.search, op: 'load', writes: 1 };
    snapshot = { entries, index };
    window.history.replaceState({ ...(window.history.state ?? {}), ufsIndex: index }, '');
  }
  writeStore(snapshot);
}

function commit(next: Snapshot) {
  snapshot = next;
  writeStore(next);
  listeners.forEach((l) => l());
}

window.addEventListener('popstate', () => {
  const idx = stateIndex();
  if (idx === undefined) return;
  const entries = [...snapshot.entries];
  entries[idx] = { ...(entries[idx] ?? { op: 'load', writes: 1 }), search: window.location.search };
  commit({ entries, index: idx });
});

const url = (search: string) => `${window.location.pathname}${search}${window.location.hash}`;

export const timelineAdapter: HistoryAdapter = {
  getSearch: () => window.location.search,
  push(search) {
    const index = snapshot.index + 1;
    window.history.pushState({ ufsIndex: index }, '', url(search));
    commit({
      entries: [...snapshot.entries.slice(0, index), { search: window.location.search, op: 'push', writes: 1 }],
      index,
    });
  },
  replace(search) {
    window.history.replaceState({ ...(window.history.state ?? {}), ufsIndex: snapshot.index }, '', url(search));
    const entries = [...snapshot.entries];
    const prev = entries[snapshot.index]!;
    entries[snapshot.index] = { search: window.location.search, op: prev.op === 'load' ? 'load' : prev.op, writes: prev.writes + 1 };
    commit({ entries, index: snapshot.index });
  },
  subscribe(listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
};

export const timeline = {
  get: () => snapshot,
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
};
