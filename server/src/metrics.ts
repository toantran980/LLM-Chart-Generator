import { Redis as UpstashRedis } from '@upstash/redis';
import Redis from 'ioredis';
import { log } from './logger';

export interface RequestMetric { count: number; errors: number; lastMs: number; }
export interface LastError { message: string; code: string; statusCode: number; path: string; at: string; }
export interface ProviderRequestMetric {
  requests: number; errors: number; totalLatencyMs: number; lastLatencyMs: number;
  promptTokens: number; estimatedPromptTokens: number; completionTokens: number;
  requestedCompletionTokens: number; estimatedCostUsd: number; costEstimates: number; lastErrorCode: string | null;
}

const endpointStats = new Map<string, RequestMetric>();
const providerStats = new Map<string, ProviderRequestMetric>();
const diagramTypeStats = new Map<string, number>();
const directionStats = new Map<string, number>();
let totalRequests = 0; let total5xxErrors = 0; let fallbackCount = 0; let renderFailureCount = 0;
let lastError: LastError | null = null;

type DurableMetricsClient = {
  hincrby(key: string, field: string, value: number): Promise<unknown>;
  hset(key: string, value: Record<string, unknown>): Promise<unknown>;
  incr(key: string): Promise<unknown>;
  sadd(key: string, ...members: string[]): Promise<unknown>;
  get<T = unknown>(key: string): Promise<T | null>;
  smembers(key: string): Promise<string[]>;
  hgetall<T = Record<string, unknown>>(key: string): Promise<T | null>;
  set(key: string, value: string, options?: { ex?: number }): Promise<unknown>;
};

let durableRedisClient: Redis | null = null;
let durableRedisClientUrl: string | null = null;
let durableRedisConnectPromise: Promise<void> | null = null;
let durableUpstashClient: UpstashRedis | null = null;
let durableUpstashKey: string | null = null;

async function getDurableRedisClient(): Promise<Redis | null> {
  const url = process.env.REDIS_URL?.trim();
  if (!url) return null;
  if (durableRedisClient && durableRedisClientUrl === url) return durableRedisClient;
  if (durableRedisClient) {
    try {
      await durableRedisClient.quit();
    } catch (quitErr) {
      log('warn', 'Durable metrics Redis quit failed; disconnecting', { error: quitErr instanceof Error ? quitErr.message : String(quitErr) });
      durableRedisClient.disconnect();
    }
    durableRedisClient = null;
    durableRedisConnectPromise = null;
  }
  durableRedisClientUrl = url;
  durableRedisClient = new Redis(url, { lazyConnect: true, maxRetriesPerRequest: 2, enableOfflineQueue: false });
  durableRedisClient.on('error', (err) => log('warn', 'Durable metrics Redis client error', { error: err instanceof Error ? err.message : String(err) }));
  return durableRedisClient;
}
async function ensureDurableRedisConnected(client: Redis): Promise<void> {
  if (client.status === 'ready') return;
  if (!durableRedisConnectPromise) durableRedisConnectPromise = client.connect().finally(() => { durableRedisConnectPromise = null; });
  await durableRedisConnectPromise;
}
function getDurableUpstashClient(): UpstashRedis | null {
  const url = process.env.UPSTASH_REDIS_REST_URL?.trim();
  const token = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
  if (!url || !token) return null;
  const key = `${url}|${token}`;
  if (durableUpstashClient && durableUpstashKey === key) return durableUpstashClient;
  durableUpstashKey = key; durableUpstashClient = new UpstashRedis({ url, token });
  return durableUpstashClient;
}
async function getDurableMetricsClient(): Promise<{ client: DurableMetricsClient; store: 'redis' | 'upstash' } | null> {
  const redis = await getDurableRedisClient();
  if (redis) {
    await ensureDurableRedisConnected(redis);
    return { store: 'redis', client: {
      hincrby: (key, field, value) => redis.hincrby(key, field, value),
      hset: (key, value) => redis.hset(key, value),
      incr: (key) => redis.incr(key),
      sadd: (key, ...members) => redis.sadd(key, ...members),
      get: async <T = unknown>(key: string) => (await redis.get(key)) as T | null,
      smembers: (key) => redis.smembers(key),
      hgetall: async <T = Record<string, unknown>>(key: string) => (await redis.hgetall(key)) as T,
      set: async (key, value, options) => { if (options?.ex) return redis.set(key, value, 'EX', options.ex); return redis.set(key, value); },
    }};
  }
  const upstash = getDurableUpstashClient();
  if (!upstash) return null;
  return { store: 'upstash', client: {
    hincrby: (key, field, value) => upstash.hincrby(key, field, value),
    hset: (key, value) => upstash.hset(key, value),
    incr: (key) => upstash.incr(key),
    sadd: (key, ...members) => upstash.sadd(key, members[0] as string, ...members.slice(1) as string[]),
    get: (key) => upstash.get(key),
    smembers: (key) => upstash.smembers(key),
    hgetall: async <T = Record<string, unknown>>(key: string) => (await upstash.hgetall(key)) as T | null,
    set: (key, value, options) => options?.ex ? upstash.set(key, value, { ex: options.ex }) : upstash.set(key, value),
  }};
}
function hasDurableMetricsConfig(): boolean {
  return Boolean(process.env.REDIS_URL?.trim() || (process.env.UPSTASH_REDIS_REST_URL?.trim() && process.env.UPSTASH_REDIS_REST_TOKEN?.trim()));
}

