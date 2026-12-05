import { useMemo, useState } from 'react';
import Mermaid from '../Mermaid';
import type { DiagramTypeOption } from '@shared/types';

export interface DiagramTemplate {
  id: string;
  title: string;
  category: string;
  diagramType: DiagramTypeOption;
  description: string;
  mermaid: string;
}

const TEMPLATES: DiagramTemplate[] = [
  {
    id: 'user-onboarding',
    title: 'User onboarding',
    category: 'Product',
    diagramType: 'flowchart',
    description: 'Map a new user’s first steps and common decisions.',
    mermaid: 'flowchart LR\n  A[Create account] --> B[Verify email]\n  B --> C{Profile complete?}\n  C -->|Yes| D[Open dashboard]\n  C -->|No| E[Complete profile]\n  E --> D',
  },
  {
    id: 'project-timeline',
    title: 'Project timeline',
    category: 'Planning',
    diagramType: 'timeline',
    description: 'Outline milestones across project phases.',
    mermaid: 'timeline\n  title Project milestones\n  Planning : Define scope\n  Build : Implement core features\n  Review : Test and refine\n  Launch : Release to users',
  },
  {
    id: 'incident-response',
    title: 'Incident response',
    category: 'Operations',
    diagramType: 'flowchart',
    description: 'Document triage, mitigation, and follow-up.',
    mermaid: 'flowchart TD\n  A[Alert received] --> B[Assess severity]\n  B --> C{Customer impact?}\n  C -->|Yes| D[Mitigate and notify]\n  C -->|No| E[Investigate]\n  D --> F[Verify recovery]\n  E --> F\n  F --> G[Write follow-up]',
  },
  {
    id: 'data-model',
    title: 'Simple data model',
    category: 'Engineering',
    diagramType: 'er',
    description: 'Sketch entities and their relationships.',
    mermaid: 'erDiagram\n  USER ||--o{ PROJECT : owns\n  PROJECT ||--o{ TASK : contains\n  USER {\n    string id\n    string email\n  }\n  PROJECT {\n    string id\n    string name\n  }\n  TASK {\n    string id\n    string title\n  }',
  },
];

interface Props {
  onUseTemplate: (template: DiagramTemplate) => void;
  onClose: () => void;
}

export default function TemplateLibrary({ onUseTemplate, onClose }: Props) {
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState(TEMPLATES[0].id);
  const templates = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    return TEMPLATES.filter((template) =>
      `${template.title} ${template.category} ${template.description}`.toLowerCase().includes(normalizedQuery),
    );
  }, [query]);
  const selectedTemplate = templates.find((template) => template.id === selectedId) ?? templates[0] ?? null;

  return (
    <section className="template-library" aria-label="Diagram template library">
      <div className="template-library-header">
        <div>
          <span className="usage-dashboard-kicker">Start from a template</span>
          <h2>Diagram templates</h2>
        </div>
        <button type="button" className="secondary-btn-xs" onClick={onClose} aria-label="Close template library">Close</button>
      </div>

      <label className="template-search">
        <span>Search templates</span>
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search by name, category, or use…"
        />
      </label>

      {templates.length === 0 ? (
        <p className="usage-empty">No templates match that search.</p>
      ) : (
        <div className="template-library-content">
          <div className="template-list" role="list" aria-label="Available templates">
            {templates.map((template) => (
              <button
                type="button"
                key={template.id}
                className={`template-card ${selectedTemplate?.id === template.id ? 'selected' : ''}`}
                onClick={() => setSelectedId(template.id)}
                aria-pressed={selectedTemplate?.id === template.id}
              >
                <span className="template-category">{template.category} · {template.diagramType}</span>
                <strong>{template.title}</strong>
                <span>{template.description}</span>
              </button>
            ))}
          </div>

          {selectedTemplate && (
            <div className="template-preview">
              <h3>{selectedTemplate.title} preview</h3>
              <div className="template-preview-canvas">
                <Mermaid chart={selectedTemplate.mermaid} theme="base" compact />
              </div>
              <button type="button" className="primary-btn-sm" onClick={() => onUseTemplate(selectedTemplate)}>
                Use this template
              </button>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
