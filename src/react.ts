import { useCallback, useMemo, useSyncExternalStore } from 'react';
import { browserHistoryAdapter, type HistoryAdapter } from './adapters';
import type { ParseResult, UrlState, UrlStateCodec, UrlStateIssue, UrlStateShape } from './codec';
import {
  createUrlStateController,
  type SetOptions,
  type StatePatch,
  type UrlStateController,
} from './controller';

export interface UseUrlStateOptions {
  /** Where the query string lives. Defaults to `browserHistoryAdapter()`. Keep it referentially stable. */
  adapter?: HistoryAdapter;
  /** Query string to render on the server and during hydration, e.g. from the incoming request. */
  serverSearch?: string;
}

export interface UseUrlStateResult<S extends UrlStateShape> {
  /** Typed state parsed from the current URL. */
  state: UrlState<S>;
  /** Values in the current URL that were rejected (fallback) or partly dropped. */
  issues: UrlStateIssue[];
  /** Current query string, as in the address bar (with `?`, or `""`). */
  search: string;
  /** Applies a patch and writes the URL. `history` defaults to `push`. */
  set: (patch: StatePatch<S>, options?: SetOptions) => UrlState<S>;
  /** Closes an open draft (see `history: 'draft'`). Call on Enter, blur, or when a debounce settles. */
  commit: () => void;
  /** Resets all managed keys (or only `keys`) to their defaults. */
  reset: (keys?: ReadonlyArray<keyof S & string>, options?: SetOptions) => UrlState<S>;
  /** Builds a query string for a hypothetical next state, for `<a href>` links. Applies the page reset. */
  hrefFor: (patch: Partial<UrlState<S>>) => string;
  /** The underlying framework-agnostic controller. */
  controller: UrlStateController<S>;
}

/**
 * Reads and writes list state in the URL.
 *
 * ```tsx
 * const { state, set, commit } = useUrlState(products);
 * <input value={state.q} onChange={(e) => set({ q: e.target.value }, { history: 'draft' })} onBlur={commit} />
 * <select value={state.sort} onChange={(e) => set({ sort: e.target.value as 'name' | 'price' })} />
 * ```
 */
export function useUrlState<S extends UrlStateShape>(
  codec: UrlStateCodec<S>,
  options: UseUrlStateOptions = {},
): UseUrlStateResult<S> {
  const adapter = useMemo(() => options.adapter ?? browserHistoryAdapter(), [options.adapter]);
  const controller = useMemo(() => createUrlStateController(codec, adapter), [codec, adapter]);
  const serverSearch = options.serverSearch ?? '';

  const raw = useSyncExternalStore(
    controller.subscribe,
    controller.getSearch,
    () => serverSearch,
  );
  const search = raw && raw !== '?' ? (raw.startsWith('?') ? raw : `?${raw}`) : '';
  const parsed: ParseResult<S> = useMemo(() => codec.safeParse(search), [codec, search]);

  const hrefFor = useCallback(
    (patch: Partial<UrlState<S>>) => codec.toSearch(codec.update(parsed.state, patch), search) || '?',
    [codec, parsed.state, search],
  );

  return {
    state: parsed.state,
    issues: parsed.issues,
    search,
    set: controller.set,
    commit: controller.commit,
    reset: controller.reset,
    hrefFor,
    controller,
  };
}

export * from './index';
