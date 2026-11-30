import { describe, expect, it } from 'vitest';
import { pageLinks, safeLinkUrl } from '../src/core/links';

// Trang 200×100 pt, zoom 2: viewport 400×200, gốc toạ độ PDF ở góc dưới trái.
const toViewport = ([x1, y1, x2, y2]: [number, number, number, number]) => [
  x1 * 2,
  (100 - y1) * 2,
  x2 * 2,
  (100 - y2) * 2,
];

describe('safeLinkUrl', () => {
  it('chỉ nhận http, https và mailto', () => {
    expect(safeLinkUrl('https://example.com/a')).toBe('https://example.com/a');
    expect(safeLinkUrl(' http://example.com ')).toBe('http://example.com/');
    expect(safeLinkUrl('mailto:a@b.vn')).toBe('mailto:a@b.vn');
    expect(safeLinkUrl('javascript:alert(1)')).toBeNull();
    expect(safeLinkUrl('file:///etc/passwd')).toBeNull();
    expect(safeLinkUrl('data:text/html,x')).toBeNull();
    expect(safeLinkUrl('không phải url')).toBeNull();
    expect(safeLinkUrl(42)).toBeNull();
  });
});

describe('pageLinks', () => {
  it('đổi rect PDF sang phần trăm của trang', () => {
    const [link] = pageLinks(
      [{ subtype: 'Link', rect: [20, 70, 120, 90], url: 'https://example.com' }],
      toViewport,
      400,
      200,
    );
    expect(link).toMatchObject({ kind: 'external', url: 'https://example.com/' });
    expect(link?.left).toBeCloseTo(10);
    expect(link?.top).toBeCloseTo(10);
    expect(link?.width).toBeCloseTo(50);
    expect(link?.height).toBeCloseTo(20);
  });

  it('giữ liên kết nội bộ theo tên hoặc mảng đích', () => {
    const links = pageLinks(
      [
        { subtype: 'Link', rect: [0, 0, 50, 10], dest: 'chapter.2' },
        { subtype: 'Link', rect: [0, 20, 50, 30], dest: [{ num: 5, gen: 0 }, { name: 'XYZ' }] },
      ],
      toViewport,
      400,
      200,
    );
    expect(links.map((link) => link.kind)).toEqual(['internal', 'internal']);
  });

  it('bỏ chú thích không phải Link, rect hỏng, rect quá nhỏ và URL không an toàn', () => {
    const links = pageLinks(
      [
        { subtype: 'Text', rect: [0, 0, 50, 10], url: 'https://a.vn' },
        { subtype: 'Link', rect: [0, 0, 50], url: 'https://a.vn' },
        { subtype: 'Link', rect: [10, 10, 10.1, 10.1], url: 'https://a.vn' },
        { subtype: 'Link', rect: [0, 0, 50, 10], url: 'javascript:void(0)' },
        { subtype: 'Link', rect: [0, 0, 50, 10], dest: '' },
      ],
      toViewport,
      400,
      200,
    );
    expect(links).toEqual([]);
  });

  it('cắt phần nằm ngoài trang', () => {
    const [link] = pageLinks(
      [{ subtype: 'Link', rect: [-50, 90, 250, 120], url: 'https://a.vn' }],
      toViewport,
      400,
      200,
    );
    expect(link?.left).toBe(0);
    expect(link?.top).toBe(0);
    expect(link?.width).toBe(100);
  });
});
