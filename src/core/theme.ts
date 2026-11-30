export type ThemePreference = 'system' | 'light' | 'dark';
export type ResolvedTheme = 'light' | 'dark';

/** Key lưu trong IndexedDB `settings` và bản cache để áp giao diện trước khi render. */
export const THEME_SETTING_KEY = 'theme';

/** Giá trị lạ (dữ liệu cũ hoặc hỏng) quay về "theo hệ thống". */
export function parseThemePreference(value: unknown): ThemePreference {
  return value === 'light' || value === 'dark' || value === 'system' ? value : 'system';
}

/** Giao diện thực tế: tuỳ chọn thủ công thắng, còn "system" thì theo hệ điều hành. */
export function resolveTheme(preference: ThemePreference, systemDark: boolean): ResolvedTheme {
  if (preference === 'light' || preference === 'dark') return preference;
  return systemDark ? 'dark' : 'light';
}

/**
 * Màu trang PDF khi đọc: giữ nguyên, tối (đảo màu, đỡ chói khi đọc đêm) hoặc giấy ngả vàng.
 * Chỉ đổi cách hiển thị bằng CSS, không sửa file.
 */
export type PageTheme = 'normal' | 'dark' | 'sepia';

export const PAGE_THEME_SETTING_KEY = 'pageTheme';

export function parsePageTheme(value: unknown): PageTheme {
  return value === 'dark' || value === 'sepia' ? value : 'normal';
}
