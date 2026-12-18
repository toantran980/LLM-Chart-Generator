import { randomUUID } from 'node:crypto';
import type { Request, RequestHandler } from 'express';
import { log } from '../logger';
import { recordRequest } from '../metrics';

export const REQUEST_ID_HEADER = 'x-request-id';

type RequestWithId = Request & { requestId?: string };

export function getRequestId(req: Request): string | undefined {
  return (req as RequestWithId).requestId;
}

export const requestId: RequestHandler = (req, res, next) => {
  const incoming = req.header(REQUEST_ID_HEADER);
  const id = (typeof incoming === 'string' && incoming.trim()) ? incoming : randomUUID();
  (req as RequestWithId).requestId = id;
  res.setHeader(REQUEST_ID_HEADER, id);
  next();
};

export const requestLogger: RequestHandler = (req, res, next) => {
  const start = Date.now();
  res.on('finish', () => {
    const durationMs = Date.now() - start;
    const routePath = req.route?.path;
    const metricPath = routePath ? `${req.baseUrl}${String(routePath)}` : 'unmatched';
    recordRequest(metricPath, res.statusCode, durationMs);
    log('info', 'request completed', {
      requestId: getRequestId(req),
      method: req.method,
      path: req.path,
      status: res.statusCode,
      durationMs,
      ip: req.ip,
    });
  });
  next();
};
