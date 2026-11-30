export const ZOOM_LEVELS = [0.5, 0.75, 1, 1.25, 1.5, 2, 3] as const;

export const MIN_ZOOM = 0.25;
export const MAX_ZOOM = 4;

export function clampPage(page: number, total: number): number {
  if (!Number.isFinite(page)) return 1;
  const lastPage = Math.max(Math.round(total), 1);
  return Math.min(Math.max(Math.round(page), 1), lastPage);
}

export function stepZoom(current: number, direction: 1 | -1): number {
  if (direction === 1) {
    const next = ZOOM_LEVELS.find((level) => level > current + 0.001);
    return next ?? ZOOM_LEVELS[ZOOM_LEVELS.length - 1] ?? current;
  }

  const previous = [...ZOOM_LEVELS].reverse().find((level) => level < current - 0.001);
  return previous ?? ZOOM_LEVELS[0] ?? current;
}

export function fitWidthScale(pageWidth: number, availableWidth: number): number {
  if (!(pageWidth > 0) || !(availableWidth > 0)) return 1;
  const scale = availableWidth / pageWidth;
  return Math.min(Math.max(Math.round(scale * 100) / 100, MIN_ZOOM), MAX_ZOOM);
}

/**
 * Giới hạn số điểm ảnh của một canvas trang (giống `maxCanvasPixels` mặc định của pdf.js viewer).
 * Vượt quá thì Chrome có thể vẽ trang trắng hoặc tab hết bộ nhớ khi zoom lớn trên màn hình HiDPI.
 */
export const MAX_CANVAS_PIXELS = 16_777_216;

/** Hệ số điểm ảnh dùng cho canvas: bằng devicePixelRatio, giảm dần khi trang quá lớn. */
export function canvasPixelRatio(
  cssWidth: number,
  cssHeight: number,
  devicePixelRatio: number,
  maxPixels = MAX_CANVAS_PIXELS,
): number {
  const ratio = devicePixelRatio > 0 && Number.isFinite(devicePixelRatio) ? devicePixelRatio : 1;
  const area = cssWidth * cssHeight;
  if (!(area > 0)) return ratio;
  const limit = Math.sqrt(maxPixels / area);
  return Math.min(ratio, limit);
}

/** Cách chọn mức zoom: vừa chiều rộng, vừa cả trang, hoặc một mức cố định. */
export type ZoomMode = 'page-width' | 'page-fit' | 'custom';

export function parseZoomMode(value: unknown): ZoomMode {
  return value === 'page-fit' || value === 'custom' ? value : 'page-width';
}

/** Mức zoom để cả trang nằm gọn trong vùng nhìn thấy. */
export function fitPageScale(
  pageWidth: number,
  pageHeight: number,
  availableWidth: number,
  availableHeight: number,
): number {
  if (!(pageHeight > 0) || !(availableHeight > 0)) return fitWidthScale(pageWidth, availableWidth);
  const byWidth = fitWidthScale(pageWidth, availableWidth);
  const byHeight = fitWidthScale(pageHeight, availableHeight);
  return Math.min(byWidth, byHeight);
}

/** Mức zoom theo chế độ; `custom` giữ nguyên mức hiện tại. */
export function scaleForMode(
  mode: ZoomMode,
  current: number,
  page: { width: number; height: number },
  available: { width: number; height: number },
): number {
  if (mode === 'page-width') return fitWidthScale(page.width, available.width);
  if (mode === 'page-fit') {
    return fitPageScale(page.width, page.height, available.width, available.height);
  }
  return current;
}

/** Zoom mượt bằng Ctrl + con lăn/chụm hai ngón: mỗi nấc 10%, kẹp trong khoảng cho phép. */
export function wheelZoom(current: number, deltaY: number): number {
  if (!Number.isFinite(deltaY) || deltaY === 0) return current;
  // deltaY của chụm hai ngón trên touchpad nhỏ (vài đơn vị), của con lăn chuột ~100.
  const steps = Math.max(-3, Math.min(3, -deltaY / 100));
  const next = current * Math.pow(1.1, Math.abs(steps) < 0.05 ? Math.sign(steps) * 0.05 : steps);
  // Làm tròn 0,1% (không phải 1%) để chuỗi sự kiện chụm nhỏ vẫn cộng dồn được.
  return Math.min(Math.max(Math.round(next * 1000) / 1000, MIN_ZOOM), MAX_ZOOM);
}

