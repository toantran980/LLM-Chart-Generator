# LLM Chart Generator

![Demo Preview](docs/demo.gif)

Turn plain text or PDF documents into editable Mermaid diagrams, then refine, repair, and share them from one workspace. The app combines a React/Vite editor with a provider-flexible Express API and can generate diagrams locally when no LLM credentials are configured.

[Try the live app](https://llm-chart-generator-client.vercel.app/)

## Key Highlights

- **Multi-provider generation:** route requests to OpenAI, Ollama, or a deterministic local parser. If an LLM generation request fails, the backend falls back to the parser.
- **Mermaid repair loop:** rendering errors trigger an automatic repair request; the repaired Mermaid source is rendered again. Repair uses the configured LLM provider.
- **Client-side PDF processing:** PDF.js loads and extracts text in the browser, so users can select passages or generate from a document without uploading it to the API for extraction.
- **Technical document mode:** Markdown and text documents can be generated as system, sequence, architecture, or data-model diagrams with explicit node-to-source traceability and targeted refinement.
- **Shareable diagrams:** the API stores share links in Neon Postgres when `POSTGRES_URL` (or `DATABASE_URL`) is configured. Without a database, shares are process-local and do not survive backend restarts.
- **Operational controls:** Express endpoints include health/readiness checks, request limits, and optional shared rate limiting and durable metrics via Redis (`REDIS_URL`) or Upstash REST.

### Technical document workflow

Enable **Technical document mode** to turn a Markdown/README or plain-text design document into a system, sequence, architecture, or data-model diagram. Select a diagram node to inspect its cited source passage; uncertain links are shown as unavailable. Select a node before refining to request a focused change while preserving the surrounding diagram. The normal text and PDF workflow remains the default.

## Why I Built This

Turning dense text or PDFs into a clear Mermaid diagram should not require manually reconstructing nodes and relationships. I built this project to make that workflow fast: provide source material, generate a first draft, inspect it in the browser, refine or repair it, and share it from the same workspace.

The project also explores a practical pattern: combine a flexible LLM-backed experience with a deterministic fallback, so the core diagram workflow remains usable without API credentials.

## Trade-offs

- **LLM quality vs. consistency:** provider-generated diagrams can capture more structure and nuance, but deterministic fallback output is more predictable and available without credentials.
- **Local parser vs. provider cost:** the parser avoids LLM latency and spend, while OpenAI or Ollama responses offer richer text understanding and repair/refinement.
- **Browser-side PDF extraction vs. server uploads:** extraction keeps document text in the browser and avoids a server-side upload, but handling stays dependent on the selected PDF and browser capabilities.
- **Document traceability vs. inferred context:** source references are returned only when the server can link a Mermaid node to a supplied document section; uncertain links remain explicitly unavailable.
- **Simple sharing vs. durable infrastructure:** process-local shares work without setup but disappear on restart; Neon-backed shares persist but add database configuration and migration requirements.
- **Shared limits vs. local fallback:** Redis (including Render Key Value via `REDIS_URL`) or Upstash REST enables limits and metrics across replicas, while store-free deployments use process-local counters that are limited to one running server.

## Architecture

```mermaid
flowchart LR
  subgraph Browser[Browser]
    UI[React + Vite client]
    PDF[PDF.js extraction]
    UI --> PDF
  end

  UI -->|HTTP API| API[Express backend]
  API -->|LLM_PROVIDER=openai| OpenAI[OpenAI]
  API -->|LLM_PROVIDER=ollama| Ollama[Ollama]
  API -->|No provider or generation failure| Parser[Deterministic local parser]
  API -->|Shared diagrams| Neon[(Neon Postgres)]
  API -->|Optional shared limits and metrics| Redis[(Redis / Upstash REST)]
```

## Run locally

```bash
npm ci
npm run dev
```

Requires Node.js 24 and npm. See [Development](docs/development.md) for environment variables, Ollama, Docker, and full setup instructions.

## Project docs

- [Development](docs/development.md): local setup, Ollama, scripts, and Docker.
- [Deployment](docs/deployment.md): Vercel, Render, environment variables, database, Redis, and monitoring.
- [Architecture](docs/architecture.md): application structure and request/data flow.
- [API](docs/api.md): routes, authentication, limits, and interactive API docs.
- [Roadmap](ROADMAP.md): consolidated product and UX backlog.
- [Deployment readiness issues](ISSUES.md): operational gaps and verification status.

## Stack

React, TypeScript, Vite, Mermaid, PDF.js, Express, Neon Postgres, Redis (or Upstash REST), Docker, and GitHub Actions.

## License

See [LICENSE](LICENSE).
