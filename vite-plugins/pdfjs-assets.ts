import { readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import type { Plugin } from 'vite';

/**
 * Dữ liệu phụ của pdf.js mà `getDocument` cần để vẽ đúng PDF thật:
 * - `cmaps/`: bảng mã CID cho font CJK và nhiều PDF xuất từ Word/LaTeX có font CID;
 * - `standard_fonts/`: 14 font chuẩn không nhúng (Helvetica, Times...) — thiếu thì chữ bị
 *   vẽ bằng font hệ thống với độ rộng sai, ký tự dính hoặc cách nhau bất thường;
 * - `wasm/`: bộ giải mã JPEG 2000 (OpenJPEG), JBIG2 và quản lý màu (QCMS) — thiếu thì ảnh
 *   trong nhiều bản scan hiện trắng;
 * - `iccs/`: hồ sơ màu cho ảnh CMYK.
 *
 * Mọi file được chép nguyên vào `dist/pdfjs/` (đường dẫn trong `src/viewer/pdf.ts`), không tải
 * từ mạng. Bỏ `quickjs-eval.*` vì ReadFocus không chạy JavaScript nhúng trong PDF.
 */
export const PDFJS_ASSET_DIRS = ['cmaps', 'standard_fonts', 'wasm', 'iccs'] as const;

const SKIPPED = /^quickjs-eval\.|^LICENSE_.*QUICKJS$/;

export function pdfjsAssetFiles(dir: string, files: readonly string[]): string[] {
  return files.filter((file) => !(dir === 'wasm' && SKIPPED.test(file)));
}

/** Chép cmaps, font chuẩn, wasm và ICC của `pdfjs-dist` vào `dist/pdfjs/`. */
export function pdfjsAssets(): Plugin {
  const require = createRequire(import.meta.url);
  const root = dirname(require.resolve('pdfjs-dist/package.json'));

  return {
    name: 'readfocus-pdfjs-assets',
    generateBundle() {
      for (const dir of PDFJS_ASSET_DIRS) {
        const source = join(root, dir);
        for (const file of pdfjsAssetFiles(dir, readdirSync(source))) {
          this.emitFile({
            type: 'asset',
            fileName: `pdfjs/${dir}/${file}`,
            source: readFileSync(join(source, file)),
          });
        }
      }
      this.emitFile({
        type: 'asset',
        fileName: 'pdfjs/LICENSE',
        source: readFileSync(join(root, 'LICENSE')),
      });
    },
  };
}
