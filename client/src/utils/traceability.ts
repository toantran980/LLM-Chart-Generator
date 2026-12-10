import type { DiagramSourceReference } from '@shared/types';

export function findSourceReferenceForNode(
  references: DiagramSourceReference[],
  selectedNodeId: string | null,
): DiagramSourceReference | undefined {
  if (!selectedNodeId) return undefined;
  return references.find((reference) =>
    selectedNodeId === reference.nodeId
    || selectedNodeId.startsWith(`${reference.nodeId}-`)
    || selectedNodeId.includes(`-${reference.nodeId}-`)
    || selectedNodeId.endsWith(`-${reference.nodeId}`)
  );
}
