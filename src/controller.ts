import type { HistoryAdapter } from './adapters';
import type { UrlState, UrlStateCodec, UrlStateShape } from './codec';

/**
 * How a change reaches browser history.
 *
 * - `push`: a new history entry. Use for committed navigation: sort, a filter toggle, a page change.
 * - `replace`: rewrite the current entry. Use for changes that should never be their own step.
 * - `draft`: for intermediate input such as typing. The first draft write after a commit pushes one entry,
 *   later draft writes replace it, and `commit()` (or any push/replace, or back/forward) closes the draft.
 *   Typing "lamp" therefore adds exactly one history entry, and Back returns to the state before typing.
 */
export type HistoryMode = 'push' | 'replace' | 'draft';

export interface SetOptions {
  /** Defaults to `push`. */
  history?: HistoryMode;
}

export type StatePatch<S extends UrlStateShape> =
  | Partial<UrlState<S>>
  | ((state: UrlState<S>) => Partial<UrlState<S>>);

export interface UrlStateController<S extends UrlStateShape> {
  readonly codec: UrlStateCodec<S>;
  readonly adapter: HistoryAdapter;
  /** Current query string as the adapter reports it. */
  getSearch(): string;
  /** Current typed state (memoized per query string). */
  getState(): UrlState<S>;
  /** Applies a patch (with page reset) and writes the canonical query string. Returns the new state. */
  set(patch: StatePatch<S>, options?: SetOptions): UrlState<S>;
  /** Closes an open draft so the next draft write starts a new history entry. Does not touch the URL. */
  commit(): void;
  /** Resets every managed key (or only `keys`) to its default. Unrelated parameters are kept. */
  reset(keys?: ReadonlyArray<keyof S & string>, options?: SetOptions): UrlState<S>;
  /** True while a draft is open. */
  isDrafting(): boolean;
  /** Subscribes to query string changes. */
  subscribe(listener: () => void): () => void;
}

function normalize(search: string): string {
  const s = search.startsWith('?') ? search.slice(1) : search;
  return s ? `?${s}` : '';
}

/** Binds a codec to a history adapter. Framework-agnostic; the React hook is a thin layer over this. */
export function createUrlStateController<S extends UrlStateShape>(
  codec: UrlStateCodec<S>,
  adapter: HistoryAdapter,
): UrlStateController<S> {
  let cachedSearch: string | undefined;
  let cachedState: UrlState<S> | undefined;
  let drafting = false;
  let expectedSearch: string | undefined;

  const getSearch = () => adapter.getSearch();
  const getState = () => {
    const search = normalize(getSearch());
    if (search !== cachedSearch || !cachedState) {
      cachedSearch = search;
      cachedState = codec.parse(search);
    }
    return cachedState;
  };

  const write = (next: UrlState<S>, mode: HistoryMode) => {
    const current = normalize(getSearch());
    // A change we did not make ourselves (back/forward, a link, other code) closes the draft.
    if (drafting && current !== expectedSearch) drafting = false;
    const search = codec.toSearch(next, current);
    if (search === current) {
      if (mode !== 'draft') drafting = false;
      return;
    }
    expectedSearch = search;
    if (mode === 'push' || (mode === 'draft' && !drafting)) adapter.push(search);
    else adapter.replace(search);
    drafting = mode === 'draft';
  };

  return {
    codec,
    adapter,
    getSearch,
    getState,
    set(patch, options) {
      const state = getState();
      const resolved = typeof patch === 'function' ? patch(state) : patch;
      const next = codec.update(state, resolved);
      write(next, options?.history ?? 'push');
      return next;
    },
    commit() {
      drafting = false;
      expectedSearch = undefined;
    },
    reset(keys, options) {
      const state = getState();
      const next = { ...state };
      for (const key of keys ?? (Object.keys(codec.shape) as Array<keyof S & string>)) {
        next[key] = codec.defaults[key];
      }
      write(next, options?.history ?? 'push');
      return next;
    },
    isDrafting: () => drafting && normalize(getSearch()) === expectedSearch,
    subscribe: (listener) => adapter.subscribe(listener),
  };
}
