import { describe, expect, it } from 'vitest';
import {
  detectLanguage,
  localVoices,
  parseRate,
  splitSentences,
  spokenText,
} from '../src/core/speech';

const read = (text: string, language: 'vi' | 'en' = 'vi') =>
  splitSentences(text, language).map((sentence) => spokenText(text, sentence));

describe('splitSentences', () => {
  it('nối các dòng của cùng một câu và tách theo dấu câu', () => {
    const text =
      'Thuật toán tham lam luôn chọn phương án tốt\nnhất tại mỗi bước. Cách này không phải lúc nào\ncũng cho kết quả tối ưu.';
    expect(read(text)).toEqual([
      'Thuật toán tham lam luôn chọn phương án tốt nhất tại mỗi bước.',
      'Cách này không phải lúc nào cũng cho kết quả tối ưu.',
    ]);
  });

  it('tiêu đề, cuối đoạn và gạch đầu dòng là chỗ ngắt', () => {
    const text =
      'Chương 1\nMột dòng văn bản đủ dài để làm chuẩn so sánh ở đây\n• Ý thứ nhất trong danh sách cũng khá là dài đấy\n• Ý thứ hai';
    expect(read(text)).toEqual([
      'Chương 1',
      'Một dòng văn bản đủ dài để làm chuẩn so sánh ở đây',
      '• Ý thứ nhất trong danh sách cũng khá là dài đấy',
      '• Ý thứ hai',
    ]);
  });

  it('vị trí trả về khớp với văn bản gốc', () => {
    const text = '  Một câu.\n\nHai câu!   Ba câu? ';
    for (const { start, end } of splitSentences(text, 'vi')) {
      const slice = text.slice(start, end);
      expect(slice).toBe(slice.trim());
      expect(slice.length).toBeGreaterThan(0);
    }
    expect(read(text)).toEqual(['Một câu.', 'Hai câu!', 'Ba câu?']);
  });

  it('cắt câu quá dài mà không mất chữ, bỏ đoạn chỉ có ký hiệu', () => {
    const long = Array.from({ length: 120 }, (_, i) => `từ${i}`).join(' ');
    const parts = read(long);
    expect(parts.length).toBeGreaterThan(1);
    expect(parts.every((part) => part.length <= 260)).toBe(true);
    expect(parts.join(' ')).toBe(long);
    expect(read('---\n\n***')).toEqual([]);
    expect(read('')).toEqual([]);
  });

  it('nối lại từ bị gạch nối ở cuối dòng', () => {
    expect(read('This is a simple exam-\nple of hyphenation.', 'en')).toEqual([
      'This is a simple example of hyphenation.',
    ]);
  });
});

describe('giọng đọc', () => {
  it('nhận ra tiếng Việt và tiếng Anh', () => {
    expect(detectLanguage('Cấu trúc dữ liệu và giải thuật')).toBe('vi');
    expect(detectLanguage('Data structures and algorithms by Nguyễn Văn A')).toBe('en');
    expect(detectLanguage('')).toBe('en');
  });

  it('chỉ nhận giọng chạy trên máy', () => {
    const voice = (name: string, lang: string, localService: boolean) => ({
      voiceURI: name,
      name,
      lang,
      localService,
    });
    const voices = [
      voice('Google US English', 'en-US', false),
      voice('Microsoft An', 'vi-VN', true),
      voice('Microsoft David', 'en-US', true),
    ];
    expect(localVoices(voices, 'en').map((v) => v.name)).toEqual(['Microsoft David']);
    expect(localVoices(voices, 'vi').map((v) => v.name)).toEqual(['Microsoft An']);
  });

  it('tốc độ lưu bị hỏng thì về 1', () => {
    expect(parseRate(1.5)).toBe(1.5);
    expect(parseRate('nhanh')).toBe(1);
  });
});
