import { useState } from 'react';
import { CopyIcon, Logo } from './Icons';
import { MultiList } from './MultiList';
import { Playground } from './Playground';
import { Shop } from './Shop';

const REPO = 'https://github.com/afshinhaghighat/url-filter-state';
const DOCS = `${REPO}/blob/main/docs/reference.md`;
const CHANGELOG = `${REPO}/blob/main/CHANGELOG.md`;

function InstallPill() {
  const [copied, setCopied] = useState(false);
  const cmd = 'npm install url-filter-state zod';
  return (
    <button
      className="install"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(cmd);
        } catch {
          /* ignore */
        }
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
      }}
    >
      <span className="prompt">$</span> {cmd}
      <span className="install-copy">{copied ? 'Copied' : <CopyIcon />}</span>
    </button>
  );
}

const QUICKSTART = `import { z } from 'zod';
import { createUrlState } from 'url-filter-state';
import { useUrlState } from 'url-filter-state/react';

const products = createUrlState({
  q:    z.string().default(''),
  tag:  z.array(z.enum(['new', 'sale'])).default([]),
  sort: z.enum(['name', 'price']).default('name'),
  page: z.coerce.number().int().min(1).default(1),
}, { pageKey: 'page' });

function ProductList() {
  const { state, set, commit } = useUrlState(products);
  //      ^? { q: string; tag: ('new' | 'sale')[]; sort: 'name' | 'price'; page: number }
  return (
    <>
      <input value={state.q} onBlur={commit}
        onChange={(e) => set({ q: e.target.value }, { history: 'draft' })} />
      <button onClick={() => set({ sort: 'price' })}>Sort by price</button>
    </>
  );
}`;

const FEATURES = [
  { title: 'Typed by your Zod schema', body: 'Every key is parsed with its own schema. State has the exact output type, no casting.' },
  { title: 'Canonical URLs', body: 'Defaults omitted, stable key order, duplicates collapsed. The same state always yields the same link.' },
  { title: 'Forgiving parsing', body: 'A bad value falls back on its own key. An invalid page never throws away a valid search.' },
  { title: 'History that behaves', body: 'push for commits, replace for tweaks, draft for typing. Back and Forward always restore real states.' },
  { title: 'Plays well with others', body: 'Parameters you do not own (utm_source, ref, …) are kept in place on every write.' },
  { title: 'Any router', body: 'Works on window.history out of the box; four-method adapters for React Router, Next.js or memory.' },
];

const MODES = [
  {
    mode: 'push',
    when: 'Committed navigation',
    example: 'Sort, filter toggles, page links, reset',
    effect: 'Adds one history entry per change.',
  },
  {
    mode: 'replace',
    when: 'Silent corrections',
    example: 'Normalizing a URL, restoring a saved view',
    effect: 'Rewrites the current entry. Back skips it.',
  },
  {
    mode: 'draft',
    when: 'Intermediate input',
    example: 'Typing in a search box, dragging a slider',
    effect: 'Pushes once, then replaces until commit(). One entry per edit.',
  },
];