export function recordGenerationUsage(diagramType: string, direction?: string): void {
  diagramTypeStats.set(diagramType, (diagramTypeStats.get(diagramType) ?? 0) + 1);
  directionStats.set(direction || 'auto', (directionStats.get(direction || 'auto') ?? 0) + 1);
  void getDurableMetricsClient().then((durable) => {
    if (!durable) return;
    return Promise.all([
      durable.client.hincrby('metrics:usage:diagram-types', diagramType, 1),
      durable.client.hincrby('metrics:usage:directions', direction || 'auto', 1),
    ]);
  }).catch((err) => log('warn', 'Failed to update durable usage metrics', { error: String(err) }));
}

export function recordRequest(path: string, statusCode: number, durationMs: number): void {
  const stat = endpointStats.get(path) ?? { count: 0, errors: 0, lastMs: 0 };
  stat.count += 1; stat.lastMs = durationMs; if (statusCode >= 400) stat.errors += 1;
  endpointStats.set(path, stat); totalRequests += 1; if (statusCode >= 500) total5xxErrors += 1;
  void getDurableMetricsClient().then((durable) => {
    if (!durable) return;
    return Promise.all([
      durable.client.incr('metrics:totalRequests'),
      statusCode >= 400 ? durable.client.incr('metrics:totalErrors') : Promise.resolve(),
      statusCode >= 500 ? durable.client.incr('metrics:5xxErrors') : Promise.resolve(),
      durable.client.sadd('metrics:endpoints', path),
      durable.client.hincrby(`metrics:endpoint:${path}`, 'count', 1),
      durable.client.hset(`metrics:endpoint:${path}`, { lastMs: Math.round(durationMs) }),
      statusCode >= 400 ? durable.client.hincrby(`metrics:endpoint:${path}`, 'errors', 1) : Promise.resolve(),
    ]);
  }).catch((err) => log('warn', 'Failed to update durable metrics', { error: String(err) }));
}

