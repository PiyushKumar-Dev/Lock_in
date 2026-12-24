import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { baseMe, D, renderAt, sent, server } from './util';

/* What makes the app one person's own: their menu, category pages, day formats and "about". */

const painting = {
  id: 'a'.repeat(24),
  name: 'Painting',
  color: '#c11574',
  icon: '🎨',
  inSidebar: true,
  position: 0,
};
// Saved before icons and menu places existed, so both fields are missing.
const old = { id: 'b'.repeat(24), name: 'Study', color: '#2563eb', position: 1 };
const page = {
  ...painting,
  notes: 'Buy blue',
  items: [{ id: 'c'.repeat(24), title: 'Finish the lake', done: false }],
  time: { week: 80, month: 200, total: 500 },
  recent: [{ date: D, blockId: 'd'.repeat(24), title: 'Sketch', status: 'done', minutes: 80 }],
};
const categories = {
  [`GET /categories/${painting.id}`]: () => page,
  'GET /categories': () => ({ items: [painting, old] }),
  'POST /categories': (c: { body: unknown }) => ({ ...painting, ...(c.body as object), id: 'e'.repeat(24) }),
  'PATCH /categories': (c: { body: unknown }) => ({ ...painting, ...(c.body as object) }),
};
const hiding = (...hiddenPages: string[]) => ({ ...baseMe, settings: { ...baseMe.settings, hiddenPages } });

beforeEach(() => vi.unstubAllGlobals());

describe('My menu', () => {
  it('shows the categories I added and leaves out the pages I hid', async () => {
    server(hiding('health', 'groups'), categories);
    renderAt('/tasks');
    const mine = await screen.findByRole('navigation', { name: 'My categories' });
    expect(await within(mine).findByRole('link', { name: 'Painting' })).toHaveAttribute(
      'href',
      `/c/${painting.id}`,
    );
    expect(within(mine).queryByRole('link', { name: 'Study' })).toBeNull();
    for (const main of screen.getAllByRole('navigation', { name: 'Main' }))
      expect(within(main).queryByRole('link', { name: 'Health' })).toBeNull();
  });

  it('keeps every page for an account saved before pages could be hidden', async () => {
    const { hiddenPages: _none, ...settings } = baseMe.settings;
    server({ ...baseMe, settings } as typeof baseMe);
    renderAt('/tasks');
    expect(await screen.findByRole('link', { name: 'Health' })).toBeInTheDocument();
  });

  it('adds a category from the menu and opens it', async () => {
    server(baseMe, categories);
    renderAt('/tasks');
    await userEvent.click(await screen.findByRole('button', { name: 'Add category' }));
    await userEvent.type(screen.getByLabelText('New category name'), 'Guitar');
    await userEvent.click(screen.getByRole('button', { name: 'Choose an icon' }));
    await userEvent.click(screen.getByRole('button', { name: '🎵' }));
    const mine = screen.getByRole('navigation', { name: 'My categories' });
    await userEvent.click(within(mine).getByRole('button', { name: 'Add' }));
    await waitFor(() => expect(sent('POST', '/categories')).toHaveLength(1));
    expect(sent('POST', '/categories')[0]!.body).toMatchObject({
      name: 'Guitar',
      icon: '🎵',
      inSidebar: true,
    });
  });

  it('adding a name I already have puts it back in the menu instead of failing', async () => {
    server(baseMe, categories);
    renderAt('/settings/categories');
    await screen.findByLabelText('Name of Study');
    await userEvent.type(screen.getByLabelText('New category name'), 'study{Enter}');
    await waitFor(() => expect(sent('PATCH', `/categories/${old.id}`)).toHaveLength(1));
    expect(sent('PATCH', `/categories/${old.id}`)[0]!.body).toEqual({ inSidebar: true });
    expect(sent('POST', '/categories')).toHaveLength(0);
  });

  it('hides a page without losing the ones already hidden', async () => {
    server(hiding('groups'), categories);
    renderAt('/settings/categories');
    await userEvent.click(await screen.findByRole('checkbox', { name: 'Health' }));
    await waitFor(() => expect(sent('PATCH', '/me/settings')).toHaveLength(1));
    expect(sent('PATCH', '/me/settings')[0]!.body).toEqual({ hiddenPages: ['health', 'groups'] });
  });
});

