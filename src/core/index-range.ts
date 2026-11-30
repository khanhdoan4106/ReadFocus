/**
 * Khoảng trang được lập chỉ mục của tài liệu dài (trên giới hạn trang mỗi lần lập chỉ mục).
 * Logic thuần: khoảng mặc định quanh trang đang đọc và kiểm tra khoảng đã lưu.
 */

export type PageSpan = { from: number; to: number };

/**
 * Khoảng mặc định: đủ `limit` trang, bắt đầu hơi trước trang đang đọc để có cả phần vừa đọc,
 * không vượt quá cuối tài liệu. Mở lại một cuốn sách ở trang 140 thì lập chỉ mục quanh trang
 * 140 chứ không phải trang 1–100.
 */
export function defaultIndexRange(pageCount: number, page: number, limit: number): PageSpan {
  const total = Math.max(Math.floor(pageCount), 1);
  const size = Math.max(Math.min(Math.floor(limit), total), 1);
  const lastStart = total - size + 1;
  const wanted = Math.floor(Number.isFinite(page) ? page : 1) - 10;
  const from = Math.min(Math.max(wanted, 1), lastStart);
  return { from, to: from + size - 1 };
}

/** Khoảng đã lưu còn dùng được với tài liệu này không; dữ liệu hỏng hoặc sai thì `null`. */
export function sanitizeIndexRange(
  value: unknown,
  pageCount: number,
  limit: number,
): PageSpan | null {
  if (typeof value !== 'object' || value === null) return null;
  const { from, to } = value as { from?: unknown; to?: unknown };
  if (typeof from !== 'number' || typeof to !== 'number') return null;
  if (!Number.isInteger(from) || !Number.isInteger(to)) return null;
  if (from < 1 || to < from || to > pageCount || to - from + 1 > limit) return null;
  return { from, to };
}
