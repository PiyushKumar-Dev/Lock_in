import type { FieldValues, Path, UseFormSetError } from 'react-hook-form';
import { HttpError } from '../api/client';

/** Puts server-side field errors on the matching inputs; returns the top-level message. */
export function applyServerErrors<T extends FieldValues>(err: unknown, setError: UseFormSetError<T>): string {
  if (err instanceof HttpError) {
    for (const [k, msg] of Object.entries(err.fields ?? {})) setError(k as Path<T>, { message: msg });
    return err.message;
  }
  return 'Could not reach the server. Check your connection and try again.';
}
