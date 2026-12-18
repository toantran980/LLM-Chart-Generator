import './App.css';
import './mermaid-overrides.css';
import { lazy, Suspense, useState, useRef, useEffect, useCallback, useMemo } from 'react';
import useSelection from './hooks/useSelection';
import { postDiagram, postRefine, fetchSharedDiagram } from './utils/api';
import { moveCaretToEnd } from './utils/dom';
import EditorArea from './components/EditorArea';
import Controls from './components/Controls';
import RefineBar from './components/RefineBar';
import Result from './components/Result';
import DiagramHistory from './components/DiagramHistory';
import UsageDashboard from './components/UsageDashboard';
import TemplateLibrary, { type DiagramTemplate } from './components/TemplateLibrary';
import TechnicalDocumentPanel from './components/TechnicalDocumentPanel';
import TechnicalDocumentTraceability from './components/TechnicalDocumentTraceability';
import { saveHistoryEntry, type HistoryEntry } from './utils/history';
import { useBackendHealth } from './hooks/useBackendHealth';
import { normalizeFlowchartDirection } from './utils/diagram';
import { loadSavedTheme, saveTheme } from './utils/themeStorage';
import { logError, logWarn } from './utils/logger';
import { getDocumentKind, parseDocumentContext } from './utils/documentStructure';
import { findSourceReferenceForNode } from './utils/traceability';

import type {
  DiagramSourceReference,
  DiagramTypeOption,
  DocumentContext,
  TechnicalDiagramIntent,
} from '@shared/types';

const PDFViewer = lazy(() => import('./PDFViewer'));

/**
 * Main application component definition
 * Handles text input, file upload, text highlighting, diagram generation requests,
 * and rendering the resulting mermaid diagram.
 */
