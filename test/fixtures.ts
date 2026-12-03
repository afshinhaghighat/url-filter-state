import { z } from 'zod';
import { createUrlState } from '../src';

export const products = createUrlState(
  {
    q: z.string().trim().default(''),
    category: z.array(z.enum(['desk', 'lamp', 'chair', 'shelf'])).default([]),
    sort: z.enum(['name', 'price', 'rating']).default('name'),
    dir: z.enum(['asc', 'desc']).default('asc'),
    inStock: z.stringbool().default(false),
    page: z.coerce.number().int().min(1).default(1),
  },
  { pageKey: 'page' },
);
