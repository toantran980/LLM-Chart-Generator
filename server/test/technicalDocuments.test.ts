import { describe, expect, it } from 'vitest';
import { buildTechnicalDocumentPrompt, parseTechnicalDiagramResponse } from '../src/llm';

describe('buildTechnicalDocumentPrompt', () => {
  it('includes the selected intent, stable source ranges, and mapping constraints', () => {
    const prompt = buildTechnicalDocumentPrompt({
      text: '# Architecture\nThe API stores records in Postgres.',
      diagramType: 'auto',
      technicalIntent: 'architecture',
      documentContext: {
        kind: 'markdown',
        sections: [{
          id: 'section-1', title: 'Architecture', text: '# Architecture\nThe API stores records in Postgres.',
          startLine: 1, endLine: 2, startOffset: 0, endOffset: 50,
        }],
      },
    });

    expect(prompt).toContain('architecture diagram');
    expect(prompt).toContain('[section-1] Architecture (lines 1-2, chars 0-50)');
    expect(prompt).toContain('Every sourceReference nodeId must match a node ID');
    expect(prompt).toContain('put explanatory text inside a node label');
  });
});

describe('parseTechnicalDiagramResponse', () => {
  it('parses Mermaid and verified source references', () => {
    const result = parseTechnicalDiagramResponse(`\`\`\`json
{
  "mermaid": "\`\`\`mermaid\\nflowchart LR\\nAPI --> DB\\n\`\`\`",
  "sourceReferences": [
    { "nodeId": "API", "sectionId": "section-1", "excerpt": "The API writes to Postgres." },
    { "nodeId": "", "sectionId": "section-1" }
  ]
}
\`\`\``);

    expect(result.mermaid).toContain('flowchart LR');
    expect(result.sourceReferences).toEqual([{
      nodeId: 'API',
      sectionId: 'section-1',
      excerpt: 'The API writes to Postgres.',
    }]);
  });

  it('rejects responses without Mermaid code', () => {
    expect(() => parseTechnicalDiagramResponse('{"sourceReferences":[]}'))
      .toThrow('Technical diagram response did not include Mermaid code');
  });
});
