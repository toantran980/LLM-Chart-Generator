import type { DocumentContext, DocumentSection } from '@shared/types';

const MAX_SECTIONS = 100;
const MAX_SECTION_LENGTH = 4_000;

function trimSection(section: DocumentSection): DocumentSection {
  return {
    ...section,
    text: section.text.slice(0, MAX_SECTION_LENGTH),
  };
}

export function parseDocumentContext(text: string, kind: DocumentContext['kind']): DocumentContext {
  const normalizedText = text.replace(/\r\n?/g, '\n');
  const lines = normalizedText.split('\n');
  if (lines.length === 0 || !normalizedText.trim()) {
    return { kind, sections: [] };
  }

  if (kind === 'text') {
    return {
      kind,
      sections: [trimSection({
        id: 'section-1',
        title: 'Document',
        text: normalizedText,
        startLine: 1,
        endLine: lines.length,
        startOffset: 0,
        endOffset: normalizedText.length,
      })],
    };
  }

  const sections: DocumentSection[] = [];
  let current: DocumentSection | null = null;
  let lineOffset = 0;

  lines.forEach((line, index) => {
    const currentLineOffset = lineOffset;
    lineOffset += line.length + 1;
    const heading = line.match(/^#{1,6}\s+(.+?)\s*#*\s*$/);
    if (heading) {
      if (current) {
        current.endLine = index;
        current.endOffset = currentLineOffset;
        sections.push(trimSection(current));
      }
      current = {
        id: `section-${sections.length + 1}`,
        title: heading[1].trim(),
        text: line,
        startLine: index + 1,
        endLine: index + 1,
        startOffset: currentLineOffset,
        endOffset: currentLineOffset + line.length,
      };
      return;
    }

    if (!current) {
      current = {
        id: 'section-1',
        title: 'Introduction',
        text: '',
        startLine: 1,
        endLine: 1,
        startOffset: 0,
        endOffset: 0,
      };
    }
    current.text += `${current.text ? '\n' : ''}${line}`;
    current.endLine = index + 1;
    current.endOffset = currentLineOffset + line.length;
  });

  if (current) {
    sections.push(trimSection(current));
  }

  if (sections.length <= MAX_SECTIONS) return { kind, sections };

  const retained = sections.slice(0, MAX_SECTIONS - 1);
  const remainder = sections.slice(MAX_SECTIONS - 1);
  retained.push(trimSection({
    id: `section-${MAX_SECTIONS}`,
    title: 'Remaining document',
    text: remainder.map((section) => section.text).join('\n\n'),
    startLine: remainder[0]?.startLine ?? 1,
    endLine: remainder.at(-1)?.endLine ?? lines.length,
    startOffset: remainder[0]?.startOffset ?? 0,
    endOffset: remainder.at(-1)?.endOffset ?? normalizedText.length,
  }));
  return { kind, sections: retained };
}

export function getDocumentKind(file?: File | null): DocumentContext['kind'] {
  return file?.name.toLowerCase().endsWith('.md') ? 'markdown' : 'text';
}
