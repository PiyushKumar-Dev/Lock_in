import { describe, expect, it, vi, beforeEach } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { baseMe, D, renderAt, sent, server } from './util';

beforeEach(() => vi.unstubAllGlobals());

describe('Onboarding', () => {
  it('sends a new account to /welcome and saves all choices in one request', async () => {
    const me = { ...baseMe, onboarded: false };
    server(me, {
      'POST /me/onboarding': () => ({ ...me, onboarded: true }),
      'PATCH /me/settings': () => ({ ...me, onboarded: true }),
    });
    renderAt('/today');
    expect(await screen.findByRole('heading', { name: 'What do you do?' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Skip' })).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Student' }));
    await userEvent.click(screen.getByRole('button', { name: 'NEET' }));
    await userEvent.click(screen.getByRole('button', { name: 'Next' }));

    // The exam's own subjects are offered, but nothing is chosen for them.
    const offered = screen.getByRole('group', { name: 'Things to keep up with' });
    expect(within(offered).queryAllByRole('button', { pressed: true })).toEqual([]);
    await userEvent.click(within(offered).getByRole('button', { name: /Biology/ }));
    await userEvent.type(screen.getByLabelText('Add your own'), 'Guitar{Enter}');
    expect(within(offered).getByRole('button', { name: 'Guitar', pressed: true })).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText('Add your own'), 'Painting'); // typed, never pressed Add
    await userEvent.click(screen.getByRole('button', { name: 'Next' }));

    await userEvent.type(screen.getByLabelText('Goal'), 'Get into a medical college');
    await userEvent.click(screen.getByLabelText(/Just me/));
    await userEvent.click(screen.getByRole('button', { name: 'Next' }));

    await userEvent.click(screen.getByRole('button', { name: 'Mint' }));
    await userEvent.click(screen.getByRole('button', { name: 'Start using Lock-in' }));

    await waitFor(() => expect(sent('POST', '/me/onboarding')).toHaveLength(1));
    expect(sent('POST', '/me/onboarding')[0]!.body).toEqual({
      about: { role: 'student', focus: 'NEET' },
      categories: [
        { name: 'Biology', icon: '🧬', color: expect.any(String), inSidebar: true },
        { name: 'Guitar', icon: '', color: expect.any(String), inSidebar: true },
        { name: 'Painting', icon: '🎨', color: expect.any(String), inSidebar: true },
      ],
      hiddenPages: ['health'],
      mainGoal: { title: 'Get into a medical college', targetDate: '', company: '' },
      profile: 'private',
    });
    await waitFor(() => expect(sent('PATCH', '/me/settings')[0]?.body).toEqual({ lock: 'mint' }));
    expect(await screen.findByRole('main')).toBeInTheDocument();
  });

  it('a finished account skips /welcome', async () => {
    server(baseMe);
    renderAt('/welcome');
    expect(await screen.findByRole('main')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'What do you do?' })).toBeNull();
  });
});

describe('Main goal and day settings', () => {
  it('saves new targets as numbers', async () => {
    const me = {
      ...baseMe,
      mainGoal: {
        title: 'Pass the exam',
        targetDate: '2099-01-01',
        done: false,
        doneAt: null,
        company: null,
      },
    };
    server(me);
    renderAt('/settings/day');
    expect(await screen.findByLabelText('Goal')).toHaveValue('Pass the exam');

    const water = await screen.findByLabelText('Water (litres)');
    await userEvent.clear(water);
    await userEvent.type(water, '2.5');
    await userEvent.clear(screen.getByLabelText('Protein (g)'));
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(sent('PATCH', '/me/settings')).toHaveLength(1));
    expect(sent('PATCH', '/me/settings')[0]!.body).toEqual({
      dayStart: '06:00',
      streakAt: 60,
      proteinTarget: null,
      kcalTarget: null,
      waterTarget: 2.5,
    });
  });

  it('Today counts down to the goal', async () => {
    const tomorrow = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
    server({
      ...baseMe,
      mainGoal: { title: 'Pass the exam', targetDate: tomorrow, done: false, doneAt: null, company: null },
    });
    renderAt('/today');
    expect(await screen.findByRole('link', { name: /1 day to Pass the exam/ })).toHaveAttribute(
      'href',
      '/settings/day',
    );
  });
});

describe('Privacy', () => {
  it('flips a switch and changes visibility', async () => {
    server(baseMe);
    renderAt('/settings/privacy');
    await userEvent.click(await screen.findByRole('switch', { name: 'Your streak' }));
    await userEvent.click(screen.getByLabelText(/Everyone/));
    await waitFor(() => expect(sent('PATCH', '/me/privacy')).toHaveLength(2));
    expect(sent('PATCH', '/me/privacy').map((c) => c.body)).toEqual([
      { showStreak: false },
      { profile: 'public' },
    ]);
  });
});

