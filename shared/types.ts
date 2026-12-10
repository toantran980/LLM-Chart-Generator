export type DiagramType = 'flowchart' | 'timeline' | 'rules' | 'gantt' | 'er' | 'mindmap' | 'gitgraph';
export type DiagramTypeOption = DiagramType | 'auto';
export type TechnicalDiagramIntent = 'system' | 'sequence' | 'architecture' | 'data-model';

export interface DocumentSection {
  id: string;
  title: string;
  text: string;
  startLine: number;
  endLine: number;
  startOffset: number;
  endOffset: number;
}

export interface DocumentContext {
  kind: 'markdown' | 'text';
  sections: DocumentSection[];
}

export interface DiagramSourceReference {
  nodeId: string;
  sectionId: string;
  excerpt?: string;
}

export interface DiagramRequest {
  text: string;
  diagramType: DiagramTypeOption;
  instruction?: string;
  direction?: string;
  technicalIntent?: TechnicalDiagramIntent;
  documentContext?: DocumentContext;
}

export interface DiagramGenerationResult {
  mermaid: string;
  sourceReferences?: DiagramSourceReference[];
}

export interface ShareDiagramRequest {
  id?: string;
  title?: string;
  mermaid: string;
  diagramType: DiagramTypeOption;
  direction?: string;
  theme?: string;
  sourceText?: string;
}

export interface SharedDiagramResponse {
  id: string;
  title?: string | null;
  mermaid: string;
  diagramType: DiagramTypeOption;
  direction?: string | null;
  theme?: string | null;
  sourceText?: string | null;
  createdAt: string;
}
