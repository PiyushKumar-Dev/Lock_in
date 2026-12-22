import type { Request } from 'express';
import { badRequest } from './errors.js';

/** The signed-in user's id. Only call after requireAuth. */
export const uid = (req: Request) => req.user!.id;
/** Validated route params (set by validate({ params })). */
export const params = <T>(req: Request) => req.validated!.params as T;

/** Rejects ranges that run backwards or are longer than `max` days. */
export function assertRange(from: string, to: string, max = 400) {
  if (from > to) throw badRequest('"from" must be on or before "to"');
  const days = (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000 + 1;
  if (days > max) throw badRequest(`Ask for at most ${max} days at a time`);
}
