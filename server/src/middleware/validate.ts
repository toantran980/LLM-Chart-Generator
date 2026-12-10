import type { RequestHandler } from 'express';
import type { DiagramTypeOption, TechnicalDiagramIntent } from '../../../shared/types';
import { ApiError } from '../errors';
import {
  MAX_ERROR_LENGTH,
  MAX_DOCUMENT_SECTION_LENGTH,
  MAX_DOCUMENT_SECTIONS,
  MAX_INSTRUCTION_LENGTH,
  MAX_MERMAID_LENGTH,
  MAX_TEXT_LENGTH,
  MAX_TITLE_LENGTH,
  MAX_THEME_LENGTH,
  VALID_DIAGRAM_TYPE_OPTIONS,
  VALID_DIRECTIONS,
  VALID_TECHNICAL_INTENTS,
} from '../limits';

function requireString(
  body: Record<string, unknown>,
  field: string,
  maxLength: number,
  details: Record<string, string>,
): string | null {
  const value = body[field];
  if (typeof value !== 'string' || !value.trim()) {
    details[field] = 'Required non-empty string';
    return null;
  }
  if (value.length > maxLength) {
    details[field] = `Must be at most ${maxLength} characters`;
    return null;
  }
  return value;
}

function requireOptionalString(
  body: Record<string, unknown>,
  field: string,
  maxLength: number,
  details: Record<string, string>,
): string | undefined {
  const value = body[field];
  if (value === undefined || value === null) return undefined;
  if (typeof value !== 'string') {
    details[field] = 'Must be a string';
    return undefined;
  }
  if (value.length > maxLength) {
    details[field] = `Must be at most ${maxLength} characters`;
    return undefined;
  }
  return value;
}

function requireDiagramType(body: Record<string, unknown>, details: Record<string, string>): DiagramTypeOption | null {
  const value = body.diagramType;
  if (typeof value !== 'string' || !VALID_DIAGRAM_TYPE_OPTIONS.includes(value as DiagramTypeOption)) {
    details.diagramType = `Must be one of: ${VALID_DIAGRAM_TYPE_OPTIONS.join(', ')}`;
    return null;
  }
  return value as DiagramTypeOption;
}

function validateDirection(body: Record<string, unknown>, details: Record<string, string>): boolean {
  const direction = body.direction;
  if (direction === undefined || direction === null) return true;
  if (typeof direction !== 'string') {
    details.direction = 'Must be a string';
    return false;
  }

  if (!VALID_DIRECTIONS.includes(direction as (typeof VALID_DIRECTIONS)[number])) {
    details.direction = `Must be one of: ${VALID_DIRECTIONS.join(', ')}`;
    return false;
  }
  return true;
}

function validateDocumentContext(body: Record<string, unknown>, details: Record<string, string>): boolean {
  const context = body.documentContext;
  if (context === undefined || context === null) return true;
  if (typeof context !== 'object' || Array.isArray(context)) {
    details.documentContext = 'Must be an object';
    return false;
  }

  const value = context as Record<string, unknown>;
  if (value.kind !== 'markdown' && value.kind !== 'text') {
    details.documentContextKind = 'Must be "markdown" or "text"';
  }
  if (!Array.isArray(value.sections) || value.sections.length === 0 || value.sections.length > MAX_DOCUMENT_SECTIONS) {
    details.documentSections = `Must contain between 1 and ${MAX_DOCUMENT_SECTIONS} sections`;
    return false;
  }

  const validSections = value.sections.every((section, index) => {
    if (!section || typeof section !== 'object' || Array.isArray(section)) {
      details[`documentSections.${index}`] = 'Must be an object';
      return false;
    }
    const candidate = section as Record<string, unknown>;
    const valid =
      typeof candidate.id === 'string' && candidate.id.trim().length > 0 &&
      typeof candidate.title === 'string' &&
      typeof candidate.text === 'string' &&
      candidate.text.length <= MAX_DOCUMENT_SECTION_LENGTH &&
      Number.isInteger(candidate.startLine) &&
      Number.isInteger(candidate.endLine) &&
      Number(candidate.startLine) >= 1 &&
      Number(candidate.endLine) >= Number(candidate.startLine) &&
      Number.isInteger(candidate.startOffset) &&
      Number.isInteger(candidate.endOffset) &&
      Number(candidate.startOffset) >= 0 &&
      Number(candidate.endOffset) >= Number(candidate.startOffset);
    if (!valid) details[`documentSections.${index}`] = 'Contains invalid section metadata';
    return valid;
  });

  return validSections && !details.documentContextKind;
}

