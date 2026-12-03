import type { z } from 'zod';
import { arrayElement } from './schema';

/** A map of URL parameter names to Zod schemas. Use `z.array(...)` for repeated parameters (`?tag=a&tag=b`). */
export type UrlStateShape = Record<string, z.ZodType>;

/** The typed state produced by a shape: each key holds the output type of its schema. */
export type UrlState<S extends UrlStateShape> = { [K in keyof S]: z.output<S[K]> };

/** A value to put in the URL: one string, several strings (repeated param), or `undefined` to omit it. */
export type SerializedValue = string | readonly string[] | undefined;

export interface UrlStateOptions<S extends UrlStateShape> {
  /**
   * The pagination key. When any key in `resetPageOn` changes through `update()` (or the React hook / controller),
   * this key goes back to its default value unless the same update sets it explicitly.
   */
  pageKey?: keyof S & string;
  /** Keys whose changes reset `pageKey`. Defaults to every other key in the shape. */
  resetPageOn?: ReadonlyArray<keyof S & string>;
  /**
   * Prefix added to every parameter name in the URL, e.g. `"orders."` gives `?orders.page=2`.
   * Lets several independent lists share one URL without clashing.
   */
  prefix?: string;
  /** Per-key serializers for values that `String(value)` does not round-trip. Return `undefined` to omit. */
  serialize?: { [K in keyof S]?: (value: z.output<S[K]>) => SerializedValue };
}

/** Why a URL value was not used as-is. */
export interface UrlStateIssue {
  key: string;
  /** The raw value(s) found in the URL. */
  raw: string | string[];
  /** `fallback`: the whole value was rejected and the default used. `dropped`: some repeated values were removed. */
  kind: 'fallback' | 'dropped';
  /** Repeated values that were removed (only for `kind: 'dropped'`). */
  dropped?: string[];
}

export interface ParseResult<S extends UrlStateShape> {
  state: UrlState<S>;
  issues: UrlStateIssue[];
}

type SearchInput = string | URLSearchParams | Record<string, string | string[]> | null | undefined;

export interface UrlStateCodec<S extends UrlStateShape> {
  /** The shape this codec was created from. */
  readonly shape: S;
  /** The options this codec was created with. */
  readonly options: Readonly<UrlStateOptions<S>>;
  /** Default state: what an empty query string parses to. */
  readonly defaults: UrlState<S>;
  /** URL parameter names managed by this codec, in canonical order (prefix included). */
  readonly params: readonly string[];
  /** Parses a query string into typed state. Invalid values fall back per key; other keys are unaffected. */
  parse(search: SearchInput): UrlState<S>;
  /** Like `parse`, but also reports which values were rejected or dropped. */
  safeParse(search: SearchInput): ParseResult<S>;
  /**
   * Serializes state to a canonical query string without the leading `?`.
   * Defaults are omitted, managed keys follow the shape's order, and any parameter in `base`
   * that this codec does not manage is kept, in its original position and order.
   */
  serialize(state: Partial<UrlState<S>>, base?: SearchInput): string;
  /** Same as `serialize`, but with a leading `?`, or `""` when there is nothing to write. */
  toSearch(state: Partial<UrlState<S>>, base?: SearchInput): string;
  /** Rewrites a query string into its canonical form (equivalent to `serialize(parse(search), search)`). */
  canonicalize(search: SearchInput): string;
  /** Applies a patch to a state and resets the page key when a filter changed. Returns a new object. */
  update(state: UrlState<S>, patch: Partial<UrlState<S>>): UrlState<S>;
  /** True when two states serialize to the same parameters. */
  equals(a: Partial<UrlState<S>>, b: Partial<UrlState<S>>): boolean;
  /** True when the value of `key` equals its default. */
  isDefault<K extends keyof S>(key: K, value: z.output<S[K]>): boolean;
}

