import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { BlockDto } from '@lockin/shared';
import { schedule } from '@lockin/shared';
import { ScoreLock } from '../components/ui/ScoreLock';
import { LiveDemo } from '../features/home/LiveDemo';
import { DayHero } from '../features/today/DayHero';

const block = (id: string, over: Partial<BlockDto> = {}): BlockDto => ({
  id,
  title: `Block ${id}`,
  categoryId: null,
  plannedMin: 60,
  actualMin: null,
  fixedStart: null,
  startedAt: null,
  status: 'pending',
  notes: '',
  position: 0,
  ...over,
});

describe('Score lock', () => {
  it('is open below 100% and shut at 100%', () => {
    const { rerender } = render(<ScoreLock score={82} />);
    expect(screen.getByRole('img', { name: 'Score 82%, lock still open' })).toBeInTheDocument();
    rerender(<ScoreLock score={100} />);
    expect(screen.getByRole('img', { name: 'Score 100%, locked in' })).toBeInTheDocument();
  });
});

describe('Landing page demo', () => {
  it('raises the score as sample blocks are ticked, and lowers it again', async () => {
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('reduce'), media: q }));
    render(<LiveDemo />);
    expect(screen.getByText('50%')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /Problem set/ }));
    await userEvent.click(screen.getByRole('button', { name: /Project work/ }));
    expect(screen.getByRole('img', { name: 'Score 100%, locked in' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /Lecture notes/ }));
    expect(screen.getByText('75%')).toBeInTheDocument();
    vi.unstubAllGlobals();
  });
});

describe('Today panel', () => {
  const show = (blocks: BlockDto[], nowMin: number | null, currentIndex: number) => {
    const onDone = vi.fn();
    const onStart = vi.fn();
    render(
      <DayHero
        blocks={blocks}
        timings={schedule(blocks, '08:00')}
        score={0}
        yesterday={70}
        streak={{ current: 3, best: 9 }}
        plannedMin={120}
        nowMin={nowMin}
        currentIndex={currentIndex}
        isPast={false}
        onDone={onDone}
        onStart={onStart}
      />,
    );
    return { onDone, onStart, panel: within(screen.getByRole('region', { name: 'Day summary' })) };
  };

  it('shows the current block with the time left, and its buttons act on that block', async () => {
    const { panel, onDone, onStart } = show([block('a'), block('b')], 8 * 60 + 20, 0);
    expect(panel.getByText('Block a')).toBeInTheDocument();
    expect(panel.getByText('40 min left')).toBeInTheDocument();
    await userEvent.click(panel.getByRole('button', { name: 'Start now' }));
    await userEvent.click(panel.getByRole('button', { name: 'Mark done' }));
    expect(onStart).toHaveBeenCalledWith('a');
    expect(onDone).toHaveBeenCalledWith('a');
  });

  it('moves on to the next block once the current one is done', () => {
    const { panel } = show([block('a', { status: 'done' }), block('b')], 8 * 60 + 20, 0);
    expect(panel.getByText('Block b')).toBeInTheDocument();
    expect(panel.getByText(/^Next, at/)).toBeInTheDocument();
  });

  it('asks you to mark blocks that ended without a status', () => {
    const { panel } = show([block('a')], 12 * 60, -1);
    expect(panel.getByText('1 block still to mark')).toBeInTheDocument();
    expect(panel.queryByRole('button', { name: 'Mark done' })).not.toBeInTheDocument();
  });
});