export function recordProviderRequest(input: {
  provider: 'openai' | 'ollama'; operation: 'generate' | 'refine' | 'fix' | 'describe';
  durationMs: number; promptTokens: number; promptTokensEstimated: boolean;
  completionTokens?: number; requestedCompletionTokens: number; estimatedCostUsd: number | null; errorCode?: string;
}): void {
  const key = `${input.provider}.${input.operation}`;
  const stat = providerStats.get(key) ?? { requests: 0, errors: 0, totalLatencyMs: 0, lastLatencyMs: 0, promptTokens: 0, estimatedPromptTokens: 0, completionTokens: 0, requestedCompletionTokens: 0, estimatedCostUsd: 0, costEstimates: 0, lastErrorCode: null };
  stat.requests += 1; stat.totalLatencyMs += input.durationMs; stat.lastLatencyMs = input.durationMs;
  stat.promptTokens += input.promptTokens; if (input.promptTokensEstimated) stat.estimatedPromptTokens += input.promptTokens;
  stat.completionTokens += input.completionTokens ?? 0; stat.requestedCompletionTokens += input.requestedCompletionTokens;
  if (input.estimatedCostUsd !== null) { stat.estimatedCostUsd += input.estimatedCostUsd; stat.costEstimates += 1; }
  if (input.errorCode) { stat.errors += 1; stat.lastErrorCode = input.errorCode; }
  providerStats.set(key, stat);

  void getDurableMetricsClient().then((durable) => {
    if (!durable) return;
    const redisKey = `metrics:provider:${input.provider}:${input.operation}`;
    const updates: Promise<unknown>[] = [
      durable.client.hincrby(redisKey, 'requests', 1),
      durable.client.hincrby(redisKey, 'latencyMsTotal', Math.round(input.durationMs)),
      durable.client.hincrby(redisKey, 'promptTokens', input.promptTokens),
      durable.client.hincrby(redisKey, 'estimatedPromptTokens', input.promptTokensEstimated ? input.promptTokens : 0),
      durable.client.hincrby(redisKey, 'completionTokens', input.completionTokens ?? 0),
      durable.client.hincrby(redisKey, 'requestedCompletionTokens', input.requestedCompletionTokens),
    ];
    if (input.errorCode) updates.push(durable.client.hincrby(redisKey, 'errors', 1));
    if (input.estimatedCostUsd !== null) {
      updates.push(durable.client.hincrby(redisKey, 'estimatedCostMicrosUsd', Math.round(input.estimatedCostUsd * 1_000_000)));
      updates.push(durable.client.hincrby(redisKey, 'costEstimates', 1));
    }
    updates.push(durable.client.hset(redisKey, { lastLatencyMs: Math.round(input.durationMs), lastErrorCode: input.errorCode ?? '' }));
    return Promise.all(updates);
  }).catch((err) => log('warn', 'Failed to persist provider metrics', { error: String(err) }));
}

export function getProviderMetrics(): Record<string, ProviderRequestMetric> { return Object.fromEntries(providerStats); }

export async function getDurableProviderMetrics(): Promise<Record<string, ProviderRequestMetric> | null> {
  const durable = await getDurableMetricsClient().catch(() => null);
  if (!durable) return null;
  const pairs = (['openai', 'ollama'] as const).flatMap((provider) => (['generate', 'refine', 'fix', 'describe'] as const).map((operation) => ({ provider, operation })));
  try {
    const rows = await Promise.all(pairs.map(async ({ provider, operation }) => {
      const data = await durable.client.hgetall(`metrics:provider:${provider}:${operation}`);
      const raw = (data ?? {}) as Record<string, string | number>;
      const n = (name: string) => Number(raw[name] ?? 0) || 0;
      const requests = n('requests');
      return [`${provider}.${operation}`, { requests, errors: n('errors'), totalLatencyMs: n('latencyMsTotal'), lastLatencyMs: n('lastLatencyMs'), promptTokens: n('promptTokens'), estimatedPromptTokens: n('estimatedPromptTokens'), completionTokens: n('completionTokens'), requestedCompletionTokens: n('requestedCompletionTokens'), estimatedCostUsd: n('estimatedCostMicrosUsd') / 1_000_000, costEstimates: n('costEstimates'), lastErrorCode: typeof raw.lastErrorCode === 'string' && raw.lastErrorCode ? raw.lastErrorCode : null } satisfies ProviderRequestMetric] as const;
    }));
    return Object.fromEntries(rows.filter(([, metric]) => metric.requests > 0));
  } catch (err) {
    log('warn', 'Failed to read durable provider metrics', { error: String(err) }); return null;
  }
}

export function recordFallback(): void {
  fallbackCount += 1;
  void getDurableMetricsClient().then((durable) => durable && durable.client.incr('metrics:fallbackCount')).catch((err) => log('warn', 'Failed to update durable fallbackCount', { error: String(err) }));
}

export function recordRenderFailure(error: string): void {
  renderFailureCount += 1;
  void getDurableMetricsClient().then((durable) => durable && durable.client.incr('metrics:renderFailureCount')).catch((err) => log('warn', 'Failed to update durable render-failure count', { error: String(err) }));
  recordError({ message: error, code: 'MERMAID_RENDER_FAILURE', statusCode: 422, path: '/api/render-failure' });
}

