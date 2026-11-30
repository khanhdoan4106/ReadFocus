import { describe, expect, it } from 'vitest';
import { buildRecentList, relativeTime, type RecentInput } from '../src/core/recent';

const doc = (id: string, lastOpenedAt: number, extra: Partial<RecentInput> = {}): RecentInput => ({
  id,
  name: `${id}.pdf`,
  pageCount: 11,
  lastOpenedAt,
  ...extra,
});

describe('buildRecentList', () => {
  it('sắp mở gần nhất trước và gắn tiến độ', () => {
    const list = buildRecentList(
      [doc('a', 1), doc('b', 3), doc('c', 2)],
      new Map([
        ['b', 6],
        ['c', 11],
      ]),
    );
    expect(list.map((item) => item.id)).toEqual(['b', 'c', 'a']);
    expect(list[0]).toMatchObject({ page: 6, progress: 0.5 });
    expect(list[1]).toMatchObject({ page: 11, progress: 1 });
    expect(list[2]).toMatchObject({ page: 1, progress: 0 });
  });

  it('bỏ mục đã ẩn, bản ghi hỏng và giới hạn số lượng', () => {
    const list = buildRecentList(
      [
        doc('a', 5, { hidden: true }),
        doc('b', 4, { pageCount: 0 }),
        doc('c', Number.NaN),
        doc('d', 3),
        doc('e', 2),
        doc('f', 1),
      ],
      new Map(),
      2,
    );
    expect(list.map((item) => item.id)).toEqual(['d', 'e']);
  });

  it('kẹp trang đã lưu vào số trang và nhận biết nguồn mở lại', () => {
    const [item] = buildRecentList(
      [doc('a', 1, { source: { kind: 'url' } })],
      new Map([['a', 99]]),
    );
    expect(item).toMatchObject({ page: 11, source: 'url' });
    expect(buildRecentList([doc('b', 1)], new Map())[0]?.source).toBe('none');
    expect(buildRecentList([doc('c', 1, { source: { kind: 'lạ' } })], new Map())[0]?.source).toBe(
      'none',
    );
  });

  it('tài liệu một trang', () => {
    expect(buildRecentList([doc('a', 1, { pageCount: 1 })], new Map())[0]?.progress).toBe(1);
  });
});

describe('relativeTime', () => {
  const now = 1_000_000_000_000;
  const minute = 60_000;
  it('chọn đơn vị phù hợp', () => {
    expect(relativeTime(now - 5 * minute, now)).toEqual({ value: -5, unit: 'minute' });
    expect(relativeTime(now - 3 * 60 * minute, now)).toEqual({ value: -3, unit: 'hour' });
    expect(relativeTime(now - 2 * 24 * 60 * minute, now)).toEqual({ value: -2, unit: 'day' });
    expect(relativeTime(now - 14 * 24 * 60 * minute, now)).toEqual({ value: -2, unit: 'week' });
    expect(relativeTime(now - 90 * 24 * 60 * minute, now)).toEqual({ value: -3, unit: 'month' });
  });

  it('thời điểm trong tương lai (đồng hồ lệch) coi như vừa xong', () => {
    expect(relativeTime(now + minute, now)).toEqual({ value: -0, unit: 'minute' });
  });
});
