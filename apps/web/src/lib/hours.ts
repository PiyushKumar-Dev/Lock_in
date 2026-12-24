/** Minutes the way people say them: 45 min, 2 h, 1 h 30 min. */
export const hours = (min: number) =>
  min < 60 ? `${min} min` : `${Math.floor(min / 60)} h${min % 60 ? ` ${min % 60} min` : ''}`;
