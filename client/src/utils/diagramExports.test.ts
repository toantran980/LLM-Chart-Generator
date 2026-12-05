import { describe, expect, it } from 'vitest';
import { createLatexDocument, escapeLatex } from './diagramExports';

describe('diagram export helpers', () => {
  it('escapes LaTeX special characters in captions', () => {
    expect(escapeLatex('A & B_50%')).toBe('A \\& B\\_50\\%');
  });

  it('creates a LaTeX document that includes the matching SVG asset', () => {
    const source = createLatexDocument('Project flow', 'project-flow');
    expect(source).toContain('\\section*{Project flow}');
    expect(source).toContain('\\includesvg[width=\\linewidth,inkscapearea=page]{project-flow}');
  });

  it('omits an empty caption', () => {
    expect(createLatexDocument('', 'diagram')).not.toContain('\\section*');
  });
});
