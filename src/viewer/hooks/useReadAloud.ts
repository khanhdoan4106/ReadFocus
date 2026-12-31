import type { RefObject } from 'preact';
import { useCallback, useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { locateSelection } from '../../core/annotate/locate';
import {
  detectLanguage,
  localVoices,
  parseRate,
  splitSentences,
  spokenText,
  type Sentence,
  type SpeechLanguage,
} from '../../core/speech';
import { t } from '../../i18n';
import { loadSetting, saveSetting } from '../../storage/db';
import { readPageSelection } from '../selection';

const RATE_KEY = 'readAloudRate';
const VOICE_KEY = 'readAloudVoices';

type Input = {
  docId: string | null;
  /** Văn bản đã trích của từng trang. */
  texts: ReadonlyMap<number, string>;
  totalPages: number;
  pageNumberRef: RefObject<number>;
  goToPage: (page: number) => void;
  showToast: (message: string) => void;
};

export type SpeechPosition = Sentence & { page: number };

/** Chrome nạp danh sách giọng sau khi trang mở, lần hỏi đầu có thể trả về rỗng. */
async function loadVoices(): Promise<SpeechSynthesisVoice[]> {
  const ready = speechSynthesis.getVoices();
  if (ready.length > 0) return ready;
  return new Promise((resolve) => {
    const done = () => {
      clearTimeout(timer);
      speechSynthesis.removeEventListener('voiceschanged', done);
      resolve(speechSynthesis.getVoices());
    };
    const timer = setTimeout(done, 1500);
    speechSynthesis.addEventListener('voiceschanged', done);
  });
}

/** Đọc tài liệu thành tiếng, từng câu một, bằng giọng có sẵn trên máy. */
export function useReadAloud({
  docId,
  texts,
  totalPages,
  pageNumberRef,
  goToPage,
  showToast,
}: Input) {
  const [status, setStatus] = useState<'idle' | 'playing' | 'paused'>('idle');
  const [position, setPosition] = useState<SpeechPosition | null>(null);
  const [rate, setRate] = useState(1);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [language, setLanguage] = useState<SpeechLanguage>('en');
  const [chosen, setChosen] = useState<Partial<Record<SpeechLanguage, string>>>({});

  // Các hàm bên dưới chạy từ sự kiện của trình duyệt nên đọc giá trị mới nhất qua ref.
  const latest = useRef({ texts, totalPages, goToPage, showToast, rate, voices, chosen, status });
  latest.current = { texts, totalPages, goToPage, showToast, rate, voices, chosen, status };
  const cursor = useRef<{ page: number; index: number } | null>(null);
  const sentencesRef = useRef<{ page: number; text: string; list: Sentence[] } | null>(null);
  /** Tăng mỗi khi đổi câu hoặc dừng, để sự kiện của câu cũ không kéo tiếp. */
  const runRef = useRef(0);
  /** Giữ câu đang đọc: Chrome không báo `onend` nếu đối tượng đã bị thu hồi bộ nhớ. */
  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null);

  useEffect(() => {
    void loadSetting<unknown>(RATE_KEY).then((value) => setRate(parseRate(value)));
    void loadSetting<Partial<Record<SpeechLanguage, string>>>(VOICE_KEY).then((value) => {
      if (value !== null && typeof value === 'object') setChosen(value);
    });
  }, []);

  const sentencesOf = useCallback((page: number): Sentence[] => {
    const text = latest.current.texts.get(page) ?? '';
    const cached = sentencesRef.current;
    if (cached?.page === page && cached.text === text) return cached.list;
    const list = splitSentences(text, detectLanguage(text));
    sentencesRef.current = { page, text, list };
    return list;
  }, []);

  const silence = useCallback(() => {
    runRef.current += 1;
    if ('speechSynthesis' in window) speechSynthesis.cancel();
  }, []);

  const stop = useCallback(() => {
    silence();
    cursor.current = null;
    setPosition(null);
    setStatus('idle');
  }, [silence]);

  /** Câu đầu tiên từ `page` trở đi, bỏ qua trang không có chữ. */
  const firstSentenceFrom = useCallback(
    (page: number, step: 1 | -1) => {
      for (let p = page; p >= 1 && p <= latest.current.totalPages; p += step) {
        const count = sentencesOf(p).length;
        if (count > 0) return { page: p, index: step === 1 ? 0 : count - 1 };
      }
      return null;
    },
    [sentencesOf],
  );

  const speak = useCallback(
    (at: { page: number; index: number }) => {
      silence();
      const run = runRef.current;
      const { texts, voices, chosen, rate, goToPage, showToast } = latest.current;
      const text = texts.get(at.page) ?? '';
      const sentence = sentencesOf(at.page)[at.index];
      if (!sentence) return;
      const spoken = spokenText(text, sentence);
      const lang = detectLanguage(text);
      const matching = localVoices(voices, lang);
      const voice = matching.find((item) => item.voiceURI === chosen[lang]) ?? matching[0];
      if (!voice) {
        stop();
        showToast(t.readAloudNoVoice[lang]);
        return;
      }

      // Theo sang trang mới, trừ khi người dùng đã tự cuộn đi xem chỗ khác.
      const previous = cursor.current?.page;
      if (at.page !== pageNumberRef.current && (previous ?? at.page) === pageNumberRef.current) {
        goToPage(at.page);
      }
      cursor.current = at;
      setLanguage(lang);
      setPosition({ page: at.page, ...sentence });
      setStatus('playing');

      const utterance = new SpeechSynthesisUtterance(spoken);
      utterance.voice = voice;
      utterance.lang = voice.lang;
      utterance.rate = rate;
      utterance.onend = () => {
        if (runRef.current !== run) return;
        const next =
          at.index + 1 < sentencesOf(at.page).length
            ? { page: at.page, index: at.index + 1 }
            : firstSentenceFrom(at.page + 1, 1);
        if (next) speak(next);
        else {
          stop();
          latest.current.showToast(t.readAloudFinished);
        }
      };
      utterance.onerror = () => {
        if (runRef.current !== run) return;
        stop();
        latest.current.showToast(t.readAloudFailed);
      };
      utteranceRef.current = utterance;
      speechSynthesis.speak(utterance);
    },
    [silence, sentencesOf, firstSentenceFrom, stop, pageNumberRef],
  );

  /** Bắt đầu từ đoạn đang bôi đen, không có thì từ đầu trang đang đọc. */
  const start = useCallback(async () => {
    if (!('speechSynthesis' in window)) {
      showToast(t.readAloudUnsupported);
      return;
    }
    const selection = readPageSelection();
    const run = runRef.current;
    const loaded = await loadVoices();
    // Đã đổi tài liệu hoặc bấm lần nữa trong lúc chờ danh sách giọng.
    if (runRef.current !== run) return;
    setVoices(loaded);
    latest.current.voices = loaded;

    let from = null;
    const text = selection ? latest.current.texts.get(selection.page) : undefined;
    if (selection && text !== undefined) {
      const anchor = locateSelection(text, selection.text, selection.ratio, selection.rects);
      if (anchor) {
        const index = sentencesOf(selection.page).findIndex((s) => s.end > anchor.start);
        if (index !== -1) from = { page: selection.page, index };
      }
    }
    from ??= firstSentenceFrom(pageNumberRef.current, 1);
    if (!from) {
      showToast(t.readAloudNoText);
      return;
    }
    speak(from);
  }, [showToast, sentencesOf, firstSentenceFrom, speak, pageNumberRef]);

  const toggle = useCallback(() => {
    const { status } = latest.current;
    if (status === 'playing') {
      silence();
      setStatus('paused');
    } else if (status === 'paused' && cursor.current) speak(cursor.current);
    else void start();
  }, [silence, speak, start]);

  const skip = useCallback(
    (step: 1 | -1) => {
      const at = cursor.current;
      if (!at) return;
      const index = at.index + step;
      const next =
        index >= 0 && index < sentencesOf(at.page).length
          ? { page: at.page, index }
          : firstSentenceFrom(at.page + step, step);
      if (next) speak(next);
    },
    [sentencesOf, firstSentenceFrom, speak],
  );

  /** Đổi tốc độ hoặc giọng khi đang đọc thì đọc lại câu hiện tại theo lựa chọn mới. */
  const changeRate = useCallback(
    (value: number) => {
      const next = parseRate(value);
      setRate(next);
      latest.current.rate = next;
      void saveSetting(RATE_KEY, next);
      if (latest.current.status === 'playing' && cursor.current) speak(cursor.current);
    },
    [speak],
  );
  const changeVoice = useCallback(
    (voiceURI: string) => {
      const next = { ...latest.current.chosen, [language]: voiceURI };
      setChosen(next);
      latest.current.chosen = next;
      void saveSetting(VOICE_KEY, next);
      if (latest.current.status === 'playing' && cursor.current) speak(cursor.current);
    },
    [language, speak],
  );

  // Đổi hoặc đóng tài liệu, đóng tab: im ngay (Chrome đọc tiếp nếu không huỷ).
  useEffect(() => stop, [docId, stop]);
  useEffect(() => {
    window.addEventListener('pagehide', silence);
    return () => window.removeEventListener('pagehide', silence);
  }, [silence]);

  const usable = useMemo(() => localVoices(voices, language), [voices, language]);
  return {
    status,
    position,
    rate,
    voices: usable,
    voiceURI: usable.find((v) => v.voiceURI === chosen[language])?.voiceURI ?? usable[0]?.voiceURI,
    toggle,
    stop,
    skip,
    changeRate,
    changeVoice,
  };
}

export type ReadAloudApi = ReturnType<typeof useReadAloud>;
