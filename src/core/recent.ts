/**
 * Danh sách "Đọc gần đây" trên màn hình bắt đầu: lấy từ metadata tài liệu và tiến độ đã lưu
 * trên máy. Logic thuần để test; phần mở lại file nằm ở `src/viewer/file-access.ts`.
 */

/** Nguồn để mở lại tài liệu mà không phải tìm file: địa chỉ web hoặc handle của file. */
export type DocumentSource<Handle = unknown> =
  { kind: 'url'; url: string } | { kind: 'file'; handle: Handle };

export type RecentInput = {
  id: string;
  name: string;
  pageCount: number;
  lastOpenedAt: number;
  hidden?: boolean;
  source?: { kind: string };
};

export type RecentItem = {
  id: string;
  name: string;
  pageCount: number;
  lastOpenedAt: number;
  /** Trang đang đọc dở; 1 khi chưa có tiến độ. */
  page: number;
  /** 0..1 */
  progress: number;
  source: 'url' | 'file' | 'none';
};

export const RECENT_LIMIT = 8;

/** Tài liệu mở gần nhất trước, bỏ các mục người dùng đã ẩn và bản ghi hỏng. */
export function buildRecentList(
  documents: readonly RecentInput[],
  progress: ReadonlyMap<string, number>,
  limit = RECENT_LIMIT,
): RecentItem[] {
  return documents
    .filter(
      (doc) =>
        !doc.hidden &&
        typeof doc.id === 'string' &&
        typeof doc.name === 'string' &&
        Number.isFinite(doc.lastOpenedAt) &&
        doc.pageCount > 0,
    )
    .sort((a, b) => b.lastOpenedAt - a.lastOpenedAt)
    .slice(0, Math.max(limit, 0))
    .map((doc) => {
      const stored = progress.get(doc.id);
      const page =
        stored !== undefined && Number.isFinite(stored)
          ? Math.min(Math.max(Math.round(stored), 1), doc.pageCount)
          : 1;
      return {
        id: doc.id,
        name: doc.name,
        pageCount: doc.pageCount,
        lastOpenedAt: doc.lastOpenedAt,
        page,
        progress: doc.pageCount > 1 ? (page - 1) / (doc.pageCount - 1) : page >= 1 ? 1 : 0,
        source:
          doc.source?.kind === 'url' || doc.source?.kind === 'file' ? doc.source.kind : 'none',
      };
    });
}

export type RelativeTime = { value: number; unit: 'minute' | 'hour' | 'day' | 'week' | 'month' };

/** Khoảng thời gian đã qua, làm tròn về một đơn vị dễ đọc ("3 ngày trước"). */
export function relativeTime(then: number, now: number): RelativeTime {
  const minutes = Math.max(Math.round((now - then) / 60_000), 0);
  if (minutes < 60) return { value: -minutes, unit: 'minute' };
  const hours = Math.round(minutes / 60);
  if (hours < 24) return { value: -hours, unit: 'hour' };
  const days = Math.round(hours / 24);
  if (days < 7) return { value: -days, unit: 'day' };
  if (days < 30) return { value: -Math.round(days / 7), unit: 'week' };
  return { value: -Math.max(Math.round(days / 30), 1), unit: 'month' };
}
