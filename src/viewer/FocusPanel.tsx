import { formatTimer, MAX_BAND_HEIGHT, MIN_BAND_HEIGHT, type FocusTimer } from '../core/focus';
import {
  lastSevenDays,
  MAX_DAILY_GOAL,
  readingStreak,
  totalReading,
  type DayStats,
} from '../core/stats';
import { getLocale, t } from '../i18n';
import { Explain } from './Explain';

export type FocusPanelProps = {
  timer: FocusTimer;
  remainingMs: number;
  chapterMinutes: number;
  focusMinutes: number;
  breakMinutes: number;
  bandHeight: number;
  fullscreen: boolean;
  statsToday: DayStats;
  /** Mọi ngày đã có thống kê, không cần theo thứ tự. */
  statsDays: readonly DayStats[];
  /** Phút mỗi ngày; 0 là không đặt mục tiêu. */
  dailyGoal: number;
  onChangeDailyGoal: (value: number) => void;
  onStartChapter: () => void;
  onStartPomodoro: () => void;
  onToggleTimer: () => void;
  onStopTimer: () => void;
  onChangeFocusMinutes: (value: number) => void;
  onChangeBreakMinutes: (value: number) => void;
  onChangeBandHeight: (value: number) => void;
  onToggleFocusMode: () => void;
  onToggleFullscreen: () => void;
};

function modeLabel(mode: FocusTimer['mode']): string {
  switch (mode) {
    case 'chapter':
      return t.timerModeChapter;
    case 'focus':
      return t.timerModeFocus;
    case 'break':
      return t.timerModeBreak;
  }
}

function statusLabel(timer: FocusTimer): string | null {
  switch (timer.status) {
    case 'running':
      return t.timerStatusRunning;
    case 'paused':
      return t.timerStatusPaused;
    case 'finished':
      return t.timerStatusFinished;
    case 'idle':
      return null;
  }
}

