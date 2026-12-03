// Runnable example: node examples/basic.mjs  (after `npm run build`, or with the published package)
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
