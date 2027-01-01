/** Ngôn ngữ có thể đọc thành tiếng. */
export type SpeechLanguage = 'vi' | 'en';

/** Một câu trong văn bản trang: khoảng ký tự `[start, end)`. */
export type Sentence = { start: number; end: number };

/** Phần của `SpeechSynthesisVoice` mà việc chọn giọng cần. */
export type VoiceInfo = { voiceURI: string; name: string; lang: string; localService: boolean };

export const SPEECH_RATES = [0.75, 1, 1.25, 1.5, 1.75, 2, 2.5] as const;

/** Câu dài hơn mức này được cắt tại dấu phẩy hoặc dấu cách, để dòng đang tô không quá lớn. */
const MAX_SENTENCE = 260;

/**
 * Thay ký tự xuống dòng giữa câu bằng dấu cách (giữ nguyên độ dài, để vị trí không lệch). Dòng
 * ngắn hẳn so với cả trang, hoặc dòng sau mở đầu bằng gạch đầu dòng, thì vẫn là chỗ ngắt: đó là
 * tiêu đề, cuối đoạn hoặc ý trong slide.
 */
function joinWrappedLines(text: string): string {
  const lines = text.split('\n');
  const longest = Math.max(...lines.map((line) => line.length));
  return lines
    .map((line, index) => {
      const next = lines[index + 1];
      if (next === undefined) return line;
      const breaks =
        line === '' || next === '' || line.length < longest * 0.6 || /^[•▪●◦–—*-]\s/u.test(next);
      return line + (breaks ? '\n' : ' ');
    })
    .join('');
}

/** Cắt một câu quá dài thành các đoạn không vượt `MAX_SENTENCE` ký tự. */
function splitLong(text: string, start: number, end: number): Sentence[] {
  const parts: Sentence[] = [];
  let from = start;
  while (end - from > MAX_SENTENCE) {
    const window = text.slice(from, from + MAX_SENTENCE);
    const comma = Math.max(window.lastIndexOf(', '), window.lastIndexOf('; '));
    const cut = comma > MAX_SENTENCE / 3 ? comma + 1 : window.lastIndexOf(' ');
    const length = cut > 0 ? cut : MAX_SENTENCE;
    parts.push({ start: from, end: from + length });
    from += length;
  }
  parts.push({ start: from, end });
  return parts;
}

/** Các câu của một trang theo thứ tự đọc; đoạn chỉ có dấu câu hoặc ký hiệu bị bỏ. */
export function splitSentences(text: string, language: SpeechLanguage): Sentence[] {
  const joined = joinWrappedLines(text);
  const segmenter = new Intl.Segmenter(language, { granularity: 'sentence' });
  const sentences: Sentence[] = [];
  for (const { segment, index } of segmenter.segment(joined)) {
    for (const part of splitLong(joined, index, index + segment.length)) {
      const raw = joined.slice(part.start, part.end);
      if (!/[\p{L}\p{N}]/u.test(raw)) continue;
      const start = part.start + (raw.length - raw.trimStart().length);
      sentences.push({ start, end: start + raw.trim().length });
    }
  }
  return sentences;
}

/** Chữ đưa cho máy đọc: bỏ xuống dòng, nối lại từ bị gạch nối ở cuối dòng. */
export function spokenText(text: string, sentence: Sentence): string {
  return text
    .slice(sentence.start, sentence.end)
    .replace(/(\p{L})-\n(\p{Ll})/gu, '$1$2')
    .replace(/\s+/gu, ' ')
    .trim();
}

/**
 * Tiếng Việt nếu đủ nhiều chữ mang dấu riêng của tiếng Việt (văn bản thường khoảng 20%), còn lại
 * coi là tiếng Anh. Ngưỡng 8% để trang tiếng Anh có vài tên người Việt không bị nhầm.
 */
export function detectLanguage(text: string): SpeechLanguage {
  const letters = text.match(/\p{L}/gu)?.length ?? 0;
  const vietnamese = text.normalize('NFC').match(/[ăđơưạ-ỹ]/giu)?.length ?? 0;
  return letters > 0 && vietnamese / letters > 0.08 ? 'vi' : 'en';
}

/**
 * Giọng đọc cho một ngôn ngữ. Chỉ nhận giọng chạy trên máy (`localService`): giọng còn lại của
 * Chrome gửi chữ lên máy chủ, trái với cam kết không gửi nội dung tài liệu ra ngoài.
 */
export function localVoices<T extends VoiceInfo>(
  voices: readonly T[],
  language: SpeechLanguage,
): T[] {
  return voices.filter(
    (voice) => voice.localService && voice.lang.toLowerCase().split(/[-_]/)[0] === language,
  );
}

/** Mức tốc độ hợp lệ gần nhất; giá trị lưu bị hỏng thì về 1. */
export function parseRate(value: unknown): number {
  return SPEECH_RATES.find((rate) => rate === value) ?? 1;
}