export function toSearchParams(input: SearchInput): URLSearchParams {
  if (input == null) return new URLSearchParams();
  if (input instanceof URLSearchParams) return new URLSearchParams(input);
  if (typeof input === 'string') {
    const q = input.indexOf('?');
    const hash = input.indexOf('#');
    // Accept "?a=1", "a=1", a full URL or a path with a query.
    let s = input;
    if (q !== -1) s = input.slice(q + 1, hash > q ? hash : undefined);
    else if (hash !== -1) s = input.slice(0, hash);
    else if (/^[a-z][a-z0-9+.-]*:\/\//i.test(input) || input.startsWith('/')) s = '';
    return new URLSearchParams(s);
  }
  const out = new URLSearchParams();
  for (const [k, v] of Object.entries(input)) {
    if (Array.isArray(v)) for (const item of v) out.append(k, item);
    else out.append(k, v);
  }
  return out;
}

function defaultSerialize(value: unknown): SerializedValue {
  if (value === undefined || value === null) return undefined;
  if (Array.isArray(value)) {
    const items: string[] = [];
    for (const v of value) {
      const s = defaultSerialize(v);
      if (typeof s === 'string') items.push(s);
    }
    return items;
  }
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? undefined : value.toISOString();
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
}

function sameSerialized(a: SerializedValue, b: SerializedValue): boolean {
  const aa = typeof a === 'string' ? [a] : a ?? [];
  const bb = typeof b === 'string' ? [b] : b ?? [];
  if (aa.length !== bb.length) return false;
  for (let i = 0; i < aa.length; i++) if (aa[i] !== bb[i]) return false;
  return true;
}

function defaultOf(schema: z.ZodType, repeated: boolean): unknown {
  const r = schema.safeParse(undefined);
  if (r.success) return r.data;
  if (repeated) {
    const empty = schema.safeParse([]);
    if (empty.success) return empty.data;
  }
  return undefined;
}

/**
 * Creates a codec that turns a query string into typed state and back.
 *
 * ```ts
 * const products = createUrlState({
 *   q: z.string().default(''),
 *   tag: z.array(z.enum(['new', 'sale'])).default([]),
 *   sort: z.enum(['name', 'price']).default('name'),
 *   page: z.coerce.number().int().min(1).default(1),
 * }, { pageKey: 'page' });
 *
 * products.parse('?q=lamp&page=abc'); // { q: 'lamp', tag: [], sort: 'name', page: 1 }
 * ```
 */
export function createUrlState<S extends UrlStateShape>(
  shape: S,
  options: UrlStateOptions<S> = {},
): UrlStateCodec<S> {
  const keys = Object.keys(shape) as Array<keyof S & string>;
  const prefix = options.prefix ?? '';
  const paramOf = (key: string) => prefix + key;
  const managed = new Set(keys.map(paramOf));
  const elements = new Map<string, z.ZodType | undefined>(keys.map((k) => [k, arrayElement(shape[k]!)]));

  if (options.pageKey !== undefined && !keys.includes(options.pageKey)) {
    throw new Error(`url-filter-state: pageKey "${options.pageKey}" is not a key of the shape`);
  }

  const defaults = {} as UrlState<S>;
  for (const key of keys) {
    defaults[key] = defaultOf(shape[key]!, elements.get(key) !== undefined) as UrlState<S>[typeof key];
  }

  const serializeKey = (key: keyof S & string, value: unknown): SerializedValue => {
    const custom = options.serialize?.[key] as ((v: unknown) => SerializedValue) | undefined;
    return custom ? custom(value) : defaultSerialize(value);
  };
  const defaultSerialized = new Map<string, SerializedValue>(
    keys.map((k) => [k, serializeKey(k, defaults[k])]),
  );

  const resetPageOn = new Set<string>(
    options.pageKey === undefined
      ? []
      : options.resetPageOn ?? keys.filter((k) => k !== options.pageKey),
  );

  function safeParse(search: SearchInput): ParseResult<S> {
    const params = toSearchParams(search);
    const state = {} as UrlState<S>;
    const issues: UrlStateIssue[] = [];

    for (const key of keys) {
      const schema = shape[key]!;
      const element = elements.get(key);
      const name = paramOf(key);

      if (element) {
        const raw = params.getAll(name).filter((v) => v !== '');
        if (raw.length === 0) {
          state[key] = defaults[key];
          continue;
        }
        const kept: unknown[] = [];
        const dropped: string[] = [];
        for (const item of raw) {
          const r = element.safeParse(item);
          if (r.success) kept.push(item);
          else dropped.push(item);
        }
        const r = schema.safeParse(kept.length ? kept : undefined);
        if (r.success) {
          state[key] = r.data as UrlState<S>[typeof key];
          if (dropped.length) issues.push({ key, raw, kind: 'dropped', dropped });
        } else {
          state[key] = defaults[key];
          issues.push({ key, raw, kind: 'fallback' });
        }
        continue;
      }

      const raw = params.get(name);
      if (raw === null || raw === '') {
        state[key] = defaults[key];
        continue;
      }
      const r = schema.safeParse(raw);
      if (r.success) {
        state[key] = r.data as UrlState<S>[typeof key];
      } else {
        state[key] = defaults[key];
        issues.push({ key, raw, kind: 'fallback' });
      }
    }
    return { state, issues };
  }

  function serialize(state: Partial<UrlState<S>>, base?: SearchInput): string {
    const out = new URLSearchParams();
    for (const [k, v] of toSearchParams(base)) {
      if (!managed.has(k)) out.append(k, v);
    }
    for (const key of keys) {
      if (!(key in state)) continue;
      const value = state[key];
      const s = serializeKey(key, value);
      if (s === undefined || sameSerialized(s, defaultSerialized.get(key))) continue;
      const name = paramOf(key);
      if (typeof s === 'string') {
        if (s !== '') out.append(name, s);
      } else {
        const seen = new Set<string>();
        for (const item of s) {
          if (item === '' || seen.has(item)) continue;
          seen.add(item);
          out.append(name, item);
        }
      }
    }
    return out.toString();
  }

  const codec: UrlStateCodec<S> = {
    shape,
    options,
    defaults,
    params: keys.map(paramOf),
    parse: (search) => safeParse(search).state,
    safeParse,
    serialize,
    toSearch(state, base) {
      const s = serialize(state, base);
      return s ? `?${s}` : '';
    },
    canonicalize(search) {
      return serialize(safeParse(search).state, search);
    },
    update(state, patch) {
      const next = { ...state, ...patch } as UrlState<S>;
      const pageKey = options.pageKey;
      if (pageKey !== undefined && !(pageKey in patch)) {
        for (const key of Object.keys(patch)) {
          if (!resetPageOn.has(key)) continue;
          if (!sameSerialized(serializeKey(key, state[key]), serializeKey(key, next[key]))) {
            next[pageKey] = defaults[pageKey];
            break;
          }
        }
      }
      return next;
    },
    equals(a, b) {
      return serialize({ ...defaults, ...a }) === serialize({ ...defaults, ...b });
    },
    isDefault(key, value) {
      const k = key as keyof S & string;
      return sameSerialized(serializeKey(k, value), defaultSerialized.get(k));
    },
  };
  return codec;
}
