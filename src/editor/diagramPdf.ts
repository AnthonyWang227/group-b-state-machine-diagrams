import { jsPDF } from 'jspdf';
import 'svg2pdf.js';
import { fitOutputPage, SVG_NS, type OutputDrawing } from './diagramOutput';

async function rasterizeLabel({ text, bounds }: OutputDrawing['nonAsciiLabels'][number]) {
  // jsPDF's built-in font cannot encode all scripts. Render only that label to
  // an image using the browser's fonts; the rest of the diagram stays vector.
  const source = document.createElementNS(SVG_NS, 'svg');
  source.setAttribute('viewBox', `${bounds.x} ${bounds.y} ${bounds.width} ${bounds.height}`);
  const scale = Math.min(4, 8192 / Math.max(bounds.width, bounds.height));
  const width = Math.max(1, Math.ceil(bounds.width * scale));
  const height = Math.max(1, Math.ceil(bounds.height * scale));
  source.setAttribute('width', String(width));
  source.setAttribute('height', String(height));
  source.append(text.cloneNode(true));

  const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(source)], { type: 'image/svg+xml' }));
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('無法繪製 PDF 標籤。');
    context.drawImage(image, 0, 0);

    const label = document.createElementNS(SVG_NS, 'image');
    label.setAttribute('x', String(bounds.x));
    label.setAttribute('y', String(bounds.y));
    label.setAttribute('width', String(bounds.width));
    label.setAttribute('height', String(bounds.height));
    label.setAttribute('href', canvas.toDataURL('image/png'));
    text.replaceWith(label);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function exportDrawingPdf(drawing: OutputDrawing, filename: string) {
  // Keep concurrent canvas allocations bounded when many labels need fallback fonts.
  for (const label of drawing.nonAsciiLabels) await rasterizeLabel(label);
  for (const label of drawing.svg.querySelectorAll('text')) {
    // Map the editor’s system sans-serif and semibold headings to built-in PDF fonts.
    const weight = Number(label.getAttribute('font-weight'));
    label.setAttribute('font-family', 'sans-serif');
    label.setAttribute('font-weight', weight >= 600 ? 'bold' : 'normal');
  }
  const arrow = drawing.svg.querySelector('marker[markerUnits="userSpaceOnUse"]');
  const edge = drawing.svg.querySelector('[marker-end]');
  const strokeWidth = Number.parseFloat(edge?.getAttribute('stroke-width') ?? '');
  if (arrow && strokeWidth > 0) {
    const x = Number(arrow.getAttribute('refX'));
    const y = Number(arrow.getAttribute('refY'));
    // svg2pdf scales markers by stroke width even when SVG uses fixed-size arrows.
    arrow.querySelector('path')?.setAttribute('transform',
      `translate(${x} ${y}) scale(${1 / strokeWidth}) translate(${-x} ${-y})`);
  }
  const layout = fitOutputPage(drawing.bounds);
  const pdf = new jsPDF({
    orientation: layout.orientation,
    unit: 'mm',
    format: 'a4',
    compress: true,
    putOnlyUsedFonts: true,
  });
  pdf.setProperties({ title: filename });
  pdf.setFillColor('#ffffff');
  pdf.rect(0, 0, layout.pageWidth, layout.pageHeight, 'F');
  await pdf.svg(drawing.svg, {
    x: (pdf.internal.pageSize.getWidth() - layout.width) / 2,
    y: (pdf.internal.pageSize.getHeight() - layout.height) / 2,
    width: layout.width,
    height: layout.height,
  });
  pdf.save(filename);
}
