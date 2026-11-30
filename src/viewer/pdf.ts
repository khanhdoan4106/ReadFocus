import { GlobalWorkerOptions, getDocument, type PDFDocumentProxy } from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

GlobalWorkerOptions.workerSrc = workerUrl;

/** Giới hạn mềm để tránh treo tab khi người dùng mở file quá lớn. */
export const MAX_FILE_BYTES = 200 * 1024 * 1024;

export type PdfErrorReason =
  'not-pdf' | 'too-large' | 'password' | 'wrong-password' | 'invalid' | 'unknown';

export type PdfReadResult = { ok: true; data: ArrayBuffer } | { ok: false; reason: PdfErrorReason };

export type PdfOpenResult =
  | { ok: true; data: ArrayBuffer; doc: PDFDocumentProxy; close: () => Promise<void> }
  | { ok: false; reason: PdfErrorReason };

export function isPdfFile(file: File): boolean {
  return file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
}

export async function readPdfFile(file: File): Promise<PdfReadResult> {
  if (!isPdfFile(file)) return { ok: false, reason: 'not-pdf' };
  if (file.size > MAX_FILE_BYTES) return { ok: false, reason: 'too-large' };

  try {
    return { ok: true, data: await file.arrayBuffer() };
  } catch {
    return { ok: false, reason: 'invalid' };
  }
}

/** Thư mục dữ liệu phụ của pdf.js trong `dist/` (xem `vite-plugins/pdfjs-assets.ts`). */
export function pdfjsAssetOptions(base: string): {
  cMapUrl: string;
  cMapPacked: true;
  standardFontDataUrl: string;
  wasmUrl: string;
  iccUrl: string;
} {
  const at = (dir: string) => new URL(`pdfjs/${dir}/`, base).href;
  return {
    cMapUrl: at('cmaps'),
    cMapPacked: true,
    standardFontDataUrl: at('standard_fonts'),
    wasmUrl: at('wasm'),
    iccUrl: at('iccs'),
  };
}

function assetBase(): string {
  // Trang viewer nằm ở gốc extension (`chrome-extension://<id>/viewer.html`).
  return typeof location === 'undefined' ? 'http://localhost/' : location.href;
}

export async function openPdfData(data: ArrayBuffer, password?: string): Promise<PdfOpenResult> {
  try {
    // pdf.js chuyển buffer sang worker, nên truyền bản sao để giữ dữ liệu gốc.
    const task = getDocument({
      data: new Uint8Array(data.slice(0)),
      ...pdfjsAssetOptions(assetBase()),
      ...(password !== undefined ? { password } : {}),
    });
    const doc = await task.promise;
    return { ok: true, data, doc, close: () => task.destroy() };
  } catch (error) {
    return { ok: false, reason: classifyError(error) };
  }
}

/** Mã của pdf.js: 1 = cần mật khẩu, 2 = mật khẩu sai. */
const INCORRECT_PASSWORD = 2;

function classifyError(error: unknown): 'password' | 'wrong-password' | 'invalid' | 'unknown' {
  const name = error instanceof Error ? error.name : '';
  if (name === 'PasswordException') {
    const code = (error as { code?: unknown }).code;
    return code === INCORRECT_PASSWORD ? 'wrong-password' : 'password';
  }
  if (name === 'InvalidPDFException' || name === 'FormatError') return 'invalid';
  return 'unknown';
}
