/**
 * "Who are you and what are you working on?" The answers are only ever suggestions to pick from: `focus` is
 * free text, and nothing here creates a plan or a category unless the person taps it.
 */
export const ROLES = ['student', 'employee', 'athlete', 'creator', 'business', 'home', 'other'] as const;
export type Role = (typeof ROLES)[number];
export const FOCUS_MAX = 60;

export interface About {
  role: Role | null;
  /** In the person's own words, e.g. "JEE" or "Half marathon". */
  focus: string | null;
}

/** Something a person might want to keep track of. Becomes a category when they choose it. */
export interface Suggestion {
  name: string;
  icon: string;
}

export interface RoleInfo {
  label: string;
  icon: string;
  /** Completes the question "What are you…?" on the setup page. */
  question: string;
  focuses: string[];
  suggestions: Suggestion[];
}

const s = (icon: string, name: string): Suggestion => ({ icon, name });

export const ROLE_INFO: Record<Role, RoleInfo> = {
  student: {
    label: 'Student',
    icon: '🎓',
    question: 'What are you studying for?',
    focuses: [
      'JEE',
      'NEET',
      'UPSC',
      'SSC or banking exam',
      'State government exam',
      'GATE',
      'CAT',
      'CUET',
      'Board exams',
      'College',
      'Placements',
    ],
    suggestions: [s('📚', 'Study'), s('📝', 'Revision'), s('✏️', 'Practice tests'), s('🏫', 'Classes')],
  },
  employee: {
    label: 'Working professional',
    icon: '💼',
    question: 'What are you working on?',
    focuses: [
      'Growing in my job',
      'Switching jobs',
      'Learning a new skill',
      'Side project',
      'Work-life balance',
    ],
    suggestions: [s('💼', 'Work'), s('🧠', 'Learning'), s('🚀', 'Side project'), s('🏠', 'Family')],
  },
  athlete: {
    label: 'Athlete',
    icon: '🏅',
    question: 'What do you train for?',
    focuses: ['Cricket', 'Football', 'Running', 'Badminton', 'Kabaddi', 'Swimming', 'Strength training'],
    suggestions: [s('🏋️', 'Training'), s('🎯', 'Skills practice'), s('🧊', 'Recovery'), s('🏆', 'Matches')],
  },
  creator: {
    label: 'Artist or creator',
    icon: '🎨',
    question: 'What do you make?',
    focuses: ['Painting', 'Music', 'Writing', 'Videos', 'Photography', 'Design', 'Dance'],
    suggestions: [s('🎨', 'Creating'), s('🎯', 'Practice'), s('💡', 'Ideas'), s('📣', 'Sharing my work')],
  },
  business: {
    label: 'Business or freelance',
    icon: '📈',
    question: 'What are you building?',
    focuses: ['Starting a business', 'Growing my business', 'Freelancing', 'Family business'],
    suggestions: [s('📈', 'Business'), s('🤝', 'Clients'), s('📣', 'Marketing'), s('💰', 'Money')],
  },
  home: {
    label: 'At home',
    icon: '🏠',
    question: 'What fills your days?',
    focuses: ['Raising children', 'Running the home', 'Caring for family', 'Restarting my career'],
    suggestions: [s('🏠', 'Home'), s('👨‍👩‍👧', 'Family'), s('🧘', 'Time for me'), s('🧠', 'Learning')],
  },
  other: {
    label: 'Something else',
    icon: '✨',
    question: 'What are you working on?',
    focuses: ['Building better habits', 'Learning something new', 'A personal goal'],
    suggestions: [s('🎯', 'My goal'), s('🧠', 'Learning'), s('✅', 'Habits')],
  },
};

const SCIENCE = [s('⚛️', 'Physics'), s('🧪', 'Chemistry')];
const APTITUDE = [s('🔢', 'Aptitude'), s('🧩', 'Reasoning'), s('🔤', 'English')];

/** Subjects for the exams we know. Anything else gets the general suggestions for the role. */
const FOCUS_SUGGESTIONS: Record<string, Suggestion[]> = {
  JEE: [...SCIENCE, s('📐', 'Maths')],
  NEET: [...SCIENCE, s('🧬', 'Biology')],
  UPSC: [
    s('📰', 'Current affairs'),
    s('🏛️', 'General studies'),
    s('✍️', 'Answer writing'),
    s('📖', 'Optional'),
  ],
  'SSC or banking exam': [...APTITUDE, s('📰', 'Current affairs')],
  'State government exam': [s('🏛️', 'General studies'), s('📰', 'Current affairs'), ...APTITUDE.slice(0, 2)],
  GATE: [s('📐', 'Maths'), s('🔢', 'Aptitude'), s('🛠️', 'Core subjects')],
  CAT: [s('🔢', 'Quant'), s('🔤', 'Verbal'), s('🧩', 'Logic and data')],
  Placements: [s('💻', 'Coding'), s('🔢', 'Aptitude'), s('🗣️', 'Interviews')],
};

/** Things anyone might enjoy, whatever they do for a living. */
export const HOBBIES: Suggestion[] = [
  s('🎨', 'Painting'),
  s('🎵', 'Music'),
  s('📖', 'Reading'),
  s('💻', 'Coding'),
  s('🏃', 'Fitness'),
  s('🧘', 'Meditation'),
  s('🍳', 'Cooking'),
  s('📷', 'Photography'),
  s('🌱', 'Gardening'),
  s('🗣️', 'Languages'),
];

/** What to offer this person on the setup page, most relevant first, each name once. */
export function suggestionsFor(about: About): Suggestion[] {
  const own = [
    ...(FOCUS_SUGGESTIONS[about.focus ?? ''] ?? []),
    ...(about.role ? ROLE_INFO[about.role].suggestions : []),
    ...HOBBIES,
  ];
  const seen = new Set<string>();
  return own.filter((x) => !seen.has(x.name) && seen.add(x.name));
}

/** One line for a profile: "Student · JEE", "Student", "Half marathon", or null when nothing was said. */
export function aboutLine(about: About | null | undefined): string | null {
  const role = about?.role && about.role !== 'other' ? ROLE_INFO[about.role].label : null;
  return [role, about?.focus].filter(Boolean).join(' · ') || null;
}
