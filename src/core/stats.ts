export type DayStats = {
  /** Ngày địa phương dạng YYYY-MM-DD. */
  date: string;
  minutes: number;
  pages: number;
};

/** Khoá ngày theo múi giờ máy, không dùng ISO UTC để tránh lệch sang ngày khác. */
export function localDateKey(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function emptyDayStats(date = localDateKey()): DayStats {
  return { date, minutes: 0, pages: 0 };
}

function nonNegative(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : 0;
}

export function addReading(stats: DayStats, minutes: number, pages: number): DayStats {
  return {
    date: stats.date,
    minutes: stats.minutes + nonNegative(minutes),
    pages: stats.pages + Math.round(nonNegative(pages)),
  };
}

/** Kiểm tra dữ liệu thống kê đọc từ IndexedDB. */
export function sanitizeDayStats(value: unknown): DayStats | null {
  if (typeof value !== 'object' || value === null) return null;
  const record = value as Record<string, unknown>;
  if (typeof record.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(record.date)) return null;

  return {
    date: record.date,
    minutes: nonNegative(record.minutes),
    pages: Math.round(nonNegative(record.pages)),
  };
}

export function totalReading(days: readonly DayStats[]): { minutes: number; pages: number } {
  return days.reduce(
    (total, day) => ({
      minutes: total.minutes + day.minutes,
      pages: total.pages + day.pages,
    }),
    { minutes: 0, pages: 0 },
  );
}

/** Khoá của ngày cách `date` một số ngày; tính theo lịch nên không lệch khi đổi giờ mùa hè. */
export function shiftDateKey(date: string, days: number): string {
  const [year = 0, month = 1, day = 1] = date.split('-').map(Number);
  return localDateKey(new Date(year, month - 1, day + days));
}

/** Bảy ngày theo lịch tính tới `today`, cũ trước; ngày không đọc là 0 để biểu đồ đủ cột. */
export function lastSevenDays(days: readonly DayStats[], today = localDateKey()): DayStats[] {
  const byDate = new Map(days.map((day) => [day.date, day]));
  return Array.from({ length: 7 }, (_, index) => {
    const date = shiftDateKey(today, index - 6);
    return byDate.get(date) ?? emptyDayStats(date);
  });
}

/** Mở nhầm một tài liệu vài giây không tính là một ngày đọc. */
export const STREAK_MIN_MINUTES = 1;

/** Số ngày đọc liên tiếp tới hôm nay; hôm nay chưa đọc thì chuỗi tới hôm qua vẫn còn. */
export function readingStreak(days: readonly DayStats[], today = localDateKey()): number {
  const read = new Set(
    days.filter((day) => day.minutes >= STREAK_MIN_MINUTES).map((day) => day.date),
  );
  let date = read.has(today) ? today : shiftDateKey(today, -1);
  let streak = 0;
  while (read.has(date)) {
    streak += 1;
    date = shiftDateKey(date, -1);
  }
  return streak;
}

export const MAX_DAILY_GOAL = 600;

/** Mục tiêu phút đọc mỗi ngày; 0 là không đặt mục tiêu. */
export function sanitizeDailyGoal(value: unknown): number {
  return Math.min(Math.round(nonNegative(value)), MAX_DAILY_GOAL);
}
