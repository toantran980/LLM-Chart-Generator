# Product Roadmap

Completed work is described in the [README](README.md); operational and deployment gaps are tracked separately in [ISSUES.md](ISSUES.md).

Items are ideas, not commitments or dated releases. Revisit priorities as user needs become clearer.

## Near-term product improvements

### Diagram editing and accessibility

- [x] Copy SVG markup directly to the clipboard.
- [x] Generate an optional diagram title/caption and include it in SVG exports and history.
- [x] Compare diagram versions from local history.
- [x] Add `role="img"` and a useful accessible label to the rendered diagram.
- [x] Support keyboard focus and arrow-key panning.
- [x] Honor `prefers-reduced-motion` for pan and zoom transitions.
- [x] Offer one-click recovery suggestions such as simplifying a diagram or changing its direction.
- [x] Report Mermaid render failures in a way that can inform product quality improvements.

### Usage insights

- [x] Track diagram type and direction usage.
- [x] Build a lightweight usage dashboard for generation volume, popular diagram types, and error rates.

### Export and templates

- [x] Add PDF export via the browser print dialog (Save as PDF).
- [x] Add LaTeX package and batch export for selected history diagrams.
- [x] Create a searchable library of editable diagram templates with previews.

### Technical document diagrams

MVP: Markdown or plain-text document input, a technical diagram intent, source traceability, and targeted refinement. Accounts, document Q&A, and integrations remain larger-product directions below.

- [x] Add Markdown/README and design-document input that preserves headings and source ranges.
- [x] Offer system, sequence, architecture, and data-model generation intents for technical documents.
- [x] Link diagram nodes to their supporting source passages and make unavailable links explicit.
- [x] Support targeted revisions of a selected node or subgraph while preserving unrelated diagram structure.

## Larger product directions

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

## Revisit when

- Accounts and teams become necessary for users to collaborate or persist diagrams across devices.
- Document Q&A is a clear product direction and its indexing, privacy, and operating costs are understood.
- Integrations are requested by users who already rely on the API or shared links.
- Enterprise or compliance work is justified by real organizational requirements.
