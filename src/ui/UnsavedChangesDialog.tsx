import { useEffect, useRef } from 'react';

interface UnsavedChangesDialogProps {
  name: string;
  busy: boolean;
  error: string | null;
  onSave: () => void;
  onDiscard: () => void;
  onCancel: () => void;
}

export function UnsavedChangesDialog(props: UnsavedChangesDialogProps) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  return (
    <dialog
      ref={ref}
      className="document-dialog"
      aria-labelledby="unsaved-title"
      aria-describedby="unsaved-message"
      onCancel={(event) => {
        event.preventDefault();
        if (!props.busy) props.onCancel();
      }}
      onKeyDown={(event) => event.stopPropagation()}
    >
      <h2 id="unsaved-title">有未儲存的變更</h2>
      <p id="unsaved-message">要先儲存「{props.name}」的變更嗎？</p>
      {props.error && <p className="dialog-error" role="alert">{props.error}</p>}
      <div className="dialog-actions">
        <button type="button" onClick={props.onSave} disabled={props.busy}>儲存</button>
        <button type="button" onClick={props.onDiscard} disabled={props.busy}>捨棄</button>
        <button type="button" onClick={props.onCancel} disabled={props.busy} autoFocus>取消</button>
      </div>
    </dialog>
  );
}
