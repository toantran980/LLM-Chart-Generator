import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import TechnicalDocumentTraceability from '../components/TechnicalDocumentTraceability';
import { findSourceReferenceForNode } from '../utils/traceability';

const documentContext = {
  kind: 'markdown' as const,
  sections: [{
    id: 'section-2', title: 'Storage', text: 'The API writes records to Postgres.',
    startLine: 4, endLine: 5, startOffset: 40, endOffset: 81,
  }],
};
const sourceReferences = [{ nodeId: 'DB', sectionId: 'section-2', excerpt: 'writes records to Postgres' }];

describe('technical document traceability', () => {
  it('matches a selected rendered node to its exact source reference', () => {
    expect(findSourceReferenceForNode(sourceReferences, 'flowchart-DB-0')).toEqual(sourceReferences[0]);
    expect(findSourceReferenceForNode(sourceReferences, 'flowchart-DBAPI-0')).toBeUndefined();
  });

  it('highlights the cited passage and displays its source range', () => {
    const markup = renderToStaticMarkup(createElement(TechnicalDocumentTraceability, {
      documentContext, sourceReferences, selectedNodeId: 'flowchart-DB-0',
    }));

    expect(markup).toContain('data-source-section="section-2"');
    expect(markup).toContain('<mark>writes records to Postgres</mark>');
    expect(markup).toContain('Lines 4-5');
  });

  it('makes unavailable evidence explicit', () => {
    const markup = renderToStaticMarkup(createElement(TechnicalDocumentTraceability, {
      documentContext, sourceReferences: [], selectedNodeId: 'flowchart-Unknown-0',
    }));

    expect(markup).toContain('No verified source link is available for this node.');
  });
});
