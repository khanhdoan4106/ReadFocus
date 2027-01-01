import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import { t } from '../i18n';

type ExplainProps = {
  /** Phần đứng trước nút "?" trên cùng hàng, thường là tiêu đề. */
  children?: ComponentChildren;
  /** Lời giải thích, chỉ hiện khi bấm nút. */
  text: string;
};

/** Hàng tiêu đề có nút "?": lời giải thích cất đi, bấm mới hiện. */
export function Explain({ children, text }: ExplainProps) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <div class="explain">
        {children}
        <button
          type="button"
          class="explain__button"
          aria-expanded={open}
          aria-label={t.explainLabel}
          title={t.explainLabel}
          onClick={() => setOpen(!open)}
        >
          ?
        </button>
      </div>
      {open && <p class="explain__text">{text}</p>}
    </>
  );
}

type FoldProps = {
  title: string;
  children: ComponentChildren;
  open?: boolean;
  /** Nằm trong một thẻ khác: không vẽ thêm khung. */
  nested?: boolean;
};

/** Thẻ cài đặt gập được. Dùng `<details>` nên bàn phím và trình đọc màn hình có sẵn. */
export function Fold({ title, children, open = false, nested = false }: FoldProps) {
  return (
    <details class={nested ? 'fold fold--nested' : 'settings-card fold'} open={open}>
      <summary class="fold__summary">
        <h3 class="settings-card__title">{title}</h3>
      </summary>
      <div class="fold__body">{children}</div>
    </details>
  );
}