export function recordError(err: { message?: string; code?: string; statusCode?: number; path?: string }): void {
  lastError = { message: err.message ?? 'Unknown', code: err.code ?? 'INTERNAL_ERROR', statusCode: err.statusCode ?? 500, path: err.path ?? '/unknown', at: new Date().toISOString() };
  void getDurableMetricsClient().then((durable) => durable && durable.client.set('metrics:lastError', JSON.stringify(lastError), { ex: 86400 })).catch((e) => log('warn', 'Failed to persist lastError', { error: String(e) }));
}

export function getMetrics(): { totalRequests: number; totalErrors: number; fallbackCount: number; renderFailures: number; endpoints: Record<string, RequestMetric>; diagramTypes: Record<string, number>; directions: Record<string, number>; lastError: LastError | null; } {
  const endpoints: Record<string, RequestMetric> = {};
  for (const [path, stat] of endpointStats) endpoints[path] = { ...stat };
  let totalErrors = 0; for (const stat of endpointStats.values()) totalErrors += stat.errors;
  return { totalRequests, totalErrors, fallbackCount, renderFailures: renderFailureCount, endpoints, diagramTypes: Object.fromEntries(diagramTypeStats), directions: Object.fromEntries(directionStats), lastError };
}

export async function getMetricsSnapshot() {
  const local = getMetrics();
  const durable = await getDurableMetricsClient().catch(() => null);
  if (!durable) return { ...local, durableConfigured: hasDurableMetricsConfig(), durableStore: 'in-memory' as const, durableAvailable: false };

  try {
    const [totalRequestsRaw, totalErrorsRaw, total5xxRaw, fallbackCountRaw, renderFailureCountRaw, lastErrorRaw, endpointNames, durableDiagramTypes, durableDirections] = await Promise.all([
      durable.client.get<number>('metrics:totalRequests'),
      durable.client.get<number>('metrics:totalErrors'),
      durable.client.get<number>('metrics:5xxErrors'),
      durable.client.get<number>('metrics:fallbackCount'),
      durable.client.get<number>('metrics:renderFailureCount'),
      durable.client.get<string>('metrics:lastError'),
      durable.client.smembers('metrics:endpoints'),
      durable.client.hgetall('metrics:usage:diagram-types'),
      durable.client.hgetall('metrics:usage:directions'),
    ]);
    const endpoints: Record<string, RequestMetric> = {};
    for (const path of endpointNames) {
      const data = await durable.client.hgetall(`metrics:endpoint:${path}`);
      const raw = (data ?? {}) as Record<string, string | number>;
      endpoints[path] = { count: Number(raw.count ?? 0) || 0, errors: Number(raw.errors ?? 0) || 0, lastMs: Number(raw.lastMs ?? 0) || 0 };
    }
    let parsedLastError: LastError | null = local.lastError;
    if (typeof lastErrorRaw === 'string' && lastErrorRaw) {
      try {
        parsedLastError = JSON.parse(lastErrorRaw) as LastError;
      } catch (parseErr) {
        log('warn', 'Failed to parse durable lastError metric', { error: parseErr instanceof Error ? parseErr.message : String(parseErr) });
      }
    }
    const mapNumberRecord = (raw: Record<string, unknown> | null): Record<string, number> => Object.fromEntries(Object.entries(raw ?? {}).map(([k, v]) => [k, Number(v) || 0] as [string, number]).filter((entry) => entry[1] > 0));
    return {
      totalRequests: Number(totalRequestsRaw ?? local.totalRequests) || 0,
      totalErrors: Number(totalErrorsRaw ?? local.totalErrors) || 0,
      total5xxErrors: Number(total5xxRaw ?? 0) || 0,
      fallbackCount: Number(fallbackCountRaw ?? local.fallbackCount) || 0,
      renderFailures: Number(renderFailureCountRaw ?? local.renderFailures) || 0,
      endpoints,
      diagramTypes: mapNumberRecord(durableDiagramTypes),
      directions: mapNumberRecord(durableDirections),
      lastError: parsedLastError,
      durableConfigured: true,
      durableStore: durable.store,
      durableAvailable: true,
    };
  } catch (err) {
    log('warn', 'Failed to fetch durable metrics snapshot', { error: String(err) });
    return { ...local, durableConfigured: true, durableStore: durable.store, durableAvailable: false };
  }
}

