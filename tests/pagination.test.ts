import { describe, expect, it } from 'vitest';
import { clampPage, fitWidthScale, stepZoom } from '../src/core/pagination';

describe('clampPage', () => {
  it('giữ trang hợp lệ', () => {
    expect(clampPage(5, 10)).toBe(5);
  });

  it('chặn dưới và chặn trên', () => {
    expect(clampPage(0, 10)).toBe(1);
    expect(clampPage(-3, 10)).toBe(1);
    expect(clampPage(99, 10)).toBe(10);
  });

  it('làm tròn số lẻ và xử lý giá trị không hữu hạn', () => {
    expect(clampPage(3.6, 10)).toBe(4);
    expect(clampPage(Number.NaN, 10)).toBe(1);
  });

  it('tài liệu rỗng vẫn trả về trang 1', () => {
    expect(clampPage(4, 0)).toBe(1);
  });
});

describe('stepZoom', () => {
  it('đi lên theo nấc gần nhất', () => {
    expect(stepZoom(1, 1)).toBe(1.25);
    expect(stepZoom(1.1, 1)).toBe(1.25);
  });

  it('đi xuống theo nấc gần nhất', () => {
    expect(stepZoom(1, -1)).toBe(0.75);
    expect(stepZoom(1.1, -1)).toBe(1);
  });

  it('dừng ở hai đầu', () => {
    expect(stepZoom(3, 1)).toBe(3);
    expect(stepZoom(0.5, -1)).toBe(0.5);
  });
});

describe('fitWidthScale', () => {
  it('vừa đúng chiều rộng khả dụng', () => {
    expect(fitWidthScale(600, 900)).toBe(1.5);
  });

  it('kẹp trong khoảng cho phép', () => {
    expect(fitWidthScale(600, 10)).toBe(0.25);
    expect(fitWidthScale(10, 600)).toBe(4);
  });

  it('trả về 1 khi đầu vào không hợp lệ', () => {
    expect(fitWidthScale(0, 900)).toBe(1);
    expect(fitWidthScale(600, 0)).toBe(1);
  });
});

import {
  canvasPixelRatio,
  EMPTY_HISTORY,
  fitPageScale,
  goBack,
  goForward,
  MAX_CANVAS_PIXELS,
  parseZoomMode,
  parseZoomPercent,
  readingProgress,
  recordJump,
  scaleForMode,
  wheelZoom,
} from '../src/core/pagination';

describe('canvasPixelRatio', () => {
  it('giữ devicePixelRatio khi trang nhỏ', () => {
    expect(canvasPixelRatio(800, 1000, 2)).toBe(2);
  });

  it('giảm tỉ lệ để canvas không vượt giới hạn điểm ảnh', () => {
    const ratio = canvasPixelRatio(2400, 3200, 2);
    expect(ratio).toBeLessThan(2);
    expect(2400 * ratio * 3200 * ratio).toBeLessThanOrEqual(MAX_CANVAS_PIXELS + 1);
  });

  it('devicePixelRatio không hợp lệ thì dùng 1', () => {
    expect(canvasPixelRatio(100, 100, 0)).toBe(1);
    expect(canvasPixelRatio(100, 100, Number.NaN)).toBe(1);
  });
});

describe('fitPageScale và scaleForMode', () => {
  it('chọn chiều làm trang vừa khít', () => {
    // Trang dọc A4 trong vùng 1000×600: chiều cao quyết định.
    expect(fitPageScale(600, 800, 1000, 600)).toBe(0.75);
    // Slide ngang trong vùng hẹp: chiều rộng quyết định.
    expect(fitPageScale(1000, 500, 500, 1000)).toBe(0.5);
  });

  it('theo chế độ', () => {
    const page = { width: 600, height: 800 };
    const area = { width: 1200, height: 600 };
    expect(scaleForMode('page-width', 1, page, area)).toBe(2);
    expect(scaleForMode('page-fit', 1, page, area)).toBe(0.75);
    expect(scaleForMode('custom', 1.3, page, area)).toBe(1.3);
  });

  it('đọc chế độ đã lưu, giá trị lạ về vừa chiều rộng', () => {
    expect(parseZoomMode('page-fit')).toBe('page-fit');
    expect(parseZoomMode('custom')).toBe('custom');
    expect(parseZoomMode('lạ')).toBe('page-width');
    expect(parseZoomMode(undefined)).toBe('page-width');
  });
});

