/**
 * Liên kết trong PDF (chú thích loại Link): liên kết ra web và liên kết tới trang khác trong
 * tài liệu (mục lục bấm được, trích dẫn tài liệu tham khảo, chú thích cuối trang...).
 */

/** Một chú thích Link do pdf.js trả về (chỉ các trường ReadFocus dùng). */
export type RawLinkAnnotation = {
  subtype?: unknown;
  rect?: unknown;
  url?: unknown;
  dest?: unknown;
};

export type PageLink = {
  /** Vị trí theo phần trăm của trang, đúng với mọi mức zoom. */
  left: number;
  top: number;
  width: number;
  height: number;
} & ({ kind: 'external'; url: string } | { kind: 'internal'; dest: string | unknown[] });

const SAFE_PROTOCOLS = new Set(['http:', 'https:', 'mailto:']);

/** Chỉ mở liên kết http(s) và mailto; bỏ `javascript:`, `file:`, `data:`... */
export function safeLinkUrl(value: unknown): string | null {
  if (typeof value !== 'string' || value.trim() === '') return null;
  try {
    const url = new URL(value.trim());
    return SAFE_PROTOCOLS.has(url.protocol) ? url.href : null;
  } catch {
    return null;
  }
}

function isRect(value: unknown): value is [number, number, number, number] {
  return (
    Array.isArray(value) &&
    value.length === 4 &&
    value.every((n) => typeof n === 'number' && Number.isFinite(n))
  );
}

/**
 * Đổi các chú thích Link thành vùng bấm được. `toViewport` đổi rect PDF sang toạ độ màn hình
 * (pdf.js `viewport.convertToViewportRectangle`, đã tính xoay trang); `width`/`height` là
 * kích thước viewport đó.
 */
export function pageLinks(
  annotations: readonly RawLinkAnnotation[],
  toViewport: (rect: [number, number, number, number]) => number[],
  width: number,
  height: number,
): PageLink[] {
  if (!(width > 0) || !(height > 0)) return [];
  const links: PageLink[] = [];
  for (const annotation of annotations) {
    if (annotation.subtype !== 'Link' || !isRect(annotation.rect)) continue;
    const [x1 = 0, y1 = 0, x2 = 0, y2 = 0] = toViewport(annotation.rect);
    const left = Math.max(Math.min(x1, x2), 0);
    const top = Math.max(Math.min(y1, y2), 0);
    const right = Math.min(Math.max(x1, x2), width);
    const bottom = Math.min(Math.max(y1, y2), height);
    if (right - left < 1 || bottom - top < 1) continue;
    const box = {
      left: (left / width) * 100,
      top: (top / height) * 100,
      width: ((right - left) / width) * 100,
      height: ((bottom - top) / height) * 100,
    };
    const url = safeLinkUrl(annotation.url);
    if (url !== null) {
      links.push({ ...box, kind: 'external', url });
      continue;
    }
    const dest = annotation.dest;
    if ((typeof dest === 'string' && dest !== '') || (Array.isArray(dest) && dest.length > 0)) {
      links.push({ ...box, kind: 'internal', dest: dest as string | unknown[] });
    }
  }
  return links;
}
