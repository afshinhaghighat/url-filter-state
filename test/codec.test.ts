import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { createUrlState } from '../src';
import { products } from './fixtures';

describe('parse', () => {
  it('returns defaults for an empty query string', () => {
    expect(products.parse('')).toEqual({
      q: '',
      category: [],
      sort: 'name',
      dir: 'asc',
      inStock: false,
      page: 1,
    });
    expect(products.parse('?')).toEqual(products.defaults);
    expect(products.parse(null)).toEqual(products.defaults);
  });

  it('parses typed values, including repeated parameters and booleans', () => {
    expect(products.parse('?q=oak&category=desk&category=lamp&sort=price&dir=desc&inStock=true&page=3')).toEqual({
      q: 'oak',
      category: ['desk', 'lamp'],
      sort: 'price',
      dir: 'desc',
      inStock: true,
      page: 3,
    });
  });

  it('accepts full URLs, paths, URLSearchParams and records', () => {
    expect(products.parse('https://shop.test/list?q=oak#top').q).toBe('oak');
    expect(products.parse('/list?page=2').page).toBe(2);
    expect(products.parse('/list').page).toBe(1);
    expect(products.parse(new URLSearchParams('page=4')).page).toBe(4);
    expect(products.parse({ category: ['chair', 'desk'] }).category).toEqual(['chair', 'desk']);
  });

  it('falls back to page one on an invalid page without discarding a valid query (ACC)', () => {
    for (const bad of ['abc', '0', '-2', '1.5', 'Infinity']) {
      const { state, issues } = products.safeParse(`?q=lamp&sort=price&page=${bad}`);
      expect(state).toMatchObject({ q: 'lamp', sort: 'price', page: 1 });
      expect(issues).toEqual([{ key: 'page', raw: bad, kind: 'fallback' }]);
    }
  });

  it('falls back per key for unknown enum values', () => {
    const { state, issues } = products.safeParse('?sort=popularity&dir=sideways&q=desk');
    expect(state).toMatchObject({ sort: 'name', dir: 'asc', q: 'desk' });
    expect(issues.map((i) => i.key)).toEqual(['sort', 'dir']);
  });

  it('drops unknown repeated values but keeps the valid ones', () => {
    const { state, issues } = products.safeParse('?category=lamp&category=sofa&category=desk');
    expect(state.category).toEqual(['lamp', 'desk']);
    expect(issues).toEqual([
      { key: 'category', raw: ['lamp', 'sofa', 'desk'], kind: 'dropped', dropped: ['sofa'] },
    ]);
  });

  it('treats empty values as absent and reads the first value of a scalar', () => {
    expect(products.parse('?q=&page=').page).toBe(1);
    expect(products.parse('?page=2&page=5').page).toBe(2);
  });

  it('applies schema transforms', () => {
    expect(products.parse('?q=%20%20oak%20').q).toBe('oak');
  });
});

describe('serialize', () => {
  it('omits defaults', () => {
    expect(products.serialize(products.defaults)).toBe('');
    expect(products.toSearch(products.defaults)).toBe('');
    expect(products.toSearch({ ...products.defaults, page: 2 })).toBe('?page=2');
  });

  it('writes keys in shape order regardless of input order', () => {
    expect(products.serialize({ page: 2, sort: 'price', q: 'oak' })).toBe('q=oak&sort=price&page=2');
  });

  it('writes repeated parameters and de-duplicates them', () => {
    expect(products.serialize({ category: ['lamp', 'desk', 'lamp'] })).toBe('category=lamp&category=desk');
  });

  it('keeps unrelated parameters intact and in place', () => {
    const base = '?utm_source=mail&q=old&ref=abc&ref=def&page=9';
    expect(products.serialize({ q: 'new' }, base)).toBe('utm_source=mail&ref=abc&ref=def&q=new');
  });

  it('encodes special characters and round-trips them', () => {
    const s = products.serialize({ q: 'a&b=c d/é' });
    expect(products.parse(s).q).toBe('a&b=c d/é');
  });

  it('canonicalizes equivalent URLs to one string', () => {
    const variants = [
      '?page=02&q=oak&sort=name',
      '?q=oak&page=2',
      '?page=2&q=%20oak&utm=x',
    ];
    const canonical = variants.map((v) => products.canonicalize(v).replace('&utm=x', '').replace('utm=x&', ''));
    expect(new Set(canonical)).toEqual(new Set(['q=oak&page=2']));
  });

  it('is a fixed point: parse(serialize(state)) === state', () => {
    const state = products.parse('?q=oak&category=desk&category=chair&sort=rating&dir=desc&inStock=1&page=4');
    expect(products.parse(products.serialize(state))).toEqual(state);
    expect(products.canonicalize(products.serialize(state))).toBe(products.serialize(state));
  });
});

