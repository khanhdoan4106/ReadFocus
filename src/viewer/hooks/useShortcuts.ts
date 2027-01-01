import type { PDFDocumentProxy } from 'pdfjs-dist';
import { useEffect } from 'preact/hooks';

import type { RefObject } from 'preact';

type Input = {
  /** Có tài liệu đang mở và đọc được. */
  ready: boolean;
  docRef: RefObject<PDFDocumentProxy | null>;
  pageNumberRef: RefObject<number>;
  focusMode: boolean;
  goToPage: (page: number) => void;
  toggleFocusMode: () => void;
  toggleTimer: () => void;
  /** Phím R: đọc thành tiếng, tạm dừng, đọc tiếp. */
  onReadAloud: () => void;
  moveBand: (delta: number) => void;
  /** Mở thanh bên và đưa focus vào ô tìm kiếm. */
  onOpenSearch: () => void;
  onToggleSidebar: () => void;
  /** Phím H: highlight vùng chữ đang chọn. */
  onHighlight: () => void;
  /** Phím N: ghi chú cho trang đang đọc. */
  onPageNote: () => void;
  /** Alt+← / Alt+→: quay lại hoặc tiến tới sau khi nhảy trang. */
  onBack: () => void;
  onForward: () => void;
  /** Ctrl + = / − / 0: zoom tài liệu (thay cho zoom cả trang của trình duyệt). */
  onZoom: (direction: 1 | -1) => void;
  onFitWidth: () => void;
  /** Phím ?: bảng phím tắt. */
  onShowShortcuts: () => void;
  /** Cuộn vùng đọc một màn hình (Space, PageUp/PageDown). */
  scrollerRef: RefObject<HTMLElement | null>;
};

/**
 * Phím tắt của viewer. Không chạy khi đang gõ trong ô nhập, khi có hộp thoại phương thức
 * đang mở hoặc khi giữ Alt/Ctrl/Meta.
 */
export function useShortcuts({
  ready,
  docRef,
  pageNumberRef,
  focusMode,
  goToPage,
  toggleFocusMode,
  toggleTimer,
  onReadAloud,
  moveBand,
  onOpenSearch,
  onToggleSidebar,
  onHighlight,
  onPageNote,
  onBack,
  onForward,
  onZoom,
  onFitWidth,
  onShowShortcuts,
  scrollerRef,
}: Input) {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (docRef.current === null || !ready) return;
      const target = event.target as HTMLElement | null;
      // Ctrl/⌘ + F: tìm của ReadFocus tìm được cả các trang chưa vẽ, còn tìm của trình duyệt
      // chỉ thấy vài trang đang hiển thị. Chạy cả khi đang gõ trong ô khác.
      if (
        (event.ctrlKey || event.metaKey) &&
        !event.altKey &&
        !event.shiftKey &&
        event.key.toLowerCase() === 'f' &&
        !document.querySelector('[aria-modal="true"]')
      ) {
        event.preventDefault();
        if (focusMode) toggleFocusMode();
        onOpenSearch();
        return;
      }
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
      if (target?.isContentEditable) return;
      // Đang ở hàng tab: ←/→/Home/End thuộc về tablist (xem Sidebar), không chuyển trang.
      if (
        target?.closest('[role="tablist"]') &&
        ['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)
      ) {
        return;
      }
      // Hộp thoại đang mở: phím tắt của viewer không được chạy phía sau nó.
      if (document.querySelector('[aria-modal="true"]')) return;

      // Ctrl/⌘ + = − 0: zoom tài liệu như trình xem PDF của Chrome.
      if ((event.ctrlKey || event.metaKey) && !event.altKey) {
        if (event.key === '=' || event.key === '+') {
          event.preventDefault();
          onZoom(1);
        } else if (event.key === '-' || event.key === '_') {
          event.preventDefault();
          onZoom(-1);
        } else if (event.key === '0') {
          event.preventDefault();
          onFitWidth();
        }
        return;
      }
      if (event.altKey && !event.ctrlKey && !event.metaKey) {
        if (event.key === 'ArrowLeft') {
          event.preventDefault();
          onBack();
        } else if (event.key === 'ArrowRight') {
          event.preventDefault();
          onForward();
        }
        return;
      }
      if (event.altKey || event.ctrlKey || event.metaKey) return;

      if (focusMode) {
        if (event.key === 'Escape') {
          event.preventDefault();
          toggleFocusMode();
          return;
        }
        if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
          event.preventDefault();
          const delta = event.key === 'ArrowUp' ? -32 : 32;
          moveBand(delta);
          return;
        }
      }

      if (event.key === '?') {
        event.preventDefault();
        onShowShortcuts();
        return;
      }

      if (event.key === '/') {
        event.preventDefault();
        if (focusMode) toggleFocusMode();
        onOpenSearch();
      } else if (event.key === 'f' || event.key === 'F') {
        event.preventDefault();
        toggleFocusMode();
      } else if (event.key === 'h' || event.key === 'H') {
        event.preventDefault();
        onHighlight();
      } else if (event.key === 'n' || event.key === 'N') {
        event.preventDefault();
        onPageNote();
      } else if (event.key === 't' || event.key === 'T') {
        event.preventDefault();
        onToggleSidebar();
      } else if (event.key === 'p' || event.key === 'P') {
        event.preventDefault();
        toggleTimer();
      } else if (event.key === 'r' || event.key === 'R') {
        event.preventDefault();
        onReadAloud();
      } else if (event.key === ' ') {
        // Space cuộn một màn hình như mọi trình đọc PDF (Shift + Space cuộn lên). Để nút hoặc
        // liên kết đang có focus tự xử lý Space.
        if (target?.tagName === 'BUTTON' || target?.tagName === 'A') return;
        const scroller = scrollerRef.current;
        if (!scroller) return;
        event.preventDefault();
        const step = scroller.clientHeight * 0.9;
        scroller.scrollBy({ top: event.shiftKey ? -step : step });
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        goToPage(pageNumberRef.current + 1);
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault();
        goToPage(pageNumberRef.current - 1);
      } else if (event.key === 'Home') {
        event.preventDefault();
        goToPage(1);
      } else if (event.key === 'End') {
        event.preventDefault();
        goToPage(docRef.current.numPages);
      } else if (event.key === 'PageDown' || event.key === 'PageUp') {
        const scroller = scrollerRef.current;
        // Focus đang trong vùng đọc thì để trình duyệt tự cuộn.
        if (!scroller || (target && scroller.contains(target))) return;
        event.preventDefault();
        const step = scroller.clientHeight * 0.9;
        scroller.scrollBy({ top: event.key === 'PageDown' ? step : -step });
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    docRef,
    focusMode,
    goToPage,
    moveBand,
    onHighlight,
    onOpenSearch,
    onPageNote,
    onBack,
    onForward,
    onZoom,
    onFitWidth,
    onShowShortcuts,
    scrollerRef,
    onToggleSidebar,
    pageNumberRef,
    ready,
    toggleFocusMode,
    toggleTimer,
    onReadAloud,
  ]);
}
