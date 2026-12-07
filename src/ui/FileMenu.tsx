import { useEffect, useRef, useState } from 'react';

interface FileMenuProps {
  hasDocument: boolean;
  busy: boolean;
  name: string | null;
  dirty: boolean;
  onNew: () => void;
  onOpen: () => void;
  onClose: () => void;
  onSave: () => void;
  onSaveAs: () => void;
  onPrint: () => void;
  onExportPdf: () => void;
}

export function FileMenu(props: FileMenuProps) {
  const [expanded, setExpanded] = useState(false);
  const container = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!expanded) return;
    const dismiss = (event: PointerEvent) => {
      if (event.target instanceof Node && !container.current?.contains(event.target)) setExpanded(false);
    };
    document.addEventListener('pointerdown', dismiss);
    return () => document.removeEventListener('pointerdown', dismiss);
  }, [expanded]);

  const invoke = (action: () => void) => {
    setExpanded(false);
    trigger.current?.focus();
    action();
  };
  const documentDisabled = !props.hasDocument || props.busy;

  return (
    <nav className="file-bar" aria-label="主選單">
      <div
        className="file-menu"
        ref={container}
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) setExpanded(false);
        }}
        onKeyDown={(event) => {
          if (event.key !== 'Escape' || !expanded) return;
          event.stopPropagation();
          setExpanded(false);
          trigger.current?.focus();
        }}
      >
        <button
          type="button"
          ref={trigger}
          aria-expanded={expanded}
          aria-controls="file-commands"
          onClick={() => setExpanded((open) => !open)}
        >
          File
        </button>
        <div className="context-menu file-commands" id="file-commands" hidden={!expanded}>
          <button type="button" disabled={props.busy} onClick={() => invoke(props.onNew)}>New</button>
          <button type="button" disabled={props.busy} onClick={() => invoke(props.onOpen)}>Open...</button>
          <button type="button" disabled={documentDisabled} onClick={() => invoke(props.onClose)}>Close</button>
          <hr />
          <button type="button" disabled={documentDisabled} onClick={() => invoke(props.onSave)}>Save</button>
          <button type="button" disabled={documentDisabled} onClick={() => invoke(props.onSaveAs)}>Save As...</button>
          <hr />
          <button type="button" disabled={documentDisabled} onClick={() => invoke(props.onPrint)}>Print...</button>
          <button type="button" disabled={documentDisabled} onClick={() => invoke(props.onExportPdf)}>Export to PDF...</button>
        </div>
      </div>
      {props.name && (
        <span className="document-name" title={props.name}>
          {props.name}{props.dirty && <span aria-label="有未儲存的變更"> *</span>}
        </span>
      )}
    </nav>
  );
}