describe('Your data: old tracker import', () => {
  it('previews with a dry run, then imports', async () => {
    const result = (dryRun: boolean, mode = 'merge') => ({
      dryRun,
      mode,
      counts: {
        categories: 2,
        templates: 0,
        days: 5,
        tasks: 3,
        weeks: 0,
        monthGoals: 0,
        foods: 0,
        dietDays: 0,
        routines: 0,
        workoutDays: 0,
        bodyMeasurements: 0,
        metrics: 0,
        metricLogs: 0,
      },
      skipped: ['grocery list'],
      settings: false,
      mainGoal: false,
    });
    server(baseMe, {
      'POST /import/legacy': (c) => {
        const b = c.body as { dryRun: boolean; mode: string };
        return result(b.dryRun, b.mode);
      },
    });
    renderAt('/settings/data');
    const file = new File([JSON.stringify({ days: {}, tasks: [] })], 'lockin-backup.json', {
      type: 'application/json',
    });
    await userEvent.upload(await screen.findByLabelText('Backup file'), file);
    expect(await screen.findByText('Planned days')).toBeInTheDocument();
    expect(screen.getByText(/grocery list/)).toBeInTheDocument();
    expect(sent('POST', '/import/legacy')[0]!.body).toMatchObject({ dryRun: true, mode: 'merge' });

    await userEvent.click(screen.getByLabelText(/Replace everything/));
    await userEvent.click(await screen.findByRole('button', { name: 'Replace and import' }));
    expect(await screen.findByText(/Imported/)).toBeInTheDocument();
    expect(sent('POST', '/import/legacy').at(-1)!.body).toMatchObject({ dryRun: false, mode: 'replace' });
  });

  it('rejects a file that is not JSON without calling the server', async () => {
    server(baseMe);
    renderAt('/settings/data');
    await userEvent.upload(
      await screen.findByLabelText('Backup file'),
      new File(['not json'], 'x.json', { type: 'application/json' }),
    );
    expect(await screen.findByRole('alert')).toHaveTextContent(/not a tracker backup/);
    expect(sent('POST', '/import/legacy')).toHaveLength(0);
  });
});

describe('Account', () => {
  it('delete needs the exact phrase and password, then signs out', async () => {
    server(baseMe, { 'DELETE /account': () => new Response(null, { status: 204 }) });
    renderAt('/settings/account');
    await userEvent.click(await screen.findByRole('button', { name: 'Delete my account…' }));
    const go = screen.getByRole('button', { name: 'Delete forever' });
    await userEvent.type(screen.getByLabelText('Type DELETE tester to confirm'), 'DELETE someone');
    await userEvent.type(screen.getByLabelText('Your password'), 'secret123');
    expect(go).toBeDisabled();
    const confirm = screen.getByLabelText('Type DELETE tester to confirm');
    await userEvent.clear(confirm);
    await userEvent.type(confirm, 'DELETE tester');
    await userEvent.click(go);
    await waitFor(() => expect(sent('DELETE', '/account')).toHaveLength(1));
    expect(sent('DELETE', '/account')[0]!.body).toEqual({ confirm: 'DELETE tester', password: 'secret123' });
    expect(await screen.findByRole('button', { name: 'Sign in' })).toBeInTheDocument();
  });

  it('change password: mismatch is caught locally, server error lands on the field', async () => {
    server(baseMe, {
      'POST /auth/change-password': () =>
        new Response(
          JSON.stringify({
            code: 'VALIDATION',
            message: 'Check the form',
            fields: { current: 'Wrong password' },
          }),
          { status: 400, headers: { 'Content-Type': 'application/json' } },
        ),
    });
    renderAt('/settings/account');
    await userEvent.type(await screen.findByLabelText('Current password'), 'old-pass');
    await userEvent.type(screen.getByLabelText('New password'), 'new-password-1');
    await userEvent.type(screen.getByLabelText('New password again'), 'new-password-2');
    await userEvent.click(screen.getByRole('button', { name: 'Change password' }));
    expect(await screen.findByText("The two new passwords don't match")).toBeInTheDocument();
    expect(sent('POST', '/auth/change-password')).toHaveLength(0);

    const again = screen.getByLabelText('New password again');
    await userEvent.clear(again);
    await userEvent.type(again, 'new-password-1');
    await userEvent.click(screen.getByRole('button', { name: 'Change password' }));
    expect(await screen.findByText('Wrong password')).toBeInTheDocument();
  });
});

describe('Health', () => {
  it('nutrition shows totals and adds 250 ml of water', async () => {
    server(baseMe, {
      'GET /diet/': () => ({
        date: D,
        water: 1,
        entries: [{ id: 'e1', meal: 'Lunch', name: 'Lentils', protein: 18, kcal: 230 }],
        protein: 18,
        kcal: 230,
      }),
      'PUT /diet/': (c) => ({ date: D, ...(c.body as object), protein: 18, kcal: 230 }),
    });
    renderAt(`/health/nutrition?date=${D}`);
    const summary = await screen.findByLabelText('Nutrition summary');
    expect(await within(summary).findByText('18 g')).toBeInTheDocument();
    expect(within(summary).getByText('of 120 g')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Add 250 ml' }));
    await waitFor(() => expect(sent('PUT', `/diet/${D}`)).toHaveLength(1));
    expect(sent('PUT', `/diet/${D}`)[0]!.body).toMatchObject({ water: 1.25 });
  });

  it('/health opens nutrition, and workouts has its own tab', async () => {
    server(baseMe);
    renderAt('/health');
    expect(await screen.findByLabelText('Nutrition summary')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('link', { name: 'Workouts' }));
    expect(await screen.findByLabelText('Workout summary')).toBeInTheDocument();
  });

  it('daily numbers on Today save to the metric log', async () => {
    const id = 'cccccccccccccccccccccccc';
    server(baseMe, {
      'GET /metrics': () => ({
        items: [{ id, name: 'Pages read', unit: 'pages', target: 20, better: 'higher', position: 0 }],
      }),
      'PUT /metric-logs/': (c) => ({ date: D, values: (c.body as { values: object }).values }),
    });
    renderAt(`/today?date=${D}`);
    const box = await screen.findByLabelText('Pages read');
    await userEvent.type(box, '25');
    box.blur();
    await waitFor(() => expect(sent('PUT', `/metric-logs/${D}`)).toHaveLength(1));
    expect(sent('PUT', `/metric-logs/${D}`)[0]!.body).toEqual({ values: { [id]: 25 } });
  });
});
