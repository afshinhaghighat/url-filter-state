import { useMemo, useState, useSyncExternalStore } from 'react';
import { useUrlState } from 'url-filter-state/react';
import { CATEGORIES, MATERIAL_TINT, PRODUCTS, type Category, type Product } from './data';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, ChevronLeft, ChevronRight, Search } from 'lucide-react';
import { CategoryIcon, CopyIcon } from './Icons';
import { PAGE_SIZE, productList } from './state';
import { timeline, timelineAdapter } from './timeline';

const SORTS = [
  { value: 'name', label: 'Name' },
  { value: 'price', label: 'Price' },
  { value: 'rating', label: 'Rating' },
] as const;

function compare(a: Product, b: Product, sort: 'name' | 'price' | 'rating') {
  if (sort === 'name') return a.name.localeCompare(b.name);
  return a[sort] - b[sort] || a.name.localeCompare(b.name);
}

function prettySearch(search: string) {
  const s = search.startsWith('?') ? search.slice(1) : search;
  try {
    return s ? decodeURIComponent(s.replace(/\+/g, ' ')) : '';
  } catch {
    return s;
  }
}

/** Highlights each parameter so the URL reads like the state it encodes. */
function UrlTokens({ search }: { search: string }) {
  const params = [...new URLSearchParams(search)];
  if (params.length === 0) return <span className="url-empty">no query: every filter is at its default</span>;
  const managed = new Set(productList.params);
  return (
    <>
      <span className="url-q">?</span>
      {params.map(([k, v], i) => (
        <span key={`${k}-${i}`} className={managed.has(k) ? 'url-pair' : 'url-pair foreign'}>
          {i > 0 && <span className="url-amp">&amp;</span>}
          <span className="url-k">{k}</span>=<span className="url-v">{v}</span>
        </span>
      ))}
    </>
  );
}