export function App() {
  return (
    <>
      <header className="topbar">
        <div className="wrap topbar-inner">
          <a className="brand" href="#top">
            <Logo /> url-filter-state
          </a>
          <nav className="topnav" aria-label="Sections">
            <a href="#catalogue">Live demo</a>
            <a href="#history">History</a>
            <a href="#playground">Playground</a>
            <a href="#prefix">Many lists</a>
            <a href="#start">Get started</a>
          </nav>
          <div className="topbar-links">
            <a href={DOCS}>Docs</a>
            <a href={CHANGELOG}>Changelog</a>
            <a className="btn small" href={REPO}>
              GitHub
            </a>
          </div>
        </div>
      </header>

      <main id="top">
        <section className="hero wrap">
          <p className="eyebrow">React · TypeScript · Zod · URLSearchParams</p>
          <h1>
            Your list state,
            <br />
            <em>in a link you can share.</em>
          </h1>
          <p className="lede">
            Search, filters, sort and pagination live in the URL as typed, validated state. Copy the link and anyone
            sees the same view. Press Back and you get the previous view, not a half-typed search.
          </p>
          <div className="hero-actions">
            <InstallPill />
            <a className="btn accent" href="#catalogue">
              Try it below ↓
            </a>
          </div>
          <ul className="features">
            {FEATURES.map((f) => (
              <li key={f.title}>
                <h3>{f.title}</h3>
                <p>{f.body}</p>
              </li>
            ))}
          </ul>
        </section>

        <section id="catalogue" className="section wrap">
          <div className="section-head">
            <span className="step">01</span>
            <div>
              <h2>A catalogue that remembers</h2>
              <p>
                This page's real URL is the only state. Filter, sort and page through 72 pieces, then copy the link
                or open it in another tab. The stack on the right is your actual browser history.
              </p>
            </div>
          </div>
          <Shop />
        </section>

        <section id="history" className="section wrap">
          <div className="section-head">
            <span className="step">02</span>
            <div>
              <h2>Three ways to write history</h2>
              <p>
                Pick per call with <code>set(patch, {'{ history }'})</code>. The default is <code>push</code>.
              </p>
            </div>
          </div>
          <div className="modes">
            {MODES.map((m) => (
              <article key={m.mode} className={`panel mode-card ${m.mode}`}>
                <span className={`mode ${m.mode} big`}>{m.mode}</span>
                <h3>{m.when}</h3>
                <p className="muted">{m.example}</p>
                <p>{m.effect}</p>
              </article>
            ))}
          </div>
          <div className="panel callout">
            <strong>Pagination resets itself.</strong> Set <code>pageKey: 'page'</code> and any filter change sends
            the list back to page 1, unless the same call sets a page. Try it: go to page 3 above, then pick a
            category.
          </div>
        </section>

        <section id="playground" className="section wrap">
          <div className="section-head">
            <span className="step">03</span>
            <div>
              <h2>URL playground</h2>
              <p>
                The codec is plain functions, no React needed. Paste anything and watch it parse, repair and
                canonicalize.
              </p>
            </div>
          </div>
          <Playground />
        </section>

        <section id="prefix" className="section wrap">
          <div className="section-head">
            <span className="step">04</span>
            <div>
              <h2>Many lists, one URL</h2>
              <p>
                A <code>prefix</code> per list keeps them apart. This sandbox runs on{' '}
                <code>memoryHistoryAdapter()</code>, so it has its own Back and Forward and never touches the page
                URL. The orders list also uses a custom serializer for dates.
              </p>
            </div>
          </div>
          <MultiList />
        </section>

        <section id="start" className="section wrap">
          <div className="section-head">
            <span className="step">05</span>
            <div>
              <h2>Get started in a minute</h2>
              <p>Define a schema once, then read and write it anywhere in your tree.</p>
            </div>
          </div>
          <div className="start-grid">
            <pre className="panel code">
              <code>{QUICKSTART}</code>
            </pre>
            <div className="start-side">
              <InstallPill />
              <a className="panel link-card" href={`${REPO}#readme`}>
                <strong>README</strong>
                <span>Install, quickstart and a worked example</span>
              </a>
              <a className="panel link-card" href={DOCS}>
                <strong>API reference</strong>
                <span>Serializer, history table, adapters, URL shapes</span>
              </a>
              <a className="panel link-card" href={`${REPO}/blob/main/docs/adapters.md`}>
                <strong>Router adapters</strong>
                <span>React Router, Next.js App Router, memory</span>
              </a>
            </div>
          </div>
        </section>
      </main>

      <footer className="footer">
        <div className="wrap footer-inner">
          <span>
            <Logo size={20} /> url-filter-state · MIT
          </span>
          <span>
            Built by <a href="https://afshin.dev">Afshin Haghighatnia</a> · Icons by <a href="https://lucide.dev">Lucide</a>
          </span>
        </div>
      </footer>
    </>
  );
}
