import { SPEECH_RATES } from '../core/speech';
import { getLocale, t } from '../i18n';
import type { ReadAloudApi } from './hooks/useReadAloud';
import { IconChevronLeft, IconChevronRight, IconClose, IconPause, IconPlay } from './icons';

/** Thanh điều khiển nổi khi đang đọc thành tiếng. */
export function ReadAloudBar({ api }: { api: ReadAloudApi }) {
  if (api.status === 'idle' || api.position === null) return null;
  const playing = api.status === 'playing';
  const number = new Intl.NumberFormat(getLocale());
  return (
    <div class="read-aloud" role="group" aria-label={t.readAloud}>
      <button
        type="button"
        class="toolbar__icon"
        aria-label={t.readAloudPrevious}
        title={t.readAloudPrevious}
        onClick={() => api.skip(-1)}
      >
        <IconChevronLeft />
      </button>
      <button
        type="button"
        class="toolbar__icon toolbar__icon--on"
        aria-label={playing ? t.readAloudPause : t.readAloudResume}
        title={`${playing ? t.readAloudPause : t.readAloudResume} (R)`}
        onClick={api.toggle}
      >
        {playing ? <IconPause /> : <IconPlay />}
      </button>
      <button
        type="button"
        class="toolbar__icon"
        aria-label={t.readAloudNext}
        title={t.readAloudNext}
        onClick={() => api.skip(1)}
      >
        <IconChevronRight />
      </button>
      <span class="read-aloud__page">{t.readAloudPage(api.position.page)}</span>
      <select
        class="toolbar__zoom"
        aria-label={t.readAloudRate}
        value={String(api.rate)}
        onChange={(event) => api.changeRate(Number(event.currentTarget.value))}
      >
        {SPEECH_RATES.map((rate) => (
          <option key={rate} value={String(rate)}>
            {`${number.format(rate)}×`}
          </option>
        ))}
      </select>
      {api.voices.length > 1 && (
        <select
          class="toolbar__zoom read-aloud__voice"
          aria-label={t.readAloudVoice}
          value={api.voiceURI}
          onChange={(event) => api.changeVoice(event.currentTarget.value)}
        >
          {api.voices.map((voice) => (
            <option key={voice.voiceURI} value={voice.voiceURI}>
              {voice.name}
            </option>
          ))}
        </select>
      )}
      <button
        type="button"
        class="toolbar__icon"
        aria-label={t.readAloudStop}
        title={t.readAloudStop}
        onClick={api.stop}
      >
        <IconClose />
      </button>
    </div>
  );
}