/** Các mức có sẵn trong menu zoom (phần trăm). */
export const ZOOM_PRESETS = [50, 75, 100, 125, 150, 200, 300, 400] as const;

/** Đọc phần trăm người dùng gõ ("120", "120%", "1,2"...); `null` nếu không hợp lệ. */
export function parseZoomPercent(input: string): number | null {
  const cleaned = input.trim().replace('%', '').replace(',', '.');
  if (cleaned === '') return null;
  const value = Number(cleaned);
  if (!Number.isFinite(value) || value <= 0) return null;
  return Math.min(Math.max(value / 100, MIN_ZOOM), MAX_ZOOM);
}

/**
 * Lịch sử nhảy trang để quay lại (Alt+←), như nút Back của trình duyệt: chỉ ghi các lần nhảy xa
 * (mục lục, kết quả tìm kiếm, liên kết, trích dẫn), không ghi việc cuộn từng trang.
 */
export type JumpHistory = { back: readonly number[]; forward: readonly number[] };

export const EMPTY_HISTORY: JumpHistory = { back: [], forward: [] };
const HISTORY_LIMIT = 50;

/** Ghi lại trang đang đứng trước khi nhảy sang `to`; nhảy mới thì xoá nhánh "tiến". */
export function recordJump(history: JumpHistory, from: number, to: number): JumpHistory {
  if (from === to) return history;
  const last = history.back[history.back.length - 1];
  const back = last === from ? history.back : [...history.back, from].slice(-HISTORY_LIMIT);
  return { back, forward: [] };
}

/** Quay lại: trả về trang đích và lịch sử mới, hoặc `null` khi không còn gì để quay lại. */
export function goBack(
  history: JumpHistory,
  current: number,
): { page: number; history: JumpHistory } | null {
  const page = history.back[history.back.length - 1];
  if (page === undefined) return null;
  return {
    page,
    history: {
      back: history.back.slice(0, -1),
      forward: [...history.forward, current].slice(-HISTORY_LIMIT),
    },
  };
}

export function goForward(
  history: JumpHistory,
  current: number,
): { page: number; history: JumpHistory } | null {
  const page = history.forward[history.forward.length - 1];
  if (page === undefined) return null;
  return {
    page,
    history: {
      back: [...history.back, current].slice(-HISTORY_LIMIT),
      forward: history.forward.slice(0, -1),
    },
  };
}

/** Tỉ lệ đã đọc (0..1) theo trang đang xem. */
export function readingProgress(page: number, total: number): number {
  if (!(total > 1)) return total === 1 ? 1 : 0;
  return Math.min(Math.max((page - 1) / (total - 1), 0), 1);
}

/** Mức zoom để trang rộng đúng `targetWidth` px (ảnh thu nhỏ), không phóng quá 100%. */
export function thumbnailScale(pageWidth: number, targetWidth: number): number {
  if (!(pageWidth > 0) || !(targetWidth > 0)) return 0.2;
  return Math.min(targetWidth / pageWidth, 1);
}

/** Độ rộng thanh bên (px), lưu giữa các lần mở. */
export const SIDEBAR_MIN_WIDTH = 260;
export const SIDEBAR_DEFAULT_WIDTH = 300;
export const SIDEBAR_MAX_WIDTH = 720;

/**
 * Kẹp độ rộng thanh bên: không nhỏ hơn mức tối thiểu, không lớn hơn mức tối đa và chừa ít nhất
 * 45% cửa sổ cho trang đọc. Giá trị lạ (dữ liệu cũ hỏng) về mặc định.
 */
export function clampSidebarWidth(width: unknown, windowWidth: number): number {
  const value = typeof width === 'number' ? width : Number(width);
  if (!Number.isFinite(value) || value <= 0) return SIDEBAR_DEFAULT_WIDTH;
  const roomy = windowWidth > 0 ? Math.floor(windowWidth * 0.55) : SIDEBAR_MAX_WIDTH;
  const max = Math.max(SIDEBAR_MIN_WIDTH, Math.min(SIDEBAR_MAX_WIDTH, roomy));
  return Math.round(Math.min(Math.max(value, SIDEBAR_MIN_WIDTH), max));
}
