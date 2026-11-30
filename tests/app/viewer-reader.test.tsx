// @vitest-environment happy-dom
import 'fake-indexeddb/auto';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { vi as t } from '../../src/i18n/vi';
import { freshEnvironment, openFile, renderApp, tick, waitForReady } from './helpers';
import { pdfPasswords, registerPdf } from './mocks';

vi.mock('../../src/viewer/pdf', async () => (await import('./mocks')).pdfModule());
vi.mock('../../src/viewer/PageList', async () => (await import('./mocks')).fakePageListModule());

const BOOK = ['Mở đầu.', 'Phần hai.', 'Phần ba.', 'Kết luận.'];
const OUTLINE = [
  { title: 'Mở đầu', page: 1 },
  { title: 'Kết luận', page: 4 },
];

beforeEach(async () => {
  await freshEnvironment();
});

afterEach(() => {
  cleanup();
});

async function openBook() {
  const view = renderApp();
  await openFile(view.container, registerPdf('sach.pdf', BOOK, OUTLINE));
  await waitForReady();
  await tick(30); // để Preact gắn xong các effect (bộ lắng nghe phím)
  return view;
}

function key(name: string, init: KeyboardEventInit = {}) {
  fireEvent.keyDown(document.body, { key: name, ...init });
}

describe('viewer v5: điều hướng', () => {
  it('nhảy từ mục lục rồi quay lại bằng nút, tiến tới bằng Alt+→', async () => {
    await openBook();
    expect(screen.queryByRole('button', { name: t.navBack(1) })).toBeNull();

    fireEvent.click(await screen.findByRole('button', { name: /Kết luận/ }));
    await waitFor(() => expect(screen.getByText(t.pageLabel(4, 4))).toBeTruthy());

    fireEvent.click(screen.getByRole('button', { name: t.navBack(1) }));
    await waitFor(() => expect(screen.getByText(t.pageLabel(1, 4))).toBeTruthy());
    expect(screen.queryByRole('button', { name: t.navBack(1) })).toBeNull();

    key('ArrowRight', { altKey: true });
    await waitFor(() => expect(screen.getByText(t.pageLabel(4, 4))).toBeTruthy());
    key('ArrowLeft', { altKey: true });
    await waitFor(() => expect(screen.getByText(t.pageLabel(1, 4))).toBeTruthy());
  });

  it('chuyển trang bằng mũi tên không ghi lịch sử quay lại; Home/End tới trang đầu/cuối', async () => {
    await openBook();
    key('ArrowRight');
    await waitFor(() => expect(screen.getByText(t.pageLabel(2, 4))).toBeTruthy());
    expect(screen.queryByRole('button', { name: t.navBack(1) })).toBeNull();

    key('End');
    await waitFor(() => expect(screen.getByText(t.pageLabel(4, 4))).toBeTruthy());
    key('Home');
    await waitFor(() => expect(screen.getByText(t.pageLabel(1, 4))).toBeTruthy());
  });

  it('gõ số trang rồi Enter là một lần nhảy có thể quay lại', async () => {
    await openBook();
    const input = screen.getByLabelText(t.pageInputLabel) as HTMLInputElement;
    fireEvent.input(input, { target: { value: '3' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    await waitFor(() => expect(screen.getByText(t.pageLabel(3, 4))).toBeTruthy());
    expect(screen.getByRole('button', { name: t.navBack(1) })).toBeTruthy();
  });
});

describe('viewer v5: zoom và phím tắt', () => {
  it('chọn mức zoom trong menu; Ctrl + − thu nhỏ', async () => {
    await openBook();
    const menu = screen.getByLabelText(t.zoomMenuLabel) as HTMLSelectElement;
    fireEvent.change(menu, { target: { value: '200' } });
    await waitFor(() => expect(within(menu).getByText(t.zoomCurrent(200))).toBeTruthy());
    expect(menu.value).toBe('current');

    key('-', { ctrlKey: true });
    await waitFor(() => expect(within(menu).getByText(t.zoomCurrent(150))).toBeTruthy());
  });

  it('phím ? mở bảng phím tắt, Esc đóng', async () => {
    await openBook();
    key('?');
    const dialog = await screen.findByRole('dialog', { name: t.shortcutsHelpTitle });
    expect(within(dialog).getByText(t.shortcuts[0]!.label)).toBeTruthy();
    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('nút thanh bên đổi nhãn khi ẩn/hiện', async () => {
    await openBook();
    fireEvent.click(screen.getByRole('button', { name: t.sidebarHide }));
    expect(screen.getByRole('button', { name: t.sidebarShow })).toBeTruthy();
    expect(screen.queryByRole('tablist')).toBeNull();
  });
});

describe('viewer v5: đọc gần đây', () => {
  it('đóng tài liệu thì thấy nó trong "Đọc gần đây" với trang đang đọc; bỏ khỏi danh sách', async () => {
    await openBook();
    key('End');
    await waitFor(() => expect(screen.getByText(t.pageLabel(4, 4))).toBeTruthy());

    fireEvent.click(screen.getByRole('button', { name: t.closeDocument }));
    const list = await screen.findByRole('region', { name: t.recentTitle });
    expect(within(list).getByText('sach.pdf')).toBeTruthy();
    expect(within(list).getByText(new RegExp(t.recentDone))).toBeTruthy();

    fireEvent.click(within(list).getByRole('button', { name: t.recentRemove('sach.pdf') }));
    await waitFor(() => expect(screen.queryByRole('region', { name: t.recentTitle })).toBeNull());
    expect(await screen.findByText(t.recentRemoved)).toBeTruthy();
  });

  it('mục không có cách mở lại thì nhắc chọn lại file', async () => {
    const view = await openBook();
    fireEvent.click(screen.getByRole('button', { name: t.closeDocument }));
    const list = await screen.findByRole('region', { name: t.recentTitle });
    const input = view.container.querySelector<HTMLInputElement>('input[type="file"]')!;
    const picked = vi.fn();
    input.addEventListener('click', picked);

    fireEvent.click(within(list).getByRole('button', { name: t.recentOpen('sach.pdf') }));
    expect(await screen.findByText(t.recentNeedsFile('sach.pdf'))).toBeTruthy();
    await waitFor(() => expect(picked).toHaveBeenCalled());
  });
});

describe('viewer v5: PDF có mật khẩu', () => {
  it('hỏi mật khẩu, báo sai, mở được khi đúng', async () => {
    const view = renderApp();
    pdfPasswords.set('khoa.pdf', 'bi-mat');
    await openFile(view.container, registerPdf('khoa.pdf', ['Nội dung kín.']));

    expect(await screen.findByText(t.errorPassword)).toBeTruthy();
    const box = screen.getByLabelText(t.passwordLabel);
    fireEvent.input(box, { target: { value: 'sai' } });
    fireEvent.click(screen.getByRole('button', { name: t.passwordSubmit }));
    expect(await screen.findByText(t.errorWrongPassword)).toBeTruthy();

    fireEvent.input(screen.getByLabelText(t.passwordLabel), { target: { value: 'bi-mat' } });
    fireEvent.click(screen.getByRole('button', { name: t.passwordSubmit }));
    await waitForReady();
    await tick(10);
    expect(screen.getByText('khoa.pdf')).toBeTruthy();
  });
});
