import { Request, Response, NextFunction } from 'express';
import multer from 'multer';
import { ZodError } from 'zod';
import { ApiError } from '../utils/ApiError.util.js';
import { logger } from '../config/logger.js';
import { env } from '../config/env.js';

export const errorHandler = (
  err: Error | ApiError | ZodError,
  _req: Request,
  res: Response,
  _next: NextFunction
): void => {
  let statusCode = 500;
  let message = 'Internal Server Error';
  let code: string | undefined;
  let details: Record<string, unknown> | undefined;

  if (err instanceof ApiError) {
    statusCode = err.statusCode;
    message = err.message;
    code = typeof err.code === 'string' ? err.code : undefined;
    details = err.details;
  } else if (err instanceof ZodError || err.name === 'ZodError') {
    statusCode = 400;
    message = (err as ZodError).issues
      ? (err as ZodError).issues.map((issue) => issue.message).join(', ')
      : err.message;
  } else if (err instanceof multer.MulterError) {
    statusCode = 400;
    message =
      err.code === 'LIMIT_FILE_SIZE'
        ? 'This photo is larger than 10 MB. Please choose a smaller one.'
        : 'The photo could not be uploaded. Please choose it again.';
  } else if (err && (err as { name?: string }).name === 'CastError') {
    statusCode = 400;
    message = 'Invalid identifier format.';
  } else if (err && (err as { code?: number }).code === 11000) {
    statusCode = 409;
    message = 'A record with that value already exists.';
  } else if (env.NODE_ENV !== 'production' && err instanceof Error) {
    message = err.message;
  }

  logger.error(`[${statusCode}] - ${err?.message || message} - ${err.stack}`);

  res.status(statusCode).json({
    success: false,
    message,
    ...(code ? { code } : {}),
    ...(details ? { details } : {}),
    ...(env.NODE_ENV === 'development' && { stack: err.stack }),
  });
};
