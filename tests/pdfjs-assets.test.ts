import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { pdfjsAssetOptions } from '../src/viewer/pdf';
import { PDFJS_ASSET_DIRS, pdfjsAssetFiles } from '../vite-plugins/pdfjs-assets';

const root = fileURLToPath(new URL('..', import.meta.url));

describe('dữ liệu phụ của pdf.js', () => {
  it('đường dẫn nằm trong extension, không trỏ ra mạng', () => {
    const options = pdfjsAssetOptions('chrome-extension://abc/viewer.html');
    expect(options).toEqual({
      cMapUrl: 'chrome-extension://abc/pdfjs/cmaps/',
      cMapPacked: true,
      standardFontDataUrl: 'chrome-extension://abc/pdfjs/standard_fonts/',
      wasmUrl: 'chrome-extension://abc/pdfjs/wasm/',
      iccUrl: 'chrome-extension://abc/pdfjs/iccs/',
    });
  });

  it('bỏ trình chạy JavaScript (quickjs), giữ bộ giải mã ảnh', () => {
    const files = readdirSync(join(root, 'node_modules', 'pdfjs-dist', 'wasm'));
    const kept = pdfjsAssetFiles('wasm', files);
    expect(kept).toContain('openjpeg.wasm');
    expect(kept).toContain('jbig2.wasm');
    expect(kept.some((file) => /quickjs/i.test(file))).toBe(false);
  });

  const dist = join(root, 'dist', 'pdfjs');
  it.skipIf(!existsSync(dist))('dist/ có đủ cmaps, font chuẩn, wasm và ICC', () => {
    for (const dir of PDFJS_ASSET_DIRS) {
      expect(readdirSync(join(dist, dir)).length, dir).toBeGreaterThan(0);
    }
    for (const file of [
      'cmaps/UniJIS-UCS2-H.bcmap',
      'standard_fonts/LiberationSans-Regular.ttf',
      'wasm/openjpeg.wasm',
      'wasm/jbig2.wasm',
    ]) {
      expect(existsSync(join(dist, file)), file).toBe(true);
    }
  });
});
