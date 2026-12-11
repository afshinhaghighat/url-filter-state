# url-filter-state

[![CI](https://github.com/afshinhaghighat/url-filter-state/actions/workflows/ci.yml/badge.svg)](https://github.com/afshinhaghighat/url-filter-state/actions/workflows/ci.yml)
[![Pages](https://github.com/afshinhaghighat/url-filter-state/actions/workflows/pages.yml/badge.svg)](https://afshinhaghighat.github.io/url-filter-state/)
[![license](https://img.shields.io/github/license/afshinhaghighat/url-filter-state?color=0284c7)](LICENSE)
[![TypeScript](https://img.shields.io/badge/types-TypeScript-3178c6)](src/index.ts)

**Type-safe, shareable list state in the URL.** Search, filters, sort and pagination live in the query string as
typed, validated state, described by a Zod schema. Copy the link and anyone sees the same view. Press Back and you get
the previous view, not a half-typed search.

**[Live demo →](https://afshinhaghighat.github.io/url-filter-state/)** ·
[API reference](docs/reference.md) · [Router adapters](docs/adapters.md) · [Changelog](CHANGELOG.md)

```ts
const products = createUrlState({
  q:    z.string().default(''),
  tag:  z.array(z.enum(['new', 'sale'])).default([]),
  sort: z.enum(['name', 'price']).default('name'),
  page: z.coerce.number().int().min(1).default(1),
}, { pageKey: 'page' });

products.parse('?q=lamp&page=abc&utm_source=mail');
// → { q: 'lamp', tag: [], sort: 'name', page: 1 }   (bad page repaired, q kept)
```

<a href="https://afshinhaghighat.github.io/url-filter-state/"><img src="docs/assets/demo-catalogue.png" alt="The url-filter-state demo: a catalogue filtered by search, two categories and price, with the live URL and the browser history stack beside it" width="100%"></a>

## Why

Most list pages keep filters in component state. You lose them on reload, you can't share them, and Back leaves the
page. Moving them to the URL by hand brings a new set of problems:

- `URLSearchParams` gives you strings. You end up hand-parsing numbers, booleans and enums in every component.
- One bad value (`?page=abc`, an old enum value from a bookmark) breaks the page or wipes the other filters.
- Every keystroke in a search box becomes a history entry, so Back steps through `l`, `la`, `lam`…
- Changing a filter leaves you on page 7 of a list that now has 2 pages.
- Writing the URL drops parameters you don't own, like `utm_source` or a router's own params.
- The same view can be spelled many ways (`?page=1&q=a` vs `?q=a`), which hurts caching and analytics.

`url-filter-state` handles all of that in one small, framework-agnostic codec with a React hook on top.

## Features

- **Typed by your Zod schema.** Each key is parsed with its own schema; state has the exact output type.
- **Forgiving parsing.** Invalid values fall back to their default per key. Invalid items in a repeated parameter are
  dropped, the valid ones kept. You get a list of what was repaired.
- **Canonical URLs.** Defaults are omitted, keys follow the schema order, duplicates collapse. One state, one URL.
- **History that behaves.** `push` for committed changes, `replace` for silent ones, and `draft` for typing: one
  history entry per edit, however many keystrokes.
- **Pagination reset.** Changing any filter sends the list back to page 1, unless the same update sets a page.
- **Unrelated parameters stay intact**, in their original position.
- **Many lists per URL** with a `prefix` per list.
- **Any router.** `window.history` out of the box; a four-method adapter for React Router, Next.js, memory, or
  anything else.
- **Small and tree-shakable**, ESM + CJS, full TypeScript types, no dependencies besides your `zod` (and `react` for
  the hook).

## Install

```bash
npm install url-filter-state zod
# or
pnpm add url-filter-state zod
yarn add url-filter-state zod
```

Requirements: `zod` 4 and, for the hook, React 18 or 19. Node 18+ for server-side use.

## Quickstart (React)

**1. Describe the state once.** Every key is a URL parameter. Give each one a default.

```ts
// products-state.ts
import { z } from 'zod';
import { createUrlState } from 'url-filter-state';

export const productList = createUrlState(
  {
    q: z.string().default(''),
    category: z.array(z.enum(['desk', 'lamp', 'chair', 'shelf'])).default([]), // ?category=a&category=b
    sort: z.enum(['name', 'price', 'rating']).default('name'),
    dir: z.enum(['asc', 'desc']).default('asc'),
    inStock: z.stringbool().default(false), // "true" / "1" / "yes" / "on"
    page: z.coerce.number().int().min(1).default(1),
  },
  { pageKey: 'page' }, // filter changes reset the page
);
```

**2. Read and write it anywhere.**

```tsx
import { useUrlState } from 'url-filter-state/react';
import { productList } from './products-state';

export function ProductFilters() {
  const { state, set, commit, reset } = useUrlState(productList);

  return (
    <>
      {/* draft: typing "lamp" adds ONE history entry; Enter or blur closes it */}
      <input
        value={state.q}
        onChange={(e) => set({ q: e.target.value }, { history: 'draft' })}
        onBlur={commit}
        onKeyDown={(e) => e.key === 'Enter' && commit()}
      />

      {/* push (the default): every click is a step Back can undo */}
      <select value={state.sort} onChange={(e) => set({ sort: e.target.value as typeof state.sort })}>
        <option value="name">Name</option>
        <option value="price">Price</option>
        <option value="rating">Rating</option>
      </select>

      <button onClick={() => set((s) => ({ page: s.page + 1 }))}>Next page</button>
      <button onClick={() => reset()}>Reset</button>
    </>
  );
}
```

`state` is fully typed: `state.page` is a `number`, `state.category` is `('desk' | 'lamp' | 'chair' | 'shelf')[]`.
Every component that calls `useUrlState(productList)` sees the same state, because the URL is the store.

## Worked example (no React)

The codec and controller are plain functions, so they run anywhere: Node, tests, workers, other frameworks.
This is [`examples/basic.mjs`](examples/basic.mjs):

```js
import { z } from 'zod';
import { createUrlState, createUrlStateController, memoryHistoryAdapter } from 'url-filter-state';

const products = createUrlState(
  {
    q: z.string().default(''),
    category: z.array(z.enum(['desk', 'lamp', 'chair'])).default([]),
    sort: z.enum(['name', 'price']).default('name'),
    page: z.coerce.number().int().min(1).default(1),
  },
  { pageKey: 'page' },
);

// 1. Parse a messy, partly invalid URL: each key falls back on its own.
const incoming = '?utm_source=mail&page=abc&q=oak&category=lamp&category=sofa';
const { state, issues } = products.safeParse(incoming);
console.log('state ', state);
console.log('issues', issues);

// 2. Serialize back: defaults omitted, canonical order, utm_source kept.
console.log('canonical', products.toSearch(state, incoming));

// 3. Drive history: draft while typing, push on commit, page resets on filter change.
const history = memoryHistoryAdapter('?page=3');
const list = createUrlStateController(products, history);
for (const q of ['d', 'de', 'des', 'desk']) list.set({ q }, { history: 'draft' });
list.commit();
list.set({ sort: 'price' });
console.log('entries', history.entries);
history.back();
console.log('after back', list.getState());
```

Run it from a clone with `npm install && npm run build && node examples/basic.mjs`. Expected output:

```text
state  { q: 'oak', category: [ 'lamp' ], sort: 'name', page: 1 }
issues [
  { key: 'category', raw: [ 'lamp', 'sofa' ], kind: 'dropped', dropped: [ 'sofa' ] },
  { key: 'page', raw: 'abc', kind: 'fallback' }
]
canonical ?utm_source=mail&q=oak&category=lamp
entries [ '?page=3', '?q=desk', '?q=desk&sort=price' ]
after back { q: 'desk', category: [], sort: 'name', page: 1 }
```

Note what happened: `page=abc` fell back to `1` without touching `q`; the unknown `sofa` was dropped; four
keystrokes became one history entry; typing reset `page=3`; and Back restored the exact previous state.

## How it works

```
 URL ─────────────► safeParse ─────────► typed state ──► your UI
  ▲   per-key Zod parse, fallback                          │
  │   to default, drop bad repeats                         │ set(patch, { history })
  │                                                        ▼
  └── adapter.push / replace ◄── canonical serialize ◄── update()
      (window.history, router,    defaults omitted,      merge patch,
       memory, …)                 schema order,          reset page if a
                                  foreign params kept    filter changed
```

1. **Parse.** For each key in the shape, the codec reads the parameter (`getAll` for `z.array` keys, the first value
   otherwise) and runs it through that key's schema. Failures fall back to the key's default and are reported in
   `issues`. Keys never affect each other.
2. **Update.** `set(patch)` merges the patch into the current state. If `pageKey` is set and any other key's
   serialized value changed, the page goes back to its default.
3. **Serialize.** The new state is written in canonical form: defaults omitted, keys in shape order, duplicate
   repeated values collapsed. Parameters the codec does not manage are copied from the current URL first, unchanged.
4. **Write.** The controller hands the string to the adapter with `push` or `replace`, depending on the history mode
   and whether a draft is open. Writes that would not change the URL are skipped, so no duplicate entries.
5. **React.** The hook subscribes with `useSyncExternalStore`, so Back/Forward, links and other components all
   re-render from the URL. State is memoized per query string.

## History modes

| Mode | Use it for | What happens |
| --- | --- | --- |
| `push` (default) | Committed navigation: sort, filter toggles, page links, reset | Adds one entry per change |
| `replace` | Silent fixes: normalizing a URL, restoring a saved view | Rewrites the current entry |
| `draft` | Intermediate input: typing, dragging a slider | First write pushes, later ones replace, until `commit()` |

A draft also closes on any `push`/`replace` and on Back/Forward. The full table is in the
[reference](docs/reference.md#history-behavior).

## Supported URL shapes

| Schema | URL | State |
| --- | --- | --- |
| `z.string().default('')` | `?q=oak+desk` | `'oak desk'` |
| `z.coerce.number().int().min(1).default(1)` | `?page=2` | `2` |
| `z.enum(['asc', 'desc']).default('asc')` | `?dir=desc` | `'desc'` |
| `z.stringbool().default(false)` | `?inStock=true` (`1`, `yes`, `on`) | `true` |
| `z.array(z.enum([...])).default([])` | `?tag=a&tag=b` | `['a', 'b']` |
| `z.coerce.date().optional()` + custom serializer | `?from=2026-01-15` | `Date` |
| `z.string().optional()` | *(absent)* | `undefined` |

Empty values (`?q=`) count as absent. More in the [reference](docs/reference.md#supported-url-shapes).

## API at a glance

```ts
import {
  createUrlState,            // (shape, options?) => codec
  createUrlStateController,  // (codec, adapter) => controller (framework-agnostic)
  browserHistoryAdapter,     // window.history, SSR-safe
  memoryHistoryAdapter,      // in-memory stack with back/forward
} from 'url-filter-state';
import { useUrlState } from 'url-filter-state/react';
```

| Codec | |
| --- | --- |
| `parse(search)` / `safeParse(search)` | Query string → typed state (`safeParse` also returns `issues`) |
| `serialize(state, base?)` / `toSearch(state, base?)` | State → canonical query string, keeping `base`'s foreign params |
| `canonicalize(search)` | Rewrite any query string to its canonical form |
| `update(state, patch)` | Merge with pagination reset |
| `defaults`, `params`, `equals()`, `isDefault()` | Helpers |

| Options | |
| --- | --- |
| `pageKey` | Key reset on filter changes |
| `resetPageOn` | Which keys trigger the reset (default: all others) |
| `prefix` | Prefix for every parameter name, e.g. `"orders."` |
| `serialize` | Per-key serializers for values `String()` can't round-trip |

`useUrlState(codec, { adapter?, serverSearch? })` returns `{ state, issues, search, set, commit, reset, hrefFor,
controller }`. See the full [API reference](docs/reference.md).

## Routers and SSR

- **Plain React / Vite:** works as is, on `window.history`.
- **Next.js App Router:** works as is (Next.js 14.1+ syncs `history.pushState` with its router). Pass
  `serverSearch` to render the right state on the server.
- **React Router, TanStack Router, anything else:** write a four-method adapter. Ready-to-copy versions are in
  [docs/adapters.md](docs/adapters.md).
- **Tests, React Native, sandboxes:** `memoryHistoryAdapter()`.

## Demo

**[afshinhaghighat.github.io/url-filter-state](https://afshinhaghighat.github.io/url-filter-state/)** shows every
feature:

1. A 72-item catalogue whose only state is the real URL, with a live view of your browser's history stack.
2. The three history modes and the pagination reset.
3. A URL playground: paste any query string and watch it parse, repair and canonicalize.
4. Two independent lists sharing one URL with prefixes, on a memory adapter, with a custom date serializer.

<img src="docs/assets/demo-playground.png" alt="The URL playground: a messy query string parsed into typed state, with rejected values highlighted and the canonical URL below" width="100%">

Run it locally:

```bash
git clone https://github.com/afshinhaghighat/url-filter-state.git
cd url-filter-state
npm install
npm run demo        # http://localhost:5173/url-filter-state/
```

## Development

```bash
npm install
npm test            # unit + React tests (Vitest)
npm run typecheck   # library, tests and demo
npm run build       # dist/ (ESM, CJS, .d.ts)
npm run smoke       # pack, install into a clean consumer, type-check and run ESM + CJS
npm run demo:build && npm run e2e   # browser acceptance checks against the built demo (Playwright)
```

### Reproducing the acceptance checks

| Check | How it's verified |
| --- | --- |
| A copied URL and browser history produce the same filters and results | `npm run e2e` walks Back/Forward through every committed state, then opens the last URL in a fresh tab and compares filters and the rendered product list. Unit: `test/controller.test.ts` "back and forward walk through committed states". |
| An invalid page falls back to page one without discarding a valid query | `npm run e2e` opens `?q=lamp&page=abc`. Unit: `test/codec.test.ts` "falls back to page one…" (tries `abc`, `0`, `-2`, `1.5`, `Infinity`). |
| Quickstart works from a clean checkout | `npm run smoke` installs the packed tarball into an empty project; `node examples/basic.mjs` prints the output above. |

CI runs all of these on every push.

## Known limitations

- **Zod 4 only.** Repeated parameters are detected by looking at the schema (`z.array`, through `default`,
  `optional`, `catch`, `pipe`…). Zod 3 is not supported.
- **Flat state.** Values are strings, numbers, booleans, enums, dates or arrays of those. Objects are written with
  `JSON.stringify`, so reading them back needs a schema that parses a JSON string. Prefer flat keys.
- **Empty strings are absent.** `?q=` parses to the default, and a value that serializes to `""` is omitted. If a key's
  default is non-empty, you can't express "explicitly empty" for it.
- **Transforms and text inputs.** If a schema transforms input (`.trim()`, `.toLowerCase()`), bind text inputs to a
  local value, or do the transform when you filter, so the user can still type a trailing space.
- **Defaults must round-trip.** A default should be a value its own schema would produce from the URL.
- **Draft detection is per controller.** Two components writing drafts to the same key at once will each manage
  their own draft.
- URL length limits still apply (~2,000 characters is a safe budget for sharing).

## Changelog and versions

Every merged change is logged in [CHANGELOG.md](CHANGELOG.md), and each version is tagged with a [GitHub release](https://github.com/afshinhaghighat/url-filter-state/releases). Fixes are patch releases and new features are minor releases; while the version is 0.x, a breaking change is a minor release marked **Breaking:** in the changelog. Each pull request adds a changeset (`npx changeset`); see [RELEASING.md](RELEASING.md).

## License

[MIT](LICENSE) © [Afshin Haghighatnia](https://afshin.dev)