export function Shop() {
  const { state, issues, search, set, commit, reset, hrefFor, controller } = useUrlState(productList, {
    adapter: timelineAdapter,
  });
  const history = useSyncExternalStore(timeline.subscribe, timeline.get);
  const [copied, setCopied] = useState(false);
  const [, rerender] = useState(0);
  const commitDraft = () => {
    commit();
    rerender((n) => n + 1);
  };

  const filtered = useMemo(() => {
    const q = state.q.trim().toLowerCase();
    return PRODUCTS.filter(
      (p) =>
        (!q || p.name.toLowerCase().includes(q)) &&
        (state.category.length === 0 || state.category.includes(p.category)) &&
        (!state.inStock || p.inStock),
    ).sort((a, b) => compare(a, b, state.sort) * (state.dir === 'asc' ? 1 : -1));
  }, [state.q, state.category, state.inStock, state.sort, state.dir]);

  const counts = useMemo(() => {
    const out = {} as Record<Category, number>;
    for (const c of CATEGORIES) out[c] = 0;
    for (const p of PRODUCTS) out[p.category]++;
    return out;
  }, []);

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const pageItems = filtered.slice((state.page - 1) * PAGE_SIZE, state.page * PAGE_SIZE);
  const pastEnd = state.page > pageCount;
  const activeFilters =
    (state.q ? 1 : 0) + state.category.length + (state.inStock ? 1 : 0) + (state.sort !== 'name' || state.dir !== 'asc' ? 1 : 0);

  const toggleCategory = (c: Category) =>
    set((s) => ({ category: s.category.includes(c) ? s.category.filter((x) => x !== c) : [...s.category, c] }));

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
    } catch {
      window.prompt('Copy this link', window.location.href);
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  const canBack = history.index > 0;
  const canForward = history.index < history.entries.length - 1;

  return (
    <div className="shop">
      <div className="addressbar" aria-label="Current URL">
        <div className="traffic" aria-hidden="true">
          <i />
          <i />
          <i />
        </div>
        <div className="nav-buttons">
          <button className="icon-btn" disabled={!canBack} onClick={() => window.history.back()} aria-label="Back">
            <ArrowLeft size={16} aria-hidden />
          </button>
          <button className="icon-btn" disabled={!canForward} onClick={() => window.history.forward()} aria-label="Forward">
            <ArrowRight size={16} aria-hidden />
          </button>
        </div>
        <code className="address" data-testid="address">
          <span className="url-host">{window.location.host}{window.location.pathname}</span>
          <UrlTokens search={search} />
        </code>
        <button className={copied ? 'btn accent done' : 'btn accent'} onClick={copyLink}>
          <CopyIcon /> {copied ? 'Copied' : 'Copy link'}
        </button>
      </div>

      {issues.length > 0 && (
        <div className="notice" role="status">
          <span className="notice-badge">Repaired</span>
          {issues.map((i) => (
            <span key={i.key} className="notice-item">
              {i.kind === 'dropped' ? (
                <>
                  dropped <code>{i.key}={i.dropped!.join(', ')}</code>
                </>
              ) : (
                <>
                  <code>
                    {i.key}={String(i.raw)}
                  </code>{' '}
                  → <code>{JSON.stringify(productList.defaults[i.key as keyof typeof productList.defaults])}</code>
                </>
              )}
            </span>
          ))}
          <span className="muted">The rest of the URL was kept.</span>
        </div>
      )}

      <div className="shop-grid">
        <aside className="panel filters" aria-label="Filters">
          <label className="field">
            <span className="label">Search</span>
            <div className="search">
              <Search size={16} strokeWidth={2.2} aria-hidden />
              <input
                type="search"
                placeholder="oak, lamp, nordic…"
                maxLength={80}
                value={state.q}
                onChange={(e) => set({ q: e.target.value }, { history: 'draft' })}
                onBlur={commitDraft}
                onKeyDown={(e) => e.key === 'Enter' && commitDraft()}
              />
            </div>
            <small className="hint">
              <b className="mode draft">draft</b> one entry while you type; Enter or blur commits it
            </small>
          </label>

          <fieldset className="field">
            <legend className="label">Category</legend>
            <div className="chips">
              {CATEGORIES.map((c) => (
                <button
                  key={c}
                  className={state.category.includes(c) ? 'chip on' : 'chip'}
                  aria-pressed={state.category.includes(c)}
                  onClick={() => toggleCategory(c)}
                >
                  <CategoryIcon category={c} size={18} />
                  {c}
                  <span className="chip-count">{counts[c]}</span>
                </button>
              ))}
            </div>
            <small className="hint">
              <b className="mode push">push</b> repeated param: <code>?category=a&amp;category=b</code>
            </small>
          </fieldset>

          <div className="field">
            <span className="label">Sort</span>
            <div className="segmented" role="radiogroup" aria-label="Sort by">
              {SORTS.map((s) => (
                <button
                  key={s.value}
                  role="radio"
                  aria-checked={state.sort === s.value}
                  className={state.sort === s.value ? 'on' : ''}
                  onClick={() => set({ sort: s.value })}
                >
                  {s.label}
                </button>
              ))}
              <button
                className="dir"
                onClick={() => set({ dir: state.dir === 'asc' ? 'desc' : 'asc' })}
                aria-label={`Direction: ${state.dir}`}
              >
                {state.dir === 'asc' ? <ArrowUp size={16} aria-hidden /> : <ArrowDown size={16} aria-hidden />}
              </button>
            </div>
          </div>

          <label className="switch">
            <input type="checkbox" checked={state.inStock} onChange={(e) => set({ inStock: e.target.checked })} />
            <span className="track" aria-hidden="true">
              <span className="thumb" />
            </span>
            In stock only
          </label>

          <button className="btn ghost wide" onClick={() => reset()} disabled={activeFilters === 0 && state.page === 1}>
            Reset filters
          </button>
          <small className="hint center">Reset keeps unrelated params like utm_source.</small>
        </aside>

        <section className="panel results" aria-label="Results">
          <div className="results-head">
            <div className="summary">
              <strong>{filtered.length}</strong> of {PRODUCTS.length} pieces
              {activeFilters > 0 && <span className="pill-soft">{activeFilters} active</span>}
            </div>
            <div className="muted">
              Page {Math.min(state.page, pageCount)} of {pageCount}
            </div>
          </div>

          {pastEnd ? (
            <div className="empty">
              <p>Page {state.page} is past the end of these results.</p>
              <button className="btn" onClick={() => set({ page: pageCount })}>
                Go to page {pageCount}
              </button>
            </div>
          ) : pageItems.length === 0 ? (
            <div className="empty">
              <p>Nothing matches those filters.</p>
              <button className="btn" onClick={() => reset()}>
                Clear filters
              </button>
            </div>
          ) : (
            <ul className="products">
              {pageItems.map((p) => (
                <li key={p.id} className="product">
                  <div className="product-art" style={{ ['--tint' as string]: MATERIAL_TINT[p.material] }}>
                    <CategoryIcon category={p.category} size={46} />
                    {!p.inStock && <span className="soldout">Sold out</span>}
                  </div>
                  <div className="product-body">
                    <h3>{p.name}</h3>
                    <div className="product-meta">
                      <span className="stars" aria-label={`${p.rating} stars`}>
                        ★ {p.rating.toFixed(1)}
                      </span>
                      <span className="price">${p.price}</span>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}

          <nav className="pager" aria-label="Pagination">
            <a
              href={hrefFor({ page: Math.max(1, state.page - 1) })}
              aria-disabled={state.page <= 1}
              onClick={(e) => {
                e.preventDefault();
                if (state.page > 1) set({ page: state.page - 1 });
              }}
            >
              <ChevronLeft size={16} aria-hidden />
            </a>
            {Array.from({ length: pageCount }, (_, i) => i + 1).map((n) => (
              <a
                key={n}
                href={hrefFor({ page: n })}
                aria-current={n === state.page ? 'page' : undefined}
                onClick={(e) => {
                  e.preventDefault();
                  set({ page: n });
                }}
              >
                {n}
              </a>
            ))}
            <a
              href={hrefFor({ page: Math.min(pageCount, state.page + 1) })}
              aria-disabled={state.page >= pageCount}
              onClick={(e) => {
                e.preventDefault();
                if (state.page < pageCount) set({ page: state.page + 1 });
              }}
            >
              <ChevronRight size={16} aria-hidden />
            </a>
          </nav>
          <small className="hint center">
            Page links are real <code>&lt;a href&gt;</code>s from <code>hrefFor()</code>: open one in a new tab.
          </small>
        </section>

        <aside className="panel stack" aria-label="History stack">
          <div className="stack-head">
            <span className="label">Your history stack</span>
            {controller.isDrafting() && <span className="mode draft live">drafting</span>}
          </div>
          <p className="hint">Every entry is real. Use the arrows above, or your browser's own Back button.</p>
          <ol className="entries" data-testid="history-stack">
            {history.entries
              .map((e, i) => ({ e, i }))
              .reverse()
              .map(({ e, i }) => (
                <li
                  key={i}
                  className={[
                    'entry',
                    i === history.index ? 'current' : '',
                    i > history.index ? 'ahead' : '',
                  ].join(' ')}
                >
                  <button
                    className="entry-btn"
                    onClick={() => i !== history.index && window.history.go(i - history.index)}
                    title={i === history.index ? 'You are here' : `Jump ${i - history.index > 0 ? 'forward' : 'back'} to this entry`}
                  >
                    <span className="entry-n">{i + 1}</span>
                    <span className="entry-search">{prettySearch(e.search) || '(no query)'}</span>
                    <span className={`mode ${e.op}`}>
                      {e.op}
                      {e.writes > 1 && <em> ×{e.writes}</em>}
                    </span>
                  </button>
                </li>
              ))}
          </ol>
        </aside>
      </div>
    </div>
  );
}
