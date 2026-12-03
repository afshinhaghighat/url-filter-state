// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { memoryHistoryAdapter } from '../src';
import { useUrlState } from '../src/react';
import { products } from './fixtures';

afterEach(cleanup);

describe('useUrlState with the memory adapter', () => {
  it('reads state and re-renders on writes and back/forward', () => {
    const history = memoryHistoryAdapter('?q=oak&page=abc');
    const { result } = renderHook(() => useUrlState(products, { adapter: history }));
    expect(result.current.state).toMatchObject({ q: 'oak', page: 1 });
    expect(result.current.issues).toEqual([{ key: 'page', raw: 'abc', kind: 'fallback' }]);

    act(() => void result.current.set({ sort: 'price' }));
    expect(result.current.search).toBe('?q=oak&sort=price');
    expect(result.current.state.sort).toBe('price');

    act(() => history.back());
    expect(result.current.state.sort).toBe('name');
    act(() => history.forward());
    expect(result.current.state.sort).toBe('price');
  });

  it('keeps state referentially stable between unrelated renders', () => {
    const history = memoryHistoryAdapter('?q=oak');
    const { result, rerender } = renderHook(() => useUrlState(products, { adapter: history }));
    const first = result.current.state;
    rerender();
    expect(result.current.state).toBe(first);
  });

  it('builds hrefs for links with the page reset applied', () => {
    const history = memoryHistoryAdapter('?ref=x&q=oak&page=3');
    const { result } = renderHook(() => useUrlState(products, { adapter: history }));
    expect(result.current.hrefFor({ page: 4 })).toBe('?ref=x&q=oak&page=4');
    expect(result.current.hrefFor({ sort: 'price' })).toBe('?ref=x&q=oak&sort=price');
    expect(result.current.hrefFor({ q: '' })).toBe('?ref=x');
  });
});

function SearchBox() {
  const { state, set, commit } = useUrlState(products);
  return (
    <input
      aria-label="search"
      value={state.q}
      onChange={(e) => set({ q: e.target.value }, { history: 'draft' })}
      onBlur={commit}
    />
  );
}

describe('useUrlState with window.history', () => {
  beforeEach(() => {
    window.history.replaceState(null, '', '/products?utm_source=mail#grid');
  });

  it('typing creates one entry, keeps path, hash and unrelated params, and Back restores', async () => {
    render(<SearchBox />);
    const input = screen.getByLabelText('search') as HTMLInputElement;
    const startLength = window.history.length;

    for (const value of ['l', 'la', 'lam', 'lamp']) fireEvent.change(input, { target: { value } });
    expect(window.location.pathname).toBe('/products');
    expect(window.location.hash).toBe('#grid');
    expect(window.location.search).toBe('?utm_source=mail&q=lamp');
    expect(window.history.length).toBe(startLength + 1);
    expect(input.value).toBe('lamp');

    await act(async () => {
      window.history.back();
      await new Promise((r) => window.addEventListener('popstate', r, { once: true }));
    });
    expect(window.location.search).toBe('?utm_source=mail');
    expect(input.value).toBe('');
  });
});
