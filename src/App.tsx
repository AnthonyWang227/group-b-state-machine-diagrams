import { useCallback, useMemo, useRef, useState } from 'react';
import { backend } from './editor/backend';
import { isFilePickerCancelled, pickDocumentFile, writeDocumentFile, type DocumentFile } from './editor/browserFiles';
import { DiagramCanvas } from './editor/DiagramCanvas';
import { captureDrawing, printDrawing, type OutputScope } from './editor/diagramOutput';
import { openPreset, presets } from './editor/presets';
import {
  openExternalGraph,
  openSavedDocument,
  runAutoLayout,
  type OpenedDocument,
} from './editor/session';
import { useDiagramInteraction } from './editor/useDiagramInteraction';
import type { LayoutComparison, LayoutMetrics, StateMachineDocument } from './types/graph';
import { DiagramOutputDialog, type OutputAction } from './ui/DiagramOutputDialog';
import { FileMenu } from './ui/FileMenu';
import { MetricsPanel } from './ui/MetricsPanel';
import { Toolbar } from './ui/Toolbar';
import { UnsavedChangesDialog } from './ui/UnsavedChangesDialog';

const UNTITLED = 'Untitled.json';

const errorMessage = (error: unknown) => error instanceof Error ? error.message : String(error);

export function App() {
  const [doc, setDoc] = useState<StateMachineDocument | null>(null);
  const [savedDoc, setSavedDoc] = useState<StateMachineDocument | null>(null);
  const [file, setFile] = useState<DocumentFile | null>(null);
  const [name, setName] = useState(UNTITLED);
  const [pendingChange, setPendingChange] = useState<(() => void) | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [outputAction, setOutputAction] = useState<OutputAction | null>(null);
  const operationInProgress = useRef(false);
  const openInput = useRef<HTMLInputElement>(null);
  const dirty = doc !== savedDoc;
  const [comparison, setComparison] = useState<LayoutComparison | null>(null);
  const [status, setStatus] = useState({ text: '載入範例或匯入 JSON 開始。', isError: false });
  const notify = useCallback((text: string) => setStatus({ text, isError: false }), []);
  const editor = useDiagramInteraction(doc, setDoc, notify, busy || pendingChange !== null || outputAction !== null);
  const lastMetrics = useRef<LayoutMetrics | null>(null);
  // Defer O(E^2) metric recomputation while actively dragging so large graphs stay responsive.
  const metrics = useMemo(() => {
    if (!doc) {
      lastMetrics.current = null;
      return null;
    }
    if (editor.isDragging && lastMetrics.current) {
      return lastMetrics.current;
    }
    const evaluated = backend.evaluateLayout(doc);
    lastMetrics.current = evaluated;
    return evaluated;
  }, [doc, editor.isDragging]);

  const fail = (action: string, error: unknown) =>
    setStatus({ text: `${action}失敗：${errorMessage(error)}`, isError: true });

  const runFileOperation = async (action: string, run: () => Promise<void>) => {
    if (operationInProgress.current) return;
    operationInProgress.current = true;
    setBusy(true);
    setSaveError(null);
    try {
      await run();
    } catch (error) {
      if (!isFilePickerCancelled(error)) {
        fail(action, error);
        if (pendingChange) setSaveError(errorMessage(error));
      }
    } finally {
      operationInProgress.current = false;
      setBusy(false);
    }
  };

  const showDocument = (opened: OpenedDocument | null, message: string) => {
    setDoc(opened?.doc ?? null);
    setComparison(opened?.comparison ?? null);
    editor.reset();
    if (opened) editor.fitToView(opened.doc);
    notify(opened?.notice ?? message);
  };

  const confirmReplacement = (change: () => void) => {
    if (dirty) {
      setSaveError(null);
      setPendingChange(() => change);
    } else {
      change();
    }
  };

  const replaceDocument = (
    opened: OpenedDocument,
    message: string,
    nextName: string,
    nextFile: DocumentFile | null = null,
    isClean = nextFile !== null,
  ) => {
    confirmReplacement(() => {
      setFile(nextFile);
      setName(nextName);
      setSavedDoc(isClean ? opened.doc : null);
      showDocument(opened, message);
    });
  };

  const newDocument = () => {
    replaceDocument(openExternalGraph({ nodes: [], edges: [] }), '已建立新的狀態機圖。', UNTITLED, null, true);
  };

  const loadPreset = (index: number) => {
    try {
      const preset = presets[index];
      replaceDocument(openPreset(preset), '載入範例完成。', preset.name);
    } catch (error) {
      fail('載入範例', error);
    }
  };

  const readFile = async (source: File, external: boolean, handle?: FileSystemFileHandle) => {
    const text = await source.text();
    const opened = external ? openExternalGraph(text) : openSavedDocument(text);
    // External inputs stay separate from the editable diagram file.
    replaceDocument(
      opened,
      `${external ? '匯入' : '開啟'} ${source.name} 完成。`,
      external ? source.name.replace(/\.json$/i, '-diagram.json') : source.name,
      external ? null : { name: source.name, handle },
    );
  };

  const openDocument = () => runFileOperation('開啟檔案', async () => {
    const picked = await pickDocumentFile(() => openInput.current?.click());
    if (picked) await readFile(picked.file, false, picked.handle);
  });

  const closeDocument = () => confirmReplacement(() => {
    setSavedDoc(null);
    setFile(null);
    showDocument(null, '已關閉狀態機圖。');
  });

  const save = (saveAs = false, afterSave?: () => void) => runFileOperation(saveAs ? '另存新檔' : '儲存', async () => {
    if (!doc) return;
    const documentId = doc.metadata?.documentId ?? (
      crypto.randomUUID?.() ?? Array.from(crypto.getRandomValues(new Uint8Array(16)),
        (byte) => byte.toString(16).padStart(2, '0')).join('')
    );
    let saved = doc;
    const suggestedName = saveAs ? name.replace(/\.json$/i, '-copy.json') : name;
    const target = await writeDocumentFile(file, suggestedName, saveAs, (filename) => {
      saved = { ...doc, metadata: { ...doc.metadata, documentId, documentName: filename } };
      return backend.exportDocument(saved);
    });
    if (!target) return;
    setFile(target);
    setName(target.name);
    setDoc(saved);
    setSavedDoc(saved);
    notify(target.handle ? `已儲存 ${target.name}。` : `已開始下載 ${target.name}。`);
    if (afterSave) {
      setPendingChange(null);
      afterSave();
    }
  });

  const autoLayout = () => {
    if (!doc) return;
    try {
      showDocument(runAutoLayout(doc), '自動排版完成。');
    } catch (error) {
      fail('自動排版', error);
    }
  };

  const outputDiagram = (action: OutputAction, scope: OutputScope) => {
    setOutputAction(null);
    return runFileOperation(action === 'print' ? '列印' : '匯出 PDF', async () => {
      const canvas = editor.svgRef.current;
      if (!canvas) return;
      const drawing = captureDrawing(canvas, editor.viewport, scope);
      const outputName = `${name.replace(/\.json$/i, '')}-${scope === 'entire' ? 'entire' : 'current-view'}`;
      if (action === 'print') {
        await printDrawing(drawing, outputName);
        notify('已開啟列印介面。');
      } else {
        const { exportDrawingPdf } = await import('./editor/diagramPdf');
        await exportDrawingPdf(drawing, `${outputName}.pdf`);
        notify(`已匯出 ${outputName}.pdf。`);
      }
    });
  };

  const modeHint =
    editor.mode === 'add-state'
      ? '點畫布放置新狀態（Esc 取消）'
      : editor.mode === 'add-transition'
        ? editor.pendingSource
          ? '再點目標節點；點同一個節點會建立自環（Esc 取消）'
          : '先點來源節點（Esc 取消）'
        : '拖曳節點或空白處、滾輪縮放；點連線後可拖轉折點，雙擊新增，右鍵或 Delete 刪除；區域按右鍵收合';

  return (
    <div className="app-shell">
      <header className="app-header">
        <h1>State Machine Diagram Layout Editor</h1>
      </header>
      <FileMenu
        hasDocument={doc !== null}
        busy={busy}
        name={doc ? name : null}
        dirty={dirty}
        onNew={newDocument}
        onOpen={openDocument}
        onClose={closeDocument}
        onSave={() => save()}
        onSaveAs={() => save(true)}
        onPrint={() => setOutputAction('print')}
        onExportPdf={() => setOutputAction('pdf')}
      />
      <input
        ref={openInput}
        type="file"
        accept=".json,application/json"
        aria-label="開啟狀態機圖"
        hidden
        onChange={(event) => {
          const source = event.currentTarget.files?.[0];
          event.currentTarget.value = '';
          if (source) void runFileOperation('開啟檔案', () => readFile(source, false));
        }}
      />
      <Toolbar
        presetNames={presets.map((preset) => preset.name)}
        hasDocument={doc !== null}
        busy={busy}
        mode={editor.mode}
        onLoadPreset={loadPreset}
        onImportExternal={(source) => runFileOperation('匯入外部 JSON', () => readFile(source, true))}
        onSave={() => save()}
        onLoadSaved={openDocument}
        onAutoLayout={autoLayout}
        onFitView={() => doc && editor.fitToView(doc)}
        onModeChange={editor.setMode}
      />
      <main className="app-main" inert={busy}>
        <section className="canvas-area">
          <DiagramCanvas
            svgRef={editor.svgRef}
            graph={editor.graph}
            viewport={editor.viewport}
            selection={editor.selection}
            mode={editor.mode}
            pendingSource={editor.pendingSource}
            handlers={editor.handlers}
          />
          {!doc && <p className="canvas-hint">建立新圖、開啟存檔、載入範例或匯入外部 JSON</p>}
          {editor.menu && (
            <div className="context-menu" role="menu" style={{ left: editor.menu.x, top: editor.menu.y }}>
              <button type="button" role="menuitem" onClick={editor.runMenuAction}>
                {editor.menu.collapse ? 'Collapse Region' : 'Expand Region'}
              </button>
            </div>
          )}
        </section>
        <MetricsPanel current={metrics} comparison={comparison} />
      </main>
      <footer className="status-bar">
        <span role="status" className={status.isError ? 'error' : undefined}>
          {status.text}
        </span>
        <span className="mode-hint">{modeHint}</span>
      </footer>
      {pendingChange && (
        <UnsavedChangesDialog
          name={name}
          busy={busy}
          error={saveError}
          onSave={() => save(false, pendingChange)}
          onDiscard={() => {
            setPendingChange(null);
            pendingChange();
          }}
          onCancel={() => setPendingChange(null)}
        />
      )}
      {outputAction && (
        <DiagramOutputDialog
          action={outputAction}
          onConfirm={(scope) => outputDiagram(outputAction, scope)}
          onCancel={() => setOutputAction(null)}
        />
      )}
    </div>
  );
}
