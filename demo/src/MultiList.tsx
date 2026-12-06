import { useMemo, useState, useSyncExternalStore } from 'react';
import { createUrlState, memoryHistoryAdapter } from 'url-filter-state';
import { useUrlState } from 'url-filter-state/react';
import { z } from 'zod';
import { ArrowLeft, ArrowRight, ChevronLeft, ChevronRight } from 'lucide-react';

const isoDay = (d: Date | undefined) => (d ? d.toISOString().slice(0, 10) : undefined);

// Two independent lists share one URL thanks to `prefix`.
const orders = createUrlState(
  {
    status: z.enum(['all', 'open', 'shipped', 'returned']).default('all'),
    since: z.coerce.date().optional(),
    page: z.coerce.number().int().min(1).default(1),
  },
  { prefix: 'o.', pageKey: 'page', serialize: { since: isoDay } },
);

const team = createUrlState(
  {
    role: z.array(z.enum(['design', 'eng', 'ops'])).default([]),
    page: z.coerce.number().int().min(1).default(1),
  },
  { prefix: 't.', pageKey: 'page' },
);

const STATUSES = ['all', 'open', 'shipped', 'returned'] as const;
const ROLES = ['design', 'eng', 'ops'] as const;
const DATES = [undefined, '2026-10-01', '2026-11-01', '2026-11-20'] as const;

const ORDERS = Array.from({ length: 23 }, (_, i) => ({
  id: 1040 + i,
  status: (['open', 'shipped', 'returned', 'shipped'] as const)[i % 4]!,
  date: new Date(Date.UTC(2026, 9, 1 + ((i * 37) % 60))),
  total: 40 + ((i * 73) % 460),
}));
const PEOPLE = ['Ava', 'Bo', 'Cyrus', 'Dara', 'Eli', 'Farah', 'Gus', 'Hana', 'Ivo', 'Jin', 'Kai', 'Leila', 'Milo', 'Nia'].map((name, i) => ({
  name,
  role: ROLES[i % 3]!,
}));

const PER = 4;

function Pager({ page, count, onPage }: { page: number; count: number; onPage: (n: number) => void }) {
  return (
    <div className="mini-pager">
      <button className="icon-btn" disabled={page <= 1} onClick={() => onPage(page - 1)} aria-label="Previous page">
        <ChevronLeft size={16} aria-hidden />
      </button>
      <span>
        {Math.min(page, count)} / {count}
      </span>
      <button className="icon-btn" disabled={page >= count} onClick={() => onPage(page + 1)} aria-label="Next page">
        <ChevronRight size={16} aria-hidden />
      </button>
    </div>
  );
}

export function MultiList() {
  // An in-memory history: this sandbox never touches the page URL.
  const [history] = useState(() => memoryHistoryAdapter('?ref=sandbox&o.status=shipped&t.role=eng'));
  const snap = useSyncExternalStore(history.subscribe, () => `${history.index}|${history.entries.join('\u0000')}`);
  void snap;

  const o = useUrlState(orders, { adapter: history });
  const t = useUrlState(team, { adapter: history });

  const orderRows = useMemo(
    () =>
      ORDERS.filter(
        (r) => (o.state.status === 'all' || r.status === o.state.status) && (!o.state.since || r.date >= o.state.since),
      ),
    [o.state.status, o.state.since],
  );
  const peopleRows = useMemo(
    () => PEOPLE.filter((p) => t.state.role.length === 0 || t.state.role.includes(p.role)),
    [t.state.role],
  );
  const oCount = Math.max(1, Math.ceil(orderRows.length / PER));
  const tCount = Math.max(1, Math.ceil(peopleRows.length / PER));

  return (
    <div className="multi">
      <div className="addressbar mini">
        <div className="nav-buttons">
          <button className="icon-btn" disabled={history.index === 0} onClick={() => history.back()} aria-label="Back">
            <ArrowLeft size={16} aria-hidden />
          </button>
          <button
            className="icon-btn"
            disabled={history.index >= history.entries.length - 1}
            onClick={() => history.forward()}
            aria-label="Forward"
          >
            <ArrowRight size={16} aria-hidden />
          </button>
        </div>
        <code className="address">
          <span className="url-host">memory://dashboard</span>
          {[...new URLSearchParams(history.getSearch())].map(([k, v], i) => (
            <span key={i} className={`url-pair ${k.startsWith('o.') ? 'o' : k.startsWith('t.') ? 't' : 'foreign'}`}>
              <span className="url-amp">{i === 0 ? '?' : '&'}</span>
              <span className="url-k">{k}</span>=<span className="url-v">{v}</span>
            </span>
          ))}
        </code>
        <span className="entry-count">
          entry {history.index + 1} of {history.entries.length}
        </span>
      </div>

      <div className="multi-grid">
        <div className="panel list o">
          <div className="list-head">
            <h3>Orders</h3>
            <code className="prefix">prefix: "o."</code>
          </div>
          <div className="segmented small" role="radiogroup" aria-label="Order status">
            {STATUSES.map((s) => (
              <button key={s} role="radio" aria-checked={o.state.status === s} className={o.state.status === s ? 'on' : ''} onClick={() => o.set({ status: s })}>
                {s}
              </button>
            ))}
          </div>
          <label className="inline-field">
            Since
            <select
              value={isoDay(o.state.since) ?? ''}
              onChange={(e) => o.set({ since: e.target.value ? new Date(e.target.value) : undefined })}
            >
              {DATES.map((d) => (
                <option key={d ?? 'any'} value={d ?? ''}>
                  {d ?? 'Any date'}
                </option>
              ))}
            </select>
            <small className="hint">custom serializer writes YYYY-MM-DD</small>
          </label>
          <table>
            <tbody>
              {orderRows.slice((o.state.page - 1) * PER, o.state.page * PER).map((r) => (
                <tr key={r.id}>
                  <td>#{r.id}</td>
                  <td>
                    <span className={`status ${r.status}`}>{r.status}</span>
                  </td>
                  <td className="muted">{isoDay(r.date)}</td>
                  <td className="num">${r.total}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <Pager page={o.state.page} count={oCount} onPage={(page) => o.set({ page })} />
        </div>

        <div className="panel list t">
          <div className="list-head">
            <h3>Team</h3>
            <code className="prefix">prefix: "t."</code>
          </div>
          <div className="chips small">
            {ROLES.map((r) => (
              <button
                key={r}
                className={t.state.role.includes(r) ? 'chip on' : 'chip'}
                aria-pressed={t.state.role.includes(r)}
                onClick={() =>
                  t.set((s) => ({ role: s.role.includes(r) ? s.role.filter((x) => x !== r) : [...s.role, r] }))
                }
              >
                {r}
              </button>
            ))}
          </div>
          <ul className="people">
            {peopleRows.slice((t.state.page - 1) * PER, t.state.page * PER).map((p) => (
              <li key={p.name}>
                <span className="avatar" data-role={p.role}>
                  {p.name[0]}
                </span>
                {p.name}
                <span className="muted">{p.role}</span>
              </li>
            ))}
          </ul>
          <Pager page={t.state.page} count={tCount} onPage={(page) => t.set({ page })} />
        </div>
      </div>
    </div>
  );
}
