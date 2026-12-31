import { TextLayer, type PDFDocumentProxy, type RenderTask } from 'pdfjs-dist';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { ocrHighlightRects } from '../core/ocr/highlight';
import { isLowConfidence } from '../core/ocr/pages';
import type { OcrPageView } from '../core/ocr/types';
import type { Annotation, Rect } from '../core/annotate/types';
import { matchesQuery, pickFocusSpan, spanInQuote } from '../core/search';
import { t } from '../i18n';
import { AnnotationLayer, hitTest, rectStyle } from './AnnotationLayer';
import type { PageSize } from './PageList';
import { reflowRects } from './text-layer-rects';
import { canvasPixelRatio } from '../core/pagination';
import { pageLinks, type PageLink, type RawLinkAnnotation } from '../core/links';

export type TextHighlight = {
  query: string;
  ignoreDiacritics: boolean;
  /** `query` là câu trích dẫn dài: tô các span nằm trong câu đó thay vì span chứa câu. */
  quote?: boolean;
  /** Đoạn văn của kết quả tìm kiếm: cuộn tới dòng khớp trong đoạn này và tô đậm hơn. */
  context?: string;
};

type PdfPageProps = {
  doc: PDFDocumentProxy;
  pageNumber: number;
  scale: number;
  highlight?: TextHighlight | null;
  /** Trang có chữ do OCR nhận dạng: tô kết quả tìm kiếm bằng lớp phủ riêng và hiện nhãn. */
  ocr?: OcrPageView | null;
  /** Ghi chú và highlight của trang này (không gồm highlight chữ đã mồ côi). */
  annotations?: readonly Annotation[];
  areaMode?: boolean;
  flashId?: string | null;
  /** Văn bản đã trích của trang và các highlight `moved` cần tính lại rect từ text layer. */
  pageText?: string;
  reflow?: readonly { id: string; start: number; end: number }[];
  onReflow?: (id: string, start: number, end: number, rects: Rect[]) => void;
  /** Text layer đã dựng nhưng không ánh xạ được highlight này: người dùng cần cách gắn lại. */
  onReflowFailed?: (id: string) => void;
  /** Câu đang được đọc thành tiếng, tô và cuộn theo. */
  speech?: { start: number; end: number } | null;
  onDrawArea?: (page: number, rect: Rect, x: number, y: number) => void;
  onOpenAnnotation?: (id: string, x: number, y: number) => void;
  onMeasured: (page: number, size: PageSize) => void;
  /** Bấm liên kết nội bộ của PDF (mục lục, trích dẫn, chú thích cuối trang). */
  onFollowLink?: (dest: string | unknown[]) => void;
};

function paintHighlight(container: HTMLElement, highlight: TextHighlight | null): void {
  for (const span of container.querySelectorAll<HTMLElement>('span')) {
    const matched =
      highlight !== null &&
      (highlight.quote === true
        ? spanInQuote(span.textContent ?? '', highlight.query, highlight.ignoreDiacritics)
        : matchesQuery(span.textContent ?? '', highlight.query, highlight.ignoreDiacritics));
    span.classList.toggle('textLayer__match', matched);
  }
}

/** Tô đậm dòng khớp của kết quả đang chọn và cuộn vùng đọc để dòng đó nằm ở 1/3 màn hình. */
function focusMatch(container: HTMLElement, highlight: TextHighlight): boolean {
  const spans = [...container.querySelectorAll<HTMLElement>('span')];
  if (spans.length === 0) return false;
  for (const span of spans) span.classList.remove('textLayer__match--current');
  const index = pickFocusSpan(
    spans.map((span) => span.textContent ?? ''),
    highlight.query,
    highlight.context,
    highlight.ignoreDiacritics,
  );
  const target = spans[index];
  if (!target) return true;
  target.classList.add('textLayer__match--current');
  const scroller = container.closest<HTMLElement>('.content');
  if (scroller) {
    const box = target.getBoundingClientRect();
    const view = scroller.getBoundingClientRect();
    scroller.scrollBy({ top: box.top - view.top - view.height / 3 });
  }
  return true;
}

