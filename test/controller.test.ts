import { describe, expect, it } from 'vitest';
import { createUrlStateController, memoryHistoryAdapter } from '../src';
import { products } from './fixtures';

function setup(initial = '') {
  const history = memoryHistoryAdapter(initial);
  const controller = createUrlStateController(products, history);
  return { history, controller };
}

describe('history behaviour', () => {
  it('push adds an entry per committed change', () => {
    const { history, controller } = setup();
    controller.set({ sort: 'price' });
    controller.set({ category: ['lamp'] });
    expect(history.entries).toEqual(['', '?sort=price', '?category=lamp&sort=price']);
  });

  it('replace rewrites the current entry', () => {
    const { history, controller } = setup('?q=a');
    controller.set({ q: 'ab' }, { history: 'replace' });
    expect(history.entries).toEqual(['?q=ab']);
  });

  it('draft pushes once, then replaces until commit', () => {
    const { history, controller } = setup('?sort=price');
    for (const q of ['l', 'la', 'lam', 'lamp']) controller.set({ q }, { history: 'draft' });
    expect(history.entries).toEqual(['?sort=price', '?q=lamp&sort=price']);
    expect(controller.isDrafting()).toBe(true);

    controller.commit();
    expect(controller.isDrafting()).toBe(false);
    controller.set({ q: 'lamps' }, { history: 'draft' });
    expect(history.entries).toEqual(['?sort=price', '?q=lamp&sort=price', '?q=lamps&sort=price']);
  });

  it('a push after drafting closes the draft', () => {
    const { history, controller } = setup();
    controller.set({ q: 'd' }, { history: 'draft' });
    controller.set({ q: 'de' }, { history: 'draft' });
    controller.set({ sort: 'rating' });
    controller.set({ q: 'desk' }, { history: 'draft' });
    expect(history.entries).toEqual(['', '?q=de', '?q=de&sort=rating', '?q=desk&sort=rating']);
  });

  it('back/forward closes the draft and restores state', () => {
    const { history, controller } = setup();
    controller.set({ q: 'oak' }, { history: 'draft' });
    history.back();
    expect(controller.getState().q).toBe('');
    expect(controller.isDrafting()).toBe(false);
    controller.set({ q: 'pine' }, { history: 'draft' });
    expect(history.entries).toEqual(['', '?q=pine']);
  });

  it('does not create entries for no-op writes', () => {
    const { history, controller } = setup('?q=oak');
    controller.set({ q: 'oak' });
    controller.set({ page: 1 });
    controller.set({ dir: 'asc' });
    controller.set({ q: 'oak' }, { history: 'draft' });
    expect(history.entries).toEqual(['?q=oak']);
    expect(controller.isDrafting()).toBe(false);
  });

  it('resets pagination when a filter changes', () => {
    const { history, controller } = setup('?q=oak&page=4');
    controller.set({ page: 5 });
    controller.set({ category: ['desk'] });
    expect(history.entries).toEqual(['?q=oak&page=4', '?q=oak&page=5', '?q=oak&category=desk']);
  });

  it('keeps unrelated params across writes and reset', () => {
    const { history, controller } = setup('?utm_source=mail&q=oak&page=2');
    controller.set({ sort: 'price' });
    expect(history.getSearch()).toBe('?utm_source=mail&q=oak&sort=price');
    controller.reset();
    expect(history.getSearch()).toBe('?utm_source=mail');
  });

  it('reset can target specific keys', () => {
    const { controller } = setup('?q=oak&sort=price&page=3');
    const next = controller.reset(['sort']);
    expect(next).toMatchObject({ q: 'oak', sort: 'name' });
  });

  it('accepts a function patch', () => {
    const { controller } = setup('?page=2');
    controller.set((s) => ({ page: s.page + 1 }));
    expect(controller.getState().page).toBe(3);
  });

  it('memoizes state per query string', () => {
    const { controller } = setup('?q=oak');
    expect(controller.getState()).toBe(controller.getState());
  });

  it('back and forward walk through committed states (ACC)', () => {
    const { history, controller } = setup();
    controller.set({ q: 'oak' }, { history: 'draft' });
    controller.commit();
    controller.set({ category: ['desk'] });
    controller.set({ sort: 'price', dir: 'desc' });
    controller.set({ page: 2 });
    const snapshots = history.entries.map((e) => products.parse(e));

    for (let i = history.entries.length - 1; i >= 0; i--) {
      expect(controller.getState()).toEqual(snapshots[i]);
      history.back();
    }
    for (let i = 0; i < history.entries.length; i++) {
      expect(controller.getState()).toEqual(snapshots[i]);
      history.forward();
    }
  });
});
