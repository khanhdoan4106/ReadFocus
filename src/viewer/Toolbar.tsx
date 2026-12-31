import type { RefObject } from 'preact';
import type { DocKind } from '../core/profile';
import type { FocusTimer } from '../core/focus';
import { formatTimer } from '../core/focus';
import { readingProgress, ZOOM_PRESETS, type ZoomMode } from '../core/pagination';
import { t } from '../i18n';
import {
  IconArea,
  IconBack,
  IconChevronLeft,
  IconChevronRight,
  IconClose,
  IconFocus,
  IconFolder,
  IconKeyboard,
  IconMinus,
  IconPlus,
  IconSidebar,
  IconSpeaker,
} from './icons';

import { profileLabel, timerModeLabel } from './labels';

type Props = {
  ready: boolean;
  fileName: string;
  /** Loại tài liệu đã nhận biết; `null` khi chưa phân tích xong. */
  profileKind: DocKind | null;
  timer: FocusTimer;
  remainingMs: number;
  pageNumber: number;
  pageDraft: string;
  totalPages: number;
  scale: number;
  zoomMode: ZoomMode;
  sidebarOpen: boolean;
  areaMode: boolean;
  focusMode: boolean;
  readingAloud: boolean;
  /** Trang sẽ quay về khi bấm "Quay lại"; `null` khi chưa nhảy trang nào. */
  backPage: number | null;
  inputRef: RefObject<HTMLInputElement | null>;
  onOpenFile: (file: File) => void;
  /** Mở hộp chọn file (nhớ file cho "Đọc gần đây" khi trình duyệt hỗ trợ). */
  onChooseFile: () => void;
  onClose: () => void;
  onPrevious: () => void;
  onNext: () => void;
  onBack: () => void;
  onChangePageDraft: (value: string) => void;
  onCommitPageDraft: () => void;
  onZoom: (direction: 1 | -1) => void;
  onZoomMode: (mode: ZoomMode) => void;
  onZoomTo: (scale: number) => void;
  onToggleTimer: () => void;
  onToggleSidebar: () => void;
  onToggleAreaMode: () => void;
  onToggleFocusMode: () => void;
  onReadAloud: () => void;
  onShowShortcuts: () => void;
};

/** Giá trị của menu zoom: chế độ vừa khung hoặc một mức phần trăm cố định. */
function onZoomSelect(value: string, props: Pick<Props, 'onZoomMode' | 'onZoomTo'>): void {
  if (value === 'page-width' || value === 'page-fit') {
    props.onZoomMode(value);
    return;
  }
  const percent = Number(value);
  if (Number.isFinite(percent) && percent > 0) props.onZoomTo(percent / 100);
}