export function PdfPage({
  doc,
  pageNumber,
  scale,
  highlight,
  ocr,
  annotations = [],
  areaMode = false,
  flashId = null,
  pageText,
  reflow,
  onReflow,
  onReflowFailed,
  speech = null,
  onDrawArea,
  onOpenAnnotation,
  onMeasured,
  onFollowLink,
}: PdfPageProps) {
  const pageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const textRef = useRef<HTMLDivElement>(null);
  // Tăng mỗi lần text layer dựng xong: lúc đó mới tính lại được rect của highlight đã `moved`.
  const [layerVersion, setLayerVersion] = useState(0);
  // Một trang vẽ lỗi chỉ báo lỗi tại trang đó (có nút thử lại), các trang khác vẫn đọc được.
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [links, setLinks] = useState<readonly PageLink[]>([]);
  const measuredRef = useRef(onMeasured);
  measuredRef.current = onMeasured;

  useEffect(() => {
    let cancelled = false;
    let renderTask: RenderTask | undefined;
    let textLayer: TextLayer | undefined;

    const pageElement = pageRef.current;
    const canvas = canvasRef.current;
    const textElement = textRef.current;
    if (!pageElement || !canvas || !textElement) return;

    void (async () => {
      try {
        const page = await doc.getPage(pageNumber);
        if (cancelled) return;

        const baseViewport = page.getViewport({ scale: 1 });
        measuredRef.current(pageNumber, {
          width: baseViewport.width,
          height: baseViewport.height,
        });

        const viewport = page.getViewport({ scale });
        const pixelRatio = canvasPixelRatio(
          viewport.width,
          viewport.height,
          window.devicePixelRatio || 1,
        );

        pageElement.style.setProperty('--total-scale-factor', String(scale));
        pageElement.style.width = `${Math.floor(viewport.width)}px`;
        pageElement.style.height = `${Math.floor(viewport.height)}px`;

        canvas.width = Math.floor(viewport.width * pixelRatio);
        canvas.height = Math.floor(viewport.height * pixelRatio);

        const context = canvas.getContext('2d');
        if (!context) return;

        renderTask = page.render({
          canvas,
          canvasContext: context,
          viewport,
          transform: pixelRatio !== 1 ? [pixelRatio, 0, 0, pixelRatio, 0, 0] : undefined,
        });
        await renderTask.promise;
        if (cancelled) return;

        // Liên kết không ảnh hưởng việc đọc: lỗi đọc chú thích thì chỉ không có liên kết.
        void page
          .getAnnotations({ intent: 'display' })
          .then((items: RawLinkAnnotation[]) => {
            if (cancelled) return;
            setLinks(
              pageLinks(
                items,
                ([x1, y1, x2, y2]) => [
                  ...(viewport.convertToViewportPoint(x1, y1) as number[]),
                  ...(viewport.convertToViewportPoint(x2, y2) as number[]),
                ],
                viewport.width,
                viewport.height,
              ),
            );
          })
          .catch(() => {
            if (!cancelled) setLinks([]);
          });

        textElement.replaceChildren();
        textLayer = new TextLayer({
          textContentSource: page.streamTextContent(),
          container: textElement,
          viewport,
        });
        await textLayer.render();
        if (!cancelled) setLayerVersion((value) => value + 1);
      } catch (error) {
        const name = error instanceof Error ? error.name : '';
        if (!cancelled && name !== 'RenderingCancelledException') setFailed(true);
      }
    })();

    return () => {
      cancelled = true;
      renderTask?.cancel();
      textLayer?.cancel();
    };
  }, [doc, pageNumber, scale, attempt]);

  // Highlight `moved`: tính lại rect từ khoảng ký tự mới trên text layer rồi báo để lưu đè.
  // Chưa có text layer hoặc ánh xạ thất bại thì không báo gì (và không vẽ rect cũ).
  useEffect(() => {
    const textElement = textRef.current;
    const pageElement = pageRef.current;
    if (layerVersion === 0 || !reflow || reflow.length === 0 || !pageText) return;
    if (!textElement || !pageElement || !onReflow) return;
    for (const item of reflow) {
      const rects = reflowRects(textElement, pageElement, pageText, item.start, item.end);
      if (rects !== null) onReflow(item.id, item.start, item.end, rects);
      else onReflowFailed?.(item.id);
    }
  }, [layerVersion, reflow, pageText, onReflow, onReflowFailed]);

  // Câu đang đọc thành tiếng: vị trí tính từ text layer, như highlight.
  const [speechRects, setSpeechRects] = useState<readonly Rect[]>([]);
  useEffect(() => {
    const textElement = textRef.current;
    const pageElement = pageRef.current;
    if (!speech || !pageText || layerVersion === 0 || !textElement || !pageElement) {
      setSpeechRects([]);
      return;
    }
    const rects = reflowRects(textElement, pageElement, pageText, speech.start, speech.end) ?? [];
    setSpeechRects(rects);
    const scroller = pageElement.closest<HTMLElement>('.content');
    const first = rects[0];
    const last = rects[rects.length - 1];
    if (!scroller || !first || !last) return;
    const page = pageElement.getBoundingClientRect();
    const view = scroller.getBoundingClientRect();
    const top = page.top + first.y * page.height;
    const bottom = page.top + (last.y + last.h) * page.height;
    if (top < view.top + 24 || bottom > view.bottom - 72) {
      scroller.scrollBy({ top: top - view.top - view.height / 3 });
    }
  }, [layerVersion, speech, pageText]);

  // Kết quả tìm kiếm đã được cuộn tới (mỗi lần bấm là một object mới, cuộn đúng một lần).
  const focusedRef = useRef<TextHighlight | null>(null);

  // Text layer được dựng bất đồng bộ, nên vừa tô ngay vừa theo dõi thay đổi của nó.
  useEffect(() => {
    const element = textRef.current;
    if (!element) return;

    const apply = () => {
      paintHighlight(element, highlight ?? null);
      if (highlight?.context !== undefined && focusedRef.current !== highlight) {
        if (focusMatch(element, highlight)) focusedRef.current = highlight;
      }
    };
    apply();
    const observer = new MutationObserver(apply);
    observer.observe(element, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [highlight, doc, pageNumber, scale]);

  // Toạ độ theo phần trăm của trang nên lớp phủ đúng với mọi mức zoom.
  const ocrRects = useMemo(
    () =>
      ocr && highlight
        ? ocrHighlightRects(ocr.words, highlight.query, highlight.ignoreDiacritics, ocr)
        : [],
    [ocr, highlight],
  );

  return (
    <div
      class="pdf-page"
      ref={pageRef}
      tabIndex={-1}
      onClick={(event) => {
        // Bấm vào highlight (không phải bôi đen chữ) thì mở popover của nó.
        if (areaMode || !onOpenAnnotation || !pageRef.current) return;
        if (window.getSelection()?.isCollapsed === false) return;
        const box = pageRef.current.getBoundingClientRect();
        const hit = hitTest(annotations, {
          x: (event.clientX - box.left) / box.width,
          y: (event.clientY - box.top) / box.height,
        });
        if (hit) onOpenAnnotation(hit.id, event.clientX, event.clientY);
      }}
    >
      <canvas ref={canvasRef} />
      {failed && (
        <div class="pdf-page__error" role="alert">
          <p>{t.pageRenderFailed(pageNumber)}</p>
          <button
            type="button"
            class="secondary-button"
            onClick={(event) => {
              event.stopPropagation();
              setFailed(false);
              setAttempt((value) => value + 1);
            }}
          >
            {t.pageRenderRetry}
          </button>
        </div>
      )}
      {speechRects.length > 0 && (
        <div class="speech-layer" aria-hidden="true">
          {speechRects.map((rect, index) => (
            <div key={index} class="speech-rect" style={rectStyle(rect)} />
          ))}
        </div>
      )}
      <AnnotationLayer
        annotations={annotations}
        areaMode={areaMode}
        flashId={flashId}
        onDrawArea={(rect, x, y) => onDrawArea?.(pageNumber, rect, x, y)}
        onOpen={(id, x, y) => onOpenAnnotation?.(id, x, y)}
      />
      <div class="textLayer" ref={textRef} />
      {links.length > 0 && !areaMode && (
        <div class="link-layer">
          {links.map((link, index) => {
            const style = {
              left: `${link.left}%`,
              top: `${link.top}%`,
              width: `${link.width}%`,
              height: `${link.height}%`,
            };
            return link.kind === 'external' ? (
              <a
                key={index}
                class="page-link"
                href={link.url}
                target="_blank"
                rel="noopener noreferrer"
                title={link.url}
                aria-label={t.linkExternal(link.url)}
                style={style}
                onClick={(event) => event.stopPropagation()}
              />
            ) : (
              <a
                key={index}
                class="page-link"
                href="#"
                aria-label={t.linkInternalShort}
                style={style}
                onClick={(event) => {
                  event.preventDefault();
                  event.stopPropagation();
                  onFollowLink?.(link.dest);
                }}
              />
            );
          })}
        </div>
      )}
      {ocr && (
        <>
          <div class="ocr-layer" aria-hidden="true">
            {ocrRects.map((rect, index) => (
              <div
                key={index}
                class="ocr-match"
                style={{
                  left: `${rect.left}%`,
                  top: `${rect.top}%`,
                  width: `${rect.width}%`,
                  height: `${rect.height}%`,
                }}
              />
            ))}
          </div>
          <span
            class={`ocr-badge${isLowConfidence(ocr.confidence) ? ' ocr-badge--low' : ''}`}
            title={isLowConfidence(ocr.confidence) ? t.ocrPageBadgeLowTitle : t.ocrPageBadgeTitle}
          >
            {t.ocrPageBadge}
          </span>
        </>
      )}
    </div>
  );
}
