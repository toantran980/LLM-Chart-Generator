import type { DiagramSourceReference, DocumentContext } from '@shared/types';
import { findSourceReferenceForNode } from '../utils/traceability';

interface Props {
  documentContext: DocumentContext;
  sourceReferences: DiagramSourceReference[];
  selectedNodeId: string | null;
}

export default function TechnicalDocumentTraceability({
  documentContext,
  sourceReferences,
  selectedNodeId,
}: Props) {
  const reference = findSourceReferenceForNode(sourceReferences, selectedNodeId);
  const section = reference
    ? documentContext.sections.find((item) => item.id === reference.sectionId)
    : undefined;

  return (
    <section className="source-traceability" aria-labelledby="source-traceability-title">
      <div>
        <p className="small-section">Source traceability</p>
        <h2 id="source-traceability-title">Document evidence</h2>
      </div>
      {!selectedNodeId ? (
        <p>Select a diagram node to inspect the source passage that supports it.</p>
      ) : !reference || !section ? (
        <p role="status">No verified source link is available for this node.</p>
      ) : (
        <article>
          <strong>{section.title}</strong>
          <span>Lines {section.startLine}-{section.endLine}</span>
          <blockquote data-source-section={section.id}>
            <mark>{reference.excerpt || section.text}</mark>
          </blockquote>
        </article>
      )}
    </section>
  );
}
