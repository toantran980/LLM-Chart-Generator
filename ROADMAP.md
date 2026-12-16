# Product Roadmap

Personal solo-project roadmap. Completed work is described in the [README](README.md); operational and deployment gaps are tracked separately in [ISSUES.md](ISSUES.md).

Items are **MAY TODO in future** (optional, no schedule, no commitment). Little/no collaboration is expected, so priorities stay practical and low-maintenance.

## MAY TODO (add only if needed)

Only pick these up when there is a real pain point (bug, cost, deployment need, or repeated manual work).

### Backend and API

- [ ] Add server lint/typecheck scripts and a CI step for backend changes.
- [ ] Validate environment/config values with a single schema and fail with clear startup errors.
- [ ] Add request-scoped timeout/abort handling for LLM and database calls.
- [ ] Make shared-diagram responses cache-friendly (`ETag` / `Cache-Control`) where safe.
- [ ] Document and standardize client-visible error codes for validation, auth, rate limits, LLM failures, and database unavailability.
- [ ] Add idempotency/dedup protection for share creation to avoid duplicate records on retries.
- [ ] Add a bounded load-test script for critical API paths (`/api/diagram`, `/api/refine`, `/api/diagrams/share`).

### LLM quality and cost control

- [ ] Add golden tests for prompt builders, Mermaid sanitization, and common render/repair cases.
- [ ] Add a strict Mermaid validation pass before returning LLM output (fall back or auto-fix when invalid).
- [ ] Add provider-specific retry/backoff policy for transient LLM 429/5xx errors.
- [ ] Track per-operation token/latency budgets and surface budget overruns in metrics/logs.
- [ ] Evaluate task-specific model defaults (generate vs. refine/fix/describe) with cost/quality notes.

### Frontend quality

- [ ] Add end-to-end smoke tests for generate -> refine -> fix -> share -> load shared diagram.
- [ ] Improve error UI with actionable recovery states (retry, mode/provider hints, copy debug details).
- [ ] Add offline/slow-network handling (timeouts, retry affordance, preserved user input).
- [ ] Add accessibility checks in CI (axe/lighthouse) for key editor and dialog flows.
- [ ] Add an opt-in/out control for client usage telemetry.

### Data, operations, and developer experience

- [ ] Add a migration/version record for database schema changes.
- [ ] Add cleanup dry-run mode and metrics for deleted/expired shared diagrams.
- [ ] Document backup/restore and retention expectations for shared diagrams.
- [ ] Add alert runbooks linked from deployment docs (symptoms, checks, mitigations).
- [ ] Add root `typecheck`/`lint` scripts and API contract tests to keep `shared/types.ts`, OpenAPI, and validators in sync.
- [ ] Add lightweight pre-commit checks and a contributor debugging/setup guide.

## Larger product directions (unlikely unless needs change)

These are lower-priority ideas for a mostly solo project.

### Accounts and collaboration

- [ ] Add optional accounts while preserving a guest workflow.
- [ ] Add user profiles, secure sessions, email verification, and account recovery.
- [ ] Consider OAuth providers such as Google and GitHub.
- [ ] Add team workspaces, diagram permissions, comments, and presence indicators.
- [ ] Explore version history with branching, merging, and audit events.

### Document intelligence

- [ ] Add document summaries and key-point extraction.
- [ ] Explore chat across one or more documents with citations to source passages.
- [ ] Consider background jobs for large or batch document processing.

### Advanced technical documentation workflows

- [ ] Show diagram changes between revisions and keep an editable history.

### Integrations and API access

- [ ] Add API key management for programmatic users.
- [ ] Consider webhooks and automation integrations.
- [ ] Explore Slack/Teams, GitHub/GitLab, Notion/Confluence, or Zapier/Make integrations.

### Platform expansion

- [ ] Add interface localization and language selection.
- [ ] Explore image input and multimodal diagram generation.
- [ ] Improve style controls and learn from user-approved edits.
- [ ] Revisit enterprise SSO and compliance features if the product gains organizational users.

## Revisit only if

- I personally need multi-device sync or sharing that justifies accounts.
- Document Q&A becomes worth the indexing/privacy/operating cost for my own use.
- An integration would save me real recurring effort.
- A real organizational/compliance requirement appears (unlikely).