describe('update (pagination reset)', () => {
  const at3 = { ...products.defaults, q: 'oak', page: 3 };

  it('resets the page when a filter changes', () => {
    expect(products.update(at3, { q: 'pine' }).page).toBe(1);
    expect(products.update(at3, { category: ['lamp'] }).page).toBe(1);
    expect(products.update(at3, { sort: 'price' }).page).toBe(1);
  });

  it('keeps the page when the filter value did not actually change', () => {
    expect(products.update(at3, { q: 'oak' }).page).toBe(3);
  });

  it('keeps an explicit page in the same patch', () => {
    expect(products.update(at3, { q: 'pine', page: 2 }).page).toBe(2);
  });

  it('honours resetPageOn', () => {
    const codec = createUrlState(
      { q: z.string().default(''), view: z.enum(['grid', 'list']).default('grid'), page: z.coerce.number().default(1) },
      { pageKey: 'page', resetPageOn: ['q'] },
    );
    const state = { q: '', view: 'grid' as const, page: 4 };
    expect(codec.update(state, { view: 'list' }).page).toBe(4);
    expect(codec.update(state, { q: 'x' }).page).toBe(1);
  });

  it('throws on an unknown pageKey', () => {
    expect(() => createUrlState({ q: z.string() }, { pageKey: 'page' as never })).toThrow(/pageKey/);
  });
});

describe('options and schema shapes', () => {
  it('supports a prefix so lists can share a URL', () => {
    const orders = createUrlState({ page: z.coerce.number().default(1) }, { prefix: 'orders.' });
    const users = createUrlState({ page: z.coerce.number().default(1) }, { prefix: 'users.' });
    let url = orders.serialize({ page: 2 });
    url = users.serialize({ page: 5 }, url);
    expect(url).toBe('orders.page=2&users.page=5');
    expect(orders.parse(url).page).toBe(2);
    expect(users.parse(url).page).toBe(5);
    expect(orders.params).toEqual(['orders.page']);
  });

  it('supports custom serializers', () => {
    const codec = createUrlState(
      { from: z.coerce.date().optional() },
      { serialize: { from: (d) => (d ? d.toISOString().slice(0, 10) : undefined) } },
    );
    const s = codec.serialize({ from: new Date('2026-01-15T00:00:00Z') });
    expect(s).toBe('from=2026-01-15');
    expect(codec.parse(s).from?.toISOString()).toBe('2026-01-15T00:00:00.000Z');
  });

  it('handles optional fields and arrays without explicit defaults', () => {
    const codec = createUrlState({
      owner: z.string().optional(),
      ids: z.array(z.coerce.number().int()),
      tags: z.array(z.string()).optional(),
    });
    expect(codec.defaults).toEqual({ owner: undefined, ids: [], tags: undefined });
    expect(codec.parse('?ids=1&ids=x&ids=3')).toEqual({ owner: undefined, ids: [1, 3], tags: undefined });
    expect(codec.serialize({ owner: 'me', ids: [2], tags: ['a'] })).toBe('owner=me&ids=2&tags=a');
  });

  it('falls back when an array fails its own constraints', () => {
    const codec = createUrlState({ pick: z.array(z.string()).max(2).default(['a']) });
    const { state, issues } = codec.safeParse('?pick=x&pick=y&pick=z');
    expect(state.pick).toEqual(['a']);
    expect(issues[0]?.kind).toBe('fallback');
  });

  it('compares states by their canonical form', () => {
    expect(products.equals({ q: 'oak' }, { q: 'oak', page: 1 })).toBe(true);
    expect(products.equals({ q: 'oak' }, { q: 'pine' })).toBe(false);
    expect(products.isDefault('page', 1)).toBe(true);
    expect(products.isDefault('category', [])).toBe(true);
  });
});
