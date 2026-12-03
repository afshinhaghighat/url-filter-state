# API reference

- [createUrlState](#createurlstateshape-options)
  - [Options](#options)
  - [Parsing](#parsing)
  - [Serializer API](#serializer-api)
  - [Pagination reset](#pagination-reset)
- [createUrlStateController](#createurlstatecontrollercodec-adapter)
- [History behavior](#history-behavior)
- [useUrlState (React)](#useurlstatecodec-options)
- [Adapters](#adapters)
- [Supported URL shapes](#supported-url-shapes)
- [Types](#types)

---

## `createUrlState(shape, options?)`

```ts
import { createUrlState } from 'url-filter-state';

const codec = createUrlState(shape, options);
```

`shape` maps URL parameter names to Zod 4 schemas. The state type is inferred:
`UrlState<typeof shape>` is `{ [key]: z.output<schema> }`.

Each schema should have a default (`.default(...)`) or be `.optional()`. A `z.array(...)` key without a default
defaults to `[]`. The default is what an absent parameter parses to, and what gets omitted when serializing.

### Options

| Option | Type | Default | Description |
| --- | --- | --- | --- |
| `pageKey` | `keyof shape` | none | Key that resets to its default when another key changes. Throws if it isn't in the shape. |
| `resetPageOn` | `(keyof shape)[]` | every other key | Which keys trigger the reset. |
| `prefix` | `string` | `''` | Prepended to every parameter name: `{ prefix: 'o.' }` reads and writes `?o.page=2`. |
| `serialize` | `{ [key]?: (value) => string \| string[] \| undefined }` | `String(value)` | Custom serializer per key. Return `undefined` to omit. |

### Parsing

```ts
codec.parse(search): UrlState
codec.safeParse(search): { state: UrlState; issues: UrlStateIssue[] }
```

`search` can be:

| Input | Example |
| --- | --- |
| Query string, with or without `?` | `'?q=oak'`, `'q=oak'` |
| Full URL or path (query extracted, hash ignored) | `'https://shop.test/list?q=oak#top'`, `'/list?q=oak'` |
| `URLSearchParams` | `new URLSearchParams(location.search)` |
| Record | `{ q: 'oak', tag: ['a', 'b'] }` (handy for Next.js `searchParams`) |
| `null` / `undefined` | parses to `defaults` |

Rules, applied per key and independently:

1. **Scalar keys** read the first value (`params.get`). Missing or empty (`?q=`) → default.
2. **Array keys** read every value (`params.getAll`), ignoring empty ones. Each item is checked against the element
   schema; failing items are dropped and reported (`kind: 'dropped'`). The remaining items are parsed by the whole
   array schema (so `.min()`, `.max()` etc. apply).
3. If the schema rejects the value, the key gets its default and an issue with `kind: 'fallback'` is reported.
4. Schema transforms run as usual (`z.coerce.number()`, `.trim()`, `z.stringbool()`).

```ts
codec.safeParse('?q=lamp&page=abc&tag=new&tag=bogus');
// state:  { q: 'lamp', tag: ['new'], page: 1, ... }
// issues: [
//   { key: 'tag',  raw: ['new', 'bogus'], kind: 'dropped', dropped: ['bogus'] },
//   { key: 'page', raw: 'abc',            kind: 'fallback' },
// ]
```

`issues` are in shape order. With a `prefix`, `issue.key` is the shape key (without the prefix).

### Serializer API

```ts
codec.serialize(state: Partial<UrlState>, base?: SearchInput): string   // 'q=oak&page=2' (no '?')
codec.toSearch(state: Partial<UrlState>, base?: SearchInput): string    // '?q=oak&page=2' or ''
codec.canonicalize(search: SearchInput): string                         // serialize(parse(search), search)
```

The output is **canonical**: two equal states always produce the same string.

| Rule | Example |
| --- | --- |
| Values equal to their default are omitted | `{ q: '', page: 1 }` → `''` |
| Managed keys are written in shape order | `{ page: 2, q: 'oak' }` → `q=oak&page=2` |
| Repeated values are de-duplicated, order kept | `{ tag: ['b', 'a', 'b'] }` → `tag=b&tag=a` |
| Empty strings are omitted | `{ q: '' }` → `''` |
| Keys missing from a partial state are omitted | `serialize({ q: 'oak' })` → `q=oak` |
| Parameters not managed by the codec are copied from `base` first, in their original order | see below |
| Values are encoded by `URLSearchParams` (space → `+`) | `{ q: 'a b&c' }` → `q=a+b%26c` |

```ts
codec.serialize({ q: 'new' }, '?utm_source=mail&q=old&ref=a&ref=b&page=9');
// 'utm_source=mail&ref=a&ref=b&q=new'
```

Default value serialization: `Date` → `toISOString()`, arrays → one parameter per item, objects →
`JSON.stringify`, everything else → `String(value)`. Booleans become `true`/`false`, which `z.stringbool()` reads
back. Use `serialize` for anything else:

```ts
const range = createUrlState(
  { from: z.coerce.date().optional() },
  { serialize: { from: (d) => d?.toISOString().slice(0, 10) } },
);
range.serialize({ from: new Date('2026-01-15') }); // 'from=2026-01-15'
```

Make sure every serializer's output parses back to the same value (round-trip): `parse(serialize(s))` should equal
`s`. The library's own tests check this fixed point for the default serializer.

### Pagination reset

```ts
codec.update(state, patch): UrlState
```

Merges `patch` into `state`. When `pageKey` is set, `pageKey` is not in `patch`, and a key from `resetPageOn` changed
its **serialized** value, `pageKey` is set back to its default. Setting a filter to the value it already has does not
reset the page. The controller and the React hook call `update()` for you.

### Other members

| Member | Description |
| --- | --- |
| `defaults` | The state an empty URL parses to. |
| `params` | Managed parameter names in canonical order, prefix included. |
| `shape`, `options` | What the codec was created with. |
| `equals(a, b)` | `true` when two (partial) states serialize to the same parameters. |
| `isDefault(key, value)` | `true` when `value` serializes like the key's default. |

---

## `createUrlStateController(codec, adapter)`

Binds a codec to a history adapter. Framework-agnostic: the React hook is a thin wrapper around it, and you can use it
directly in Vue, Svelte, Solid, vanilla JS or tests.

```ts
const list = createUrlStateController(codec, browserHistoryAdapter());

list.getState();                                  // typed state, memoized per query string
list.set({ sort: 'price' });                      // push (default)
list.set((s) => ({ page: s.page + 1 }));          // function patch
list.set({ q: 'la' }, { history: 'draft' });      // draft while typing
list.commit();                                    // close the draft
list.reset();                                     // all managed keys to default, foreign params kept
list.reset(['sort', 'dir'], { history: 'replace' });
list.subscribe(() => render(list.getState()));
```

| Member | Description |
| --- | --- |
| `getSearch()` | The adapter's current query string. |
| `getState()` | Parsed state. Same object until the query string changes. |
| `set(patch, { history }?)` | Applies `codec.update`, writes the canonical URL, returns the new state. |
| `commit()` | Closes an open draft. Never touches the URL. |
| `reset(keys?, { history }?)` | Resets keys to defaults and writes. |
| `isDrafting()` | `true` while a draft is open and the URL is still the one the draft wrote. |
| `subscribe(listener)` | Forwards to the adapter. Returns an unsubscribe function. |

---

## History behavior

`set()` and `reset()` take `{ history: 'push' | 'replace' | 'draft' }`. Default: `push`.

| Situation | `push` | `replace` | `draft` |
| --- | --- | --- | --- |
| URL would not change | no write | no write | no write (a draft is not opened) |
| No draft open | push | replace | **push**, open draft |
| Draft open, URL unchanged since the draft's last write | push, close draft | replace, close draft | **replace** |
| Draft open, but the URL changed elsewhere (Back/Forward, a link, other code) | push | replace | push, open a new draft |
| `commit()` | | | close draft, no write |

Recommended mapping:

| Interaction | Mode | Why |
| --- | --- | --- |
| Typing in a search box | `draft`, `commit()` on Enter/blur | One entry per search, Back returns to the state before typing |
| Dragging a range slider | `draft`, `commit()` on pointer up | Same |
| Clicking a filter, sort or page | `push` | Each is a step the user may want to undo |
| Correcting a bad URL on load (`replaceState` the canonical form) | `replace` | The broken URL should not stay in history |
| Restoring a saved view | `replace` or `push` | Depends on whether it is navigation |

Normalizing the URL on load:

```ts
const { search } = location;
const canonical = codec.toSearch(codec.parse(search), search);
if (canonical !== search) history.replaceState(history.state, '', location.pathname + canonical + location.hash);
```

---

## `useUrlState(codec, options?)`

```ts
import { useUrlState } from 'url-filter-state/react';

const { state, issues, search, set, commit, reset, hrefFor, controller } = useUrlState(codec, {
  adapter,      // optional, default browserHistoryAdapter(); keep the reference stable
  serverSearch, // optional, the query string for SSR and hydration
});
```

| Field | Description |
| --- | --- |
| `state` | Typed state. Referentially stable until the query string changes. |
| `issues` | What `safeParse` repaired in the current URL. Show a notice, log it, or `replace` the URL. |
| `search` | Current query string, with `?` or `""`. |
| `set`, `commit`, `reset` | From the controller (stable identities). |
| `hrefFor(patch)` | Query string for the state after `patch` (with page reset), for `<a href>`. Returns `'?'` for an all-default state so the link still clears the query. |
| `controller` | The underlying controller. |

The hook uses `useSyncExternalStore`, so it is concurrent-safe and every component reading the same codec and adapter
stays in sync. `url-filter-state/react` also re-exports everything from the main entry.

Real links with `hrefFor`:

```tsx
<a
  href={hrefFor({ page: n })}
  onClick={(e) => {
    e.preventDefault();
    set({ page: n });
  }}
>
  {n}
</a>
```

---

## Adapters

```ts
interface HistoryAdapter {
  getSearch(): string;                       // '?a=1', 'a=1' or ''
  push(search: string): void;                // '?a=1' or '' (path and hash must be kept)
  replace(search: string): void;
  subscribe(listener: () => void): () => void; // call on every possible change, incl. Back/Forward
}
```

| Adapter | Use |
| --- | --- |
| `browserHistoryAdapter()` | `window.history`. Listens to `popstate` and to writes from every `url-filter-state` instance. On the server it reads `""` and ignores writes. Singleton per page. |
| `memoryHistoryAdapter(initial?)` | In-memory stack with `entries`, `index`, `back()`, `forward()`, `go(n)`. Pushing drops forward entries, like a browser. For tests, sandboxes, React Native. |

Router adapters (React Router, Next.js, TanStack Router) and a guide to writing your own are in
[adapters.md](adapters.md).

A custom adapter example, a logging wrapper:

```ts
import { browserHistoryAdapter, type HistoryAdapter } from 'url-filter-state';

const base = browserHistoryAdapter();
export const loggingAdapter: HistoryAdapter = {
  ...base,
  push: (s) => (console.debug('push', s), base.push(s)),
  replace: (s) => (console.debug('replace', s), base.replace(s)),
};
```

---

## Supported URL shapes

| Schema | URL | State | Serialized back |
| --- | --- | --- | --- |
| `z.string().default('')` | `?q=oak+desk` | `'oak desk'` | `q=oak+desk` |
| `z.string().optional()` | *(absent)* | `undefined` | *(omitted)* |
| `z.coerce.number().int().min(1).default(1)` | `?page=3` | `3` | `page=3` |
| same | `?page=abc`, `?page=0`, `?page=1.5` | `1` + `fallback` issue | *(omitted)* |
| same | `?page=03` | `3` | `page=3` |
| `z.enum(['name', 'price']).default('name')` | `?sort=price` | `'price'` | `sort=price` |
| same | `?sort=popularity` | `'name'` + `fallback` issue | *(omitted)* |
| `z.stringbool().default(false)` | `?inStock=true` / `1` / `yes` / `on` | `true` | `inStock=true` |
| same | `?inStock=false` / `0` / `no` / `off` | `false` | *(omitted)* |
| `z.array(z.enum(['a', 'b'])).default([])` | `?tag=a&tag=b` | `['a', 'b']` | `tag=a&tag=b` |
| same | `?tag=a&tag=zzz` | `['a']` + `dropped` issue | `tag=a` |
| same | `?tag=b&tag=b` | `['b', 'b']` | `tag=b` |
| `z.array(z.coerce.number())` | `?id=1&id=2` | `[1, 2]` | `id=1&id=2` |
| `z.array(z.string()).max(2).default([])` | `?t=a&t=b&t=c` | `[]` + `fallback` issue | *(omitted)* |
| `z.coerce.date().optional()` | `?from=2026-01-15` | `Date` | ISO string, or your serializer |
| any, with `prefix: 'o.'` | `?o.page=2` | `{ page: 2 }` | `o.page=2` |

Not supported: comma-separated lists (`?tag=a,b`; use repeated params, or a `z.string().transform()` plus a custom
serializer), bracket syntax (`?tag[]=a`), nested objects.

---

## Types

```ts
import type {
  UrlStateShape,      // Record<string, z.ZodType>
  UrlState,           // UrlState<S>: the typed state
  UrlStateOptions,
  UrlStateCodec,
  UrlStateIssue,      // { key, raw, kind: 'fallback' | 'dropped', dropped? }
  ParseResult,
  SerializedValue,    // string | readonly string[] | undefined
  UrlStateController,
  HistoryAdapter,
  MemoryHistoryAdapter,
  HistoryMode,        // 'push' | 'replace' | 'draft'
  SetOptions,
  StatePatch,
} from 'url-filter-state';

type ProductState = UrlState<typeof productList.shape>;
```
