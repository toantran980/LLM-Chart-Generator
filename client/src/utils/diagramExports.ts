import JSZip from 'jszip';

export interface ExportableDiagram {
  id: string;
  title?: string;
  mermaid: string;
  diagramType: string;
  theme?: string;
}

export function escapeLatex(value: string): string {
  return value.replace(/[&%$#_{}~^\\]/g, (character) => {
    const replacements: Record<string, string> = {
      '&': '\\&',
      '%': '\\%',
      '$': '\\$',
      '#': '\\#',
      '_': '\\_',
      '{': '\\{',
      '}': '\\}',
      '~': '\\textasciitilde{}',
      '^': '\\textasciicircum{}',
      '\\': '\\textbackslash{}',
    };
    return replacements[character];
  });
}

export function createLatexDocument(title: string, svgFilename: string): string {
  const caption = title.trim();
  return [
    '\\documentclass{article}',
    '\\usepackage[inkscapelatex=false]{svg}',
    '\\usepackage[margin=1in]{geometry}',
    '\\begin{document}',
    ...(caption ? [`\\section*{${escapeLatex(caption)}}`] : []),
    '\\begin{center}',
    `\\includesvg[width=\\linewidth,inkscapearea=page]{${svgFilename.replace(/[^A-Za-z0-9_-]/g, '')}}`,
    '\\end{center}',
    '\\end{document}',
    '',
  ].join('\n');
}

function safeFilename(value: string): string {
  return value
    .normalize('NFKD')
    .replace(/[^\w-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60) || 'diagram';
}

async function renderSvg(code: string, theme: string, id: string): Promise<string> {
  const { default: mermaid } = await import('mermaid');
  const allowedThemes = new Set(['base', 'default', 'dark', 'forest', 'neutral']);
  mermaid.initialize({
    startOnLoad: false,
    securityLevel: 'strict',
    theme: allowedThemes.has(theme) ? theme as 'base' | 'default' | 'dark' | 'forest' | 'neutral' : 'base',
  });
  const rendered = await mermaid.render(id, code);
  return rendered.svg;
}

export async function createDiagramArchive(entries: ExportableDiagram[]): Promise<Blob> {
  const zip = new JSZip();
  const usedNames = new Set<string>();

  for (const [index, entry] of entries.entries()) {
    const base = safeFilename(entry.title || `${entry.diagramType}-${index + 1}`);
    let filename = base;
    let suffix = 2;
    while (usedNames.has(filename.toLowerCase())) {
      filename = `${base}-${suffix++}`;
    }
    usedNames.add(filename.toLowerCase());

    const svg = await renderSvg(entry.mermaid, entry.theme || 'base', `batch-${index}-${crypto.randomUUID()}`);
    zip.file(`${filename}.svg`, svg);
    zip.file(`${filename}.mmd`, entry.mermaid);
    zip.file(`${filename}.tex`, createLatexDocument(entry.title || '', filename));
  }

  return zip.generateAsync({ type: 'blob' });
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
