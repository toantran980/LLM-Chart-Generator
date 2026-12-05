export interface UsageMetrics {
  totalRequests: number;
  totalErrors: number;
  total5xxErrors: number;
  fallbackCount: number;
  renderFailureCount: number;
  diagramTypes: Record<string, number>;
  directions: Record<string, number>;
  endpoints: Record<string, { count: number; errors: number }>;
  durableStore: boolean;
}

export function getUsageSummary(metrics: UsageMetrics | null) {
  const diagramTypes = Object.entries(metrics?.diagramTypes ?? {})
    .sort(([, left], [, right]) => right - left);
  const generationVolume = diagramTypes.reduce((sum, [, count]) => sum + count, 0);
  const errorRate = metrics?.totalRequests
    ? (metrics.totalErrors / metrics.totalRequests) * 100
    : 0;
  return { diagramTypes, generationVolume, errorRate };
}
