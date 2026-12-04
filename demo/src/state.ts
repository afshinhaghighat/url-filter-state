import { createUrlState } from 'url-filter-state';
import { z } from 'zod';
import { CATEGORIES } from './data';

export const PAGE_SIZE = 9;

export const productList = createUrlState(
  {
    q: z.string().default(''),
    category: z.array(z.enum(CATEGORIES)).default([]),
    sort: z.enum(['name', 'price', 'rating']).default('name'),
    dir: z.enum(['asc', 'desc']).default('asc'),
    inStock: z.stringbool().default(false),
    page: z.coerce.number().int().min(1).default(1),
  },
  { pageKey: 'page' },
);
