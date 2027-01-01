// @vitest-environment happy-dom
import 'fake-indexeddb/auto';
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { vi as t } from '../../src/i18n/vi';
import { loadSetting } from '../../src/storage/db';
import { freshEnvironment, openFile, renderApp, waitForReady } from './helpers';
import { registerPdf } from './mocks';

vi.mock('../../src/viewer/pdf', async () => (await import('./mocks')).pdfModule());
vi.mock('../../src/viewer/PageList', async () => (await import('./mocks')).fakePageListModule());

type Utterance = {
  text: string;
  rate: number;
  voice: { name: string } | null;
  onend: (() => void) | null;
};

let spoken: Utterance[] = [];
const current = () => spoken[spoken.length - 1] as Utterance;
const finish = () => act(() => current().onend?.());

function installSpeech(voices: { name: string; lang: string; localService: boolean }[]) {
  spoken = [];
  vi.stubGlobal('speechSynthesis', {
    getVoices: () => voices.map((voice) => ({ ...voice, voiceURI: voice.name })),
    speak: (utterance: Utterance) => spoken.push(utterance),
    cancel: vi.fn(),
    addEventListener: () => {},
    removeEventListener: () => {},
  });
  vi.stubGlobal(
    'SpeechSynthesisUtterance',
    class {
      constructor(public text: string) {}
    },
  );
}

const VOICES = [
  { name: 'Google Việt', lang: 'vi-VN', localService: false },
  { name: 'An', lang: 'vi-VN', localService: true },
  { name: 'Hoài My', lang: 'vi-VN', localService: true },
];

async function openBook() {
  const view = renderApp();
  await openFile(
    view.container,
    registerPdf('sach.pdf', ['Câu thứ nhất. Câu thứ hai.', '', 'Câu ở trang ba.']),
  );
  await waitForReady();
  return view;
}

/**
 * Lập chỉ mục chạy nền nên bấm lại tới khi có văn bản. Không dùng waitFor: mỗi lần bấm đổi DOM, mà
 * waitFor chạy lại ngay khi DOM đổi nên sẽ bấm mãi.
 */
async function clickUntil(done: () => boolean) {
  for (let i = 0; i < 100 && !done(); i++) {
    fireEvent.click(screen.getByRole('button', { name: t.readAloud }));
    await act(() => new Promise((resolve) => setTimeout(resolve, 50)));
  }
  expect(done()).toBe(true);
}

async function start() {
  await clickUntil(() => spoken.length > 0);
}

beforeEach(async () => {
  await freshEnvironment();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('đọc thành tiếng', () => {
  it('đọc lần lượt từng câu, bỏ trang trống, tới hết thì dừng', async () => {
    installSpeech(VOICES);
    await openBook();
    await start();
    expect(current().text).toBe('Câu thứ nhất.');
    expect(current().voice?.name).toBe('An');
    finish();
    expect(current().text).toBe('Câu thứ hai.');
    finish();
    expect(current().text).toBe('Câu ở trang ba.');
    expect(screen.getByRole('group', { name: t.readAloud }).textContent).toContain(
      t.readAloudPage(3),
    );
    finish();
    expect(await screen.findByText(t.readAloudFinished)).toBeTruthy();
    expect(screen.queryByRole('button', { name: t.readAloudStop })).toBeNull();
  });

  it('phím R tạm dừng rồi đọc lại câu đang dở; câu trước, câu sau', async () => {
    installSpeech(VOICES);
    await openBook();
    await start();
    fireEvent.click(screen.getByRole('button', { name: t.readAloudNext }));
    expect(current().text).toBe('Câu thứ hai.');

    const stale = current();
    fireEvent.keyDown(document.body, { key: 'r' });
    expect(screen.getByRole('button', { name: t.readAloudResume })).toBeTruthy();
    const count = spoken.length;
    act(() => stale.onend?.());
    expect(spoken).toHaveLength(count);

    fireEvent.keyDown(document.body, { key: 'r' });
    expect(current().text).toBe('Câu thứ hai.');
    fireEvent.click(screen.getByRole('button', { name: t.readAloudPrevious }));
    expect(current().text).toBe('Câu thứ nhất.');
  });

  it('đổi tốc độ và giọng áp dụng ngay và được nhớ', async () => {
    installSpeech(VOICES);
    await openBook();
    await start();
    fireEvent.change(screen.getByLabelText(t.readAloudRate), { target: { value: '1.5' } });
    expect(current()).toMatchObject({ text: 'Câu thứ nhất.', rate: 1.5 });
    fireEvent.change(screen.getByLabelText(t.readAloudVoice), { target: { value: 'Hoài My' } });
    expect(current().voice?.name).toBe('Hoài My');
    await waitFor(async () => expect(await loadSetting('readAloudRate')).toBe(1.5));
  });

  it('chỉ có giọng gửi chữ lên máy chủ thì không đọc và nói cách cài giọng', async () => {
    installSpeech(VOICES.slice(0, 1));
    await openBook();
    await clickUntil(() => screen.queryByText(t.readAloudNoVoice.vi) !== null);
    expect(spoken).toHaveLength(0);
  });
});