function validateTechnicalIntent(body: Record<string, unknown>, details: Record<string, string>): boolean {
  const intent = body.technicalIntent;
  if (intent === undefined || intent === null) return true;
  if (typeof intent !== 'string' || !VALID_TECHNICAL_INTENTS.includes(intent as TechnicalDiagramIntent)) {
    details.technicalIntent = `Must be one of: ${VALID_TECHNICAL_INTENTS.join(', ')}`;
    return false;
  }
  return true;
}

function throwIfInvalid(details: Record<string, string>): void {
  if (Object.keys(details).length === 0) return;
  throw new ApiError('Request validation failed', 400, 'VALIDATION_ERROR', details);
}

export const validateDiagramRequest: RequestHandler = (req, _res, next) => {
  try {
    const body = req.body as Record<string, unknown>;
    const details: Record<string, string> = {};

    requireString(body, 'text', MAX_TEXT_LENGTH, details);
    requireDiagramType(body, details);
    requireOptionalString(body, 'instruction', MAX_INSTRUCTION_LENGTH, details);
    validateDirection(body, details);
    validateTechnicalIntent(body, details);
    validateDocumentContext(body, details);

    throwIfInvalid(details);
    next();
  } catch (err) {
    next(err);
  }
};

export const validateRefineRequest: RequestHandler = (req, _res, next) => {
  try {
    const body = req.body as Record<string, unknown>;
    const details: Record<string, string> = {};

    requireString(body, 'currentDiagram', MAX_MERMAID_LENGTH, details);
    requireString(body, 'instruction', MAX_INSTRUCTION_LENGTH, details);
    requireDiagramType(body, details);
    requireOptionalString(body, 'selectedNodeId', 128, details);
    requireOptionalString(body, 'sourceContext', MAX_TEXT_LENGTH, details);

    throwIfInvalid(details);
    next();
  } catch (err) {
    next(err);
  }
};

export const validateFixRequest: RequestHandler = (req, _res, next) => {
  try {
    const body = req.body as Record<string, unknown>;
    const details: Record<string, string> = {};

    requireString(body, 'mermaid', MAX_MERMAID_LENGTH, details);
    requireString(body, 'error', MAX_ERROR_LENGTH, details);

    throwIfInvalid(details);
    next();
  } catch (err) {
    next(err);
  }
};

export const validateDescribeRequest: RequestHandler = (req, _res, next) => {
  try {
    const body = req.body as Record<string, unknown>;
    const details: Record<string, string> = {};

    requireString(body, 'mermaid', MAX_MERMAID_LENGTH, details);

    throwIfInvalid(details);
    next();
  } catch (err) {
    next(err);
  }
};

export const validateShareRequest: RequestHandler = (req, _res, next) => {
  try {
    const body = req.body as Record<string, unknown>;
    const details: Record<string, string> = {};

    requireString(body, 'mermaid', MAX_MERMAID_LENGTH, details);
    requireDiagramType(body, details);
    requireOptionalString(body, 'title', MAX_TITLE_LENGTH, details);
    requireOptionalString(body, 'theme', MAX_THEME_LENGTH, details);
    requireOptionalString(body, 'sourceText', MAX_TEXT_LENGTH, details);
    validateDirection(body, details);

    throwIfInvalid(details);
    next();
  } catch (err) {
    next(err);
  }
};

