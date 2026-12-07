import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import type { RegionNode, StateMachineDocument } from '../types/graph';
import { backend } from './backend';
import { DiagramCanvas } from './DiagramCanvas';
import { captureDrawing } from './diagramOutput';

/** Project a selected region without including the parent or modifying the editing document. */
export function projectSubmachine(doc: StateMachineDocument, regionId: string) {
  const selected = doc.regions.find(({ id }) => id === regionId);
  if (!selected) throw new Error('找不到指定的子狀態機。');

  const children = new Map<string, RegionNode[]>();
  for (const region of doc.regions) {
    if (region.parentId === null) continue;
    const siblings = children.get(region.parentId) ?? [];
    siblings.push(region);
    children.set(region.parentId, siblings);
  }

  const regions: RegionNode[] = [{ ...selected, parentId: null, collapsed: false }];
  for (let index = 0; index < regions.length; index++) {
    regions.push(...(children.get(regions[index].id) ?? []));
  }
  const regionIds = new Set(regions.map(({ id }) => id));
  const nodes = doc.nodes.filter((node) => node.regionId !== null && regionIds.has(node.regionId));
  const nodeIds = new Set(nodes.map(({ id }) => id));
  const edges = doc.edges.filter((edge) => nodeIds.has(edge.source) && nodeIds.has(edge.target));

  return {
    label: selected.label ?? selected.id,
    graph: backend.projectVisibleGraph({ ...doc, regions, nodes, edges }),
  };
}

export function captureSubmachine(doc: StateMachineDocument, regionId: string) {
  const { label, graph } = projectSubmachine(doc, regionId);
  // Render the scoped graph with the same SVG renderer in a detached root.
  const container = document.createElement('div');
  const root = createRoot(container);
  try {
    flushSync(() => root.render(<DiagramCanvas graph={graph} />));
    const svg = container.querySelector('svg');
    if (!svg) throw new Error('無法繪製子狀態機以供輸出。');
    return { label, drawing: captureDrawing(svg) };
  } finally {
    root.unmount();
  }
}
