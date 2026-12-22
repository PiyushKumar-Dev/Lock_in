import type { ErrorRequestHandler, RequestHandler } from 'express';
import { ZodError } from 'zod';
import mongoose from 'mongoose';
import { AppError } from '../lib/errors.js';
import { logger } from '../lib/logger.js';

export const notFoundHandler: RequestHandler = (_req, res) => {
  res.status(404).json({ code: 'NOT_FOUND', message: 'No such endpoint' });
};

function zodFields(err: ZodError) {
  const fields: Record<string, string> = {};
  for (const issue of err.issues) {
    const key = issue.path.join('.') || '_';
    fields[key] ??= issue.message;
  }
  return fields;
}

/** One place that turns every error into `{ code, message, fields? }`. Never leaks stack traces. */
export const errorHandler: ErrorRequestHandler = (err, req, res, _next) => {
  if (res.headersSent) return;

  if (err instanceof AppError) {
    res
      .status(err.status)
      .json({ code: err.code, message: err.message, ...(err.fields && { fields: err.fields }) });
    return;
  }
  if (err instanceof ZodError) {
    res.status(400).json({
      code: 'VALIDATION_ERROR',
      message: 'Please check the highlighted fields',
      fields: zodFields(err),
    });
    return;
  }
  if (err?.type === 'entity.too.large') {
    res.status(413).json({ code: 'PAYLOAD_TOO_LARGE', message: 'Request body is too large' });
    return;
  }
  if (err?.type === 'entity.parse.failed') {
    res.status(400).json({ code: 'VALIDATION_ERROR', message: 'Malformed JSON' });
    return;
  }
  if (err instanceof mongoose.Error.CastError) {
    res.status(400).json({ code: 'VALIDATION_ERROR', message: `Invalid ${err.path}` });
    return;
  }
  if (err?.code === 11000) {
    const field = Object.keys(err.keyPattern ?? {})[0] ?? 'value';
    res.status(409).json({
      code: 'CONFLICT',
      message: `That ${field} is already taken`,
      fields: { [field]: 'Already taken' },
    });
    return;
  }

  logger.error({ err, reqId: req.id }, 'unhandled error');
  res.status(500).json({ code: 'INTERNAL', message: 'Something went wrong. Please try again.' });
};
