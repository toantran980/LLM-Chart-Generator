import { describe, expect, it } from 'vitest';
import { getDocumentKind, parseDocumentContext } from '../utils/documentStructure';

describe('parseDocumentContext', () => {
  it('preserves Markdown headings and source line ranges', () => {
    const source = [
      '# Architecture',
      'The client calls the API.',
      '',
      '## Data',
      'The API writes to Postgres.',
    ].join('\n');
    const context = parseDocumentContext(source, 'markdown');

    expect(context.sections).toHaveLength(2);
    expect(context.sections[0]).toMatchObject({
      id: 'section-1',
      title: 'Architecture',
      startLine: 1,
      endLine: 3,
      startOffset: 0,
      endOffset: source.indexOf('## Data'),
    });
    expect(context.sections[1]).toMatchObject({
      id: 'section-2',
      title: 'Data',
      startLine: 4,
      endLine: 5,
      startOffset: source.indexOf('## Data'),
      endOffset: source.length,
    });
  });

  it('creates one source section for plain text', () => {
    const context = parseDocumentContext('First line\nSecond line', 'text');

    expect(context.sections).toEqual([{
      id: 'section-1',
      title: 'Document',
      text: 'First line\nSecond line',
      startLine: 1,
      endLine: 2,
      startOffset: 0,
      endOffset: 22,
    }]);
  });

  it('normalizes CRLF and keeps offsets aligned to normalized text', () => {
    const context = parseDocumentContext('# A\r\nOne\r\n## B\r\nTwo', 'markdown');

    expect(context.sections.map(({ startOffset, endOffset }) => [startOffset, endOffset])).toEqual([[0, 8], [8, 16]]);
  });

  it('detects Markdown files while keeping other supported files in plain-text mode', () => {
    expect(getDocumentKind({ name: 'README.MD' } as File)).toBe('markdown');
    expect(getDocumentKind({ name: 'design.txt' } as File)).toBe('text');
  });

  it('caps section count while retaining the source range of the remaining content', () => {
    const source = Array.from({ length: 105 }, (_, index) => `# Section ${index + 1}\nContent ${index + 1}`).join('\n');
    const context = parseDocumentContext(source, 'markdown');

    expect(context.sections).toHaveLength(100);
    expect(context.sections[99]).toMatchObject({
      id: 'section-100',
      title: 'Remaining document',
      startOffset: source.indexOf('# Section 100'),
      endOffset: source.length,
    });
  });
});