export function getPrometheusMetrics(metrics?: {
  totalRequests: number; totalErrors: number; total5xxErrors?: number; fallbackCount: number; renderFailures?: number;
  endpoints: Record<string, RequestMetric>; lastError: LastError | null;
  durableConfigured?: boolean; durableStore?: 'redis' | 'upstash' | 'in-memory'; durableAvailable?: boolean;
}): string {
  const m = metrics ?? { ...getMetrics(), durableConfigured: hasDurableMetricsConfig(), durableStore: (process.env.REDIS_URL?.trim() ? 'redis' : (process.env.UPSTASH_REDIS_REST_URL?.trim() && process.env.UPSTASH_REDIS_REST_TOKEN?.trim() ? 'upstash' : 'in-memory')), durableAvailable: false };
  const lines: string[] = [
    '# HELP http_requests_total Total HTTP requests received.',
    '# TYPE http_requests_total counter',
    `http_requests_total ${m.totalRequests}`,
    '',
    '# HELP http_requests_errors_total Total HTTP requests resulting in a 4xx or 5xx error.',
    '# TYPE http_requests_errors_total counter',
    `http_requests_errors_total ${m.totalErrors}`,
    '',
    '# HELP http_requests_5xx_total Total HTTP requests resulting in a 5xx server error.',
    '# TYPE http_requests_5xx_total counter',
    `http_requests_5xx_total ${m.total5xxErrors ?? 0}`,
    '',
    '# HELP diagram_fallback_total Total times the local parser was used instead of LLM.',
    '# TYPE diagram_fallback_total counter',
    `diagram_fallback_total ${m.fallbackCount}`,
    '',
    '# HELP llm_fallback_generations_total Total times the local parser was used instead of LLM (legacy name).',
    '# TYPE llm_fallback_generations_total counter',
    `llm_fallback_generations_total ${m.fallbackCount}`,
    '',
    '# HELP mermaid_render_failures_total Total Mermaid render failures reported by the client.',
    '# TYPE mermaid_render_failures_total counter',
    `mermaid_render_failures_total ${m.renderFailures ?? 0}`,
    '',
    '# HELP llm_chart_metrics_store_durable Whether the HTTP and fallback counters are read from a shared Redis store.',
    '# TYPE llm_chart_metrics_store_durable gauge',
    `llm_chart_metrics_store_durable ${m.durableConfigured && m.durableAvailable ? 1 : 0}`,
    '',
  ];
  const storeValue = m.durableStore === 'redis' ? 2 : m.durableStore === 'upstash' ? 1 : 0;
  lines.push('# HELP llm_chart_metrics_store_type Shared metrics store type (0=in-memory,1=upstash,2=redis).', '# TYPE llm_chart_metrics_store_type gauge', `llm_chart_metrics_store_type ${storeValue}`, '');

  for (const [path, stat] of Object.entries(m.endpoints)) {
    const safePath = path.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
    lines.push('# HELP http_endpoint_requests_total Total requests per endpoint.', '# TYPE http_endpoint_requests_total counter', `http_endpoint_requests_total{path="${safePath}"} ${stat.count}`);
    lines.push('# HELP http_endpoint_errors_total Total errors per endpoint.', '# TYPE http_endpoint_errors_total counter', `http_endpoint_errors_total{path="${safePath}"} ${stat.errors}`);
    lines.push('# HELP http_endpoint_last_duration_ms Last request duration in milliseconds.', '# TYPE http_endpoint_last_duration_ms gauge', `http_endpoint_last_duration_ms{path="${safePath}"} ${stat.lastMs}`, '');
  }
  return lines.join('\n') + '\n';
}

export function resetMetrics(): void {
  endpointStats.clear(); providerStats.clear(); diagramTypeStats.clear(); directionStats.clear();
  totalRequests = 0; total5xxErrors = 0; fallbackCount = 0; renderFailureCount = 0; lastError = null;
}





