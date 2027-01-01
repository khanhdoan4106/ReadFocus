import { useCallback, useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { type PageRange } from '../core/ocr/pages';
import { chapterEstimate } from '../core/reading-time';
import { t } from '../i18n';
import { PageList } from './PageList';
import { useAsk } from './ask';
import { useFlashcards } from './flashcards';
import { useSemanticIndex } from './semantic';
import { useDocument, type DocumentLifecycle } from './hooks/useDocument';
import { useAiSettings } from './hooks/useAiSettings';
import type { Annotation, Rect } from '../core/annotate/types';
import { useAnnotations } from './hooks/useAnnotations';
import { useAnnotationUi } from './hooks/useAnnotationUi';
import { useLocalModel } from './hooks/useLocalModel';
import { useProgressSync } from './hooks/useProgressSync';
import { useExtraction } from './hooks/useExtraction';
import { useFocusTimer } from './hooks/useFocusTimer';
import { useReadAloud } from './hooks/useReadAloud';
import { useReadingStats } from './hooks/useReadingStats';
import { useOcr } from './hooks/useOcr';
import { useRunScope } from './hooks/useRunScope';
import { useSettings } from './hooks/useSettings';
import { useSummaries } from './hooks/useSummaries';
import { useShortcuts } from './hooks/useShortcuts';
import { ConsentDialog, FocusOverlay, ShortcutsDialog, Toast } from './Overlays';
import { HomeScreen } from './HomeScreen';
import { fileFromHandle, handleFromDrop } from './file-access';
import { resolveDestination } from './extract';
import type { RecentItem } from '../core/recent';
import type { DocumentSource } from '../storage/db';
import { NoticeBar } from './NoticeBar';
import { ReadAloudBar } from './ReadAloudBar';
import { Toolbar } from './Toolbar';
import { AnnotationOverlays } from './AnnotationOverlays';
import { SyncNoticeBar } from './SyncNoticeBar';
import { ViewerSidebar } from './ViewerSidebar';
import type { SearchRequest } from './Sidebar';

import { errorMessage } from './labels';

/** Giá trị ban đầu trước khi App gắn các hàm thật; không bao giờ được gọi. */
const NO_LIFECYCLE: DocumentLifecycle = {
  stopBackground: () => {},
  restoreOcr: async () => {},
  restartClock: () => {},
  openSummaries: () => {},
  beginAnalysis: () => {},
  invalidateAnalysis: () => {},
  clearAnalysis: () => {},
  clearRange: () => {},
  forgetSummaries: () => {},
  forgetOcr: () => {},
  resetStats: () => {},
};

/** Dưới độ rộng này thanh bên nổi đè lên trang (xem styles.css) thay vì bóp nhỏ trang. */
const NARROW_WINDOW = 900;

function isNarrowWindow(): boolean {
  return typeof window !== 'undefined' && window.innerWidth < NARROW_WINDOW;
}

/** Bộ lọc SVG cho màu trang "Giấy vàng": nhân từng kênh màu, trắng → #f7edd1. */
function PageFilters() {
  return (
    <svg class="page-filters" aria-hidden="true" focusable="false" width="0" height="0">
      <filter id="readfocus-paper" color-interpolation-filters="sRGB">
        <feColorMatrix type="matrix" values="0.97 0 0 0 0  0 0.93 0 0 0  0 0 0.82 0 0  0 0 0 1 0" />
      </filter>
    </svg>
  );
}

export function App() {
  const lifecycle = useRef<DocumentLifecycle>(NO_LIFECYCLE);
  const [toast, setToast] = useState<string | null>(null);
  const {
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
    backPage,
    unlockWithPassword,
    openPicker,
    openFromUrl,
    closeDocument,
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
    fallbackSize,
    totalPages,
  } = useDocument({ lifecycle, showToast: setToast });
  const [isDragging, setIsDragging] = useState(false);
  // Cửa sổ hẹp: thanh bên đè lên trang nên mặc định đóng.
  const [sidebarOpen, setSidebarOpen] = useState(() => !isNarrowWindow());
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [password, setPassword] = useState('');
  const settings = useSettings({ showToast: setToast });
  const readingWordsPerMinute = settings.wordsPerMinute;
  const setSpeed = settings.setSpeed;
  const ai = useAiSettings();
  const localModel = useLocalModel();
  const aiSettings = ai.settings;
  const aiKey = ai.apiKey;
  const [searchRequest, setSearchRequest] = useState<SearchRequest>({ id: 0, query: null });

  // Văn bản OCR đã lưu, dùng thay cho lớp chữ trống khi lập chỉ mục.
  const ocrTextRef = useRef<Map<number, string>>(new Map());
  // Khoảng trang đã lập chỉ mục gần nhất, để lập lại sau OCR.
  const indexedRangeRef = useRef<PageRange | null>(null);

  const extraction = useExtraction({ ocrTextRef, indexedRangeRef });
  const { analysis, toc, searchIndex, pageWords, extractedPages } = extraction;
  const runExtraction = extraction.runExtraction;
  const stats = useReadingStats({
    ready: status === 'ready',
    pageNumber,
    pageWords,
    setSpeed,
  });

  const scope = useRunScope();
  const ocr = useOcr({ docRef, docId, scope, ocrTextRef, indexedRangeRef, runExtraction });
  const ocrPages = ocr.pages;
  const currentSection = useMemo(() => {
    if (!toc || toc.items.length === 0) return null;
    return (
      toc.items.find((item) => pageNumber >= item.startPage && pageNumber <= item.endPage) ?? null
    );
  }, [toc, pageNumber]);

  const summarize = useSummaries({
    docId,
    scope,
    ai,
    ready: status === 'ready',
    toc,
    currentSection,
    extractedPages,
    analysis,
    onSelectPage: jumpToPage,
  });

  /** Dừng mọi lượt tóm tắt và xoá trạng thái của chúng (mở file khác, đóng, xoá dữ liệu). */
  const resetBackgroundRuns = useCallback(() => {
    scope.stop();
    ocr.clear();
    summarize.clear();
  }, [scope.stop, ocr.clear, summarize.clear]);

  lifecycle.current = {
    stopBackground: resetBackgroundRuns,
    restoreOcr: ocr.load,
    restartClock: stats.restartClock,
    openSummaries: summarize.load,
    beginAnalysis: extraction.begin,
    invalidateAnalysis: extraction.invalidate,
    clearAnalysis: extraction.clear,
    clearRange: extraction.clearRange,
    forgetSummaries: summarize.forget,
    forgetOcr: ocr.forget,
    resetStats: stats.reset,
  };

  const ensureAskConsent = ai.ensureConsent;
  const semantic = useSemanticIndex({
    docId,
    pages: extractedPages,
    settings: aiSettings,
    apiKey: aiKey,
    localModelReady: localModel.state === 'ready',
  });
  const ask = useAsk({
    docId,
    pages: extractedPages,
    index: searchIndex,
    semantic,
    settings: aiSettings,
    apiKey: aiKey,
    ensureConsent: ensureAskConsent,
  });
  const flashcards = useFlashcards({
    docId,
    summaries: summarize.records,
    section: currentSection,
    pages: extractedPages,
    settings: aiSettings,
    apiKey: aiKey,
    ensureConsent: ensureAskConsent,
  });
  useEffect(() => {
    if (toast === null) return;
    const id = setTimeout(() => setToast(null), 6000);
    return () => clearTimeout(id);
  }, [toast]);

  const chapterMinutes = chapterEstimate(toc, pageNumber, readingWordsPerMinute);
  const focus = useFocusTimer({ showToast: setToast, chapterMinutes });
  const {
    timer,
    remainingMs: remainingTimerMs,
    bandHeight,
    bandTop,
    focusMode,
    fullscreen,
    toggleTimer,
    toggleFocusMode,
    toggleFullscreen,
    moveBand,
  } = focus;
  const progressSync = useProgressSync({
    docId,
    pageNumber,
    totalPages,
    ready: status === 'ready',
    openedProgress,
    goToPage: jumpToPage,
  });
  const annotations = useAnnotations({ docId, pages: extractedPages });
  const readAloud = useReadAloud({
    docId,
    texts: annotations.textByPage,
    totalPages,
    pageNumberRef,
    goToPage,
    showToast: setToast,
  });
  const [flashId, setFlashId] = useState<string | null>(null);
  const annotationUi = useAnnotationUi({
    api: annotations,
    pages: extractedPages,
    getCurrentPage: () => pageNumberRef.current,
    ready: status === 'ready',
    showToast: setToast,
  });
  // Trang nào cũng nhận danh sách chú thích của riêng nó; highlight chữ mồ côi không được vẽ.
  const annotationsByPage = useMemo(() => {
    const map = new Map<number, Annotation[]>();
    for (const item of annotations.items) {
      // Chỉ vẽ highlight đã có rect đúng: `orphan` không có chỗ, `moved` chờ tính lại rect từ text layer.
      if (annotations.statuses.get(item.id) !== 'ok') continue;
      map.set(item.page, [...(map.get(item.page) ?? []), item]);
    }
    return map;
  }, [annotations.items, annotations.statuses]);
  const handleJumpNote = useCallback(
    (annotation: Annotation) => {
      jumpToPage(annotation.page);
      if (isNarrowWindow()) setSidebarOpen(false);
      setFlashId(annotation.id);
      setTimeout(() => setFlashId((current) => (current === annotation.id ? null : current)), 1800);
    },
    [jumpToPage],
  );
  const handleFollowLink = useCallback(
    async (dest: string | unknown[]) => {
      const current = docRef.current;
      if (!current) return;
      const page = await resolveDestination(current, dest);
      if (page !== null) jumpToPage(page);
    },
    [jumpToPage],
  );
  const handleOpenRecent = useCallback(
    async (item: RecentItem, source: DocumentSource | null) => {
      if (source?.kind === 'url') {
        await openFromUrl(source.url);
        return;
      }
      if (source?.kind === 'file') {
        const reopened = await fileFromHandle(source.handle);
        if (reopened.ok) {
          await handleFile(reopened.file, { source });
          return;
        }
        if (reopened.reason === 'denied') {
          setToast(t.recentPermissionDenied);
          return;
        }
      }
      // Không có cách mở lại (file mở bằng <input> hoặc đã bị chuyển chỗ): cho chọn lại file.
      setToast(t.recentNeedsFile(item.name));
      await openPicker();
    },
    [openFromUrl, handleFile, openPicker],
  );
  const reflowByPage = useMemo(() => {
    const map = new Map<number, Array<{ id: string; start: number; end: number }>>();
    for (const item of annotations.moved) {
      map.set(item.page, [...(map.get(item.page) ?? []), item]);
    }
    return map;
  }, [annotations.moved]);
  // Highlight `moved` mà text layer đã dựng nhưng ánh xạ vẫn thất bại: tab Ghi chú cho gắn lại.
  const [reflowFailed, setReflowFailed] = useState<ReadonlySet<string>>(() => new Set());
  const handleReflowFailed = useCallback((id: string) => {
    setReflowFailed((current) => (current.has(id) ? current : new Set(current).add(id)));
  }, []);
  const stuckAnnotations = useMemo(
    () => new Set(annotations.moved.filter((m) => reflowFailed.has(m.id)).map((m) => m.id)),
    [annotations.moved, reflowFailed],
  );
  useEffect(() => setReflowFailed(new Set()), [docId]);
  const annotationItems = annotations.items;
  const changeAnnotation = annotations.change;
  const handleReflow = useCallback(
    (id: string, start: number, end: number, rects: Rect[]) => {
      const target = annotationItems.find((item) => item.id === id);
      if (!target || target.anchor.type !== 'text') return;
      // Giữ nguyên quote/prefix/suffix; chỉ đổi vị trí và rect (updatedAt tăng theo).
      changeAnnotation(id, { anchor: { ...target.anchor, start, end, rects } });
    },
    [annotationItems, changeAnnotation],
  );
  const handleOpenSearch = useCallback((query: string | null = null) => {
    setSidebarOpen(true);
    setSearchRequest((value) => ({ id: value.id + 1, query }));
  }, []);
  const needsPassword = status === 'error' && (error === 'password' || error === 'wrong-password');
  const noteCounts = useMemo(() => {
    const counts = new Map<number, number>();
    for (const item of annotations.items) counts.set(item.page, (counts.get(item.page) ?? 0) + 1);
    return counts;
  }, [annotations.items]);
  const handleToggleSidebar = useCallback(() => setSidebarOpen((open) => !open), []);
  /**
   * Chọn trang từ mục lục, hình thu nhỏ hay ghi chú. Cửa sổ hẹp thì thanh bên đang đè lên trang,
   * nên đóng lại để thấy ngay trang vừa nhảy tới (mở lại bằng T hoặc nút thanh bên).
   */
  const selectPageFromSidebar = useCallback(
    (page: number) => {
      jumpToPage(page);
      if (isNarrowWindow()) setSidebarOpen(false);
    },
    [jumpToPage],
  );
  useShortcuts({
    ready: status === 'ready',
    docRef,
    pageNumberRef,
    focusMode,
    goToPage,
    toggleFocusMode,
    toggleTimer,
    onReadAloud: readAloud.toggle,
    moveBand,
    onOpenSearch: () => handleOpenSearch(),
    onToggleSidebar: handleToggleSidebar,
    onHighlight: () => annotationUi.highlightSelection(annotationUi.color, false),
    onPageNote: annotationUi.addPageNote,
    onBack: navigateBack,
    onForward: navigateForward,
    onZoom: handleZoom,
    onFitWidth: handleFitWidth,
    onShowShortcuts: () => setShortcutsOpen(true),
    scrollerRef: contentRef,
  });

  return (
    <div
      class="app"
      onDragOver={(event) => {
        event.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={(event) => {
        const next = event.relatedTarget as Node | null;
        if (!next || !event.currentTarget.contains(next)) setIsDragging(false);
      }}
      onDrop={(event) => {
        event.preventDefault();
        setIsDragging(false);
        const file = event.dataTransfer?.files[0];
        // Handle phải lấy ngay trong sự kiện drop; có handle thì mở lại được từ "Đọc gần đây".
        const handle = handleFromDrop(event);
        if (file) {
          void handle.then((found) =>
            handleFile(file, found ? { source: { kind: 'file', handle: found } } : {}),
          );
        }
      }}
    >
      <Toolbar
        ready={status === 'ready'}
        fileName={fileName}
        profileKind={status === 'ready' && analysis.phase === 'done' ? analysis.profile.kind : null}
        timer={timer}
        remainingMs={remainingTimerMs}
        pageNumber={pageNumber}
        pageDraft={pageDraft}
        totalPages={totalPages}
        scale={scale}
        zoomMode={zoomMode}
        sidebarOpen={sidebarOpen}
        areaMode={annotationUi.areaMode}
        focusMode={focusMode}
        readingAloud={readAloud.status !== 'idle'}
        backPage={backPage}
        inputRef={inputRef}
        onOpenFile={(file) => void handleFile(file)}
        onChooseFile={() => void openPicker()}
        onClose={() => void closeDocument()}
        onPrevious={() => goToPage(pageNumberRef.current - 1)}
        onNext={() => goToPage(pageNumberRef.current + 1)}
        onBack={navigateBack}
        onChangePageDraft={setPageDraft}
        onCommitPageDraft={commitPageDraft}
        onZoom={handleZoom}
        onZoomMode={setZoomMode}
        onZoomTo={(value) => customZoom(value)}
        onToggleTimer={toggleTimer}
        onToggleSidebar={handleToggleSidebar}
        onToggleAreaMode={annotationUi.toggleAreaMode}
        onToggleFocusMode={toggleFocusMode}
        onReadAloud={readAloud.status === 'idle' ? readAloud.toggle : readAloud.stop}
        onShowShortcuts={() => setShortcutsOpen(true)}
      />

      <SyncNoticeBar sync={progressSync} />

      <NoticeBar
        ready={status === 'ready'}
        pageNumber={pageNumber}
        totalPages={totalPages}
        extraction={extraction}
        ocr={ocr}
        onStartIndexing={() => extraction.startIndexing(doc, docId)}
      />

      <div class="workspace">
        <main class={`content${status === 'ready' ? ' content--document' : ''}`} ref={contentRef}>
          {status === 'empty' && (
            <HomeScreen
              onChooseFile={() => void openPicker()}
              onOpenRecent={(item, source) => void handleOpenRecent(item, source)}
              showToast={setToast}
            />
          )}

          {status === 'opening' && <p class="status">{t.loading}</p>}

          {status === 'error' && (
            <div class="empty" role="alert">
              <h1>{needsPassword ? t.passwordTitle : t.errorTitle}</h1>
              {needsPassword && fileName !== '' && <p class="empty__file">{fileName}</p>}
              <p class="empty__hint">{errorMessage(error)}</p>
              {needsPassword && (
                <form
                  class="password-form"
                  onSubmit={(event) => {
                    event.preventDefault();
                    if (password === '') return;
                    unlockWithPassword(password);
                    setPassword('');
                  }}
                >
                  <label class="password-form__field">
                    <span>{t.passwordLabel}</span>
                    <input
                      type="password"
                      autocomplete="off"
                      value={password}
                      autoFocus
                      onInput={(event) => setPassword(event.currentTarget.value)}
                    />
                  </label>
                  <button type="submit" class="empty__action" disabled={password === ''}>
                    {t.passwordSubmit}
                  </button>
                </form>
              )}
              <button
                type="button"
                class="empty__action empty__action--secondary"
                onClick={() => void openPicker()}
              >
                {t.retry}
              </button>
            </div>
          )}

          {status === 'ready' && doc && (
            <PageList
              doc={doc}
              scale={scale}
              sizes={pageSizes}
              fallbackSize={fallbackSize}
              highlight={highlight}
              ocrPages={ocrPages}
              annotations={annotationsByPage}
              areaMode={annotationUi.areaMode}
              flashId={flashId}
              pageTexts={annotations.textByPage}
              reflow={reflowByPage}
              onReflow={handleReflow}
              onReflowFailed={handleReflowFailed}
              speech={readAloud.position}
              onDrawArea={annotationUi.addAreaNote}
              onOpenAnnotation={annotationUi.openPopover}
              scrollerRef={contentRef}
              onMeasured={handleMeasured}
              onCurrentPageChange={handleCurrentPageChange}
              onFollowLink={(dest) => void handleFollowLink(dest)}
            />
          )}
        </main>

        {status === 'ready' && sidebarOpen && !focusMode && (
          // Chỉ hiện ở cửa sổ hẹp (CSS): bấm ra ngoài thanh bên để đóng nó.
          <div class="sidebar-backdrop" aria-hidden="true" onClick={() => setSidebarOpen(false)} />
        )}

        {status === 'ready' && sidebarOpen && !focusMode && (
          <ViewerSidebar
            doc={doc}
            noteCounts={noteCounts}
            localModel={localModel}
            annotations={annotations}
            annotationUi={annotationUi}
            progressSync={progressSync}
            stuckAnnotations={stuckAnnotations}
            showToast={setToast}
            onJumpNote={handleJumpNote}
            ready
            pageNumber={pageNumber}
            totalPages={totalPages}
            docId={docId}
            fileName={fileName}
            wordsPerMinute={readingWordsPerMinute}
            chapterMinutes={chapterMinutes}
            currentSection={currentSection}
            searchRequest={searchRequest}
            extraction={extraction}
            focus={focus}
            stats={stats}
            settings={settings}
            ai={ai}
            summarize={summarize}
            semantic={semantic}
            flashcards={flashcards}
            ask={ask}
            onDeleteDocument={() => void handleDeleteDocument()}
            onDeleteAll={(includeNotes) => void handleDeleteAll(includeNotes)}
            onSelectPage={selectPageFromSidebar}
            onSelectCitation={handleCitation}
            onSelectResult={handleSearchResult}
          />
        )}
      </div>

      {focusMode && (
        <FocusOverlay
          bandTop={bandTop}
          bandHeight={bandHeight}
          timer={timer}
          remainingMs={remainingTimerMs}
          fullscreen={fullscreen}
          onToggleFullscreen={toggleFullscreen}
          onExit={toggleFocusMode}
        />
      )}

      <ReadAloudBar api={readAloud} />

      <AnnotationOverlays
        ui={annotationUi}
        api={annotations}
        onSearchText={(text) => handleOpenSearch(text)}
        showToast={setToast}
      />

      {toast !== null && <Toast message={toast} onDismiss={() => setToast(null)} />}

      {ai.consentOpen && (
        <ConsentDialog
          providerId={aiSettings.providerId}
          onAccept={ai.acceptConsent}
          onCancel={ai.cancelConsent}
        />
      )}

      <PageFilters />

      {shortcutsOpen && <ShortcutsDialog onClose={() => setShortcutsOpen(false)} />}

      {isDragging && <div class="drop-overlay">{t.dropActive}</div>}
    </div>
  );
}
