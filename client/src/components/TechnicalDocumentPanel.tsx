import type { TechnicalDiagramIntent } from '@shared/types';

interface Props {
  enabled: boolean;
  intent: TechnicalDiagramIntent;
  onEnabledChange: (enabled: boolean) => void;
  onIntentChange: (intent: TechnicalDiagramIntent) => void;
}

const INTENT_LABELS: Record<TechnicalDiagramIntent, string> = {
  system: 'System overview',
  sequence: 'Sequence',
  architecture: 'Architecture',
  'data-model': 'Data model',
};

export default function TechnicalDocumentPanel({
  enabled,
  intent,
  onEnabledChange,
  onIntentChange,
}: Props) {
  return (
    <fieldset className="technical-document-panel">
      <legend>Technical document mode</legend>
      <label className="technical-document-toggle">
        <input
          type="checkbox"
          checked={enabled}
          onChange={(event) => onEnabledChange(event.target.checked)}
        />
        Generate from document structure
      </label>
      {enabled && (
        <label className="technical-document-intent">
          Diagram intent
          <select
            value={intent}
            onChange={(event) => onIntentChange(event.target.value as TechnicalDiagramIntent)}
          >
            {Object.entries(INTENT_LABELS).map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
        </label>
      )}
      <p>Uses headings and source ranges to keep diagrams grounded in the supplied document.</p>
    </fieldset>
  );
}