/** Cột phút đọc của bảy ngày; trình đọc màn hình đọc nhãn từng ngày thay cho hình. */
function WeekChart({ days }: { days: readonly DayStats[] }) {
  const max = Math.max(...days.map((day) => day.minutes), 1);
  const weekday = new Intl.DateTimeFormat(getLocale(), { weekday: 'narrow' });
  const fullDate = new Intl.DateTimeFormat(getLocale(), { dateStyle: 'full' });
  return (
    <ul class="week-chart">
      {days.map((day) => {
        const date = new Date(`${day.date}T00:00`);
        const label = `${fullDate.format(date)}: ${t.statsSummary(Math.round(day.minutes), day.pages)}`;
        return (
          <li key={day.date} class="week-chart__day" title={label}>
            <span class="visually-hidden">{label}</span>
            <span class="week-chart__track" aria-hidden="true">
              <span class="week-chart__bar" style={{ height: `${(day.minutes / max) * 100}%` }} />
            </span>
            <span class="week-chart__label" aria-hidden="true">
              {weekday.format(date)}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

export function FocusPanel({
  timer,
  remainingMs,
  chapterMinutes,
  focusMinutes,
  breakMinutes,
  bandHeight,
  fullscreen,
  statsToday,
  statsDays,
  dailyGoal,
  onChangeDailyGoal,
  onStartChapter,
  onStartPomodoro,
  onToggleTimer,
  onStopTimer,
  onChangeFocusMinutes,
  onChangeBreakMinutes,
  onChangeBandHeight,
  onToggleFocusMode,
  onToggleFullscreen,
}: FocusPanelProps) {
  const status = statusLabel(timer);
  const weekDays = lastSevenDays(statsDays, statsToday.date);
  const week = totalReading(weekDays);
  const streak = readingStreak(statsDays, statsToday.date);
  const todayMinutes = Math.round(statsToday.minutes);
  const active = timer.status === 'running' || timer.status === 'paused';

  return (
    <div class="focus-panel">
      <section class="focus-card">
        <Explain text={t.chapterTimerHint}>
          <h3 class="focus-card__title">{t.chapterTimerTitle}</h3>
        </Explain>
        <button
          type="button"
          class="focus-button focus-button--primary"
          disabled={chapterMinutes <= 0}
          onClick={onStartChapter}
        >
          {t.chapterTimerStart}
          {chapterMinutes > 0 ? ` · ${t.readingMinutes(chapterMinutes)}` : ''}
        </button>
        {chapterMinutes <= 0 && <p class="focus-card__hint">{t.chapterTimerUnavailable}</p>}
      </section>

      <section class="focus-card">
        <Explain text={t.pomodoroHint}>
          <h3 class="focus-card__title">{t.pomodoroTitle}</h3>
        </Explain>
        <div class="focus-fields">
          <label class="focus-field">
            <span>{t.focusMinutesLabel}</span>
            <input
              type="number"
              min={1}
              max={180}
              value={focusMinutes}
              onInput={(event) => {
                const value = Number(event.currentTarget.value);
                if (Number.isFinite(value)) onChangeFocusMinutes(value);
              }}
            />
          </label>
          <label class="focus-field">
            <span>{t.breakMinutesLabel}</span>
            <input
              type="number"
              min={1}
              max={60}
              value={breakMinutes}
              onInput={(event) => {
                const value = Number(event.currentTarget.value);
                if (Number.isFinite(value)) onChangeBreakMinutes(value);
              }}
            />
          </label>
        </div>

        <div class="focus-timer" aria-live="polite">
          <div class="focus-timer__row">
            {/* Chưa chạy: xem trước độ dài phiên tập trung thay vì "Đọc chương 00:00". */}
            <span class="focus-timer__mode">
              {timer.status === 'idle' ? t.timerModeFocus : modeLabel(timer.mode)}
            </span>
            <span class="focus-timer__value">
              {formatTimer(timer.status === 'idle' ? focusMinutes * 60_000 : remainingMs)}
            </span>
          </div>
          {timer.durationMs > 0 && (
            <progress
              class="focus-timer__progress"
              value={timer.durationMs - remainingMs}
              max={timer.durationMs}
              aria-label={t.timerModeFocus}
            />
          )}
          {status !== null && <p class="focus-timer__status">{status}</p>}
        </div>

        <div class="focus-actions">
          {active ? (
            <button type="button" class="focus-button" onClick={onToggleTimer}>
              {timer.status === 'running' ? t.timerPause : t.timerResume}
            </button>
          ) : (
            <button type="button" class="focus-button" onClick={onStartPomodoro}>
              {t.pomodoroStart}
            </button>
          )}
          {timer.status !== 'idle' && (
            <button type="button" class="focus-button" onClick={onStopTimer}>
              {t.timerStop}
            </button>
          )}
        </div>
      </section>

      <section class="focus-card">
        <Explain text={t.focusModeHint}>
          <h3 class="focus-card__title">{t.focusModeTitle}</h3>
        </Explain>
        <label class="focus-field focus-field--range">
          <span>{t.focusBandLabel}</span>
          <input
            type="range"
            min={MIN_BAND_HEIGHT}
            max={MAX_BAND_HEIGHT}
            step={10}
            value={bandHeight}
            onInput={(event) => onChangeBandHeight(Number(event.currentTarget.value))}
          />
          <span class="focus-field__value">{t.focusBandValue(bandHeight)}</span>
        </label>
        <div class="focus-actions">
          <button
            type="button"
            class="focus-button focus-button--primary"
            onClick={onToggleFocusMode}
          >
            {t.focusModeOn}
          </button>
          <button type="button" class="focus-button" onClick={onToggleFullscreen}>
            {fullscreen ? t.focusExitFullscreen : t.focusFullscreen}
          </button>
        </div>
      </section>

      <section class="focus-card">
        <h3 class="focus-card__title">{t.statsTitle}</h3>
        <dl class="focus-stats">
          <div class="focus-stats__row">
            <dt>{t.statsToday}</dt>
            <dd>{t.statsSummary(Math.round(statsToday.minutes), statsToday.pages)}</dd>
          </div>
          <div class="focus-stats__row">
            <dt>{t.statsRecent}</dt>
            <dd>{t.statsSummary(Math.round(week.minutes), week.pages)}</dd>
          </div>
          {streak > 0 && (
            <div class="focus-stats__row">
              <dt>{t.statsStreak}</dt>
              <dd>{t.statsStreakDays(streak)}</dd>
            </div>
          )}
        </dl>
        {week.minutes > 0 && <WeekChart days={weekDays} />}
        <label class="focus-field">
          <span>{t.dailyGoalLabel}</span>
          <input
            type="number"
            min={0}
            max={MAX_DAILY_GOAL}
            value={dailyGoal}
            onInput={(event) => {
              const value = Number(event.currentTarget.value);
              if (Number.isFinite(value)) onChangeDailyGoal(value);
            }}
          />
        </label>
        {dailyGoal > 0 && (
          <>
            <progress
              class="focus-timer__progress"
              value={Math.min(todayMinutes, dailyGoal)}
              max={dailyGoal}
              aria-label={t.dailyGoalLabel}
            />
            <p class="focus-card__hint">
              {todayMinutes >= dailyGoal
                ? t.dailyGoalDone
                : t.dailyGoalLeft(dailyGoal - todayMinutes)}
            </p>
          </>
        )}
        {statsToday.pages === 0 && statsDays.length === 0 && (
          <p class="focus-card__hint">{t.statsEmpty}</p>
        )}
      </section>
    </div>
  );
}
