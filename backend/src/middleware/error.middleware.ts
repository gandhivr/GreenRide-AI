import { Request, Response, NextFunction } from 'express';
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
  } else if (err instanceof Error) {
    message = err.message;
  }

  logger.error(`[${statusCode}] - ${message} - ${err.stack}`);

  res.status(statusCode).json({
    success: false,
    message,
    ...(code ? { code } : {}),
    ...(details ? { details } : {}),
    ...(env.NODE_ENV === 'development' && { stack: err.stack }),
  });
};
