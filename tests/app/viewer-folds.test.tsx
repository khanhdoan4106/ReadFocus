// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/preact';
import { afterEach, describe, expect, it } from 'vitest';
import { t } from '../../src/i18n';
import { Explain, Fold } from '../../src/viewer/Explain';

afterEach(cleanup);

describe('lời giải thích và thẻ gập', () => {
  it('lời giải thích ẩn tới khi bấm nút ?, bấm lần nữa thì ẩn lại', () => {
    render(<Explain text="Vì sao có mục này">Tiêu đề</Explain>);
    const button = screen.getByRole('button', { name: t.explainLabel });
    expect(button.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByText('Vì sao có mục này')).toBeNull();
    fireEvent.click(button);
    expect(button.getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByText('Vì sao có mục này')).toBeTruthy();
    fireEvent.click(button);
    expect(screen.queryByText('Vì sao có mục này')).toBeNull();
  });

  it('thẻ gập đóng sẵn, mở sẵn khi được yêu cầu', () => {
    const { container, rerender } = render(<Fold title="Dữ liệu">nội dung</Fold>);
    expect(container.querySelector('details')?.open).toBe(false);
    rerender(
      <Fold title="Dữ liệu" open>
        nội dung
      </Fold>,
    );
    expect(container.querySelector('details')?.open).toBe(true);
  });
});
