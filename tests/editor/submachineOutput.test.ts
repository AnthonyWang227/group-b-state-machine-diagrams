import { describe, expect, it } from 'vitest';
import { projectSubmachine } from '../../src/editor/submachineOutput';
import { sampleDoc } from './sampleDoc';

describe('submachine output projection', () => {
  it('uses the selected region’s saved coordinates and omits states and transitions outside it', () => {
    const original = sampleDoc();
    const { label, graph } = projectSubmachine(original, 'work');

    expect(label).toBe('Working');
    expect(graph.regions).toMatchObject([{ id: 'work', parentId: null, x: 200, y: 40 }]);
    expect(graph.nodes.map(({ id, x, y }) => [id, x, y])).toEqual([['load', 240, 100], ['save', 420, 100]]);
    expect(graph.edges).toMatchObject([{ id: 'inner', waypoints: [{ x: 390, y: 90 }] }]);
    expect(original).toEqual(sampleDoc());
  });

  it('expands a deeply nested selection for output while preserving its descendants’ display settings', () => {
    const original = sampleDoc();
    original.regions.push(
      { id: 'middle', parentId: 'work', x: 220, y: 65, width: 340, height: 160, collapsed: false },
      { id: 'target', parentId: 'middle', x: 230, y: 75, width: 310, height: 150, collapsed: true },
      { id: 'leaf', parentId: 'target', x: 380, y: 85, width: 155, height: 100, collapsed: true },
    );
    original.nodes[1].regionId = 'target';
    original.nodes[2].regionId = 'leaf';
    const before = structuredClone(original);

    const { graph } = projectSubmachine(original, 'target');

    expect(graph.regions.map(({ id }) => id)).toEqual(['target']);
    expect(graph.nodes).toMatchObject([{ id: 'leaf', kind: 'collapsed-region' }, { id: 'load', x: 240, y: 100 }]);
    expect(graph.edges).toMatchObject([{ id: 'inner', displaySource: 'load', displayTarget: 'leaf' }]);
    expect(original).toEqual(before);
  });
});