export default function App() {
  const [darkMode, setDarkMode] = useState(true);
  const [text, setText] = useState<string>('');
  const [diagramType, setDiagramType] = useState<DiagramTypeOption>('auto');
  const direction = 'auto';
  const [theme, setTheme] = useState<string>(() => loadSavedTheme(logWarn) ?? 'base');
  const [mermaid, setMermaid] = useState<string>('');
  const [diagramTitle, setDiagramTitle] = useState<string>('');
  const [historyRefresh, setHistoryRefresh] = useState(0);
  const fallbackMode = useBackendHealth();
  const [loadingFull, setLoadingFull] = useState(false);
  const [loadingSelection, setLoadingSelection] = useState(false);
  const [loadingRefine, setLoadingRefine] = useState(false);
  const [requestError, setRequestError] = useState<string | null>(null);
  const [failedDiagramRequest, setFailedDiagramRequest] = useState<{ payload: { text: string; diagramType: DiagramTypeOption; direction?: string }; which: 'full' | 'selection' } | null>(null);
  const [uploadedFile, setUploadedFile] = useState<File | null>(null);
  const [showUsageDashboard, setShowUsageDashboard] = useState(false);
  const [showTemplateLibrary, setShowTemplateLibrary] = useState(false);
  const [technicalDocumentMode, setTechnicalDocumentMode] = useState(false);
  const [technicalIntent, setTechnicalIntent] = useState<TechnicalDiagramIntent>('system');
  const [documentKind, setDocumentKind] = useState<DocumentContext['kind']>('text');
  const [sourceReferences, setSourceReferences] = useState<DiagramSourceReference[]>([]);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const editableRef = useRef<HTMLDivElement>(null);
  const selection = useSelection(editableRef);
  const { cachedSelection, showColorPicker, colorPickerPos, applyHighlight, removeHighlights, hasSelectionOrHighlights, closePicker } = selection;

  // Keep contentEditable and text state in sync on mount and when text changes
  useEffect(() => {
    if (editableRef.current && editableRef.current.innerText !== text) {
      editableRef.current.innerText = text;
      if (text) {
        moveCaretToEnd(editableRef.current);
      }
    }
  }, [text]);

  // Dark mode side effects
  useEffect(() => {
    document.body.classList.toggle('dark-mode', darkMode);
  }, [darkMode]);

  // Persist theme choice across sessions
  useEffect(() => {
    saveTheme(theme, logWarn);
  }, [theme]);

  // Check for shared diagram in URL (?share=<id>)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const shareId = params.get('share');
    if (shareId) {
      fetchSharedDiagram(shareId)
        .then((data) => {
          if (data?.mermaid) {
            setMermaid(data.mermaid);
            setDiagramTitle(data.title || '');
            if (data.diagramType) setDiagramType(data.diagramType);
            if (data.theme) setTheme(data.theme);
            if (data.sourceText) setText(data.sourceText);
            saveHistoryEntry({
              id: data.id,
              title: data.title || undefined,
              mermaid: data.mermaid,
              diagramType: data.diagramType,
              direction: data.direction || undefined,
              theme: data.theme || undefined,
              sourceText: data.sourceText || undefined,
            });
            setHistoryRefresh((prev) => prev + 1);
          }
        })
        .catch((err) => {
          logError('Failed to load shared diagram', err);
          setRequestError('Shared diagram could not be loaded.');
        });
    }
  }, []);

  function handleFileLoaded(content: string, file: File) {
    setUploadedFile(file);
    setDocumentKind(getDocumentKind(file));
    if (file.type !== 'application/pdf') {
      setText(content);
    }
  }

  const documentContext = useMemo(() => {
    if (!technicalDocumentMode || !text.trim()) return null;
    const kind = documentKind === 'markdown' || /^#{1,6}\s+/m.test(text)
      ? 'markdown'
      : 'text';
    return parseDocumentContext(text, kind);
  }, [documentKind, technicalDocumentMode, text]);

  const requestDiagram = useCallback(async (payload: { text: string; diagramType: DiagramTypeOption; direction?: string }, which: 'full' | 'selection') => {
    const trimmedText = payload.text?.trim();
    if (!trimmedText) {
      setMermaid('');
      alert('Please enter or select some text to generate a diagram.');
      return;
    }
    const setLoading = which === 'full' ? setLoadingFull : setLoadingSelection;
    setLoading(true);
    setRequestError(null);
    setFailedDiagramRequest(null);
    try {
      const documentPayload = documentContext?.sections.length
        ? { ...payload, documentContext, technicalIntent }
        : payload;
      const data = await postDiagram({ ...documentPayload, text: trimmedText });
      if (data?.mermaid?.trim()) {
        const normalized = normalizeFlowchartDirection(data.mermaid);
        setMermaid(normalized);
        setSourceReferences(data.sourceReferences ?? []);
        setSelectedNodeId(null);
        saveHistoryEntry({
          title: diagramTitle.trim() || undefined,
          mermaid: normalized,
          diagramType: payload.diagramType,
          direction: payload.direction || direction,
          theme,
          sourceText: trimmedText,
          documentContext: documentContext ?? undefined,
          technicalIntent: documentContext ? technicalIntent : undefined,
          sourceReferences: data.sourceReferences ?? [],
        });
        setHistoryRefresh(prev => prev + 1);
      }
    } catch (err) {
      logError('Diagram generation error', err);
      setRequestError(err instanceof Error ? err.message : 'Unable to generate the diagram. Please try again.');
      setFailedDiagramRequest({ payload: { ...payload, text: trimmedText }, which });
    } finally {
      setLoading(false);
    }
  }, [direction, theme, diagramTitle, documentContext, technicalIntent]);

  const generateForSelection = useCallback(() => {
    // Check for active browser selection first (the most 'live' action)
    const activeSelection = window.getSelection()?.toString().trim();

    // Fallback to cached selection from the hook
    const selectionToUse = activeSelection || cachedSelection;

    let highlightedText = '';
    if (!selectionToUse && editableRef.current) {
      // Only then look for manual color highlights
      const highlights = Array.from(editableRef.current.querySelectorAll('span.highlighted-text'));
      highlights.sort((a, b) => {
        if (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_PRECEDING) return 1;
        if (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING) return -1;
        return 0;
      });
      highlightedText = highlights
        .map((el) => (el as HTMLElement).innerText.trim())
        .filter(Boolean)
        .join('\n');
    }

    const payload = { text: selectionToUse || highlightedText || text, diagramType, direction };
    requestDiagram(payload, 'selection');
  }, [cachedSelection, text, direction, diagramType, requestDiagram]);

  function handleColorPick(color: string) {
    applyHighlight(color);
    closePicker();
  }

  useEffect(() => {
    const handleShortcut = (event: KeyboardEvent) => {
      const modifier = event.ctrlKey || event.metaKey;

      if (modifier && event.shiftKey && event.key === 'Enter') {
        event.preventDefault();
        generateForSelection();
        return;
      }

      if (modifier && event.key === 'Enter') {
        event.preventDefault();
        const latestText = editableRef.current ? editableRef.current.innerText : text;
        requestDiagram({ text: latestText, diagramType, direction }, 'full');
      }
    };

    window.addEventListener('keydown', handleShortcut);
    return () => window.removeEventListener('keydown', handleShortcut);
  }, [text, diagramType, direction, requestDiagram, generateForSelection]);

  async function refineDiagram(instruction: string) {
    if (!mermaid) return;
    setLoadingRefine(true);
    setRequestError(null);
    try {
      const reference = findSourceReferenceForNode(sourceReferences, selectedNodeId);
      const section = reference
        ? documentContext?.sections.find((item) => item.id === reference.sectionId)
        : undefined;
      const sourceContext = section
        ? `${section.title} (lines ${section.startLine}-${section.endLine})\n${reference?.excerpt || section.text}`
        : undefined;
      const data = await postRefine({
        currentDiagram: mermaid,
        instruction,
        diagramType,
        selectedNodeId: selectedNodeId ?? undefined,
        sourceContext,
      });
      if (data?.mermaid?.trim()) {
        setMermaid(data.mermaid);
        const retainedReferences = sourceReferences.filter((item) => data.mermaid.includes(item.nodeId));
        setSourceReferences(retainedReferences);
        setSelectedNodeId(null);
        saveHistoryEntry({
          title: diagramTitle.trim() || undefined,
          mermaid: data.mermaid,
          diagramType,
          direction,
          theme,
          sourceText: text,
          refinementInstruction: instruction,
          documentContext: documentContext ?? undefined,
          technicalIntent: documentContext ? technicalIntent : undefined,
          sourceReferences: retainedReferences,
        });
        setHistoryRefresh(prev => prev + 1);
      }
    } catch (err) {
      logError('Diagram refine error', err);
      setRequestError(err instanceof Error ? err.message : 'Unable to refine the diagram. Please try again.');
    } finally {
      setLoadingRefine(false);
    }
  }

  const handleRestoreHistory = (entry: HistoryEntry) => {
    setMermaid(entry.mermaid);
    setDiagramTitle(entry.title || '');
    setDiagramType(entry.diagramType);
    if (entry.theme) {
      setTheme(entry.theme);
    }
    if (entry.sourceText !== undefined) {
      setText(entry.sourceText);
    }
    setTechnicalDocumentMode(Boolean(entry.documentContext));
    setTechnicalIntent(entry.technicalIntent ?? 'system');
    setDocumentKind(entry.documentContext?.kind ?? 'text');
    setSourceReferences(entry.sourceReferences ?? []);
    setSelectedNodeId(null);
  };

  return (
    <div className="app">
      <header aria-labelledby="app-title" className="app-header">
        <div className="header-text">
          <h1 id="app-title">LLM Chart Generator</h1>
          <p className="main-subheading">
            Transform your text into beautiful diagrams using AI.
            {fallbackMode && <span style={{ color: '#f59e0b', fontWeight: 'bold' }}> (Local Parser)</span>}
          </p>
        </div>
        <div style={{ display: 'flex', gap: '0.5rem' }}>
          <button
            type="button"
            className="mode-toggle-btn"
            onClick={() => setShowTemplateLibrary((current) => !current)}
            aria-expanded={showTemplateLibrary}
          >
            🧩 Templates
          </button>
          <button
            type="button"
            className="mode-toggle-btn"
            onClick={() => setShowUsageDashboard((current) => !current)}
            aria-expanded={showUsageDashboard}
          >
            📊 Usage
          </button>
          <button className="mode-toggle-btn" onClick={() => setDarkMode(!darkMode)} aria-pressed={darkMode}>
            {darkMode ? '☀️ Light' : '🌙 Dark'}
          </button>
        </div>
      </header>

      {showUsageDashboard && <UsageDashboard />}
      {showTemplateLibrary && (
        <TemplateLibrary
          onClose={() => setShowTemplateLibrary(false)}
          onUseTemplate={(template: DiagramTemplate) => {
            setMermaid(template.mermaid);
            setDiagramType(template.diagramType);
            setDiagramTitle(template.title);
            setSourceReferences([]);
            setSelectedNodeId(null);
            saveHistoryEntry({
              title: template.title,
              mermaid: template.mermaid,
              diagramType: template.diagramType,
              direction,
              theme,
              sourceText: text,
            });
            setShowTemplateLibrary(false);
            setHistoryRefresh((current) => current + 1);
          }}
        />
      )}

      {uploadedFile && uploadedFile.type === 'application/pdf' ? (
        <Suspense fallback={<div className="pdf-loading-state" role="status">Loading PDF viewer…</div>}>
          <PDFViewer
            file={uploadedFile}
            onClose={() => setUploadedFile(null)}
            requestDiagram={requestDiagram}
            diagramType={diagramType}
          />
        </Suspense>
      ) : (
        <section className="section-top" aria-label="Diagram input tools">
          <div className="editor-container">
            <label className="small-section">Source Content</label>
            <EditorArea
              editableRef={editableRef}
              text={text}
              setText={setText}
              uploadedFile={uploadedFile}
              showColorPicker={showColorPicker}
              colorPickerPos={colorPickerPos}
              onColorPick={handleColorPick}
              removeHighlights={removeHighlights}
            />
            <TechnicalDocumentPanel
              enabled={technicalDocumentMode}
              intent={technicalIntent}
              onEnabledChange={(enabled) => {
                setTechnicalDocumentMode(enabled);
                setSelectedNodeId(null);
              }}
              onIntentChange={setTechnicalIntent}
            />
          </div>

          <Controls
            diagramType={diagramType}
            setDiagramType={setDiagramType}
            onGenerateFull={() => {
              const latestText = editableRef.current ? editableRef.current.innerText : text;
              requestDiagram({ text: latestText, diagramType, direction }, 'full');
            }}
            onGenerateSelection={generateForSelection}
            loadingFull={loadingFull}
            loadingSelection={loadingSelection}
            hasSelectionOrHighlights={hasSelectionOrHighlights}
            onFileLoaded={handleFileLoaded}
          />
        </section>
      )}

      {mermaid && <RefineBar onRefine={refineDiagram} loading={loadingRefine} />}
      {requestError && (
        <div className="request-error" role="alert">
          <span>Unable to complete that request: {requestError}</span>
          {failedDiagramRequest && (
            <button
              type="button"
              className="secondary-btn-xs"
              onClick={() => requestDiagram(failedDiagramRequest.payload, failedDiagramRequest.which)}
            >
              Retry
            </button>
          )}
          <button type="button" className="request-error-dismiss" onClick={() => setRequestError(null)} aria-label="Dismiss error">×</button>
        </div>
      )}
      <Result
        mermaid={mermaid}
        setMermaid={setMermaid}
        theme={theme}
        setTheme={setTheme}
        diagramType={diagramType}
        sourceText={text}
        title={diagramTitle}
        onTitleChange={setDiagramTitle}
        onNodeClick={technicalDocumentMode ? setSelectedNodeId : undefined}
      />
      {technicalDocumentMode && documentContext && mermaid && (
        <TechnicalDocumentTraceability
          documentContext={documentContext}
          sourceReferences={sourceReferences}
          selectedNodeId={selectedNodeId}
        />
      )}
      <DiagramHistory
        refreshTrigger={historyRefresh}
        onRestore={handleRestoreHistory}
      />
    </div>
  );
}

