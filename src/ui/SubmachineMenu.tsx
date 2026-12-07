import { useLayoutEffect, useRef } from 'react';
import type { ContextMenu } from '../editor/useDiagramInteraction';

interface SubmachineMenuProps {
  menu: ContextMenu;
  onToggleRegion: () => void;
  onDismiss: () => void;
  onPrint: () => void;
  onExportPdf: () => void;
}

export function SubmachineMenu({ menu, onToggleRegion, onDismiss, onPrint, onExportPdf }: SubmachineMenuProps) {
  const ref = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const panel = ref.current;
    const canvas = panel?.parentElement;
    if (!panel || !canvas) return;
    panel.style.left = `${Math.max(0, Math.min(menu.x, canvas.clientWidth - panel.offsetWidth))}px`;
    panel.style.top = `${Math.max(0, Math.min(menu.y, canvas.clientHeight - panel.offsetHeight))}px`;
    panel.querySelector('button')?.focus({ preventScroll: true });
  }, [menu]);

  return (
    <div
      className="context-menu submachine-menu"
      ref={ref}
      role="menu"
      aria-label="Submachine"
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.stopPropagation();
          onDismiss();
        }
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
          event.preventDefault();
          const items = Array.from(event.currentTarget.querySelectorAll('button'));
          const current = items.indexOf(document.activeElement as HTMLButtonElement);
          const offset = event.key === 'ArrowDown' ? 1 : -1;
          items[(current + offset + items.length) % items.length].focus();
        }
      }}
    >
      <button type="button" role="menuitem" onClick={onToggleRegion}>
        {menu.collapse ? 'Collapse Region' : 'Expand Region'}
      </button>
      <hr />
      <button type="button" role="menuitem" onClick={onPrint}>Print Submachine...</button>
      <button type="button" role="menuitem" onClick={onExportPdf}>Export Submachine to PDF...</button>
    </div>
  );
}