describe('wheelZoom', () => {
  it('cuộn lên phóng to, cuộn xuống thu nhỏ', () => {
    expect(wheelZoom(1, -100)).toBeCloseTo(1.1, 2);
    expect(wheelZoom(1, 100)).toBeCloseTo(0.91, 2);
  });

  it('chụm hai ngón (delta nhỏ) vẫn đổi zoom một chút', () => {
    expect(wheelZoom(1, -2)).toBeGreaterThan(1);
  });

  it('kẹp trong khoảng cho phép và bỏ qua delta không hợp lệ', () => {
    expect(wheelZoom(4, -1000)).toBe(4);
    expect(wheelZoom(0.25, 1000)).toBe(0.25);
    expect(wheelZoom(1.5, 0)).toBe(1.5);
    expect(wheelZoom(1.5, Number.NaN)).toBe(1.5);
  });
});

describe('parseZoomPercent', () => {
  it('nhận số, có hoặc không có dấu %', () => {
    expect(parseZoomPercent('120')).toBe(1.2);
    expect(parseZoomPercent(' 80% ')).toBe(0.8);
    expect(parseZoomPercent('12,5')).toBe(0.25);
  });

  it('từ chối giá trị rỗng hoặc sai', () => {
    expect(parseZoomPercent('')).toBeNull();
    expect(parseZoomPercent('abc')).toBeNull();
    expect(parseZoomPercent('-5')).toBeNull();
  });

  it('kẹp giá trị quá lớn', () => {
    expect(parseZoomPercent('900')).toBe(4);
  });
});

describe('lịch sử nhảy trang', () => {
  it('quay lại và tiến tới như trình duyệt', () => {
    let history = recordJump(EMPTY_HISTORY, 3, 40);
    history = recordJump(history, 40, 12);
    const back1 = goBack(history, 12);
    expect(back1?.page).toBe(40);
    const back2 = goBack(back1!.history, 40);
    expect(back2?.page).toBe(3);
    expect(goBack(back2!.history, 3)).toBeNull();
    const forward = goForward(back2!.history, 3);
    expect(forward?.page).toBe(40);
  });

  it('nhảy mới thì xoá nhánh tiến tới, không ghi trùng hay nhảy tại chỗ', () => {
    let history = recordJump(EMPTY_HISTORY, 1, 9);
    const back = goBack(history, 9)!;
    history = recordJump(back.history, 1, 5);
    expect(history.forward).toEqual([]);
    expect(recordJump(history, 5, 5)).toBe(history);
    expect(recordJump({ back: [5], forward: [] }, 5, 8).back).toEqual([5]);
  });

  it('giữ tối đa 50 mục', () => {
    let history = EMPTY_HISTORY;
    for (let page = 1; page <= 80; page += 1) history = recordJump(history, page, page + 1000);
    expect(history.back).toHaveLength(50);
    expect(history.back[0]).toBe(31);
  });
});

describe('readingProgress', () => {
  it('tính theo trang đang xem', () => {
    expect(readingProgress(1, 11)).toBe(0);
    expect(readingProgress(6, 11)).toBe(0.5);
    expect(readingProgress(11, 11)).toBe(1);
    expect(readingProgress(1, 1)).toBe(1);
    expect(readingProgress(1, 0)).toBe(0);
  });
});

import { clampSidebarWidth, SIDEBAR_DEFAULT_WIDTH, thumbnailScale } from '../src/core/pagination';

describe('thumbnailScale', () => {
  it('thu trang về đúng bề rộng ảnh nhỏ, không phóng to trang nhỏ', () => {
    expect(thumbnailScale(612, 112)).toBeCloseTo(112 / 612);
    expect(thumbnailScale(80, 112)).toBe(1);
    expect(thumbnailScale(0, 112)).toBe(0.2);
  });
});

describe('clampSidebarWidth', () => {
  it('kẹp trong khoảng và chừa chỗ cho trang đọc', () => {
    expect(clampSidebarWidth(400, 1600)).toBe(400);
    expect(clampSidebarWidth(100, 1600)).toBe(260);
    expect(clampSidebarWidth(2000, 1600)).toBe(720);
    expect(clampSidebarWidth(600, 1000)).toBe(550);
    // Cửa sổ rất hẹp: vẫn giữ mức tối thiểu.
    expect(clampSidebarWidth(500, 400)).toBe(260);
  });

  it('giá trị lạ về mặc định', () => {
    expect(clampSidebarWidth('abc', 1600)).toBe(SIDEBAR_DEFAULT_WIDTH);
    expect(clampSidebarWidth(null, 1600)).toBe(SIDEBAR_DEFAULT_WIDTH);
    expect(clampSidebarWidth('420', 1600)).toBe(420);
  });
});
