import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { baseMe, renderAt, server } from './util';
import { LandingPage } from '../features/home/LandingPage';
import { confetti } from '../components/celebrate/confetti';

beforeEach(() => vi.unstubAllGlobals());

describe('Landing page', () => {
  it('has one main heading and sign-up links', () => {
    render(
      <MemoryRouter>
        <LandingPage />
      </MemoryRouter>,
    );
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Come back tomorrow.');
    expect(screen.getByRole('link', { name: 'Create your free account' })).toHaveAttribute('href', '/signup');
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toContain(
      'Turn up, and your lock changes',
    );
  });
});

describe('Phone menu', () => {
  beforeEach(() =>
    vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} })),
  );

  it('"More" opens the pages that are not in the bottom bar', async () => {
    server(baseMe);
    renderAt('/today');
    const more = await screen.findByRole('button', { name: 'More' });
    await userEvent.click(more);
    const sheet = screen.getByRole('navigation', { name: 'More pages' });
    for (const name of ['Week', 'Month', 'Health', 'Leaderboard', 'Groups', 'Settings'])
      expect(within(sheet).getByRole('link', { name })).toBeInTheDocument();
    await userEvent.click(within(sheet).getByRole('link', { name: 'Health' }));
    expect(screen.queryByRole('navigation', { name: 'More pages' })).not.toBeInTheDocument();
  });
});

describe('Celebrations', () => {
  it('confetti draws nothing when the system asks for reduced motion', () => {
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('reduce'), media: q }));
    confetti();
    expect(document.querySelector('canvas')).toBeNull();
  });
});
