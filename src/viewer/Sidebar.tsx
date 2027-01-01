import type { PDFDocumentProxy } from 'pdfjs-dist';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { clampSidebarWidth, SIDEBAR_DEFAULT_WIDTH } from '../core/pagination';
import { estimateItemMinutes, estimateRemainingTime, roundedMinutes } from '../core/reading-time';
import type { SearchIndex } from '../core/search';
import type { TocResult } from '../core/toc';
import { t } from '../i18n';
import { AskPanel, type AskPanelProps } from './AskPanel';
import { FlashcardPanel, type FlashcardPanelProps } from './FlashcardPanel';
import { FocusPanel, type FocusPanelProps } from './FocusPanel';
import { NotesPanel, type NotesPanelProps } from './NotesPanel';
import { EMPTY_SEARCH, SearchPanel, type SearchCoverage, type SearchState } from './SearchPanel';
import { ThumbnailGrid } from './ThumbnailGrid';
import { IconGrid, IconList } from './icons';
import type { SemanticApi } from './semantic';
import { SettingsPanel, type SettingsPanelProps } from './SettingsPanel';
import { SummaryPanel, type SummaryPanelProps } from './SummaryPanel';

type SidebarTab = 'toc' | 'summary' | 'ask' | 'flash' | 'notes' | 'search' | 'focus' | 'settings';

const TAB_ORDER: readonly SidebarTab[] = [
  'toc',
  'summary',
  'ask',
  'flash',
  'notes',
  'search',
  'focus',
  'settings',
];

function tabLabel(id: SidebarTab): string {
  switch (id) {
    case 'toc':
      return t.tocTitle;
    case 'summary':
      return t.summaryTab;
    case 'ask':
      return t.askTab;
    case 'flash':
      return t.flashTab;
    case 'notes':
      return t.notesTab;
    case 'search':
      return t.searchTab;
    case 'focus':
      return t.focusTab;
    case 'settings':
      return t.settingsTab;
  }
}

/** Lệnh mở tab Tìm kiếm; `query` khác null thì điền sẵn từ khoá (ví dụ chữ đang bôi đen). */
export type SearchRequest = { id: number; query: string | null };

type TocView = 'outline' | 'pages';
const TOC_VIEW_KEY = 'readfocus.tocView';
const WIDTH_KEY = 'readfocus.sidebarWidth';

function readLocal(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeLocal(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Không lưu được thì lần sau dùng mặc định.
  }
}

function windowWidth(): number {
  return typeof window === 'undefined' ? 1280 : window.innerWidth;
}

type SidebarProps = {
  doc: PDFDocumentProxy | null;
  /** Số ghi chú/highlight theo trang (đánh dấu trên ảnh thu nhỏ). */
  noteCounts: ReadonlyMap<number, number>;
  toc: TocResult | null;
  currentPage: number;
  building: boolean;
  index: SearchIndex | null;
  searchCoverage: SearchCoverage;
  wordsPerMinute: number;
  focus: FocusPanelProps;
  settings: SettingsPanelProps;
  summary: SummaryPanelProps;
  semantic: SemanticApi;
  askPanel: AskPanelProps;
  flashPanel: FlashcardPanelProps;
  notesPanel: NotesPanelProps;
  summarizedSpans: ReadonlySet<string>;
  searchRequest: SearchRequest;
  onSelectPage: (page: number) => void;
  onSelectResult: (
    page: number,
    query: string,
    ignoreDiacritics: boolean,
    context?: string,
  ) => void;
};

