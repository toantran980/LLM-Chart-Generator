import type { ErrorRequestHandler, RequestHandler } from 'express';
import { ApiError } from '../errors';
import { captureException } from '../observability';
import { recordError } from '../metrics';
import { getRequestId } from './requestContext';

export function asyncHandler(handler: RequestHandler): RequestHandler {
  return (req, res, next) => {
    Promise.resolve(handler(req, res, next)).catch(next);
  };
}

export const errorHandler: ErrorRequestHandler = (err, req, res, next) => {
  if (res.headersSent) {
    next(err);
    return;
  }

  const requestId = getRequestId(req);

  if (err instanceof ApiError) {
    recordError({
      message: err.message,
      code: err.code,
      statusCode: err.statusCode,
      path: req.path,
    });
    if (err.statusCode >= 500) {
      captureException(err, {
        requestId,
        path: req.path,
        method: req.method,
        code: err.code,
        statusCode: err.statusCode,
      });
    }
    res.status(err.statusCode).json({ ...err.toJSON(), requestId });
    return;
  }

  recordError({
    message: err instanceof Error ? err.message : String(err),
    code: 'INTERNAL_ERROR',
    statusCode: 500,
    path: req.path,
  });
  captureException(err, { requestId, path: req.path, method: req.method, statusCode: 500 });
  res.status(500).json({
    error: 'Internal server error',
    code: 'INTERNAL_ERROR',
    requestId,
  });
};
