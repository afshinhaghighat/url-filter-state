# Router adapters

`url-filter-state` only talks to the URL through a `HistoryAdapter`:

```ts
interface HistoryAdapter {
  getSearch(): string;                         // current query string ('?a=1', 'a=1' or '')
  push(search: string): void;                  // new entry with this query ('?a=1' or ''), keep path and hash
  replace(search: string): void;               // rewrite the current entry
  subscribe(listener: () => void): () => void; // notify on every change, including Back/Forward
}
```

Two adapters ship with the package (`browserHistoryAdapter`, `memoryHistoryAdapter`). The recipes below cover common
routers. They are short enough to copy into your app, which keeps router versions out of this package's dependencies.

**Rules for any adapter**

1. `getSearch()` must return the new query string **immediately** after `push`/`replace`, even if the router updates
   asynchronously. Keep a local copy, as the recipes do.
2. `push`/`replace` must keep the pathname and hash.
3. `subscribe` must fire on Back/Forward and on navigation made by other code.
4. Return a **stable** adapter object (memoize it). A new adapter per render creates a new controller per render.

---

## Plain React, Vite, CRA

Nothing to do. `useUrlState(codec)` uses `browserHistoryAdapter()`.

## Next.js (App Router)

Nothing to do on the client either. Since Next.js 14.1, `window.history.pushState` and `replaceState` are synced with
the router, so `useSearchParams()` and `usePathname()` stay correct.

For server rendering, pass the request's query so the first render matches:

```tsx
// app/products/page.tsx (Server Component)
import { productList } from './products-state';
import { ProductsClient } from './products-client';

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[]>> }) {
  const params = await searchParams;
  const state = productList.parse(params);           // typed, for server-side data fetching
  const products = await fetchProducts(state);
  return <ProductsClient products={products} serverSearch={productList.toSearch(state)} />;
}
```

```tsx
// app/products/products-client.tsx
'use client';
import { useUrlState } from 'url-filter-state/react';
import { productList } from './products-state';

export function ProductsClient({ serverSearch, products }: { serverSearch: string; products: Product[] }) {
  const { state, set } = useUrlState(productList, { serverSearch });
  // ...
}
```

If you prefer going through `next/navigation` (for example to trigger a server round trip on every change), use the
generic router recipe below with `useRouter().push(pathname + search, { scroll: false })`.

## React Router (v6.4+ / v7)

```tsx
// use-react-router-adapter.ts
import { useEffect, useMemo, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router'; // 'react-router-dom' on v6
import type { HistoryAdapter } from 'url-filter-state';

export function useReactRouterAdapter(): HistoryAdapter {
  const location = useLocation();
  const navigate = useNavigate();

  const search = useRef(location.search);
  const navigateRef = useRef(navigate);
  const listeners = useRef(new Set<() => void>());
  navigateRef.current = navigate;

  // Router changes (links, Back/Forward, other code) → notify subscribers.
  useEffect(() => {
    if (search.current !== location.search) search.current = location.search;
    listeners.current.forEach((l) => l());
  }, [location.search]);

  return useMemo<HistoryAdapter>(
    () => ({
      getSearch: () => search.current,
      push(next) {
        search.current = next;
        navigateRef.current({ search: next, hash: window.location.hash }, { preventScrollReset: true });
        listeners.current.forEach((l) => l());
      },
      replace(next) {
        search.current = next;
        navigateRef.current({ search: next, hash: window.location.hash }, { replace: true, preventScrollReset: true });
        listeners.current.forEach((l) => l());
      },
      subscribe(listener) {
        listeners.current.add(listener);
        return () => listeners.current.delete(listener);
      },
    }),
    [],
  );
}
```

```tsx
function ProductList() {
  const adapter = useReactRouterAdapter();
  const { state, set } = useUrlState(productList, { adapter });
  // ...
}
```

`navigate({ search })` keeps the current pathname. For loaders, parse the request URL with the same codec:

```ts
export async function loader({ request }: LoaderFunctionArgs) {
  const state = productList.parse(new URL(request.url).search);
  return fetchProducts(state);
}
```

## TanStack Router, Wouter, or any router with navigate + location

Same pattern as React Router: keep a ref with the last query string, update it in `push`/`replace`, call the
router's navigate, and notify listeners when the router's location changes.

```ts
function makeRouterAdapter(opts: {
  read: () => string;
  navigate: (search: string, replace: boolean) => void;
  listen: (cb: () => void) => () => void;
}): HistoryAdapter {
  let current = opts.read();
  const listeners = new Set<() => void>();
  const emit = () => listeners.forEach((l) => l());
  opts.listen(() => {
    current = opts.read();
    emit();
  });
  return {
    getSearch: () => current,
    push: (s) => ((current = s), opts.navigate(s, false), emit()),
    replace: (s) => ((current = s), opts.navigate(s, true), emit()),
    subscribe: (l) => (listeners.add(l), () => listeners.delete(l)),
  };
}
```

TanStack Router has its own typed search params; if you use them, you may not need this library at all.

## Memory (tests, sandboxes, React Native)

```ts
import { memoryHistoryAdapter } from 'url-filter-state';

const history = memoryHistoryAdapter('?q=oak');
const { result } = renderHook(() => useUrlState(productList, { adapter: history }));

act(() => void result.current.set({ sort: 'price' }));
expect(history.entries).toEqual(['?q=oak', '?q=oak&sort=price']);
act(() => history.back());
expect(result.current.state.sort).toBe('name');
```

The demo's "Many lists, one URL" section runs on a memory adapter with its own Back/Forward buttons.

## Wrapping an adapter

Adapters compose. The demo wraps the browser adapter to draw the history stack; a smaller example that logs writes:

```ts
const base = browserHistoryAdapter();
export const loggingAdapter: HistoryAdapter = {
  ...base,
  push: (s) => (console.debug('push', s), base.push(s)),
  replace: (s) => (console.debug('replace', s), base.replace(s)),
};
```
