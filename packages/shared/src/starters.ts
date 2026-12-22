/**
 * Generic starter day templates offered during onboarding and on an empty day.
 * Deliberately generic examples: nobody's real schedule. Users edit or ignore them.
 * `category` is a name; applying a starter finds or creates that category for the user.
 */
export interface StarterBlock {
  title: string;
  category: string;
  plannedMin: number;
  fixedStart?: string;
}

export interface StarterTemplate {
  key: string;
  name: string;
  description: string;
  blocks: StarterBlock[];
}

export const STARTER_CATEGORY_COLORS: Record<string, string> = {
  Study: '#2563eb',
  Work: '#0f766e',
  Health: '#15803d',
  Routine: '#64748b',
  Break: '#b7791f',
  Personal: '#7c3aed',
};

export const STARTER_TEMPLATES: StarterTemplate[] = [
  {
    key: 'student-library',
    name: 'Student library day',
    description: 'Long focused study sessions with real breaks.',
    blocks: [
      { title: 'Wake up, water, get ready', category: 'Routine', plannedMin: 45, fixedStart: '07:00' },
      { title: 'Breakfast', category: 'Break', plannedMin: 30 },
      { title: 'Deep study session 1', category: 'Study', plannedMin: 120, fixedStart: '08:30' },
      { title: 'Short break', category: 'Break', plannedMin: 15 },
      { title: 'Deep study session 2', category: 'Study', plannedMin: 105 },
      { title: 'Lunch', category: 'Break', plannedMin: 45 },
      { title: 'Practice problems', category: 'Study', plannedMin: 120 },
      { title: 'Walk or workout', category: 'Health', plannedMin: 45 },
      { title: 'Revision and notes', category: 'Study', plannedMin: 90 },
      { title: 'Dinner', category: 'Break', plannedMin: 45 },
      { title: 'Plan tomorrow, wind down', category: 'Routine', plannedMin: 30 },
      { title: 'Sleep', category: 'Routine', plannedMin: 480, fixedStart: '23:00' },
    ],
  },
  {
    key: 'work-day',
    name: 'Work day',
    description: 'A standard office or remote day with a focus block first.',
    blocks: [
      { title: 'Morning routine', category: 'Routine', plannedMin: 60, fixedStart: '07:00' },
      { title: 'Commute or setup', category: 'Routine', plannedMin: 30 },
      { title: 'Focus block: most important task', category: 'Work', plannedMin: 120, fixedStart: '09:00' },
      { title: 'Meetings and messages', category: 'Work', plannedMin: 60 },
      { title: 'Lunch', category: 'Break', plannedMin: 45 },
      { title: 'Focus block 2', category: 'Work', plannedMin: 120 },
      { title: 'Admin and wrap-up', category: 'Work', plannedMin: 45 },
      { title: 'Exercise', category: 'Health', plannedMin: 45 },
      { title: 'Learning or side project', category: 'Personal', plannedMin: 60 },
      { title: 'Dinner and free time', category: 'Break', plannedMin: 90 },
      { title: 'Sleep', category: 'Routine', plannedMin: 480, fixedStart: '23:00' },
    ],
  },
  {
    key: 'exam-day',
    name: 'Exam day',
    description: 'Light revision, the exam, then recovery.',
    blocks: [
      { title: 'Wake up, light breakfast', category: 'Routine', plannedMin: 45, fixedStart: '06:30' },
      { title: 'Quick revision of key points', category: 'Study', plannedMin: 60 },
      { title: 'Travel to exam', category: 'Routine', plannedMin: 45 },
      { title: 'Exam', category: 'Study', plannedMin: 180, fixedStart: '09:30' },
      { title: 'Lunch and rest', category: 'Break', plannedMin: 90 },
      { title: 'Review for the next paper', category: 'Study', plannedMin: 150 },
      { title: 'Walk', category: 'Health', plannedMin: 30 },
      { title: 'Dinner', category: 'Break', plannedMin: 45 },
      { title: 'Early night', category: 'Routine', plannedMin: 480, fixedStart: '22:30' },
    ],
  },
  {
    key: 'sunday',
    name: 'Sunday',
    description: 'Rest, a weekly review and getting ready for Monday.',
    blocks: [
      { title: 'Slow morning', category: 'Routine', plannedMin: 90, fixedStart: '08:00' },
      { title: 'Exercise', category: 'Health', plannedMin: 60 },
      { title: 'Chores and errands', category: 'Personal', plannedMin: 90 },
      { title: 'Lunch', category: 'Break', plannedMin: 60 },
      { title: 'Weekly review: what worked, what to fix', category: 'Personal', plannedMin: 45 },
      { title: 'Plan next week', category: 'Personal', plannedMin: 30 },
      { title: 'Free time', category: 'Break', plannedMin: 180 },
      { title: 'Sleep', category: 'Routine', plannedMin: 480, fixedStart: '23:00' },
    ],
  },
];

export const starterByKey = (key: string) => STARTER_TEMPLATES.find((t) => t.key === key);
