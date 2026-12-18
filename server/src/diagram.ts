import { generateDiagramWithLLM, generateTechnicalDiagramWithLLM, refineDiagramWithLLM, fixMermaidWithLLM } from './llm';
import { fallbackDiagram, fallbackSelectDiagramType } from './fallback';
import { sanitizeMermaid } from './sanitize';
import type { DiagramGenerationResult, DiagramRequest, DiagramType, DiagramTypeOption } from '../../shared/types';
import { log } from './logger';
import { recordFallback, recordGenerationUsage } from './metrics';

function getErrorMessage(err: unknown): string {
  if (err && typeof err === 'object') {
    const response = (err as { response?: { data?: { error?: { message?: unknown } } } }).response;
    const providerMessage = response?.data?.error?.message;
    if (typeof providerMessage === 'string' && providerMessage.trim()) return providerMessage;
  }
  if (err instanceof Error) return err.message;
  return String(err);
}

export async function generateDiagram(req: DiagramRequest): Promise<string> {
  recordGenerationUsage(req.diagramType, req.direction);
  try {
    log('info', 'requesting diagram from LLM', { diagramType: req.diagramType });
    const raw = await generateDiagramWithLLM(req);
    if (!raw.trim()) {
      log('warn', 'LLM returned empty output, using fallback', { diagramType: req.diagramType });
      recordFallback();
      return fallbackForRequest(req);
    }

    const mermaid = sanitizeMermaid(raw);
    log('info', 'LLM successfully generated diagram', { diagramType: req.diagramType });
    return mermaid;
  } catch (err) {
    log('warn', 'LLM error, using fallback', { diagramType: req.diagramType, error: getErrorMessage(err) });
    recordFallback();
    return fallbackForRequest(req);
  }
}

export async function generateDiagramResult(req: DiagramRequest): Promise<DiagramGenerationResult> {
  if (!req.documentContext) {
    return { mermaid: await generateDiagram(req) };
  }

  recordGenerationUsage(req.diagramType, req.direction);
  try {
    const result = await generateTechnicalDiagramWithLLM(req);
    let mermaid = sanitizeMermaid(result.mermaid);
    const isFlowchart = /^\s*(?:flowchart|graph)\b/i.test(mermaid);
    if (isFlowchart && /\bnote\s+(?:(?:right|left)\s+of|over)\b/i.test(mermaid)) {
      throw new Error('Technical document flowchart contains unsupported note syntax');
    }
    const sectionIds = new Set(req.documentContext.sections.map((section) => section.id));
    const sourceReferences = result.sourceReferences?.filter((reference) =>
      sectionIds.has(reference.sectionId)
      && mermaid.includes(reference.nodeId)
    );
    return {
      mermaid,
      sourceReferences,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    log('warn', 'Technical document generation failed, using fallback', { error: msg });
    recordFallback();
    return { mermaid: fallbackForRequest(req) };
  }
}

function fallbackForRequest(req: DiagramRequest): string {
  const diagramType: DiagramType = req.diagramType === 'auto'
    ? fallbackSelectDiagramType(req.text)
    : req.diagramType;
  return fallbackDiagram({ ...req, diagramType });
}

export async function refineDiagram(req: {
  currentDiagram: string;
  instruction: string;
  diagramType: DiagramTypeOption;
  selectedNodeId?: string;
  sourceContext?: string;
}): Promise<string> {
  const raw = await refineDiagramWithLLM(req);
  return sanitizeMermaid(raw);
}

export async function fixMermaid(req: { mermaid: string; error: string }): Promise<string> {
  const raw = await fixMermaidWithLLM(req);
  return sanitizeMermaid(raw);
}
