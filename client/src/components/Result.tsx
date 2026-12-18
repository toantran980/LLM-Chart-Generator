import { useRef, useState } from 'react';
import Mermaid from '../Mermaid';
import CodeEditor from './CodeEditor';
import { extractMermaidCode } from '../utils/mermaid';
import type { DiagramTypeOption } from '@shared/types';
import { postDescribe, postFix, postRefine, postShareDiagram } from '../utils/api';
import { normalizeFlowchartDirection } from '../utils/diagram';
import { logError } from '../utils/logger';
import { createDiagramArchive, downloadBlob } from '../utils/diagramExports';

interface Props {
  mermaid: string;
  setMermaid: (val: string) => void;
  theme?: string;
  setTheme?: (theme: string) => void;
  diagramType?: DiagramTypeOption;
  sourceText?: string;
  title?: string;
  onTitleChange?: (title: string) => void;
  onNodeClick?: (nodeId: string) => void;
}

function toSvgDataUrl(svgData: string): string {
  const bytes = new TextEncoder().encode(svgData);
  const binary = Array.from(bytes, (byte) => String.fromCharCode(byte)).join('');
  return `data:image/svg+xml;base64,${btoa(binary)}`;
}

function downloadUrl(url: string, filename: string): void {
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
}

function DiagramWithFix({
  code,
  theme,
  onFixed,
  onNodeClick,
}: {
  code: string;
  theme: string;
  onFixed: (mermaid: string) => void;
  onNodeClick?: (nodeId: string) => void;
}) {
  const [fixing, setFixing] = useState(false);
  const [fixError, setFixError] = useState<string | null>(null);
  const [attemptedFix, setAttemptedFix] = useState(false);

  const handleAutoFix = async (err: Error) => {
    if (attemptedFix) return;
    setAttemptedFix(true);
    setFixing(true);
    setFixError(null);

    try {
      const payload = { mermaid: code, error: err.message || 'Unknown Mermaid render error' };
      const data = await postFix(payload);
      if (data?.mermaid?.trim()) {
        onFixed(data.mermaid);
      } else {
        setFixError(data?.error || 'Auto-fix returned no Mermaid code.');
      }
    } catch (fixErr) {
      logError('Auto-fix failed', fixErr);
      setFixError('Auto-fix failed. Please inspect the Mermaid code manually.');
    } finally {
      setFixing(false);
    }
  };

  const retryAutoFix = () => {
    setAttemptedFix(false);
    setFixError(null);
    handleAutoFix(new Error(fixError || 'Retrying Mermaid auto-fix'));
  };

  const simplifyDiagram = async () => {
    setFixing(true);
    setFixError(null);
    try {
      const data = await postRefine({
        currentDiagram: code,
        instruction: 'Simplify this diagram, remove redundant nodes, and keep the main flow clear.',
        diagramType: 'auto',
      });
      if (data?.mermaid?.trim()) onFixed(data.mermaid);
      else setFixError('Simplify recovery returned no Mermaid code.');
    } catch (simplifyErr) {
      logError('Simplify recovery failed', simplifyErr);
      setFixError('Could not simplify the diagram.');
    } finally {
      setFixing(false);
    }
  };

  const changeDirection = () => {
    onFixed(normalizeFlowchartDirection(code, true));
  };

  return (
    <>
      <Mermaid chart={code} theme={theme} onError={handleAutoFix} onNodeClick={onNodeClick} />
      {fixing && (
        <div className="fix-status" style={{ marginTop: '0.75rem', color: 'var(--accent-primary)', fontSize: '0.95rem' }}>
          🔧 Attempting to auto-fix rendering issues...
        </div>
      )}
      {fixError && (
        <div className="fix-error" style={{ marginTop: '0.75rem', color: '#b91c1c', fontSize: '0.95rem', display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
          <span>⚠️ {fixError}</span>
          <button type="button" onClick={retryAutoFix} className="secondary-btn-xs" style={{ padding: '0.35rem 0.65rem', borderRadius: '8px' }}>
            Retry Auto-Fix
          </button>
          <button type="button" onClick={simplifyDiagram} className="secondary-btn-xs" style={{ padding: '0.35rem 0.65rem', borderRadius: '8px' }}>
            Simplify
          </button>
          <button type="button" onClick={changeDirection} className="secondary-btn-xs" style={{ padding: '0.35rem 0.65rem', borderRadius: '8px' }}>
            Change Direction
          </button>
        </div>
      )}
    </>
  );
}

export default function Result({
  mermaid,
  setMermaid,
  theme: propTheme,
  setTheme: propSetTheme,
  diagramType,
  sourceText,
  title: controlledTitle,
  onTitleChange,
  onNodeClick,
}: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [copied, setCopied] = useState(false);
  const [internalTheme, setInternalTheme] = useState('base');
  const theme = propTheme ?? internalTheme;
  const setTheme = propSetTheme ?? setInternalTheme;
  const [showCode, setShowCode] = useState(false);
  const [description, setDescription] = useState('');
  const [loadingDesc, setLoadingDesc] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [sharedUrl, setSharedUrl] = useState<string | null>(null);
  const [localTitle, setLocalTitle] = useState('');
  const [exportError, setExportError] = useState<string | null>(null);
  const [exportingLatex, setExportingLatex] = useState(false);
  const title = controlledTitle ?? localTitle;

  const updateTitle = (value: string) => {
    if (onTitleChange) onTitleChange(value);
    else setLocalTitle(value);
  };

  if (!mermaid) return null;
  const code = extractMermaidCode(mermaid);

  const getRenderedSvg = () => containerRef.current?.querySelector('svg') ?? null;

  const serializeRenderedSvg = (svg = getRenderedSvg()) => {
    return svg ? new XMLSerializer().serializeToString(svg) : null;
  };

  const getExportSvg = () => {
    const svg = getRenderedSvg();
    const svgData = serializeRenderedSvg(svg);
    if (!svgData) return null;
    if (!title.trim()) return svgData;
    const document = new DOMParser().parseFromString(svgData, 'image/svg+xml');
    const svgElement = document.documentElement;
    const existingTitle = svgElement.querySelector(':scope > title');
    if (existingTitle) existingTitle.remove();
    const titleElement = document.createElementNS('http://www.w3.org/2000/svg', 'title');
    titleElement.textContent = title.trim();
    svgElement.insertBefore(titleElement, svgElement.firstChild);
    svgElement.setAttribute('aria-label', title.trim());
    return new XMLSerializer().serializeToString(svgElement);
  };

  const handleShare = async () => {
    setSharing(true);
    try {
      const record = await postShareDiagram({
        mermaid: code,
        diagramType: diagramType || 'flowchart',
        direction: 'auto',
        theme,
        sourceText,
        title: title.trim() || undefined,
      });
      const url = `${window.location.origin}${window.location.pathname}?share=${encodeURIComponent(record.id)}`;
      await navigator.clipboard.writeText(url);
      setSharedUrl(url);
      setTimeout(() => setSharedUrl(null), 4000);
    } catch (err) {
      logError('Failed to share diagram', err);
      alert('Could not share diagram to cloud; keeping local copy.');
    } finally {
      setSharing(false);
    }
  };

  const handleCopy = () => {
    navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleCopySvg = () => {
    const svgData = getExportSvg();
    if (!svgData) return;
    navigator.clipboard.writeText(svgData);
  };

  const handleCopyEmbed = () => {
    const svgData = getExportSvg();
    if (!svgData) return;
    const embedCode = `<img src="${toSvgDataUrl(svgData)}" alt="Diagram" />`;
    navigator.clipboard.writeText(embedCode);
  };

  const handleDownloadSVG = () => {
    const svgData = getExportSvg();
    if (!svgData) return;
    const svgBlob = new Blob([svgData], { type: 'image/svg+xml;charset=utf-8' });
    const svgUrl = URL.createObjectURL(svgBlob);
    downloadUrl(svgUrl, `chart-${Date.now()}.svg`);
    window.setTimeout(() => URL.revokeObjectURL(svgUrl), 1000);
  };

  const handleDownloadPNG = () => {
    const svg = getRenderedSvg();
    if (!svg) return;

    const svgData = getExportSvg();
    if (!svgData) return;
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    const img = new Image();

    const svgRect = svg.getBoundingClientRect();
    canvas.width = svgRect.width * 2;
    canvas.height = svgRect.height * 2;

    img.onload = () => {
      if (ctx) {
        ctx.fillStyle = 'white';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const pngUrl = canvas.toDataURL('image/png');
        downloadUrl(pngUrl, `chart-${Date.now()}.png`);
      }
    };
    img.src = toSvgDataUrl(svgData);
  };

  const handlePrintPDF = () => {
    const svgData = getExportSvg();
    if (!svgData) return;

    const printWindow = window.open('', '_blank');
    if (!printWindow) {
      setExportError('Allow pop-ups to open the PDF print dialog.');
      return;
    }

    const printDocument = printWindow.document;
    printDocument.open();
    printDocument.write('<!doctype html><html><head><meta charset="utf-8"><title>Diagram PDF</title><style>@page{size:auto;margin:12mm}body{margin:0;font:14px Arial,sans-serif;color:#111}.page{height:95vh;display:flex;flex-direction:column;align-items:center;justify-content:center;break-inside:avoid}h1{font-size:20px;margin:0 0 16px}svg{display:block;width:auto;height:auto;max-width:100%;max-height:85vh}</style></head><body><main class="page"></main></body></html>');
    printDocument.close();
    printDocument.title = title.trim() || 'Diagram';
    const main = printDocument.querySelector('main');
    const svgDocument = new DOMParser().parseFromString(svgData, 'image/svg+xml');
    const svgElement = svgDocument.documentElement;
    if (!main || svgDocument.querySelector('parsererror') || svgElement.localName !== 'svg') {
      printWindow.close();
      setExportError('Could not prepare the diagram for PDF printing.');
      return;
    }
    if (title.trim()) {
      const heading = printDocument.createElement('h1');
      heading.textContent = title.trim();
      main.appendChild(heading);
    }
    main.appendChild(printDocument.importNode(svgElement, true));
    setExportError(null);
    printWindow.focus();
    printWindow.setTimeout(() => printWindow.print(), 250);
  };

  const handleDownloadLatexPackage = async () => {
    setExportingLatex(true);
    setExportError(null);
    try {
      const archive = await createDiagramArchive([{
        id: 'current-diagram',
        title: title.trim() || 'diagram',
        mermaid: code,
        diagramType: diagramType || 'flowchart',
        theme,
      }]);
      downloadBlob(archive, 'diagram-latex-package.zip');
    } catch (error) {
      setExportError(error instanceof Error ? error.message : 'Could not create the LaTeX package.');
    } finally {
      setExportingLatex(false);
    }
  };

  const handleDescribe = async () => {
    setLoadingDesc(true);
    try {
      const data = await postDescribe(code);
      if (data.description) {
        setDescription(data.description);
      } else if (data.error) {
        alert("Error: " + data.error);
      }
    } catch (err) {
      logError('PNG export failed', err);
      alert("Failed to describe diagram");
    } finally {
      setLoadingDesc(false);
    }
  };

  return (
    <section className="section-result">
      <div className="result-header">
        <label className="small-section" style={{ margin: 0 }}>Generated Diagram</label>
        <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
          Title
          <input
            type="text"
            value={title}
            onChange={(event) => updateTitle(event.target.value)}
            placeholder="Optional diagram title"
            aria-label="Optional diagram title"
            style={{ width: '180px', padding: '0.35rem 0.55rem', borderRadius: '8px', border: '1px solid var(--card-border)', background: 'var(--card-bg)', color: 'var(--text-primary)' }}
          />
        </label>
        <div className="theme-switcher">
          <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>Theme:</span>
          {['base', 'default', 'dark', 'forest', 'neutral'].map(t => (
            <button
              key={t}
              onClick={() => setTheme(t)}
              className="secondary-btn-xs"
              style={{
                padding: '0.2rem 0.5rem',
                fontSize: '0.75rem',
                borderColor: theme === t ? 'var(--accent-primary)' : 'var(--card-border)',
                background: theme === t ? 'rgba(99, 102, 241, 0.1)' : 'transparent'
              }}
            >
              {t}
            </button>
          ))}
        </div>
        <div className="result-actions">
          <button className="action-btn" onClick={handleDescribe} disabled={loadingDesc}>
            {loadingDesc ? <span className="spinner" style={{width:'12px',height:'12px',borderWidth:'2px'}}></span> : '🔍 Describe'}
          </button>
          <button className="action-btn" onClick={() => setShowCode(!showCode)} style={{ background: showCode ? 'rgba(99, 102, 241, 0.1)' : 'transparent', borderColor: showCode ? 'var(--accent-primary)' : 'var(--card-border)' }}>
            {showCode ? 'Hide Code' : 'Raw Code'}
          </button>
          <button className="action-btn" onClick={handleCopy}>
            {copied ? '✅ Copied' : '📋 Copy Code'}
          </button>
          <button className="action-btn" onClick={handleCopySvg}>
            {'</>'} Copy SVG
          </button>
          <button className="action-btn" onClick={handleCopyEmbed}>
            {'</>'} Embed
          </button>
          <button className="action-btn" onClick={handleDownloadSVG}>
            💾 SVG
          </button>
          <button className="action-btn" onClick={handleDownloadPNG}>
            🖼️ PNG
          </button>
          <button className="action-btn" onClick={handlePrintPDF}>
            📄 PDF
          </button>
          <button className="action-btn" onClick={handleDownloadLatexPackage} disabled={exportingLatex}>
            {exportingLatex ? 'Preparing LaTeX…' : 'LaTeX'}
          </button>
          <button className="action-btn" onClick={handleShare} disabled={sharing}>
            {sharing ? '⏳ Sharing...' : sharedUrl ? '✅ Link Copied!' : '🔗 Share'}
          </button>
        </div>
      </div>
      {exportError && <p className="usage-dashboard-error" role="alert">{exportError}</p>}
      <div ref={containerRef} style={{ width: '100%' }}>
        <DiagramWithFix key={code} code={code} theme={theme} onFixed={setMermaid} onNodeClick={onNodeClick} />
      </div>
      {showCode && (
          <CodeEditor key={code} code={code} onChange={setMermaid} />
      )}
      {description && (
        <div className="diagram-description" style={{ marginTop: '1rem', padding: '1rem', background: 'var(--card-bg)', border: '1px solid var(--accent-primary)', borderRadius: '8px', color: 'var(--text-primary)' }}>
          <div style={{ display: 'flex', borderBottom: 'none', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
            <h4 style={{ margin: 0, color: 'var(--accent-primary)' }}>✨ AI Description</h4>
            <button onClick={() => setDescription('')} style={{ background: 'none', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer' }}>&times;</button>
          </div>
          <p style={{ margin: 0, fontSize: '0.9rem', lineHeight: 1.5, whiteSpace: 'pre-wrap' }}>{description}</p>
        </div>
      )}
    </section>
  );
}


