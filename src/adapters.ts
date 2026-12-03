/**
 * Where the query string lives. The library reads and writes it only through this interface, so it works with
 * `window.history`, an in-memory stack (tests, SSR, React Native), or a router (React Router, Next.js, …).
 */
export interface HistoryAdapter {
  /** The current query string, with or without the leading `?`. */
  getSearch(): string;
  /** Adds a history entry with this query string (`""` or `"?a=1"`). Path and hash stay as they are. */
  push(search: string): void;
  /** Replaces the current history entry's query string. */
  replace(search: string): void;
  /** Calls `listener` whenever the query string may have changed (own writes, back/forward, other code). */
  subscribe(listener: () => void): () => void;
}

const CHANGE_EVENT = 'url-filter-state:change';

let browserSingleton: HistoryAdapter | undefined;

/**
 * Adapter for `window.history` and `window.location`.
 * Back/forward (`popstate`) and writes from every `url-filter-state` instance on the page notify subscribers.
 * Safe to call during SSR: on the server it reads `""` and ignores writes.
 */
export function browserHistoryAdapter(): HistoryAdapter {
  if (browserSingleton) return browserSingleton;
  const hasWindow = typeof window !== 'undefined' && typeof window.history !== 'undefined';

  const write = (method: 'pushState' | 'replaceState', search: string) => {
    if (!hasWindow) return;
    const { pathname, hash } = window.location;
    window.history[method](window.history.state, '', `${pathname}${search}${hash}`);
    window.dispatchEvent(new Event(CHANGE_EVENT));
  };

  const adapter: HistoryAdapter = {
    getSearch: () => (hasWindow ? window.location.search : ''),
    push: (search) => write('pushState', search),
    replace: (search) => write('replaceState', search),
    subscribe(listener) {
      if (!hasWindow) return () => {};
      window.addEventListener('popstate', listener);
      window.addEventListener(CHANGE_EVENT, listener);
      return () => {
        window.removeEventListener('popstate', listener);
        window.removeEventListener(CHANGE_EVENT, listener);
      };
    },
  };
  if (hasWindow) browserSingleton = adapter;
  return adapter;
}

/** An in-memory history stack. Implements `HistoryAdapter` and adds back/forward controls for tests and demos. */
export interface MemoryHistoryAdapter extends HistoryAdapter {
  /** Every entry's query string, oldest first. */
  readonly entries: readonly string[];
  /** Index of the current entry in `entries`. */
  readonly index: number;
  back(): void;
  forward(): void;
  go(delta: number): void;
}

function normalize(search: string): string {
  if (!search || search === '?') return '';
  return search.startsWith('?') ? search : `?${search}`;
}

/** Creates an in-memory history that starts at `initialSearch`. Like the browser, pushing drops forward entries. */
export function memoryHistoryAdapter(initialSearch = ''): MemoryHistoryAdapter {
  let entries = [normalize(initialSearch)];
  let index = 0;
  const listeners = new Set<() => void>();
  const emit = () => listeners.forEach((l) => l());

  return {
    get entries() {
      return entries;
    },
    get index() {
      return index;
    },
    getSearch: () => entries[index]!,
    push(search) {
      entries = [...entries.slice(0, index + 1), normalize(search)];
      index = entries.length - 1;
      emit();
    },
    replace(search) {
      entries = entries.map((e, i) => (i === index ? normalize(search) : e));
      emit();
    },
    go(delta) {
      const next = Math.min(entries.length - 1, Math.max(0, index + delta));
      if (next === index) return;
      index = next;
      emit();
    },
    back() {
      this.go(-1);
    },
    forward() {
      this.go(1);
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
