import { describe, expect, it } from 'vitest';
import {
  addReading,
  emptyDayStats,
  lastSevenDays,
  localDateKey,
  readingStreak,
  sanitizeDailyGoal,
  sanitizeDayStats,
  shiftDateKey,
  totalReading,
} from '../src/core/stats';

describe('localDateKey', () => {
  it('dùng ngày địa phương dạng YYYY-MM-DD', () => {
    expect(localDateKey(new Date(2026, 0, 5, 23, 30))).toBe('2026-01-05');
    expect(localDateKey(new Date(2026, 11, 31, 0, 5))).toBe('2026-12-31');
  });
});

describe('emptyDayStats', () => {
  it('bắt đầu từ 0 phút và 0 trang', () => {
    expect(emptyDayStats('2026-02-03')).toEqual({ date: '2026-02-03', minutes: 0, pages: 0 });
  });
});

describe('addReading', () => {
  it('cộng phút và trang trong ngày', () => {
    const day = addReading(emptyDayStats('2026-02-03'), 4.5, 3);
    expect(day).toEqual({ date: '2026-02-03', minutes: 4.5, pages: 3 });
  });

  it('bỏ qua số âm hoặc không hợp lệ', () => {
    expect(addReading(emptyDayStats('2026-02-03'), -2, -1)).toEqual({
      date: '2026-02-03',
      minutes: 0,
      pages: 0,
    });
    expect(addReading(emptyDayStats('2026-02-03'), Number.NaN, Number.NaN).minutes).toBe(0);
  });

  it('làm tròn số trang', () => {
    expect(addReading(emptyDayStats('2026-02-03'), 1, 2.6).pages).toBe(3);
  });
});

describe('sanitizeDayStats', () => {
  it('nhận dữ liệu hợp lệ', () => {
    expect(sanitizeDayStats({ date: '2026-02-03', minutes: 12, pages: 7 })).toEqual({
      date: '2026-02-03',
      minutes: 12,
      pages: 7,
    });
  });

  it('từ chối dữ liệu hỏng', () => {
    expect(sanitizeDayStats(null)).toBeNull();
    expect(sanitizeDayStats('2026-02-03')).toBeNull();
    expect(sanitizeDayStats({ date: '3/2/2026', minutes: 1 })).toBeNull();
  });

  it('đưa số âm về 0 thay vì báo lỗi', () => {
    expect(sanitizeDayStats({ date: '2026-02-03', minutes: -5, pages: -2 })).toEqual({
      date: '2026-02-03',
      minutes: 0,
      pages: 0,
    });
  });
});

describe('totalReading', () => {
  it('cộng dồn nhiều ngày', () => {
    expect(
      totalReading([
        { date: '2026-02-01', minutes: 10, pages: 4 },
        { date: '2026-02-02', minutes: 5, pages: 2 },
      ]),
    ).toEqual({ minutes: 15, pages: 6 });
  });

  it('trả 0 khi chưa có dữ liệu', () => {
    expect(totalReading([])).toEqual({ minutes: 0, pages: 0 });
  });
});

const day = (date: string, minutes: number, pages = 1) => ({ date, minutes, pages });

describe('shiftDateKey', () => {
  it('qua tháng, năm và năm nhuận', () => {
    expect(shiftDateKey('2027-01-01', -1)).toBe('2026-12-31');
    expect(shiftDateKey('2028-02-28', 1)).toBe('2028-02-29');
  });
});

describe('lastSevenDays', () => {
  it('lấy bảy ngày theo lịch, bỏ ngày đọc cũ và điền 0 cho ngày trống', () => {
    const week = lastSevenDays(
      [day('2026-10-02', 90), day('2026-12-25', 10), day('2026-12-31', 5), day('2026-12-24', 60)],
      '2026-12-31',
    );
    expect(week.map((item) => item.date)).toEqual([
      '2026-12-25',
      '2026-12-26',
      '2026-12-27',
      '2026-12-28',
      '2026-12-29',
      '2026-12-30',
      '2026-12-31',
    ]);
    expect(totalReading(week).minutes).toBe(15);
  });
});

describe('readingStreak', () => {
  it('đếm ngày liên tiếp, không theo thứ tự lưu', () => {
    const days = [day('2026-12-31', 3), day('2026-12-29', 8), day('2026-12-30', 2)];
    expect(readingStreak(days, '2026-12-31')).toBe(3);
  });

  it('hôm nay chưa đọc thì chuỗi tới hôm qua vẫn còn, bỏ một ngày thì đứt', () => {
    expect(readingStreak([day('2026-12-30', 5), day('2026-12-29', 5)], '2026-12-31')).toBe(2);
    expect(readingStreak([day('2026-12-29', 5)], '2026-12-31')).toBe(0);
  });

  it('dưới một phút không tính là một ngày đọc', () => {
    expect(readingStreak([day('2026-12-31', 0.5)], '2026-12-31')).toBe(0);
  });
});

describe('sanitizeDailyGoal', () => {
  it('làm tròn, chặn số âm, dữ liệu hỏng và số quá lớn', () => {
    expect([30, 12.4, -5, '30', null, 9999].map(sanitizeDailyGoal)).toEqual([30, 12, 0, 0, 0, 600]);
  });
});
