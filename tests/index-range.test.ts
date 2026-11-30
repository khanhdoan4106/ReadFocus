import { describe, expect, it } from 'vitest';
import { defaultIndexRange, sanitizeIndexRange } from '../src/core/index-range';

describe('defaultIndexRange', () => {
  it('mở từ đầu thì lấy trang 1–100', () => {
    expect(defaultIndexRange(400, 1, 100)).toEqual({ from: 1, to: 100 });
  });

  it('đọc dở giữa sách thì lấy quanh trang đang đọc, có 10 trang trước đó', () => {
    expect(defaultIndexRange(400, 140, 100)).toEqual({ from: 130, to: 229 });
  });

  it('gần cuối sách thì lùi lại cho đủ 100 trang', () => {
    expect(defaultIndexRange(180, 175, 100)).toEqual({ from: 81, to: 180 });
  });

  it('tài liệu ngắn hơn giới hạn và giá trị lạ', () => {
    expect(defaultIndexRange(30, 20, 100)).toEqual({ from: 1, to: 30 });
    expect(defaultIndexRange(300, Number.NaN, 100)).toEqual({ from: 1, to: 100 });
  });
});

describe('sanitizeIndexRange', () => {
  it('giữ khoảng hợp lệ', () => {
    expect(sanitizeIndexRange({ from: 50, to: 149 }, 300, 100)).toEqual({ from: 50, to: 149 });
  });

  it('bỏ khoảng sai, quá dài, vượt số trang hoặc hỏng', () => {
    expect(sanitizeIndexRange({ from: 0, to: 10 }, 300, 100)).toBeNull();
    expect(sanitizeIndexRange({ from: 20, to: 10 }, 300, 100)).toBeNull();
    expect(sanitizeIndexRange({ from: 1, to: 101 }, 300, 100)).toBeNull();
    expect(sanitizeIndexRange({ from: 250, to: 320 }, 300, 100)).toBeNull();
    expect(sanitizeIndexRange({ from: '1', to: 10 }, 300, 100)).toBeNull();
    expect(sanitizeIndexRange(null, 300, 100)).toBeNull();
  });
});
