import type { Box, Viewport } from './geometry';

export type OutputScope = 'entire' | 'current';

export const SVG_NS = 'http://www.w3.org/2000/svg';
const PAGE_MARGIN_MM = 10;
const ENTIRE_PADDING = 12;
const shapeStyles = ['fill', 'fill-opacity', 'stroke', 'stroke-width', 'stroke-opacity'];
const textStyles = ['font-family', 'font-size', 'font-weight', 'font-style', 'text-anchor', 'dominant-baseline'];

export interface OutputDrawing {
  svg: SVGSVGElement;
  bounds: Box;
  nonAsciiLabels: { text: SVGTextElement; bounds: Box }[];
}

export function viewportBounds(view: Viewport, width: number, height: number): Box {
  return {
    x: -view.x / view.scale,
    y: -view.y / view.scale,
    width: width / view.scale,
    height: height / view.scale,
  };
}

function pad(bounds: Box, padding: number): Box {
  return {
    x: bounds.x - padding,
    y: bounds.y - padding,
    width: bounds.width + 2 * padding,
    height: bounds.height + 2 * padding,
  };
}

function overlaps(a: Box, b: Box) {
  return a.x <= b.x + b.width && a.x + a.width >= b.x &&
    a.y <= b.y + b.height && a.y + a.height >= b.y;
}

export function fitOutputPage(bounds: Box) {
  const landscape = bounds.width > bounds.height;
  const pageWidth = landscape ? 297 : 210;
  const pageHeight = landscape ? 210 : 297;
  const scale = Math.min(
    (pageWidth - 2 * PAGE_MARGIN_MM) / bounds.width,
    (pageHeight - 2 * PAGE_MARGIN_MM) / bounds.height,
  );
  return {
    orientation: landscape ? 'landscape' as const : 'portrait' as const,
    pageWidth,
    pageHeight,
    margin: PAGE_MARGIN_MM,
    width: bounds.width * scale,
    height: bounds.height * scale,
  };
}

/** Capture a rendered SVG. A supplied viewport limits the output to the on-screen rectangle. */
export function captureDrawing(source: SVGSVGElement, view?: Viewport): OutputDrawing {
  const { width, height } = source.getBoundingClientRect();
  if (view && (width <= 0 || height <= 0)) throw new Error('圖形畫布目前無法輸出。');

  const svg = source.cloneNode(true) as SVGSVGElement;
  const drawing = svg.querySelector<SVGGElement>(':scope > g');
  const defs = svg.querySelector('defs');
  if (!drawing || !defs) throw new Error('找不到可供輸出的圖形。');
  svg.classList.add('output-snapshot');
  svg.setAttribute('aria-hidden', 'true');
  drawing.removeAttribute('transform');
  svg.querySelectorAll('.edge-hit, .waypoint, title, [id="arrow-selected"]').forEach((element) => element.remove());
  svg.querySelectorAll('.selected, .pending').forEach((element) => element.classList.remove('selected', 'pending'));
  svg.querySelectorAll('[marker-end]').forEach((element) => element.setAttribute('marker-end', 'url(#arrow)'));

  document.body.append(svg);
  try {
    const visible = view ? viewportBounds(view, width, height) : null;
    const bounds = visible ?? (drawing.children.length
      ? pad(drawing.getBBox(), ENTIRE_PADDING)
      : { x: 0, y: 0, width: Math.max(width, 1), height: Math.max(height, 1) });
    const nonAsciiLabels: OutputDrawing['nonAsciiLabels'] = [];
    // Read geometry and styles before updating attributes to avoid forcing layout for each shape.
    const appearances = Array.from(svg.querySelectorAll<SVGGraphicsElement>('rect, circle, path, text'), (shape) => {
      const style = getComputedStyle(shape);
      const isText = shape instanceof SVGTextElement;
      const inDiagram = drawing.contains(shape);
      if (visible && inDiagram &&
          !overlaps(pad(shape.getBBox(), shape.hasAttribute('marker-end') ? 12 : 2), visible)) {
        return { shape, attributes: null };
      }

      const properties = isText ? [...shapeStyles, ...textStyles] : shapeStyles;
      if (isText && /[^\x20-\x7e]/u.test(shape.textContent ?? '')) {
        nonAsciiLabels.push({ text: shape, bounds: pad(shape.getBBox(), 2) });
      }
      const attributes = properties.map((property) => [property, style.getPropertyValue(property)]);
      return { shape, attributes };
    });
    for (const { shape, attributes } of appearances) {
      if (attributes) {
        for (const [property, value] of attributes) shape.setAttribute(property, value);
      } else {
        shape.remove();
      }
    }

    const clip = document.createElementNS(SVG_NS, 'clipPath');
    const clipBox = document.createElementNS(SVG_NS, 'rect');
    clip.id = 'diagram-output-clip';
    clip.setAttribute('clipPathUnits', 'userSpaceOnUse');
    clipBox.setAttribute('x', String(bounds.x));
    clipBox.setAttribute('y', String(bounds.y));
    clipBox.setAttribute('width', String(bounds.width));
    clipBox.setAttribute('height', String(bounds.height));
    clip.append(clipBox);
    defs.append(clip);
    drawing.setAttribute('clip-path', 'url(#diagram-output-clip)');

    svg.setAttribute('viewBox', `${bounds.x} ${bounds.y} ${bounds.width} ${bounds.height}`);
    svg.setAttribute('width', String(bounds.width));
    svg.setAttribute('height', String(bounds.height));
    svg.removeAttribute('class');
    svg.removeAttribute('aria-hidden');
    return { svg, bounds, nonAsciiLabels };
  } finally {
    svg.remove();
  }
}

export async function printDrawing(drawing: OutputDrawing, title: string) {
  const layout = fitOutputPage(drawing.bounds);
  document.getElementById('diagram-print-frame')?.remove();
  const frame = document.createElement('iframe');
  frame.id = 'diagram-print-frame';
  frame.className = 'print-frame';
  frame.title = 'Diagram print view';
  frame.tabIndex = -1;
  frame.setAttribute('aria-hidden', 'true');
  document.body.append(frame);

  try {
    const page = frame.contentDocument;
    const printWindow = frame.contentWindow;
    if (!page || !printWindow) throw new Error('無法開啟列印畫面。');

    page.title = title;
    const style = page.createElement('style');
    style.textContent = `
      @page { size: A4 ${layout.orientation}; margin: ${layout.margin}mm; }
      body {
        margin: 0;
        min-height: ${layout.pageHeight - 2 * layout.margin - 0.5}mm;
        display: grid;
        place-items: center;
        background: white;
        print-color-adjust: exact;
      }
      svg {
        display: block;
        width: ${layout.width * 0.995}mm;
        height: ${layout.height * 0.995}mm;
        margin: auto;
        overflow: hidden;
      }
    `;
    page.head.append(style);
    page.body.append(page.importNode(drawing.svg, true));
    await page.fonts.ready;
    printWindow.addEventListener('afterprint', () => frame.remove(), { once: true });
    printWindow.focus();
    printWindow.print();
  } catch (error) {
    frame.remove();
    throw error;
  }
}
