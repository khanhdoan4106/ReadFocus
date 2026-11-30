// @vitest-environment happy-dom
import 'fake-indexeddb/auto';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { vi as t } from '../../src/i18n/vi';
import { freshEnvironment, openFile, renderApp, tab, tick, waitForReady } from './helpers';
import { registerPdf } from './mocks';

vi.mock('../../src/viewer/pdf', async () => (await import('./mocks')).pdfModule());
vi.mock('../../src/viewer/PageList', async () => (await import('./mocks')).fakePageListModule());

const BOOK = [
  'Xác suất là gì. Ví dụ về xác suất.',
  'Biến ngẫu nhiên.',
  'Xác suất có điều kiện.',
  'Kết luận về xác suất.',
];

beforeEach(async () => {
  await freshEnvironment();
});

afterEach(() => {
  cleanup();
});

async function openBook() {
  const view = renderApp();
  await openFile(view.container, registerPdf('sach.pdf', BOOK, [{ title: 'Mở đầu', page: 1 }]));
  await waitForReady();
  await tick(30);
  return view;
}

async function searchFor(query: string) {
  const box = screen.getByLabelText(t.searchPlaceholder) as HTMLInputElement;
  await waitFor(() => expect(screen.queryByText(t.searchNotReady)).toBeNull());
  fireEvent.input(box, { target: { value: query } });
  return box;
}

describe('viewer v6: tìm kiếm kiểu Ctrl+F', () => {
  it('Ctrl+F mở tab Tìm kiếm và đưa con trỏ vào ô tìm', async () => {
    await openBook();
    fireEvent.keyDown(document.body, { key: 'f', ctrlKey: true });
    const box = await screen.findByLabelText(t.searchPlaceholder);
    await waitFor(() => expect(document.activeElement).toBe(box));
    expect(tab(t.searchTab).getAttribute('aria-selected')).toBe('true');
  });

  it('Enter tới kết quả sau, Shift+Enter về kết quả trước, vòng ở hai đầu', async () => {
    await openBook();
    fireEvent.click(tab(t.searchTab));
    const box = await searchFor('xác suất');
    const total = screen.getAllByRole('button', { name: /Trang \d/ }).length;
    expect(total).toBeGreaterThan(1);
    expect(screen.getByText(t.searchResultCount(total))).toBeTruthy();

    fireEvent.submit(box.form!);
    await waitFor(() => expect(screen.getByText(t.searchPosition(1, total))).toBeTruthy());
    expect(screen.getByTestId('highlight').textContent).toContain('xác suất');

    fireEvent.submit(box.form!);
    await waitFor(() => expect(screen.getByText(t.searchPosition(2, total))).toBeTruthy());

    fireEvent.keyDown(box, { key: 'Enter', shiftKey: true });
    fireEvent.keyDown(box, { key: 'Enter', shiftKey: true });
    await waitFor(() => expect(screen.getByText(t.searchPosition(total, total))).toBeTruthy());
    const current = screen
      .getAllByRole('button', { name: /Trang \d/ })
      .find((button) => button.getAttribute('aria-current') === 'true');
    expect(current).toBeTruthy();
  });

  it('đổi tab rồi quay lại vẫn còn từ khoá', async () => {
    await openBook();
    fireEvent.click(tab(t.searchTab));
    await searchFor('biến');
    fireEvent.click(tab(t.tocTitle));
    fireEvent.click(tab(t.searchTab));
    expect((screen.getByLabelText(t.searchPlaceholder) as HTMLInputElement).value).toBe('biến');
  });
});

describe('viewer v6: hình thu nhỏ và độ rộng thanh bên', () => {
  it('tab Mục lục chuyển sang hình thu nhỏ; bấm một trang để nhảy tới', async () => {
    await openBook();
    fireEvent.click(screen.getByRole('button', { name: t.tocViewPages }));
    const grid = await screen.findByRole('list', { name: t.thumbsLabel });
    expect(within(grid).getAllByRole('button')).toHaveLength(4);
    expect(
      within(grid)
        .getByRole('button', { name: t.thumbPage(1) })
        .getAttribute('aria-current'),
    ).toBe('page');

    fireEvent.click(within(grid).getByRole('button', { name: t.thumbPage(3) }));
    await waitFor(() => expect(screen.getByText(t.pageLabel(3, 4))).toBeTruthy());
    // Nhảy từ hình thu nhỏ quay lại được.
    expect(screen.getByRole('button', { name: t.navBack(1) })).toBeTruthy();
    // Lựa chọn cách xem được nhớ.
    expect(localStorage.getItem('readfocus.tocView')).toBe('pages');
  });

  it('đổi độ rộng thanh bên bằng bàn phím và nhớ lại', async () => {
    await openBook();
    const handle = screen.getByRole('separator', { name: t.sidebarResize });
    const before = Number(handle.getAttribute('aria-valuenow'));
    fireEvent.keyDown(handle, { key: 'ArrowLeft', shiftKey: true });
    await waitFor(() => expect(Number(handle.getAttribute('aria-valuenow'))).toBe(before + 64));
    expect(localStorage.getItem('readfocus.sidebarWidth')).toBe(String(before + 64));
    fireEvent.keyDown(handle, { key: 'Home' });
    await waitFor(() => expect(Number(handle.getAttribute('aria-valuenow'))).toBe(300));
  });
});
