import { describe, expect, it } from 'vitest';
import { getUsageSummary } from '../utils/usageMetrics';

describe('getUsageSummary', () => {
  it('sorts popular diagram types and calculates generation and error totals', () => {
    const result = getUsageSummary({
      totalRequests: 40,
      totalErrors: 4,
      total5xxErrors: 1,
      fallbackCount: 3,
      renderFailureCount: 2,
      diagramTypes: { timeline: 5, flowchart: 12, gantt: 3 },
      directions: { LR: 8, TD: 12 },
      endpoints: {},
      durableStore: false,
    });

    expect(result.diagramTypes).toEqual([
      ['flowchart', 12],
      ['timeline', 5],
      ['gantt', 3],
    ]);
    expect(result.generationVolume).toBe(20);
    expect(result.errorRate).toBe(10);
  });

  it('returns zero values when metrics are unavailable', () => {
    expect(getUsageSummary(null)).toEqual({
      diagramTypes: [],
      generationVolume: 0,
      errorRate: 0,
    });
  });
});
