import type { PDFDocumentProxy } from 'pdfjs-dist';
import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import { sha256Hex } from '../../core/hash';
import {
  clampPage,
  EMPTY_HISTORY,
  goBack,
  goForward,
  parseZoomMode,
  recordJump,
  scaleForMode,
  stepZoom,
  wheelZoom,
  type JumpHistory,
  type ZoomMode,
} from '../../core/pagination';
import { fileNameFromUrl, isFileUrl } from '../../core/pdf-url';
import { readRequestedPdfUrl } from '../../core/pdf-redirect';
import { acceptPageReport, canPersistProgress } from '../../core/progress';
import { t } from '../../i18n';
import {
  clearAllAnnotations,
  clearAllData,
  countAllAnnotations,
  countAnnotationsForDoc,
  deleteDocumentData,
  loadProgress,
  type DocumentSource,
  recordDocumentOpen,
  saveProgress,
} from '../../storage/db';
import { type PageSize } from '../PageList';
import { openPdfData, readPdfFile } from '../pdf';
import { pickPdfFile } from '../file-access';

import { type ErrorReason } from '../labels';
import type { RefObject } from 'preact';

type Status = 'empty' | 'opening' | 'ready' | 'error';
const FALLBACK_PAGE_SIZE: PageSize = { width: 612, height: 792 };
/** Khoảng đệm quanh trang trong vùng đọc (padding của `.content--document`). */
const PAGE_GUTTER_X = 48;
const PAGE_GUTTER_Y = 48;
const ZOOM_MODE_KEY = 'readfocus.zoomMode';
/** Khoảng trống phía trên trang khi nhảy tới trang đó. */
const PAGE_TOP_MARGIN = 8;

function readZoomMode(): ZoomMode {
  try {
    return parseZoomMode(localStorage.getItem(ZOOM_MODE_KEY));
  } catch {
    return 'page-width';
  }
}

function saveZoomMode(mode: ZoomMode): void {
  try {
    localStorage.setItem(ZOOM_MODE_KEY, mode);
  } catch {
    // Không lưu được thì lần sau dùng chế độ mặc định.
  }
}

/** Vị trí đang đọc tính theo trang, để giữ nguyên chỗ đọc khi đổi zoom. */
type ScrollAnchor = { page: number; fraction: number; left: number };

async function hashData(data: ArrayBuffer): Promise<string | null> {
  try {
    return await sha256Hex(data);
  } catch {
    // Không băm được vẫn phải cho đọc, chỉ là không lưu/khôi phục tiến độ.
    return null;
  }
}

/**
 * Việc cần làm ở các miền khác khi tài liệu được mở, đóng hoặc xoá. App gắn các hàm này
 * sau khi dựng xong mọi hook; `useDocument` luôn gọi bản mới nhất.
 */
export type DocumentLifecycle = {
  stopBackground: () => void;
  restoreOcr: (hash: string | null) => Promise<void>;
  restartClock: (page: number) => void;
  openSummaries: (hash: string | null) => void;
  beginAnalysis: (pdfDoc: PDFDocumentProxy, hash: string | null, startPage: number) => void;
  invalidateAnalysis: () => void;
  clearAnalysis: () => void;
  clearRange: () => void;
  forgetSummaries: () => void;
  forgetOcr: () => void;
  resetStats: () => void;
};

export type OpenOptions = {
  password?: string;
  /** Cách mở lại tài liệu từ danh sách "Đọc gần đây". */
  source?: DocumentSource;
};

type Input = {
  lifecycle: RefObject<DocumentLifecycle>;
  showToast: (message: string) => void;
};

