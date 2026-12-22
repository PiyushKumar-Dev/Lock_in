import { useEffect, useState } from 'react';
import type { MeDto } from '@lockin/shared';
import { accountApi } from '../../api/account';
import { GoalModal } from './GoalModal';

/*
 * The main goal can be marked achieved from two places (the bar at the top and Settings → Day & goal).
 * Both call achieveAndCelebrate(); it saves, then sends a browser event that <GoalCelebration/> (mounted
 * once in the app frame) turns into the modal and confetti.
 */
const EVENT = 'lockin:goal-achieved';
type Goal = NonNullable<MeDto['mainGoal']>;

export const achieveAndCelebrate = async (): Promise<MeDto> => {
  const me = await accountApi.achieveMainGoal();
  if (me.mainGoal) window.dispatchEvent(new CustomEvent<Goal>(EVENT, { detail: me.mainGoal }));
  return me;
};

export function GoalCelebration() {
  const [goal, setGoal] = useState<Goal | null>(null);
  useEffect(() => {
    const on = (e: Event) => setGoal((e as CustomEvent<Goal>).detail);
    window.addEventListener(EVENT, on);
    return () => window.removeEventListener(EVENT, on);
  }, []);
  return goal ? <GoalModal title={goal.title} company={goal.company} onClose={() => setGoal(null)} /> : null;
}
