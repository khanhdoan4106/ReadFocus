// @vitest-environment happy-dom
import 'fake-indexeddb/auto';
import { cleanup, fireEvent, screen } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { localDateKey, shiftDateKey } from '../../src/core/stats';
import { vi as t } from '../../src/i18n/vi';
import { addDailyReading, loadDayStats, loadSetting } from '../../src/storage/db';
import { freshEnvironment, openFile, renderApp, tab, waitForReady } from './helpers';
import { registerPdf } from './mocks';

vi.mock('../../src/viewer/pdf', async () => (await import('./mocks')).pdfModule());
vi.mock('../../src/viewer/PageList', async () => (await import('./mocks')).fakePageListModule());

beforeEach(async () => {
  await freshEnvironment();
});

afterEach(() => {
  cleanup();
});

describe('thống kê đọc', () => {
  it('hai tab ghi cùng lúc không mất phút của nhau', async () => {
    await Promise.all(Array.from({ length: 10 }, () => addDailyReading(1, 1, '2026-12-31')));
    expect(await loadDayStats('2026-12-31')).toEqual({
      date: '2026-12-31',
      minutes: 10,
      pages: 10,
    });
  });

  it('chỉ cộng 7 ngày theo lịch, hiện chuỗi ngày và mục tiêu', async () => {
    const today = localDateKey();
    await addDailyReading(12, 4, today);
    await addDailyReading(20, 6, shiftDateKey(today, -1));
    await addDailyReading(500, 90, shiftDateKey(today, -40));

    const view = renderApp();
    await openFile(view.container, registerPdf('sach.pdf', ['Một.', 'Hai.']));
    await waitForReady();
    fireEvent.click(tab(t.focusTab));

    expect(await screen.findByText(t.statsSummary(32, 10))).toBeTruthy();
    expect(screen.getByText(t.statsStreakDays(2))).toBeTruthy();
    expect(view.container.querySelectorAll('.week-chart__day')).toHaveLength(7);

    const goal = screen.getByLabelText(t.dailyGoalLabel);
    fireEvent.input(goal, { target: { value: '30' } });
    expect(await screen.findByText(t.dailyGoalLeft(18))).toBeTruthy();
    expect(await loadSetting('dailyGoalMinutes')).toBe(30);
    fireEvent.input(goal, { target: { value: '10' } });
    expect(await screen.findByText(t.dailyGoalDone)).toBeTruthy();
  });
});
