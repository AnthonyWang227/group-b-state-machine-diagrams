import { useEffect, useRef, useState } from 'react';
import type { OutputScope } from '../editor/diagramOutput';

export type OutputAction = 'print' | 'pdf';

interface DiagramOutputDialogProps {
  action: OutputAction;
  onConfirm: (scope: OutputScope) => void;
  onCancel: () => void;
}

export function DiagramOutputDialog({ action, onConfirm, onCancel }: DiagramOutputDialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const [scope, setScope] = useState<OutputScope>('entire');
  const title = action === 'print' ? 'Print' : 'Export to PDF';

  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  const cancel = () => {
    ref.current?.close();
    onCancel();
  };

  return (
    <dialog
      ref={ref}
      className="document-dialog"
      aria-labelledby="diagram-output-title"
      onCancel={(event) => {
        event.preventDefault();
        cancel();
      }}
    >
      <h2 id="diagram-output-title">{title}</h2>
      <form onSubmit={(event) => {
        event.preventDefault();
        ref.current?.close();
        onConfirm(scope);
      }}>
        <fieldset className="output-options">
          <legend>選擇輸出範圍</legend>
          <label>
            <input type="radio" name="output-scope" checked={scope === 'entire'} onChange={() => setScope('entire')} />
            <span>Entire Diagram <small>整張圖，包含畫面外的內容</small></span>
          </label>
          <label>
            <input type="radio" name="output-scope" checked={scope === 'current'} onChange={() => setScope('current')} />
            <span>Current View <small>只輸出目前畫面可見的範圍</small></span>
          </label>
        </fieldset>
        <div className="dialog-actions">
          <button type="button" onClick={cancel}>取消</button>
          <button type="submit">{title}</button>
        </div>
      </form>
    </dialog>
  );
}
