import { useEffect, useState } from 'react';
import { getApiBase } from '../utils/api';
import { getUsageSummary, type UsageMetrics } from '../utils/usageMetrics';

interface HealthResponse {
  metrics?: UsageMetrics;
}

export default function UsageDashboard() {
  const [metrics, setMetrics] = useState<UsageMetrics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const controller = new AbortController();

    const load = async () => {
      try {
        const response = await fetch(`${getApiBase()}/health`, { signal: controller.signal });
        if (!response.ok) throw new Error(`Metrics request failed (${response.status})`);
        const health = await response.json() as HealthResponse;
        if (active) {
          setMetrics(health.metrics ?? null);
          setError(null);
        }
      } catch (err) {
        if (active && !(err instanceof DOMException && err.name === 'AbortError')) {
          setError(err instanceof Error ? err.message : 'Unable to load usage metrics');
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    load();
    const interval = window.setInterval(load, 30_000);
    return () => {
      active = false;
      controller.abort();
      window.clearInterval(interval);
    };
  }, []);

  const { diagramTypes, generationVolume, errorRate } = getUsageSummary(metrics);

  return (
    <section className="usage-dashboard" aria-label="Usage dashboard">
      <div className="usage-dashboard-header">
        <div>
          <span className="usage-dashboard-kicker">Usage insights</span>
          <h2>Application usage</h2>
        </div>
        {metrics && (
          <span className={`usage-store-badge ${metrics.durableStore ? 'durable' : ''}`}>
            {metrics.durableStore ? 'Shared metrics' : 'Local metrics'}
          </span>
        )}
      </div>

      {loading && <p className="usage-dashboard-status">Loading usage metrics…</p>}
      {error && <p className="usage-dashboard-status usage-dashboard-error">{error}</p>}

      {metrics && (
        <>
          <div className="usage-stat-grid">
            <article className="usage-stat-card">
              <span>Generation volume</span>
              <strong>{generationVolume}</strong>
              <small>diagram requests</small>
            </article>
            <article className="usage-stat-card">
              <span>Error rate</span>
              <strong>{errorRate.toFixed(1)}%</strong>
              <small>{metrics.totalErrors} of {metrics.totalRequests} requests</small>
            </article>
            <article className="usage-stat-card">
              <span>Fallback usage</span>
              <strong>{metrics.fallbackCount}</strong>
              <small>local parser generations</small>
            </article>
            <article className="usage-stat-card">
              <span>Render failures</span>
              <strong>{metrics.renderFailureCount}</strong>
              <small>reported Mermaid failures</small>
            </article>
          </div>

          <div className="usage-detail-grid">
            <article className="usage-detail-card">
              <h3>Popular diagram types</h3>
              {diagramTypes.length === 0 ? (
                <p className="usage-empty">No generation usage recorded yet.</p>
              ) : (
                <div className="usage-bars">
                  {diagramTypes.map(([diagramType, count]) => {
                    const width = generationVolume ? (count / generationVolume) * 100 : 0;
                    return (
                      <div className="usage-bar-row" key={diagramType}>
                        <div className="usage-bar-label">
                          <span>{diagramType}</span>
                          <strong>{count}</strong>
                        </div>
                        <div className="usage-bar-track" aria-hidden="true">
                          <div className="usage-bar-fill" style={{ width: `${width}%` }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </article>

            <article className="usage-detail-card">
              <h3>Request outcomes</h3>
              <dl className="usage-outcome-list">
                <div>
                  <dt>Total requests</dt>
                  <dd>{metrics.totalRequests}</dd>
                </div>
                <div>
                  <dt>4xx/5xx errors</dt>
                  <dd>{metrics.totalErrors}</dd>
                </div>
                <div>
                  <dt>5xx errors</dt>
                  <dd>{metrics.total5xxErrors}</dd>
                </div>
                <div>
                  <dt>Mermaid render failures</dt>
                  <dd>{metrics.renderFailureCount}</dd>
                </div>
              </dl>
            </article>
          </div>
        </>
      )}
    </section>
  );
}
