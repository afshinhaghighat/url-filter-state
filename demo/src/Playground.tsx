import { useMemo, useState } from 'react';
import { productList } from './state';

const PRESETS = [
  { label: 'Messy but valid', value: '?page=02&q=oak&sort=name&category=desk&category=desk' },
  { label: 'Invalid page', value: '?q=lamp&page=abc' },
  { label: 'Unknown values', value: '?category=lamp&category=sofa&sort=popularity&dir=up' },
  { label: 'Booleans', value: '?inStock=yes&q=walnut' },
  { label: 'Foreign params', value: '?utm_source=mail&q=pine&ref=7&page=3' },
];

const SCHEMA_SOURCE = `const productList = createUrlState(
  {
    q:        z.string().default(''),
    category: z.array(z.enum(['desk', 'lamp', 'chair', 'shelf'])).default([]),
    sort:     z.enum(['name', 'price', 'rating']).default('name'),
    dir:      z.enum(['asc', 'desc']).default('asc'),
    inStock:  z.stringbool().default(false),
    page:     z.coerce.number().int().min(1).default(1),
  },
  { pageKey: 'page' },
);`;

export function Playground() {
  const [input, setInput] = useState(PRESETS[2]!.value);
  const result = useMemo(() => productList.safeParse(input), [input]);
  const canonical = useMemo(() => productList.toSearch(result.state, input), [result.state, input]);
  const changed = canonical !== (input.startsWith('?') || !input ? input : `?${input}`);

  return (
    <div className="playground">
      <div className="panel pg-input">
        <label className="label" htmlFor="pg-url">
          Paste any query string
        </label>
        <textarea
          id="pg-url"
          spellCheck={false}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          rows={3}
        />
        <div className="chips small">
          {PRESETS.map((p) => (
            <button key={p.label} className={input === p.value ? 'chip on' : 'chip'} onClick={() => setInput(p.value)}>
              {p.label}
            </button>
          ))}
        </div>
        <details className="schema">
          <summary>The schema behind it</summary>
          <pre>
            <code>{SCHEMA_SOURCE}</code>
          </pre>
        </details>
      </div>

      <div className="pg-flow" aria-hidden="true">
        <span>parse</span>
      </div>

      <div className="panel pg-output">
        <div className="label">
          <code>safeParse()</code> → typed state
        </div>
        <pre className="json">
          <code>
            {'{'}
            {Object.entries(result.state).map(([k, v]) => {
              const issue = result.issues.find((i) => i.key === k);
              return (
                <span key={k} className={issue ? `json-line ${issue.kind}` : 'json-line'}>
                  {'  '}
                  <span className="json-k">{k}</span>: <span className="json-v">{JSON.stringify(v)}</span>,
                  {issue && (
                    <span className="json-note">
                      {' '}
                      ← {issue.kind === 'fallback' ? `"${String(issue.raw)}" rejected, default used` : `dropped ${issue.dropped!.join(', ')}`}
                    </span>
                  )}
                </span>
              );
            })}
            {'}'}
          </code>
        </pre>

        <div className="label">
          <code>toSearch(state, input)</code> → canonical URL
        </div>
        <div className="canonical">
          <code>{canonical || '(empty: everything is default)'}</code>
          <span className={changed ? 'badge warn' : 'badge ok'}>{changed ? 'normalized' : 'already canonical'}</span>
        </div>
        <ul className="rules">
          <li>Defaults are omitted, keys follow the schema order, duplicates collapse.</li>
          <li>Each key falls back on its own, so one bad value never wipes the rest.</li>
          <li>Parameters the schema does not own stay exactly where they were.</li>
        </ul>
      </div>
    </div>
  );
}