export function Toolbar(props: Props) {
  const {
    ready,
    fileName,
    profileKind,
    timer,
    remainingMs,
    pageNumber,
    pageDraft,
    totalPages,
    scale,
    zoomMode,
    sidebarOpen,
    areaMode,
    focusMode,
    readingAloud,
    backPage,
    inputRef,
    onOpenFile,
    onChooseFile,
    onClose,
    onPrevious,
    onNext,
    onBack,
    onChangePageDraft,
    onCommitPageDraft,
    onZoom,
    onToggleTimer,
    onToggleSidebar,
    onToggleAreaMode,
    onToggleFocusMode,
    onReadAloud,
    onShowShortcuts,
  } = props;
  const percent = Math.round(scale * 100);
  const progress = Math.round(readingProgress(pageNumber, totalPages) * 100);
  const fitLabel = (mode: ZoomMode, label: string) => (zoomMode === mode ? `✓ ${label}` : label);

  return (
    <header class="toolbar-wrap">
      <div class="toolbar" role="group" aria-label={t.toolbarLabel}>
        <div class="toolbar__start">
          <button
            type="button"
            class={`toolbar__button${ready ? ' toolbar__button--primary' : ''}`}
            aria-label={t.openFile}
            title={t.openFile}
            onClick={onChooseFile}
          >
            <IconFolder />
            <span>{t.openFile}</span>
          </button>
          <input
            ref={inputRef}
            type="file"
            accept="application/pdf,.pdf"
            hidden
            onChange={(event) => {
              const file = event.currentTarget.files?.[0];
              if (file) void onOpenFile(file);
              event.currentTarget.value = '';
            }}
          />

          {ready && (
            <span class="toolbar__name" title={fileName}>
              {fileName || t.fileNameUnknown}
            </span>
          )}

          {profileKind !== null && (
            <span class="toolbar__profile">{profileLabel(profileKind)}</span>
          )}

          {ready && (
            <button
              type="button"
              class="toolbar__icon toolbar__close"
              aria-label={t.closeDocument}
              title={t.closeDocument}
              onClick={onClose}
            >
              <IconClose />
            </button>
          )}
        </div>

        {ready && (
          <div class="toolbar__center">
            {backPage !== null && (
              <button
                type="button"
                class="toolbar__button toolbar__button--ghost toolbar__back"
                title={`${t.navBack(backPage)} (Alt + ←)`}
                aria-label={t.navBack(backPage)}
                onClick={onBack}
              >
                <IconBack />
                <span class="toolbar__label">{t.navBackShort}</span>
              </button>
            )}
            <div class="toolbar__group toolbar__pager">
              <button
                type="button"
                class="toolbar__icon"
                aria-label={t.previousPage}
                title={`${t.previousPage} (←)`}
                disabled={pageNumber <= 1}
                onClick={() => onPrevious()}
              >
                <IconChevronLeft />
              </button>
              <input
                class="toolbar__page"
                type="text"
                inputMode="numeric"
                aria-label={t.pageInputLabel}
                value={pageDraft}
                size={Math.max(String(totalPages).length, 2)}
                onFocus={(event) => event.currentTarget.select()}
                onInput={(event) => onChangePageDraft(event.currentTarget.value)}
                onBlur={onCommitPageDraft}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    onCommitPageDraft();
                    event.currentTarget.blur();
                  } else if (event.key === 'Escape') {
                    onChangePageDraft(String(pageNumber));
                    event.currentTarget.blur();
                  }
                }}
              />
              <span class="toolbar__total" aria-hidden="true">
                {t.pageTotal(Math.max(totalPages, 1))}
              </span>
              <span class="visually-hidden">
                {t.pageLabel(pageNumber, Math.max(totalPages, 1))}
              </span>
              <button
                type="button"
                class="toolbar__icon"
                aria-label={t.nextPage}
                title={`${t.nextPage} (→)`}
                disabled={pageNumber >= totalPages}
                onClick={() => onNext()}
              >
                <IconChevronRight />
              </button>
            </div>
          </div>
        )}

        {ready && (
          <div class="toolbar__end">
            {timer.status !== 'idle' && (
              <button
                type="button"
                class={`toolbar__button toolbar__timer${
                  timer.status === 'paused' ? ' toolbar__timer--paused' : ''
                }`}
                aria-label={t.timerToggleAria(timerModeLabel(timer.mode), formatTimer(remainingMs))}
                onClick={onToggleTimer}
              >
                <span class="toolbar__timer-mode">{timerModeLabel(timer.mode)}</span>
                <span class="toolbar__timer-time">{formatTimer(remainingMs)}</span>
              </button>
            )}

            <div class="toolbar__group toolbar__zoom-group">
              <button
                type="button"
                class="toolbar__icon"
                aria-label={t.zoomOut}
                title={`${t.zoomOut} (Ctrl + −)`}
                onClick={() => onZoom(-1)}
              >
                <IconMinus />
              </button>
              <select
                class="toolbar__zoom"
                aria-label={t.zoomMenuLabel}
                value="current"
                onChange={(event) => {
                  const value = event.currentTarget.value;
                  // Giữ ô chọn hiện phần trăm hiện tại; lựa chọn chỉ là lệnh.
                  event.currentTarget.value = 'current';
                  onZoomSelect(value, props);
                }}
              >
                <option value="current" hidden>
                  {t.zoomCurrent(percent)}
                </option>
                <option value="page-width">{fitLabel('page-width', t.zoomFitWidth)}</option>
                <option value="page-fit">{fitLabel('page-fit', t.zoomFitPage)}</option>
                <option disabled>──────</option>
                {ZOOM_PRESETS.map((value) => (
                  <option key={value} value={String(value)}>
                    {zoomMode === 'custom' && value === percent ? `✓ ${value}%` : `${value}%`}
                  </option>
                ))}
              </select>
              <button
                type="button"
                class="toolbar__icon"
                aria-label={t.zoomIn}
                title={`${t.zoomIn} (Ctrl + =)`}
                onClick={() => onZoom(1)}
              >
                <IconPlus />
              </button>
            </div>

            <div class="toolbar__group toolbar__tools">
              <button
                type="button"
                class={`toolbar__icon${areaMode ? ' toolbar__icon--on' : ''}`}
                aria-pressed={areaMode}
                aria-label={t.annotAreaMode}
                title={t.annotAreaModeHint}
                onClick={() => onToggleAreaMode()}
              >
                <IconArea />
              </button>
              <button
                type="button"
                class={`toolbar__icon${focusMode ? ' toolbar__icon--on' : ''}`}
                aria-pressed={focusMode}
                aria-label={t.focusModeToggle}
                title={`${t.focusModeToggle} (F)`}
                onClick={onToggleFocusMode}
              >
                <IconFocus />
              </button>
              <button
                type="button"
                class={`toolbar__icon${readingAloud ? ' toolbar__icon--on' : ''}`}
                aria-pressed={readingAloud}
                aria-label={t.readAloud}
                title={`${t.readAloudHint} (R)`}
                onClick={onReadAloud}
              >
                <IconSpeaker />
              </button>
              <button
                type="button"
                class="toolbar__icon"
                aria-label={t.shortcutsHelpOpen}
                title={`${t.shortcutsHelpOpen} (?)`}
                onClick={onShowShortcuts}
              >
                <IconKeyboard />
              </button>
              <button
                type="button"
                class={`toolbar__icon${sidebarOpen ? ' toolbar__icon--on' : ''}`}
                aria-label={sidebarOpen ? t.sidebarHide : t.sidebarShow}
                aria-expanded={sidebarOpen}
                aria-controls="viewer-sidebar"
                title={`${sidebarOpen ? t.sidebarHide : t.sidebarShow} (T)`}
                onClick={() => onToggleSidebar()}
              >
                <IconSidebar />
              </button>
            </div>
          </div>
        )}
      </div>
      {ready && (
        <div
          class="reading-progress"
          role="progressbar"
          aria-label={t.readingProgress(progress)}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={progress}
        >
          <div class="reading-progress__bar" style={{ width: `${progress}%` }} />
        </div>
      )}
    </header>
  );
}
