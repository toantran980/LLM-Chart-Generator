# API

The backend serves an OpenAPI document at `/api/openapi.json` and Swagger UI at `/api/docs`.

## Routes

| Method and path | Purpose |
| --- | --- |
| `GET /health` | Liveness, provider mode, process uptime, and metrics; HTTP and fallback counters use Upstash aggregates when available |
| `GET /ready` | Readiness of configured database, LLM provider, and Upstash connection |
| `GET /metrics` | Prometheus HTTP request, 4xx/5xx, endpoint, and fallback metrics; uses Upstash aggregates when available |
| `GET /metrics/providers` | Provider latency, error, token, request-budget, and configured cost-estimate aggregates; shared through Upstash when configured |
| `POST /api/diagram` | Generate Mermaid from text, with optional document structure and source references |
| `POST /api/refine` | Refine Mermaid with an instruction, optionally targeting a node and source passage |
| `POST /api/fix` | Repair Mermaid after a rendering error |
| `POST /api/describe` | Describe Mermaid in plain language |
| `POST /api/diagrams/share` | Save a validated diagram and return its share ID |
| `GET /api/diagrams/:id` | Retrieve a shared diagram |

Generation, refinement, repair, description, and share requests use the API authentication middleware when configured and are rate limited. Shared diagram retrieval is public by ID. CORS limits browser origins; it is not API authentication and does not block direct non-browser requests.

## Authentication

- `APP_API_KEY` accepts `X-API-Key` as a public abuse deterrent. If used in the frontend, its matching `VITE_APP_API_KEY` is public and must not be treated as a secret.
- `SERVER_API_KEY` accepts `Authorization: Bearer <key>` for server-to-server access. Verified Bearer requests use separate rate limits; they do not bypass quotas.
- `REQUIRE_PRIVATE_AUTH=true` requires a valid Bearer token on protected routes.
- Verified Bearer requests bypass the public IP rate limits.

## Limits and validation

Public requests are limited by caller IP: default 20 requests per minute and 200 requests per day. A global limit of 1,000 requests per day applies across public and verified Bearer requests. Verified Bearer callers also have separate defaults of 20 requests per minute and 200 per day for both the verified identity and caller IP. These limits are configurable. Share requests and generation-related routes share the limiter. Those routes and `/ready` also have an in-memory ceiling of 120 requests per minute per IP as a local safeguard. With Upstash, application quotas are shared and daily quotas use a sliding 24-hour window; the in-memory fallbacks use process-local counters. Request bodies have field-specific length and type validation, a 15,000-character source-text limit, and a 1 MB JSON body limit.

When Upstash REST credentials are absent or unavailable, the backend uses process-local limits. Counters then are not shared across replicas or restarts. See [Deployment](deployment.md#redis-on-render).

## Technical document generation

`POST /api/diagram` accepts optional `technicalIntent` (`system`, `sequence`, `architecture`, or `data-model`) and `documentContext` fields. A document context contains a `kind` (`markdown` or `text`) and ordered sections with stable IDs, titles, text, inclusive source line ranges, and normalized-text character offsets (`startOffset` inclusive, `endOffset` exclusive).

For document requests, the response includes `mermaid` and an optional `sourceReferences` array. Each reference identifies a Mermaid node, its supporting section ID, and an optional excerpt. References are filtered against the supplied sections and generated Mermaid; unsupported links are omitted.

`POST /api/refine` accepts optional `selectedNodeId` and `sourceContext` values for targeted edits. The backend instructs the provider to make the smallest change needed for that node or immediate subgraph and preserve unrelated structure.