export function Sidebar({
  doc,
  noteCounts,
  toc,
  currentPage,
  building,
  index,
  searchCoverage,
  wordsPerMinute,
  focus,
  settings,
  summary,
  semantic,
  askPanel,
  flashPanel,
  notesPanel,
  summarizedSpans,
  searchRequest,
  onSelectPage,
  onSelectResult,
}: SidebarProps) {
  const [tab, setTab] = useState<SidebarTab>('toc');
  const [openAi, setOpenAi] = useState(false);
  const [search, setSearch] = useState<SearchState>(EMPTY_SEARCH);
  const [tocView, setTocView] = useState<TocView>(() =>
    readLocal(TOC_VIEW_KEY) === 'pages' ? 'pages' : 'outline',
  );
  const [width, setWidth] = useState(() =>
    clampSidebarWidth(readLocal(WIDTH_KEY) ?? SIDEBAR_DEFAULT_WIDTH, windowWidth()),
  );
  const asideRef = useRef<HTMLElement>(null);
  const remaining =
    toc === null ? null : estimateRemainingTime(toc.items, currentPage, wordsPerMinute);

  // Ctrl+F, "/" hoặc nút "Tìm" trên thanh chọn chữ: mở tab Tìm kiếm (điền sẵn từ khoá nếu có).
  useLayoutEffect(() => {
    if (searchRequest.id <= 0) return;
    setTab('search');
    const seed = searchRequest.query;
    if (seed !== null) setSearch((current) => ({ ...current, query: seed, active: -1 }));
  }, [searchRequest]);

  // Tài liệu mới: từ khoá cũ không còn ý nghĩa.
  useEffect(
    () => setSearch((current) => ({ ...EMPTY_SEARCH, ignoreDiacritics: current.ignoreDiacritics })),
    [doc],
  );

  const openAiSettings = () => {
    setOpenAi(true);
    setTab('settings');
  };

  const changeTocView = (view: TocView) => {
    setTocView(view);
    writeLocal(TOC_VIEW_KEY, view);
  };

  const changeWidth = (next: number) => {
    const clamped = clampSidebarWidth(next, windowWidth());
    setWidth(clamped);
    writeLocal(WIDTH_KEY, String(clamped));
  };

  /** Kéo mép trái thanh bên để đổi độ rộng (chuột, bút, cảm ứng). */
  const startResize = (event: PointerEvent) => {
    if (event.button !== 0) return;
    event.preventDefault();
    const handle = event.currentTarget as HTMLElement;
    handle.setPointerCapture?.(event.pointerId);
    const startX = event.clientX;
    const startWidth = asideRef.current?.offsetWidth ?? width;
    const onMove = (move: PointerEvent) => changeWidth(startWidth + (startX - move.clientX));
    const onUp = () => {
      handle.removeEventListener('pointermove', onMove);
      handle.removeEventListener('pointerup', onUp);
      handle.removeEventListener('pointercancel', onUp);
      document.body.classList.remove('is-resizing');
    };
    document.body.classList.add('is-resizing');
    handle.addEventListener('pointermove', onMove);
    handle.addEventListener('pointerup', onUp);
    handle.addEventListener('pointercancel', onUp);
  };

  const onResizeKey = (event: KeyboardEvent) => {
    const step = event.shiftKey ? 64 : 16;
    if (event.key === 'ArrowLeft') changeWidth(width + step);
    else if (event.key === 'ArrowRight') changeWidth(width - step);
    else if (event.key === 'Home') changeWidth(SIDEBAR_DEFAULT_WIDTH);
    else return;
    event.preventDefault();
    event.stopPropagation();
  };

  /** Mẫu WAI-ARIA Tabs: ←/→ vòng quanh, Home/End về đầu/cuối, chọn và focus tab mới ngay. */
  const onTabsKeyDown = (event: KeyboardEvent) => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const from = TAB_ORDER.indexOf(tab);
    let to: number;
    if (event.key === 'ArrowRight') to = (from + 1) % TAB_ORDER.length;
    else if (event.key === 'ArrowLeft') to = (from - 1 + TAB_ORDER.length) % TAB_ORDER.length;
    else if (event.key === 'Home') to = 0;
    else if (event.key === 'End') to = TAB_ORDER.length - 1;
    else return;
    event.preventDefault();
    const next = TAB_ORDER[to];
    if (next === undefined) return;
    setTab(next);
    document.getElementById(`sidebar-tab-${next}`)?.focus();
  };

  return (
    <aside class="sidebar" id="viewer-sidebar" ref={asideRef} style={{ width: `${width}px` }}>
      <div
        class="sidebar__resize"
        role="separator"
        aria-orientation="vertical"
        aria-label={t.sidebarResize}
        aria-valuenow={width}
        aria-valuemin={260}
        aria-valuemax={720}
        tabIndex={0}
        title={t.sidebarResizeHint}
        onPointerDown={startResize}
        onDblClick={() => changeWidth(SIDEBAR_DEFAULT_WIDTH)}
        onKeyDown={onResizeKey}
      />
      <div
        class="sidebar__tabs"
        role="tablist"
        aria-label={t.sidebarLabel}
        onKeyDown={onTabsKeyDown}
      >
        {TAB_ORDER.map((id) => (
          <button
            key={id}
            type="button"
            role="tab"
            id={`sidebar-tab-${id}`}
            aria-selected={tab === id}
            tabIndex={tab === id ? 0 : -1}
            class={`sidebar__tab${tab === id ? ' sidebar__tab--active' : ''}`}
            onClick={() => {
              setOpenAi(false);
              setTab(id);
            }}
          >
            {tabLabel(id)}
          </button>
        ))}
      </div>

      {tab === 'toc' ? (
        <div class="sidebar__panel" role="tabpanel" aria-label={t.tocTitle}>
          {doc !== null && (
            <div class="segmented" role="group" aria-label={t.tocViewLabel}>
              <button
                type="button"
                class={`segmented__item${tocView === 'outline' ? ' segmented__item--on' : ''}`}
                aria-pressed={tocView === 'outline'}
                onClick={() => changeTocView('outline')}
              >
                <IconList />
                <span>{t.tocViewOutline}</span>
              </button>
              <button
                type="button"
                class={`segmented__item${tocView === 'pages' ? ' segmented__item--on' : ''}`}
                aria-pressed={tocView === 'pages'}
                onClick={() => changeTocView('pages')}
              >
                <IconGrid />
                <span>{t.tocViewPages}</span>
              </button>
            </div>
          )}
          {doc !== null && tocView === 'pages' ? (
            <ThumbnailGrid
              doc={doc}
              currentPage={currentPage}
              noteCounts={noteCounts}
              onSelectPage={onSelectPage}
            />
          ) : (
            <>
              {toc === null ? (
                <p class="sidebar__empty">{building ? t.tocBuilding : t.tocEmpty}</p>
              ) : toc.items.length === 0 ? (
                <p class="sidebar__empty">{t.tocEmpty}</p>
              ) : (
                <>
                  {/* Chưa lập chỉ mục (chưa đếm được từ) thì không hiện "0 phút". */}
                  {remaining !== null &&
                    wordsPerMinute > 0 &&
                    toc.items.some((item) => item.wordCount > 0) && (
                      <dl class="reading">
                        <div class="reading__row">
                          <dt>{t.readingSectionLabel}</dt>
                          <dd>{t.readingMinutes(roundedMinutes(remaining.sectionMinutes))}</dd>
                        </div>
                        <div class="reading__row">
                          <dt>{t.readingTotalLabel}</dt>
                          <dd>{t.readingMinutes(roundedMinutes(remaining.totalMinutes))}</dd>
                        </div>
                      </dl>
                    )}
                  <ol class="toc">
                    {toc.items.map((item, index_) => {
                      const active = currentPage >= item.startPage && currentPage <= item.endPage;
                      const label = item.title || t.tocPageRange(item.startPage, item.endPage);
                      const itemMinutes = roundedMinutes(estimateItemMinutes(item, wordsPerMinute));
                      const hasSummary = summarizedSpans.has(`${item.startPage}-${item.endPage}`);

                      return (
                        <li key={`${item.startPage}-${item.level}-${index_}`}>
                          <button
                            type="button"
                            class={`toc__item${active ? ' toc__item--active' : ''}`}
                            style={{ paddingLeft: `${0.6 + Math.min(item.level - 1, 4) * 0.9}rem` }}
                            aria-current={active ? 'location' : undefined}
                            title={label}
                            onClick={() => onSelectPage(item.startPage)}
                          >
                            <span class="toc__title">{label}</span>
                            {hasSummary && (
                              <span
                                class="toc__summary-badge"
                                title={t.summaryBadgeTitle}
                                aria-label={t.summaryBadgeTitle}
                              >
                                ✦
                              </span>
                            )}
                            {itemMinutes > 0 && (
                              <span class="toc__time">{t.readingMinutes(itemMinutes)}</span>
                            )}
                            <span class="toc__page">{item.startPage}</span>
                          </button>
                        </li>
                      );
                    })}
                  </ol>
                </>
              )}
            </>
          )}
        </div>
      ) : tab === 'summary' ? (
        <div class="sidebar__panel" role="tabpanel" aria-label={t.summaryTab}>
          <SummaryPanel {...summary} onOpenSettings={openAiSettings} />
        </div>
      ) : tab === 'ask' ? (
        <div class="sidebar__panel" role="tabpanel" aria-label={t.askTab}>
          <AskPanel {...askPanel} onOpenSettings={openAiSettings} />
        </div>
      ) : tab === 'flash' ? (
        <div class="sidebar__panel" role="tabpanel" aria-label={t.flashTab}>
          <FlashcardPanel {...flashPanel} onOpenSettings={openAiSettings} />
        </div>
      ) : tab === 'notes' ? (
        <div class="sidebar__panel" role="tabpanel" aria-label={t.notesTab}>
          <NotesPanel {...notesPanel} />
        </div>
      ) : tab === 'search' ? (
        <div class="sidebar__panel" role="tabpanel" aria-label={t.searchTab}>
          <SearchPanel
            index={index}
            coverage={searchCoverage}
            semantic={semantic}
            focusRequest={searchRequest.id}
            state={search}
            onChange={setSearch}
            onSelectResult={onSelectResult}
          />
        </div>
      ) : tab === 'focus' ? (
        <div class="sidebar__panel" role="tabpanel" aria-label={t.focusTab}>
          <FocusPanel {...focus} />
        </div>
      ) : (
        <div class="sidebar__panel" role="tabpanel" aria-label={t.settingsTab}>
          <SettingsPanel {...settings} openAi={openAi} />
        </div>
      )}
    </aside>
  );
}
