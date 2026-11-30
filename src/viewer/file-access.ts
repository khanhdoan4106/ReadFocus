/**
 * Mở file bằng File System Access API để nhớ được file cho danh sách "Đọc gần đây".
 * Chrome cho trang extension dùng API này; trình duyệt/môi trường không có thì quay về
 * `<input type="file">` như cũ (mở được nhưng lần sau phải chọn lại file).
 */

type PermissionMode = { mode: 'read' };

/** Các phần của FileSystemFileHandle mà lib.dom của TypeScript chưa có. */
type HandleWithPermissions = FileSystemFileHandle & {
  queryPermission?: (options: PermissionMode) => Promise<PermissionState>;
  requestPermission?: (options: PermissionMode) => Promise<PermissionState>;
};

type OpenFilePicker = (options: {
  types: { description: string; accept: Record<string, string[]> }[];
  excludeAcceptAllOption?: boolean;
  multiple?: boolean;
}) => Promise<FileSystemFileHandle[]>;

type DropItem = DataTransferItem & {
  getAsFileSystemHandle?: () => Promise<FileSystemHandle | null>;
};

export type PickedFile = { file: File; handle: FileSystemFileHandle };

function picker(): OpenFilePicker | null {
  const candidate = (globalThis as { showOpenFilePicker?: OpenFilePicker }).showOpenFilePicker;
  return typeof candidate === 'function' ? candidate : null;
}

export function canPickWithHandle(): boolean {
  return picker() !== null;
}

/**
 * Mở hộp chọn PDF. Trả `null` khi người dùng huỷ; ném lỗi khi API không dùng được để
 * nơi gọi quay về `<input type="file">`.
 */
export async function pickPdfFile(): Promise<PickedFile | null> {
  const open = picker();
  if (!open) throw new Error('unsupported');
  try {
    const [handle] = await open({
      types: [{ description: 'PDF', accept: { 'application/pdf': ['.pdf'] } }],
      excludeAcceptAllOption: false,
      multiple: false,
    });
    if (!handle) return null;
    return { file: await handle.getFile(), handle };
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') return null;
    throw error;
  }
}

/**
 * Lấy handle của file được kéo thả. Phải gọi đồng bộ ngay trong sự kiện `drop` (sau đó
 * DataTransfer bị xoá), nên hàm trả về Promise để chờ sau.
 */
export function handleFromDrop(event: DragEvent): Promise<FileSystemFileHandle | null> {
  const item = event.dataTransfer?.items?.[0] as DropItem | undefined;
  if (!item || item.kind !== 'file' || typeof item.getAsFileSystemHandle !== 'function') {
    return Promise.resolve(null);
  }
  return item
    .getAsFileSystemHandle()
    .then((handle) => (handle?.kind === 'file' ? (handle as FileSystemFileHandle) : null))
    .catch(() => null);
}

export type ReopenResult =
  { ok: true; file: File } | { ok: false; reason: 'denied' | 'missing' | 'unsupported' };

/** Đọc lại file từ handle đã lưu; xin quyền đọc nếu cần (phải nằm trong thao tác bấm). */
export async function fileFromHandle(handle: unknown): Promise<ReopenResult> {
  const candidate = handle as HandleWithPermissions | null;
  if (!candidate || typeof candidate.getFile !== 'function') {
    return { ok: false, reason: 'unsupported' };
  }
  try {
    const mode: PermissionMode = { mode: 'read' };
    let state = (await candidate.queryPermission?.(mode)) ?? 'granted';
    if (state !== 'granted') state = (await candidate.requestPermission?.(mode)) ?? 'denied';
    if (state !== 'granted') return { ok: false, reason: 'denied' };
    return { ok: true, file: await candidate.getFile() };
  } catch {
    // File đã bị xoá, chuyển chỗ hoặc đổi tên.
    return { ok: false, reason: 'missing' };
  }
}
