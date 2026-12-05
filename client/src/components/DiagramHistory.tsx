import { useState, useMemo } from 'react';
import {
  loadHistory,
  clearHistory,
  updateHistoryEntry,
  deleteHistoryEntry,
  type HistoryEntry,
} from '../utils/history';
import HistoryFilterBar from './HistoryFilterBar';
import HistoryCard from './HistoryCard';
import { createDiagramArchive, downloadBlob } from '../utils/diagramExports';

interface Props {
  onRestore: (entry: HistoryEntry) => void;
  refreshTrigger: number;
}

export default function DiagramHistory({ onRestore, refreshTrigger }: Props) {
  const [historyRefresh, setHistoryRefresh] = useState(0);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- deps force re-read from localStorage
  const history = useMemo(() => loadHistory(), [refreshTrigger, historyRefresh]);
  const [isOpen, setIsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedType, setSelectedType] = useState<string>('all');
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [exportIds, setExportIds] = useState<string[]>([]);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);

  const handleClearAll = () => {
    if (confirm('Are you sure you want to clear your entire diagram history?')) {
      clearHistory();
      setHistoryRefresh(k => k + 1);
      setIsOpen(false);
    }
  };

  const handleUpdateTitle = (id: string, title: string) => {
    updateHistoryEntry(id, { title: title.trim() || undefined });
    setHistoryRefresh(k => k + 1);
  };

  const handleDelete = (id: string) => {
    deleteHistoryEntry(id);
    setHistoryRefresh(k => k + 1);
  };

  const toggleCompare = (id: string) => {
    setCompareIds((current) => {
      if (current.includes(id)) return current.filter((item) => item !== id);
      return [...current, id].slice(-2);
    });
  };

  const compareEntries = compareIds
    .map((id) => history.find((entry) => entry.id === id))
    .filter((entry): entry is HistoryEntry => Boolean(entry));
  const exportEntries = exportIds
    .map((id) => history.find((entry) => entry.id === id))
    .filter((entry): entry is HistoryEntry => Boolean(entry));

  const toggleExport = (id: string) => {
    setExportIds((current) => current.includes(id)
      ? current.filter((item) => item !== id)
      : [...current, id]);
  };

  const handleBatchExport = async () => {
    if (exportEntries.length === 0 || exporting) return;
    setExporting(true);
    setExportError(null);
    try {
      const archive = await createDiagramArchive(exportEntries);
      downloadBlob(archive, 'diagram-batch-export.zip');
    } catch (error) {
      setExportError(error instanceof Error ? error.message : 'Could not create the batch export.');
    } finally {
      setExporting(false);
    }
  };

  const availableTypes = useMemo(() => {
    const types = new Set<string>();
    history.forEach((item) => {
      if (item.diagramType) types.add(item.diagramType);
    });
    return Array.from(types);
  }, [history]);

  const filteredHistory = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return history.filter((entry) => {
      if (selectedType !== 'all' && entry.diagramType !== selectedType) {
        return false;
      }
      if (!query) return true;

      return (
        entry.title?.toLowerCase().includes(query) ||
        entry.diagramType?.toLowerCase().includes(query) ||
        entry.sourceText?.toLowerCase().includes(query) ||
        entry.refinementInstruction?.toLowerCase().includes(query) ||
        entry.theme?.toLowerCase().includes(query) ||
        entry.direction?.toLowerCase().includes(query) ||
        entry.mermaid?.toLowerCase().includes(query)
      );
    });
  }, [history, searchQuery, selectedType]);

  if (history.length === 0) return null;

  return (
    <div className="diagram-history-container">
      <div className="history-header-row">
        <button
          type="button"
          className="history-toggle-btn"
          onClick={() => setIsOpen((prev) => !prev)}
          aria-expanded={isOpen}
          aria-controls="history-content-area"
        >
          <span className="history-toggle-arrow">{isOpen ? '▼' : '▶'}</span>
          <span className="history-toggle-title">
            Diagram History <span className="history-count-badge">{history.length}</span>
          </span>
        </button>

        {isOpen && (
          <div className="history-header-actions">
            <button
              type="button"
              onClick={handleClearAll}
              className="secondary-btn-xs history-clear-btn"
              aria-label="Clear diagram history"
            >
              Clear All History
            </button>
          </div>
        )}
      </div>

      {isOpen && (
        <div id="history-content-area" className="history-content-body">
          {compareEntries.length > 0 && (
            <div style={{ marginBottom: '1rem', padding: '1rem', border: '1px solid var(--card-border)', borderRadius: '12px', background: 'var(--card-bg)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
                <strong>Compare versions</strong>
                <button type="button" className="secondary-btn-xs" onClick={() => setCompareIds([])}>Clear comparison</button>
              </div>
              {compareEntries.length < 2 ? (
                <p style={{ color: 'var(--text-secondary)', fontSize: '0.85rem' }}>Select one more history entry to compare.</p>
              ) : (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '0.75rem' }}>
                  {compareEntries.map((entry) => (
                    <div key={entry.id}>
                      <div style={{ fontSize: '0.8rem', fontWeight: 700, marginBottom: '0.35rem' }}>{entry.title || `${entry.diagramType} diagram`}</div>
                      <pre style={{ maxHeight: '320px', overflow: 'auto', whiteSpace: 'pre-wrap', margin: 0, padding: '0.75rem', borderRadius: '8px', background: 'rgba(15,23,42,0.55)', color: 'var(--text-primary)', fontSize: '0.78rem' }}>{entry.mermaid}</pre>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
          <div className="history-export-toolbar">
            <span>{exportEntries.length} selected for batch export</span>
            <button
              type="button"
              className="secondary-btn-xs"
              onClick={() => setExportIds(history.map((entry) => entry.id))}
            >
              Select all
            </button>
            <button type="button" className="secondary-btn-xs" onClick={() => setExportIds([])}>
              Clear
            </button>
            <button
              type="button"
              className="primary-btn-sm"
              onClick={handleBatchExport}
              disabled={exportEntries.length === 0 || exporting}
            >
              {exporting ? 'Preparing…' : 'Export selected'}
            </button>
          </div>
          {exportError && <p className="usage-dashboard-error" role="alert">{exportError}</p>}
          <HistoryFilterBar
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            selectedType={selectedType}
            onTypeSelect={setSelectedType}
            availableTypes={availableTypes}
            totalCount={history.length}
            filteredCount={filteredHistory.length}
            onResetFilters={() => {
              setSearchQuery('');
              setSelectedType('all');
            }}
          />

          {filteredHistory.length === 0 ? (
            <div className="history-empty-filter">
              <p>No diagram history matches your current filters.</p>
            </div>
          ) : (
            <div className="history-list-grid">
              {filteredHistory.map((entry) => (
                <HistoryCard
                  key={entry.id}
                  entry={entry}
                  onRestore={onRestore}
                  onUpdateTitle={handleUpdateTitle}
                  onDelete={handleDelete}
                  compareSelected={compareIds.includes(entry.id)}
                  onToggleCompare={toggleCompare}
                  exportSelected={exportIds.includes(entry.id)}
                  onToggleExport={toggleExport}
                />
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
