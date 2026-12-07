import { describe, expect, it } from 'vitest';
import { fitOutputPage, viewportBounds } from '../../src/editor/diagramOutput';

describe('diagram output geometry', () => {
  it('converts the visible viewport to the exact world rectangle after pan and zoom', () => {
    expect(viewportBounds({ x: -180, y: 60, scale: 2 }, 800, 500)).toEqual({
      x: 90, y: -30, width: 400, height: 250,
    });
  });

  it.each([[3200, 600, 'landscape'], [280, 1800, 'portrait']] as const)(
    'fits a %d × %d drawing to one %s page without distorting it',
    (width, height, orientation) => {
      const layout = fitOutputPage({ x: -15, y: 12, width, height });
      expect(layout.orientation).toBe(orientation);
      expect(layout.width / layout.height).toBeCloseTo(width / height);
      expect(layout.width).toBeLessThanOrEqual(layout.pageWidth - 2 * layout.margin);
      expect(layout.height).toBeLessThanOrEqual(layout.pageHeight - 2 * layout.margin);
    },
  );
});
