import { beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';

const rateLimitState = vi.hoisted(() => ({
  failGlobal: false,
  failAuth: false,
}));

vi.mock('../src/middleware/rateLimit', async () => {
  const actual = await vi.importActual<typeof import('../src/middleware/rateLimit')>('../src/middleware/rateLimit');
  return {
    ...actual,
    verifyRateLimitStoreConnection: vi.fn(async () => {
      if (rateLimitState.failGlobal) return { store: 'redis' as const, configured: true, ready: false, error: 'redis down' };
      return { store: 'redis' as const, configured: true, ready: true, latencyMs: 2 };
    }),
  };
});

import { createApp } from '../src/app';
import { resetInMemoryDiagrams } from '../src/db';

describe('API routes (rate limit store readiness)', () => {
  beforeEach(() => {
    rateLimitState.failGlobal = false;
    rateLimitState.failAuth = false;
    delete process.env.OPENAI_API_KEY;
    delete process.env.APP_API_KEY;
    delete process.env.UPSTASH_REDIS_REST_URL;
    delete process.env.UPSTASH_REDIS_REST_TOKEN;
    process.env.REDIS_URL = 'redis://localhost:6379';
    resetInMemoryDiagrams();
  });

  it('reports redis-backed rate limiter as ready', async () => {
    const app = createApp();
    const res = await request(app).get('/ready');
    expect(res.status).toBe(200);
    expect(res.body.rateLimiter).toMatchObject({ store: 'redis', configured: true, ready: true });
  });

  it('returns 503 when configured redis store is unavailable', async () => {
    rateLimitState.failGlobal = true;
    const app = createApp();
    const res = await request(app).get('/ready');
    expect(res.status).toBe(503);
    expect(res.body.rateLimiter).toMatchObject({ store: 'redis', configured: true, ready: false });
  });
});
