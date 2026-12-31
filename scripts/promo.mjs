// Vẽ ảnh quảng bá cho Chrome Web Store. Chạy tay: `npm run promo`
// (cần `npx playwright install chromium` một lần, giống scripts/screenshots.mjs).
//
// Ảnh nhỏ 440x280 được thu nhỏ khi hiện trong store nên chỉ có biểu tượng và tên.
import { mkdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'store', 'promo');
const icon = readFileSync(join(root, 'assets', 'icon.svg'), 'utf8').replace(/<\?xml[^>]*>/, '');

/** Trang sách mờ, chỉ một dải sáng: đúng thứ chế độ tập trung làm. */
const LINES = [92, 97, 88, 95, 90, 96, 85, 93, 78];
const BRIGHT = [3, 4];

function html({ width, height, tagline }) {
  const lines = LINES.map(
    (w, i) => `<i class="${BRIGHT.includes(i) ? 'on' : ''}" style="width:${w}%"></i>`,
  ).join('');
  return `<!doctype html><meta charset="utf-8"><style>
*{box-sizing:border-box;margin:0}
body{width:${width}px;height:${height}px;overflow:hidden;background:#1f6f5c;color:#fff;
  font-family:'Segoe UI',Arial,sans-serif;display:flex;align-items:center}
.brand{flex:none;width:58%;padding-left:8%}
.brand svg{display:block;width:${Math.round(height * 0.29)}px;height:auto}
h1{font-size:${Math.round(height * 0.155)}px;font-weight:700;letter-spacing:-.02em;margin-top:${Math.round(height * 0.06)}px}
p{font-size:${Math.round(height * 0.062)}px;line-height:1.35;margin-top:${Math.round(height * 0.03)}px}
.page{flex:1;height:124%;margin-right:-6%;background:#fff;padding:14% 6% 0 6%}
i{display:block;height:${Math.round(height * 0.035)}px;margin-bottom:${Math.round(height * 0.065)}px;background:#1d1d1b;opacity:.13}
i.on{opacity:.85}
</style><div class="brand">${icon}<h1>ReadFocus</h1>${tagline ? `<p>${tagline}</p>` : ''}</div>
<div class="page">${lines}</div>`;
}

const IMAGES = [
  { file: 'tile-440x280.png', width: 440, height: 280 },
  {
    file: 'marquee-1400x560.png',
    width: 1400,
    height: 560,
    tagline: 'Read PDFs one line at a time',
  },
];

mkdirSync(out, { recursive: true });
const browser = await chromium.launch();
try {
  for (const image of IMAGES) {
    const page = await browser.newPage({ viewport: { width: image.width, height: image.height } });
    await page.setContent(html(image));
    await page.screenshot({ path: join(out, image.file) });
    await page.close();
    console.log(`store/promo/${image.file}`);
  }
} finally {
  await browser.close();
}
