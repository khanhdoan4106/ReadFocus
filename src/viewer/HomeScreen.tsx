import { useCallback, useEffect, useState } from 'preact/hooks';
import { buildRecentList, relativeTime, type RecentItem } from '../core/recent';
import { getLocale, t } from '../i18n';
import { hideRecentDocument, loadRecentDocuments, type DocumentSource } from '../storage/db';
import { IconClose, IconFile, IconFolder, IconGlobe } from './icons';

type Props = {
  onChooseFile: () => void;
  onOpenRecent: (item: RecentItem, source: DocumentSource | null) => void;
  showToast: (message: string) => void;
};

function timeAgo(then: number): string {
  const { value, unit } = relativeTime(then, Date.now());
  if (unit === 'minute' && value > -1) return t.recentJustNow;
  try {
    return new Intl.RelativeTimeFormat(getLocale(), { numeric: 'auto' }).format(value, unit);
  } catch {
    return new Date(then).toLocaleDateString(getLocale());
  }
}

/** Màn hình khi chưa mở tài liệu: chọn file, kéo thả, hoặc đọc tiếp tài liệu gần đây. */
export function HomeScreen({ onChooseFile, onOpenRecent, showToast }: Props) {
  const [items, setItems] = useState<RecentItem[] | null>(null);
  const [sources, setSources] = useState<ReadonlyMap<string, DocumentSource>>(new Map());

  const reload = useCallback(async () => {
    const { documents, progress } = await loadRecentDocuments();
    setItems(buildRecentList(documents, progress));
    setSources(
      new Map(documents.flatMap((doc) => (doc.source ? [[doc.id, doc.source] as const] : []))),
    );
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  const remove = async (item: RecentItem) => {
    if (await hideRecentDocument(item.id)) {
      showToast(t.recentRemoved);
      await reload();
    }
  };

  return (
    <div class="home">
      <div class="home__hero">
        <h1 class="home__brand">{t.appName}</h1>
        <p class="home__title">{t.emptyTitle}</p>
        <p class="home__hint">{t.emptyHint}</p>
        <button type="button" class="empty__action" onClick={onChooseFile}>
          <IconFolder />
          <span>{t.chooseFile}</span>
        </button>
        <p class="empty__drop">{t.dropHint}</p>
      </div>

      {items !== null && items.length > 0 && (
        <section class="recent" aria-labelledby="recent-title">
          <h2 class="recent__title" id="recent-title">
            {t.recentTitle}
          </h2>
          <ul class="recent__list">
            {items.map((item) => {
              const percent = Math.round(item.progress * 100);
              const finished = item.page >= item.pageCount && item.pageCount > 1;
              return (
                <li class="recent__item" key={item.id}>
                  <button
                    type="button"
                    class="recent__open"
                    aria-label={t.recentOpen(item.name)}
                    onClick={() => onOpenRecent(item, sources.get(item.id) ?? null)}
                  >
                    <span class="recent__icon" aria-hidden="true">
                      {item.source === 'url' ? <IconGlobe /> : <IconFile />}
                    </span>
                    <span class="recent__body">
                      <span class="recent__name" title={item.name}>
                        {item.name}
                      </span>
                      <span class="recent__meta">
                        {finished ? t.recentDone : t.recentProgress(item.page, item.pageCount)}
                        {' · '}
                        {timeAgo(item.lastOpenedAt)}
                        {item.source === 'url' ? ` · ${t.recentFromWeb}` : ''}
                      </span>
                      <span class="recent__bar" aria-hidden="true">
                        <span class="recent__bar-fill" style={{ width: `${percent}%` }} />
                      </span>
                    </span>
                  </button>
                  <button
                    type="button"
                    class="recent__remove"
                    aria-label={t.recentRemove(item.name)}
                    title={t.recentRemove(item.name)}
                    onClick={() => void remove(item)}
                  >
                    <IconClose />
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
}
