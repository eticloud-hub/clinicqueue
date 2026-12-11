import { ZodError } from 'zod';
import type { Request, Response, NextFunction } from 'express';
import { logger } from '../config/logger.js';
import { AppError, SlotConflictError, NotFoundError, ForbiddenError, ValidationError } from '../utils/errors.js';

export function errorHandler(err: Error, _req: Request, res: Response, _next: NextFunction): void {
  // Zod validation errors
  if (err instanceof ZodError) {
    const formattedIssues = err.issues.map(issue => ({
      path: issue.path.join('.'),
      message: issue.message,
      code: issue.code,
    }));
    res.status(400).json({
      error: 'VALIDATION_ERROR',
      message: 'Validation failed',
      issues: formattedIssues,
    });
    return;
  }

  // Known application errors
  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      error: err.errorCode,
      message: err.message,
    });
    return;
  }

  // Unexpected errors - log full details and return 500
  const pgCode = (err as { code?: unknown }).code;
  const pgDetail = (err as { detail?: unknown }).detail;
  logger.error(
    {
      err,
      message: err.message,
      stack: err.stack,
      code: pgCode,
      detail: pgDetail,
      method: _req.method,
      path: _req.originalUrl,
    },
    'Unexpected server error',
  );
  console.error('[ErrorHandler 500]', {
    method: _req.method,
    path: _req.originalUrl,
    message: err.message,
    code: pgCode,
    detail: pgDetail,
    stack: err.stack,
  });

  const isProduction = process.env.NODE_ENV === 'production';
  res.status(500).json({
    error: 'INTERNAL_ERROR',
    message: isProduction ? 'An unexpected error occurred' : err.message,
    ...(isProduction ? {} : { stack: err.stack }),
  });
}