import { describe, expect, it, vi } from 'vitest';
import { generateDiagram, generateDiagramResult } from '../src/diagram';
import * as llmModule from '../src/llm';

describe('generateDiagram', () => {
  it('returns LLM output when available', async () => {
    vi.spyOn(llmModule, 'generateDiagramWithLLM').mockResolvedValue('```mermaid\nflowchart TD\nA --> B\n```');

    const result = await generateDiagram({ text: 'A\nB', diagramType: 'flowchart' });

    expect(result).toContain('flowchart TD');
  });

  describe('generateDiagramResult', () => {
    it('returns source references for technical document generation', async () => {
      vi.spyOn(llmModule, 'generateTechnicalDiagramWithLLM').mockResolvedValue({
        mermaid: '```mermaid\nflowchart LR\nAPI --> DB\n```',
        sourceReferences: [{ nodeId: 'API', sectionId: 'section-1' }],
      });

      const result = await generateDiagramResult({
        text: '# Architecture\nThe API writes to Postgres.',
        diagramType: 'auto',
        technicalIntent: 'architecture',
        documentContext: {
          kind: 'markdown',
          sections: [{
            id: 'section-1',
            title: 'Architecture',
            text: '# Architecture\nThe API writes to Postgres.',
            startLine: 1,
            endLine: 2,
            startOffset: 0,
            endOffset: 42,
          }],
        },
      });

      expect(result.mermaid).toContain('flowchart LR');
      expect(result.sourceReferences).toEqual([{ nodeId: 'API', sectionId: 'section-1' }]);
    });

    it('rejects unsupported flowchart note syntax and returns the deterministic fallback', async () => {
      vi.spyOn(llmModule, 'generateTechnicalDiagramWithLLM').mockResolvedValue({
        mermaid: 'flowchart LR\nAPI --> DB note right of DB Postgres',
        sourceReferences: [{ nodeId: 'API', sectionId: 'section-1' }],
      });
      const repairSpy = vi.spyOn(llmModule, 'fixMermaidWithLLM');

      const result = await generateDiagramResult({
        text: 'The API writes to Postgres.',
        diagramType: 'auto',
        documentContext: {
          kind: 'text',
          sections: [{
            id: 'section-1',
            title: 'Document',
            text: 'The API writes to Postgres.',
            startLine: 1,
            endLine: 1,
            startOffset: 0,
            endOffset: 27,
          }],
        },
      });

      expect(result.mermaid).toMatch(/flowchart TD/);
      expect(result.mermaid).not.toMatch(/note\s+(?:right|left|over)\s+of/i);
      expect(result.sourceReferences).toBeUndefined();
      expect(repairSpy).not.toHaveBeenCalled();
    });

    it.each(['note left of DB Postgres', 'note over DB Postgres'])(
      'rejects unsupported flowchart syntax %s', async (unsupportedNote) => {
        vi.spyOn(llmModule, 'generateTechnicalDiagramWithLLM').mockResolvedValue({
          mermaid: `flowchart LR\nAPI --> DB ${unsupportedNote}`,
        });
        const repairSpy = vi.spyOn(llmModule, 'fixMermaidWithLLM');

        const result = await generateDiagramResult({
          text: 'The API writes to Postgres.',
          diagramType: 'auto',
          documentContext: {
            kind: 'text',
            sections: [{ id: 'section-1', title: 'Document', text: 'The API writes to Postgres.', startLine: 1, endLine: 1, startOffset: 0, endOffset: 27 }],
          },
        });

        expect(result.mermaid).toMatch(/flowchart TD/);
        expect(result.mermaid).not.toMatch(/note\s+(?:(?:right|left)\s+of|over)\b/i);
        expect(repairSpy).not.toHaveBeenCalled();
      },
    );
  });

  it('falls back when LLM returns empty output', async () => {
    vi.spyOn(llmModule, 'generateDiagramWithLLM').mockResolvedValue('   ');

    const result = await generateDiagram({ text: 'Start\nNext', diagramType: 'flowchart' });

    expect(result).toMatch(/flowchart TD/);
    expect(result).toContain('-->');
  });

  it('falls back when LLM throws', async () => {
    vi.spyOn(llmModule, 'generateDiagramWithLLM').mockRejectedValue(new Error('API down'));

    const result = await generateDiagram({ text: 'Start\nNext', diagramType: 'flowchart' });

    expect(result).toMatch(/flowchart TD/);
    expect(result).toContain('-->');
  });

  it('selects a built-in type when auto mode falls back', async () => {
    vi.spyOn(llmModule, 'generateDiagramWithLLM').mockRejectedValue(new Error('API down'));

    const result = await generateDiagram({
      text: 'if user is admin, then grant access, else deny access',
      diagramType: 'auto',
    });

    expect(result).toContain('Yes -->');
    expect(result).toContain('No -->');
  });
});
