import type { PDFDocumentProxy, RenderTask } from 'pdfjs-dist';
import { useEffect, useRef, useState } from 'preact/hooks';
import { thumbnailScale } from '../core/pagination';
import { t } from '../i18n';

type Props = {
  doc: PDFDocumentProxy;
  currentPage: number;
  /** Số ghi chú/highlight theo trang, để đánh dấu trang có ghi chú. */
  noteCounts: ReadonlyMap<number, number>;
  onSelectPage: (page: number) => void;
};

/** Chiều rộng ảnh thu nhỏ (CSS px); canvas vẽ theo devicePixelRatio cho nét. */
const THUMB_WIDTH = 112;

/**
 * Một ảnh thu nhỏ: chỉ vẽ khi lọt vào vùng nhìn thấy của danh sách (IntersectionObserver),
 * huỷ lượt vẽ khi bị cuộn qua nhanh hoặc khi đóng tab.
 */
function Thumbnail({
  doc,
  page,
  current,
  notes,
  onSelect,
}: {
  doc: PDFDocumentProxy;
  page: number;
  current: boolean;
  notes: number;
  onSelect: () => void;
}) {
  const buttonRef = useRef<HTMLButtonElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [visible, setVisible] = useState(false);
  const [drawn, setDrawn] = useState(false);

  useEffect(() => {
    const element = buttonRef.current;
    if (!element) return;
    if (typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => setVisible(entries.some((entry) => entry.isIntersecting)),
      { rootMargin: '200px 0px' },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!visible || drawn) return;
    let cancelled = false;
    let task: RenderTask | undefined;
    void (async () => {
      try {
        const pdfPage = await doc.getPage(page);
        if (cancelled) return;
        const base = pdfPage.getViewport({ scale: 1 });
        const ratio = window.devicePixelRatio || 1;
        const viewport = pdfPage.getViewport({ scale: thumbnailScale(base.width, THUMB_WIDTH) });
        const canvas = canvasRef.current;
        const context = canvas?.getContext('2d');
        if (!canvas || !context) return;
        canvas.width = Math.floor(viewport.width * ratio);
        canvas.height = Math.floor(viewport.height * ratio);
        canvas.style.aspectRatio = `${viewport.width} / ${viewport.height}`;
        task = pdfPage.render({
          canvas,
          canvasContext: context,
          viewport,
          transform: ratio !== 1 ? [ratio, 0, 0, ratio, 0, 0] : undefined,
        });
        await task.promise;
        if (!cancelled) setDrawn(true);
      } catch {
        // Ảnh thu nhỏ lỗi thì để khung trống; trang lớn vẫn hiển thị và báo lỗi riêng.
      }
    })();
    return () => {
      cancelled = true;
      task?.cancel();
    };
  }, [visible, drawn, doc, page]);

  // Trang đang đọc luôn nằm trong tầm nhìn của danh sách.
  useEffect(() => {
    if (current) buttonRef.current?.scrollIntoView?.({ block: 'nearest' });
  }, [current]);

  return (
    <button
      ref={buttonRef}
      type="button"
      class={`thumb${current ? ' thumb--current' : ''}`}
      aria-label={notes > 0 ? t.thumbPageWithNotes(page, notes) : t.thumbPage(page)}
      aria-current={current ? 'page' : undefined}
      onClick={onSelect}
    >
      <span class="thumb__frame">
        <canvas
          ref={canvasRef}
          class={drawn ? 'thumb__canvas thumb__canvas--drawn' : 'thumb__canvas'}
        />
        {notes > 0 && (
          <span class="thumb__notes" aria-hidden="true">
            {notes}
          </span>
        )}
      </span>
      <span class="thumb__label" aria-hidden="true">
        {page}
      </span>
    </button>
  );
}

/** Lưới ảnh thu nhỏ các trang (tab Mục lục → Trang), bấm để nhảy tới trang. */
export function ThumbnailGrid({ doc, currentPage, noteCounts, onSelectPage }: Props) {
  const pages = Array.from({ length: doc.numPages }, (_, index) => index + 1);
  return (
    <ol class="thumbs" aria-label={t.thumbsLabel}>
      {pages.map((page) => (
        <li key={page}>
          <Thumbnail
            doc={doc}
            page={page}
            current={page === currentPage}
            notes={noteCounts.get(page) ?? 0}
            onSelect={() => onSelectPage(page)}
          />
        </li>
      ))}
    </ol>
  );
}
