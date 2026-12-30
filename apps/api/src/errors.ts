import type { ErrorRequestHandler } from 'express';
import { Prisma } from '@prisma/client';
import { ZodError } from 'zod';

export class AppError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}

export const errorHandler: ErrorRequestHandler = (error: unknown, req, res, _next) => {
  if (error instanceof ZodError) {
    res.status(400).json({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Check the submitted information.',
        details: error.flatten(),
        requestId: req.id,
      },
    });
    return;
  }
  if (error instanceof AppError) {
    res
      .status(error.status)
      .json({ error: { code: error.code, message: error.message, requestId: req.id } });
    return;
  }
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
    res.status(409).json({
      error: { code: 'CONFLICT', message: 'That record already exists.', requestId: req.id },
    });
    return;
  }
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2034') {
    res.status(409).json({
      error: {
        code: 'CONCURRENT_UPDATE',
        message: 'The data changed at the same time. Please try again.',
        requestId: req.id,
      },
    });
    return;
  }
  if (
    typeof error === 'object' &&
    error !== null &&
    'name' in error &&
    error.name === 'MulterError'
  ) {
    res.status(400).json({
      error: {
        code: 'UPLOAD_ERROR',
        message: 'The image could not be uploaded. Use one image up to 5 MB.',
        requestId: req.id,
      },
    });
    return;
  }
  if (error instanceof SyntaxError && 'body' in error) {
    res.status(400).json({
      error: {
        code: 'INVALID_JSON',
        message: 'The request body is not valid JSON.',
        requestId: req.id,
      },
    });
    return;
  }
  if (
    typeof error === 'object' &&
    error !== null &&
    'type' in error &&
    error.type === 'entity.too.large'
  ) {
    res.status(413).json({
      error: {
        code: 'BODY_TOO_LARGE',
        message: 'The request body is too large.',
        requestId: req.id,
      },
    });
    return;
  }
  req.log.error({ err: error }, 'Unhandled request error');
  res.status(500).json({
    error: { code: 'INTERNAL_ERROR', message: 'Something went wrong.', requestId: req.id },
  });
};