describe('Category page', () => {
  it('shows time spent and logs more of it on today', async () => {
    server(baseMe, categories);
    renderAt(`/c/${painting.id}`);
    expect(await screen.findByText('1h 20m', { selector: 'p' })).toBeInTheDocument();
    expect(screen.getByDisplayValue('Finish the lake')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'I did this' }));
    await waitFor(() => expect(sent('POST', '/blocks')).toHaveLength(1));
    expect(sent('POST', '/blocks')[0]!.body).toMatchObject({
      title: 'Painting',
      categoryId: painting.id,
      plannedMin: 30,
      status: 'done',
    });
  });

  it('asks before deleting', async () => {
    server(baseMe, { ...categories, 'DELETE /categories': () => new Response(null, { status: 204 }) });
    renderAt(`/c/${painting.id}`);
    await userEvent.click(await screen.findByRole('button', { name: 'Delete Painting' }));
    expect(sent('DELETE', '/categories')).toHaveLength(0);
    await userEvent.click(screen.getByRole('button', { name: 'Yes, delete' }));
    await waitFor(() => expect(sent('DELETE', '/categories')).toHaveLength(1));
  });
});

describe('Day formats', () => {
  const format = {
    id: 'f'.repeat(24),
    name: 'Exam day',
    blocks: [{ title: 'Paper', categoryId: null, plannedMin: 180, fixedStart: null, notes: '' }],
  };
  const routes = {
    'GET /templates': () => ({ items: [format] }),
    'POST /templates': () => format,
    'DELETE /templates': () => new Response(null, { status: 204 }),
  };

  it('duplicates under a new name, and a deleted one can be brought back', async () => {
    server(baseMe, routes);
    renderAt('/settings/templates');
    await userEvent.click(await screen.findByRole('button', { name: 'Duplicate Exam day' }));
    await waitFor(() => expect(sent('POST', '/templates')).toHaveLength(1));
    expect(sent('POST', '/templates')[0]!.body).toEqual({ name: 'Exam day 2', blocks: format.blocks });
    await userEvent.click(screen.getByRole('button', { name: 'Delete Exam day' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(sent('POST', '/templates')).toHaveLength(2));
    expect(sent('POST', '/templates')[1]!.body).toEqual({ name: 'Exam day', blocks: format.blocks });
  });

  it('using a format on a planned day can be undone, progress included', async () => {
    const before = {
      id: '1'.repeat(24),
      title: 'Read',
      categoryId: null,
      plannedMin: 30,
      actualMin: 25,
      fixedStart: null,
      startedAt: null,
      status: 'done',
      notes: '',
    };
    const day = (blocks: object[]) => ({ date: D, notes: 'hi', blocks, score: { score: 100 } });
    server(baseMe, {
      ...routes,
      'POST /days': () => day([]),
      'PUT /days': () => day([before]),
      'GET /days': () => day([{ ...before, position: 0 }]),
    });
    renderAt('/settings/templates');
    await userEvent.click(await screen.findByRole('button', { name: 'Use Exam day today' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(sent('PUT', '/days')).toHaveLength(1));
    expect(sent('PUT', '/days')[0]!.body).toEqual({ notes: 'hi', blocks: [before] });
  });
});

describe('About me', () => {
  it('can be changed later in Settings', async () => {
    server(baseMe);
    renderAt('/settings/profile');
    await userEvent.click(await screen.findByRole('button', { name: 'Artist or creator' }));
    await userEvent.type(screen.getByLabelText('What do you make?'), 'Clay pots');
    const panel = screen.getByRole('region', { name: "What you're working on" });
    await userEvent.click(within(panel).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(sent('PATCH', '/me')).toHaveLength(1));
    expect(sent('PATCH', '/me')[0]!.body).toEqual({ about: { role: 'creator', focus: 'Clay pots' } });
  });
});
