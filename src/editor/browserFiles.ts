interface JsonPickerOptions {
  types: { description: string; accept: Record<string, string[]> }[];
}

type FilePickerWindow = Window & {
  showOpenFilePicker?: (options: JsonPickerOptions) => Promise<FileSystemFileHandle[]>;
  showSaveFilePicker?: (options: JsonPickerOptions & { suggestedName: string }) => Promise<FileSystemFileHandle>;
};

export interface DocumentFile {
  name: string;
  handle?: FileSystemFileHandle;
}

const jsonOptions = {
  types: [{ description: 'State Machine Diagram', accept: { 'application/json': ['.json'] } }],
};

export const isFilePickerCancelled = (error: unknown) =>
  error instanceof DOMException && error.name === 'AbortError';

function isFileAccessUnavailable(error: unknown) {
  return error instanceof DOMException &&
    (error.name === 'SecurityError' || error.name === 'NotAllowedError' || error.name === 'NoModificationAllowedError');
}

export async function pickDocumentFile(fallback: () => void) {
  const picker = window as FilePickerWindow;
  if (picker.showOpenFilePicker) {
    try {
      const [handle] = await picker.showOpenFilePicker(jsonOptions);
      return handle ? { file: await handle.getFile(), handle } : null;
    } catch (error) {
      if (isFilePickerCancelled(error)) return null;
      if (!isFileAccessUnavailable(error)) throw error;
    }
  }
  fallback();
  return null;
}

function chooseDownloadName(suggestedName: string) {
  const answer = window.prompt('儲存狀態機圖，請輸入 JSON 檔名。', suggestedName)?.trim();
  if (!answer) return null;
  if (/[<>:"/\\|?*]/.test(answer) || !answer.replace(/\.json$/i, '').trim()) {
    throw new Error('請輸入有效的檔名。');
  }
  return /\.json$/i.test(answer) ? answer : `${answer}.json`;
}

function downloadJson(name: string, serialize: (name: string) => string) {
  const url = URL.createObjectURL(new Blob([serialize(name)], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function writeDocumentFile(
  current: DocumentFile | null,
  suggestedName: string,
  saveAs: boolean,
  serialize: (name: string) => string,
): Promise<DocumentFile | null> {
  const picker = window as FilePickerWindow;
  try {
    let handle = saveAs ? undefined : current?.handle;
    if (!handle && (!current || saveAs) && picker.showSaveFilePicker) {
      handle = await picker.showSaveFilePicker({ ...jsonOptions, suggestedName });
      if (saveAs && current?.handle && await handle.isSameEntry(current.handle)) {
        throw new Error('請為另存的新檔選擇不同的名稱或位置。');
      }
    }
    if (handle) {
      const contents = serialize(handle.name);
      const stream = await handle.createWritable();
      try {
        await stream.write(contents);
        await stream.close();
      } catch (error) {
        await stream.abort().catch(() => {});
        throw error;
      }
      return { name: handle.name, handle };
    }
  } catch (error) {
    if (isFilePickerCancelled(error)) return null;
    if (!isFileAccessUnavailable(error)) throw error;
  }

  const name = !saveAs && current ? current.name : chooseDownloadName(suggestedName);
  if (!name) return null;
  if (saveAs && current?.name.toLowerCase() === name.toLowerCase()) {
    throw new Error('請為另存的新檔輸入不同的名稱。');
  }
  downloadJson(name, serialize);
  return { name };
}
