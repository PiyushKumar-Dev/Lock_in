/** Colours handed out to new categories in turn, so nobody has to pick one to get started. */
export const CATEGORY_COLORS = [
  '#2563eb',
  '#c11574',
  '#0f766e',
  '#ea580c',
  '#7c3aed',
  '#15803d',
  '#b7791f',
  '#0284c7',
  '#be123c',
  '#4d7c0f',
  '#6d28d9',
  '#64748b',
];
export const colorAt = (i: number) => CATEGORY_COLORS[i % CATEGORY_COLORS.length]!;

/** Icons offered in the picker. Any emoji is allowed; these are just quick picks. */
export const ICONS = [
  ...['🎨', '🎵', '📖', '✍️', '📷', '🎬', '💃', '🧶', '🎮', '♟️'],
  ...['📚', '📝', '📐', '⚛️', '🧪', '🧬', '🏛️', '💻', '🧠', '🗣️'],
  ...['💼', '🚀', '📈', '💰', '🤝', '📣', '🛠️', '💡', '🎯', '🏆'],
  ...['🏃', '🏋️', '⚽', '🏏', '🚴', '🏊', '🧘', '🍳', '🌱', '🐾'],
  ...['🏠', '👨‍👩‍👧', '🙏', '✈️', '🛌', '☕', '❤️', '✨', '✅', '📌'],
];