/** Tài liệu đang mở: mở file hoặc địa chỉ, trang hiện tại, zoom, tiến độ đã lưu, xoá dữ liệu. */
export function useDocument({ lifecycle, showToast }: Input) {
  const [status, setStatus] = useState<Status>('empty');
  const [error, setError] = useState<ErrorReason>('unknown');
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null);
  const [docId, setDocId] = useState<string | null>(null);
  const [fileName, setFileName] = useState('');
  const [pageNumber, setPageNumber] = useState(1);
  const [pageDraft, setPageDraft] = useState('1');
  const [scale, setScale] = useState(1);
  const [zoomMode, setZoomModeState] = useState<ZoomMode>(readZoomMode);
  const zoomModeRef = useRef(zoomMode);
  zoomModeRef.current = zoomMode;
  const [history, setHistory] = useState<JumpHistory>(EMPTY_HISTORY);
  // File đang chờ mật khẩu: người dùng nhập xong thì mở lại đúng file này.
  const pendingFileRef = useRef<{ file: File; source?: DocumentSource } | null>(null);
  const [pageSizes, setPageSizes] = useState<Record<number, PageSize>>({});
  const [highlight, setHighlight] = useState<{
    page: number;
    query: string;
    ignoreDiacritics: boolean;
    quote?: boolean;
    /** Đoạn văn của kết quả tìm kiếm: trang cuộn tới đúng dòng trong đoạn này. */
    context?: string;
  } | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const contentRef = useRef<HTMLElement>(null);
  const docRef = useRef<PDFDocumentProxy | null>(null);
  const closeRef = useRef<(() => Promise<void>) | null>(null);
  const pageNumberRef = useRef(pageNumber);
  pageNumberRef.current = pageNumber;
  const docIdRef = useRef(docId);
  docIdRef.current = docId;
  // Trang đích trong lúc chờ nhảy tới tiến độ đã lưu; `null` khi không khôi phục.
  const restoringRef = useRef<number | null>(null);
  // Tiến độ trên máy này lúc mở tài liệu (cho đồng bộ biết bản từ máy khác có mới hơn không).
  const [openedProgress, setOpenedProgress] = useState<{
    docId: string;
    page: number;
    updatedAt: number;
  } | null>(null);

  useEffect(() => {
    return () => {
      lifecycle.current.invalidateAnalysis();
      void closeRef.current?.();
      closeRef.current = null;
      docRef.current = null;
    };
  }, []);

  useEffect(() => {
    setPageDraft(String(pageNumber));
  }, [pageNumber]);

  const historyRef = useRef(history);
  historyRef.current = history;

  const scrollToPage = useCallback((page: number) => {
    const scroller = contentRef.current;
    const slot = scroller?.querySelector<HTMLElement>(`.page-slot[data-page="${page}"]`);
    if (scroller && slot) {
      scroller.scrollTo({ top: Math.max(slot.offsetTop - PAGE_TOP_MARGIN, 0) });
    }
  }, []);

  const goToPage = useCallback(
    (next: number) => {
      const target = clampPage(next, docRef.current?.numPages ?? 1);
      setPageNumber(target);
      scrollToPage(target);
    },
    [scrollToPage],
  );

  /** Nhảy xa (mục lục, kết quả tìm, liên kết...): ghi lại trang hiện tại để quay lại được. */
  const jumpToPage = useCallback(
    (next: number) => {
      const from = pageNumberRef.current;
      const target = clampPage(next, docRef.current?.numPages ?? 1);
      setHistory((current) => recordJump(current, from, target));
      goToPage(target);
    },
    [goToPage],
  );

  const navigateBack = useCallback(() => {
    const step = goBack(historyRef.current, pageNumberRef.current);
    if (!step) return;
    setHistory(step.history);
    goToPage(step.page);
  }, [goToPage]);

  const navigateForward = useCallback(() => {
    const step = goForward(historyRef.current, pageNumberRef.current);
    if (!step) return;
    setHistory(step.history);
    goToPage(step.page);
  }, [goToPage]);

  const handleSearchResult = useCallback(
    (page: number, query: string, ignoreDiacritics: boolean, context?: string) => {
      jumpToPage(page);
      // Luôn là object mới: bấm lại cùng kết quả vẫn cuộn tới dòng đó.
      setHighlight(
        context === undefined
          ? { page, query, ignoreDiacritics }
          : { page, query, ignoreDiacritics, context },
      );
    },
    [jumpToPage],
  );

  const handleCitation = useCallback(
    (page: number, quote: string) => {
      jumpToPage(page);
      setHighlight({ page, query: quote, ignoreDiacritics: true, quote: true });
    },
    [jumpToPage],
  );

  const handleFile = useCallback(
    async (file: File, options: OpenOptions = {}) => {
      const { password, source } = options;
      setStatus('opening');
      pendingFileRef.current = null;
      const read = await readPdfFile(file);

      if (!read.ok) {
        setError(read.reason);
        setStatus('error');
        return;
      }

      const [result, hash] = await Promise.all([
        openPdfData(read.data, password),
        hashData(read.data),
      ]);

      if (!result.ok) {
        if (result.reason === 'password' || result.reason === 'wrong-password') {
          pendingFileRef.current = source ? { file, source } : { file };
          setFileName(file.name);
        }
        setError(result.reason);
        setStatus('error');
        return;
      }

      // Dừng OCR/tóm tắt của tài liệu cũ trước mọi bước await tiếp theo, để kết quả về
      // muộn không lẫn vào tài liệu mới.
      lifecycle.current.stopBackground();
      await closeRef.current?.();
      docRef.current = result.doc;
      closeRef.current = result.close;

      await lifecycle.current.restoreOcr(hash);

      const baseViewport = (await result.doc.getPage(1)).getViewport({ scale: 1 });
      const stored = hash ? await loadProgress(hash, result.doc.numPages) : null;
      const resumePage = stored?.page ?? 1;

      // Chặn báo cáo trang và ghi tiến độ cho tới khi cuộn xong tới trang khôi phục.
      restoringRef.current = resumePage > 1 ? resumePage : null;

      setDoc(result.doc);
      setDocId(hash);
      setOpenedProgress(
        hash ? { docId: hash, page: resumePage, updatedAt: stored?.updatedAt ?? 0 } : null,
      );
      setFileName(file.name);
      setPageNumber(resumePage);
      setPageDraft(String(resumePage));
      setPageSizes({ 1: { width: baseViewport.width, height: baseViewport.height } });
      setHistory(EMPTY_HISTORY);
      // Mức zoom theo chế độ đã chọn; khung đọc đổi kích thước (thanh bên hiện ra) thì
      // ResizeObserver bên dưới tính lại.
      const firstPage = { width: baseViewport.width, height: baseViewport.height };
      const area = availableArea();
      setScale((current) =>
        area ? scaleForMode(zoomModeRef.current, current, firstPage, area) : current,
      );
      setStatus('ready');

      // Tài liệu mới: bỏ mẫu đọc của tài liệu trước, bắt đầu đo từ trang khôi phục.
      lifecycle.current.restartClock(resumePage);

      if (hash) {
        void recordDocumentOpen({
          id: hash,
          name: file.name,
          size: file.size,
          pageCount: result.doc.numPages,
          ...(source ? { source } : {}),
        });
      }
      lifecycle.current.openSummaries(hash);
      lifecycle.current.stopBackground();
      setHighlight(null);
      lifecycle.current.beginAnalysis(result.doc, hash, resumePage);

      if (resumePage > 1) {
        setTimeout(() => {
          scrollToPage(resumePage);
          setPageNumber(resumePage);
          restoringRef.current = null;
        }, 0);
      }
    },
    [scrollToPage],
  );

  /** Nút "Mở PDF": dùng hộp chọn có handle để nhớ file; không có thì dùng `<input>`. */
  const openPicker = useCallback(async () => {
    try {
      const picked = await pickPdfFile();
      if (picked)
        await handleFile(picked.file, { source: { kind: 'file', handle: picked.handle } });
    } catch {
      inputRef.current?.click();
    }
  }, [handleFile]);

  const unlockWithPassword = useCallback(
    (password: string) => {
      const pending = pendingFileRef.current;
      if (pending) void handleFile(pending.file, { ...pending, password });
    },
    [handleFile],
  );

  const openFromUrl = useCallback(
    async (url: string) => {
      if (isFileUrl(url)) {
        setError('file-url');
        setStatus('error');
        return;
      }

      setStatus('opening');
      try {
        const response = await fetch(url);
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const blob = await response.blob();
        const file = new File([blob], fileNameFromUrl(url), {
          type: blob.type || 'application/pdf',
        });
        await handleFile(file, { source: { kind: 'url', url } });
      } catch {
        setError('fetch');
        setStatus('error');
      }
    },
    [handleFile],
  );

  // Mở PDF do context menu hoặc nút toolbar trên trang PDF đưa sang.
  useEffect(() => {
    const requested = readRequestedPdfUrl(window.location.search);
    if (requested === null) return;
    void openFromUrl(requested);
  }, [openFromUrl]);

  const handleMeasured = useCallback((page: number, size: PageSize) => {
    setPageSizes((previous) => {
      const existing = previous[page];
      if (
        existing &&
        Math.abs(existing.width - size.width) < 0.5 &&
        Math.abs(existing.height - size.height) < 0.5
      ) {
        return previous;
      }
      return { ...previous, [page]: size };
    });
  }, []);

  const handleCurrentPageChange = useCallback((page: number) => {
    const accepted = acceptPageReport(page, restoringRef.current);
    if (accepted !== null) setPageNumber(accepted);
  }, []);

  // Ghi tiến độ sau khi người dùng dừng cuộn một nhịp, tránh ghi IndexedDB liên tục.
  useEffect(() => {
    if (status !== 'ready' || !docId) return;
    const timer = setTimeout(() => {
      if (!canPersistProgress(restoringRef.current)) return;
      void saveProgress(docId, pageNumber);
    }, 400);
    return () => clearTimeout(timer);
  }, [docId, pageNumber, status]);

  /** Đóng tài liệu đang mở và xoá trạng thái phân tích trong bộ nhớ. */
  const resetDocument = useCallback(async () => {
    // Ghi ngay trang đang đọc (lần ghi chờ 400 ms sẽ bị huỷ khi đóng tài liệu).
    const closingId = docIdRef.current;
    if (closingId && canPersistProgress(restoringRef.current)) {
      await saveProgress(closingId, pageNumberRef.current);
    }
    lifecycle.current.invalidateAnalysis();
    await closeRef.current?.();
    closeRef.current = null;
    docRef.current = null;
    restoringRef.current = null;
    setDoc(null);
    setDocId(null);
    setFileName('');
    setHistory(EMPTY_HISTORY);
    setStatus('empty');
    lifecycle.current.clearAnalysis();
    setHighlight(null);
    lifecycle.current.clearRange();
    lifecycle.current.forgetSummaries();
    lifecycle.current.forgetOcr();
    lifecycle.current.stopBackground();
  }, []);

  const handleDeleteDocument = useCallback(async () => {
    if (docId === null) return;
    // Nói rõ ghi chú/highlight của tài liệu này cũng bị xoá, kèm số lượng.
    const noteCount = await countAnnotationsForDoc(docId);
    const message =
      t.deleteDocumentConfirm(fileName) + (noteCount > 0 ? t.deleteDocumentNotes(noteCount) : '');
    if (!window.confirm(message)) return;

    const ok = await deleteDocumentData(docId);
    if (!ok) {
      showToast(t.deleteFailed);
      return;
    }

    // Dừng lượt trích đang chạy và bỏ chỉ mục của tài liệu vừa xoá.
    lifecycle.current.invalidateAnalysis();
    setDocId(null);
    lifecycle.current.clearAnalysis();
    lifecycle.current.forgetSummaries();
    lifecycle.current.forgetOcr();
    lifecycle.current.stopBackground();
    showToast(t.deleteDocumentDone);
  }, [docId, fileName, showToast]);

  const handleDeleteAll = useCallback(
    async (includeNotes = false) => {
      if (!window.confirm(t.deleteAllConfirm)) return;
      // Ghi chú là nội dung người dùng tự tạo: chỉ xoá khi đã bật tuỳ chọn riêng và xác nhận lần hai.
      if (includeNotes) {
        const total = await countAllAnnotations();
        if (total > 0 && !window.confirm(t.deleteAllNotesConfirm(total))) return;
      }

      const ok = await clearAllData();
      if (!ok) {
        showToast(t.deleteFailed);
        return;
      }
      if (includeNotes && !(await clearAllAnnotations())) {
        showToast(t.deleteFailed);
        return;
      }

      await resetDocument();
      lifecycle.current.resetStats();
      showToast(includeNotes ? t.deleteAllNotesDone : t.deleteAllDone);
    },
    [resetDocument, showToast],
  );

  /** Kích thước vùng đọc trừ khoảng đệm; `null` khi chưa đo được. */
  function availableArea(): { width: number; height: number } | null {
    const scroller = contentRef.current;
    if (!scroller) return null;
    const width = scroller.clientWidth - PAGE_GUTTER_X;
    const height = scroller.clientHeight - PAGE_GUTTER_Y;
    return width > 0 ? { width, height } : null;
  }

  // Giữ đúng chỗ đang đọc khi đổi zoom: ghi lại vị trí trong trang trước khi đổi rồi cuộn lại.
  const anchorRef = useRef<ScrollAnchor | null>(null);
  const captureAnchor = useCallback(() => {
    if (anchorRef.current) return;
    const scroller = contentRef.current;
    const page = pageNumberRef.current;
    const slot = scroller?.querySelector<HTMLElement>(`.page-slot[data-page="${page}"]`);
    if (!scroller || !slot || slot.offsetHeight === 0) {
      anchorRef.current = { page, fraction: 0, left: 0.5 };
      return;
    }
    const fraction = (scroller.scrollTop - (slot.offsetTop - PAGE_TOP_MARGIN)) / slot.offsetHeight;
    const maxLeft = scroller.scrollWidth - scroller.clientWidth;
    anchorRef.current = {
      page,
      fraction: Math.min(Math.max(fraction, 0), 1),
      left: maxLeft > 0 ? scroller.scrollLeft / maxLeft : 0.5,
    };
  }, []);

  const pageSizesRef = useRef(pageSizes);
  pageSizesRef.current = pageSizes;
  const scaleRef = useRef(scale);
  scaleRef.current = scale;

  const previousScaleRef = useRef(scale);
  useEffect(() => {
    if (previousScaleRef.current === scale) return;
    previousScaleRef.current = scale;
    const anchor = anchorRef.current ?? { page: pageNumberRef.current, fraction: 0, left: 0.5 };
    anchorRef.current = null;
    const timer = setTimeout(() => {
      const scroller = contentRef.current;
      const slot = scroller?.querySelector<HTMLElement>(`.page-slot[data-page="${anchor.page}"]`);
      if (!scroller || !slot) return;
      scroller.scrollTo({
        top: Math.max(slot.offsetTop - PAGE_TOP_MARGIN + anchor.fraction * slot.offsetHeight, 0),
        left: anchor.left * Math.max(scroller.scrollWidth - scroller.clientWidth, 0),
      });
      setPageNumber(anchor.page);
    }, 0);
    return () => clearTimeout(timer);
  }, [scale]);

  const changeScale = useCallback(
    (next: number | ((current: number) => number)) => {
      captureAnchor();
      setScale(next);
    },
    [captureAnchor],
  );

  /** Tính lại zoom theo chế độ vừa/khít với trang đang đọc và khung hiện tại. */
  const refit = useCallback(
    (mode: ZoomMode) => {
      if (mode === 'custom') return;
      const area = availableArea();
      if (!area) return;
      const sizes = pageSizesRef.current;
      const page = sizes[pageNumberRef.current] ?? sizes[1] ?? FALLBACK_PAGE_SIZE;
      const next = scaleForMode(mode, scaleRef.current, page, area);
      if (Math.abs(next - scaleRef.current) >= 0.005) changeScale(next);
    },
    [changeScale],
  );

  const setZoomMode = useCallback(
    (mode: ZoomMode) => {
      setZoomModeState(mode);
      saveZoomMode(mode);
      refit(mode);
    },
    [refit],
  );

  // Khung đọc đổi kích thước (thanh bên ẩn/hiện, đổi cỡ cửa sổ): giữ trang vừa khung.
  useEffect(() => {
    const scroller = contentRef.current;
    if (!scroller || status !== 'ready' || typeof ResizeObserver === 'undefined') return;
    let frame = 0;
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => refit(zoomModeRef.current));
    });
    observer.observe(scroller);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [status, refit]);

  const customZoom = useCallback(
    (next: number | ((current: number) => number)) => {
      setZoomModeState('custom');
      saveZoomMode('custom');
      changeScale(next);
    },
    [changeScale],
  );

  const handleZoom = useCallback(
    (direction: 1 | -1) => customZoom((current) => stepZoom(current, direction)),
    [customZoom],
  );

  const handleFitWidth = useCallback(() => setZoomMode('page-width'), [setZoomMode]);

  // Ctrl + con lăn hoặc chụm hai ngón trên touchpad: zoom tài liệu thay vì zoom cả trang web.
  useEffect(() => {
    const scroller = contentRef.current;
    if (!scroller || status !== 'ready') return;
    const onWheel = (event: WheelEvent) => {
      if (!event.ctrlKey && !event.metaKey) return;
      event.preventDefault();
      customZoom((current) => wheelZoom(current, event.deltaY));
    };
    scroller.addEventListener('wheel', onWheel, { passive: false });
    return () => scroller.removeEventListener('wheel', onWheel);
  }, [status, customZoom]);

  const commitPageDraft = () => {
    const parsed = Number.parseInt(pageDraft, 10);
    if (Number.isNaN(parsed)) {
      setPageDraft(String(pageNumber));
      return;
    }
    if (parsed === pageNumber) return;
    jumpToPage(parsed);
  };

  return {
    status,
    error,
    doc,
    docId,
    fileName,
    pageNumber,
    pageDraft,
    setPageDraft,
    scale,
    zoomMode,
    setZoomMode,
    customZoom,
    pageSizes,
    highlight,
    inputRef,
    contentRef,
    docRef,
    pageNumberRef,
    goToPage,
    jumpToPage,
    navigateBack,
    navigateForward,
    backPage: history.back[history.back.length - 1] ?? null,
    unlockWithPassword,
    openPicker,
    openFromUrl,
    closeDocument: resetDocument,
    handleFile,
    handleSearchResult,
    handleCitation,
    handleMeasured,
    handleCurrentPageChange,
    handleZoom,
    handleFitWidth,
    commitPageDraft,
    handleDeleteDocument,
    handleDeleteAll,
    openedProgress,
    fallbackSize: pageSizes[1] ?? FALLBACK_PAGE_SIZE,
    totalPages: doc?.numPages ?? 0,
  };
}
