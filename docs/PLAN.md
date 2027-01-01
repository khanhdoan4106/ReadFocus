# PLAN — ReadFocus

> Agent chỉ được thay đổi các quyết định kiến trúc trong file này sau khi hỏi người dùng (xem `AGENTS.md` mục 7). Được phép tách nhỏ task (T2a, T2b, …) và đánh dấu tiến độ.

## Mục tiêu v0

Extension Chrome (Manifest V3) giúp đọc PDF nhanh và tập trung hơn, **không dùng AI và không gửi dữ liệu ra ngoài máy**. Gồm: viewer, mục lục tự động, tìm kiếm, ước tính thời gian đọc, hẹn giờ theo chương, focus mode.

## Stack

- Node 22 (xem `.nvmrc`), npm.
- Vite + TypeScript (`strict`) + Preact.
- `@crxjs/vite-plugin` để build MV3. Nếu plugin này gặp vấn đề, dùng Vite multi-entry và ghi lại quyết định.
- `pdfjs-dist`, worker bundle cục bộ.
- `idb` cho IndexedDB, `minisearch` cho tìm kiếm.
- Vitest, ESLint (flat config), Prettier. License MIT.

## Script npm bắt buộc (CI dựa vào các tên này)

| Script | Việc |
|---|---|
| `npm run dev` | chạy dev, build ra `dist/` để load unpacked |
| `npm run build` | build production ra `dist/` |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run lint` | ESLint + kiểm tra Prettier |
| `npm test` | Vitest chạy một lần (không watch) |
| `npm run package` | nén `dist/` thành `release/readfocus-v<version>.zip` |

Phiên bản lấy từ `package.json`. `manifest.json` phải có cùng `version` (script `package` kiểm tra và báo lỗi nếu lệch).

## Kiến trúc

- Trang viewer riêng của extension (`viewer.html`) có thanh bên tích hợp gồm các tab: Mục lục, Tìm kiếm, Tập trung, Cài đặt (v1 thêm tab Tóm tắt).
- v0 chưa dùng Chrome Side Panel API, để giữ đơn giản (xem "Để sau").
- Background service worker chỉ lo context menu, nút toolbar và mở viewer.

```
src/
  core/        # logic thuần, có test
  viewer/      # UI viewer + sidebar
  background/
  storage/     # IndexedDB
  i18n/vi.ts
tests/
  fixtures/    # PDF tự tạo bằng script trong scripts/
scripts/       # script phụ: tạo fixture, đóng gói zip
docs/
public/icons/
```

## Đặc tả tính năng

### Mở tài liệu
- Chọn file từ máy, hoặc kéo thả file vào viewer.
- PDF trên web:
  - nút trên toolbar hoặc context menu "Mở bằng ReadFocus" cho tab hay link `.pdf`;
  - viewer tự fetch file và hiển thị;
  - tùy chọn tự động chuyển mọi `.pdf` sang ReadFocus qua `declarativeNetRequest`, **mặc định tắt**.
- File `file://` cần người dùng bật "Allow access to file URLs". Viewer phải hiện hướng dẫn khi phát hiện trường hợp này.

### Định danh và lưu trữ
- Mỗi tài liệu được định danh bằng hash SHA-256 của nội dung file.
- IndexedDB lưu: metadata, văn bản đã trích theo trang, mục lục, chỉ mục tìm kiếm (serialize), tiến độ (trang cuối đang đọc, thời gian đã đọc), thống kê theo ngày, cài đặt.
- Có nút xóa dữ liệu của một tài liệu, và nút xóa toàn bộ dữ liệu (cần xác nhận).

### Trích văn bản và nhận diện loại tài liệu (`src/core/profile.ts`)
- Phân loại `book | paper | slides | unknown` bằng heuristic:
  - `slides`: phần lớn trang nằm ngang, ít chữ mỗi trang;
  - `paper`: có "Abstract"/"Tóm tắt" và "References"/"Tài liệu tham khảo";
  - `book`: có outline nhiều cấp hoặc có "Chương"/"Chapter".
- Người dùng có thể đổi loại bằng tay.
- Phát hiện bản scan: phần lớn trang không có lớp chữ. Khi đó báo rằng v0 chưa hỗ trợ OCR; vẫn xem PDF và dùng phần tập trung được.

### Mục lục (`src/core/toc.ts`) — thử lần lượt
1. Outline/bookmark của PDF.
2. Heuristic tiêu đề: cỡ chữ lớn hơn hẳn chữ thân bài, font đậm, dòng ngắn, và khớp mẫu `Chương|Chapter|Phần|Part|Mục|Bài|\d+(\.\d+)*\s`.
3. Với `slides`: gom các slide liên tiếp có tiêu đề cùng chủ đề.
4. Nếu các bước trên đều không ra kết quả: chia đều mỗi 10 trang.

Mỗi mục có: tiêu đề, trang bắt đầu, trang kết thúc, cấp, số từ. Bấm vào mục để nhảy tới. Mục đang đọc được làm nổi bật.

### Tìm kiếm (`src/core/search.ts`)
- MiniSearch, đánh chỉ mục theo đoạn, mỗi đoạn gắn số trang.
- Tùy chọn tìm không dấu tiếng Việt ("chuong" khớp "chương"; xử lý đúng chữ `đ`).
- Kết quả hiện snippet và số trang. Bấm vào để nhảy tới trang và highlight trong text layer.

### Thời gian đọc (`src/core/reading-time.ts`)
- Đếm số từ của từng mục.
- Tốc độ mặc định 200 từ/phút, chỉnh được.
- Học tốc độ thực tế từ thời gian đọc có hoạt động. Bỏ qua khoảng nghỉ trên 2 phút và lúc tab bị ẩn.
- Hiển thị thời gian còn lại của mục đang đọc và của cả tài liệu.

### Tập trung
- Phiên đọc theo chương: bấm "Đọc chương này" để đếm ngược theo thời gian ước tính.
- Pomodoro, mặc định 25/5 phút, chỉnh được. Thông báo bằng `chrome.notifications` hoặc trong trang.
- Focus mode: làm mờ toàn trang, chỉ chừa một dải sáng quanh dòng đang đọc; dải đi theo chuột hoặc phím ↑/↓, chiều cao chỉnh được. Ẩn thanh bên, có thể bật toàn màn hình.
- Tự tạm dừng khi người dùng không hoạt động hoặc chuyển tab.
- Thống kê: phút đọc và số trang theo ngày.

### Giới hạn
- Lập chỉ mục tối đa 100 trang mỗi lần.
- Tài liệu dài hơn: cảnh báo và cho chọn khoảng trang hoặc chương. Phần xem PDF không bị giới hạn.

### Phím tắt
- `/` tìm kiếm · `F` focus mode · `T` thanh bên · `←`/`→` chuyển trang · `Space` bắt đầu/tạm dừng hẹn giờ. (Từ v7: `Space` cuộn một màn hình như các trình đọc PDF khác, hẹn giờ chuyển sang `P`.)

## Danh sách task

Nhánh và PR theo nhóm: **Nhóm A** (T1–T3) trên `feat/v0-foundation`, **Nhóm B** (T4–T7) trên `feat/v0-reading-core`, **Nhóm C** (T8–T11) trên `feat/v0-focus-polish`. Xong mỗi nhóm thì push và mở PR vào `main`.

- [x] **T1** Scaffold: Vite, TS strict, Preact, crxjs, ESLint/Prettier, Vitest, `manifest.json` MV3 tối thiểu, đủ 6 script ở bảng trên (kể cả `scripts/package.mjs`), icon tạm. CI trong `.github/workflows/ci.yml` phải chạy xanh.
- [x] **T2a** Viewer cơ bản: mở file bằng picker hoặc kéo thả; pdf.js render một trang + text layer; zoom; điều hướng trang; trạng thái lỗi (PDF hỏng, có mật khẩu, quá lớn). Có test cho logic phân trang/zoom.
- [x] **T2b** Viewer cuộn liên tục: virtualize theo vùng nhìn thấy, text layer cho từng trang, theo dõi trang đang đọc, nhảy tới trang.
- [x] **T3** Storage: hash SHA-256, schema IndexedDB, lưu và khôi phục trang cuối đang đọc.
- [x] **T4** Trích văn bản tăng dần + `profile.ts` + phát hiện bản scan + cảnh báo trên 100 trang. Script tạo PDF fixture trong `scripts/`. Có test.
- [x] **T5** `toc.ts`, đủ 4 tầng fallback, có test; UI tab Mục lục.
- [x] **T6** `search.ts` + chuẩn hóa tiếng Việt, có test; UI tab Tìm kiếm + highlight.
- [x] **T7** `reading-time.ts` + học tốc độ đọc, có test; hiển thị thời gian trong mục lục.
- [x] **T8** Tập trung: hẹn giờ theo chương, Pomodoro, focus mode, phát hiện không hoạt động, thống kê.
- [x] **T9** Mở PDF từ web: context menu, nút toolbar, tùy chọn tự chuyển (mặc định tắt), hướng dẫn `file://`; hoàn thiện `docs/PERMISSIONS.md`.
- [x] **T10** Cài đặt, dark mode, phím tắt, các trạng thái lỗi; rà toàn bộ câu chữ tiếng Việt.
- [x] **T11** Hoàn thiện README (tính năng, cài unpacked, build, quyền riêng tư), viết `docs/PRIVACY.md`, kiểm tra `npm run package`, cập nhật mục v1 bên dưới.

## v1 — Tóm tắt bằng AI (BYOK)

> Người dùng tự nhập API key. Không backend, không analytics. Chỉ gửi dữ liệu khi người dùng chủ động bấm tóm tắt hoặc kiểm tra kết nối, và chỉ tới đúng nhà cung cấp đã chọn.

### Nguyên tắc

- Không có backend. Extension gọi thẳng API của nhà cung cấp bằng key của người dùng.
- AI là tuỳ chọn. Chưa cấu hình AI thì mọi tính năng v0 vẫn chạy như cũ; tab Tóm tắt chỉ hiện hướng dẫn cài đặt.
- Gọi API bằng `fetch`, không thêm SDK của nhà cung cấp.
- Nội dung PDF là dữ liệu không tin cậy (có thể chứa prompt injection). Kết quả AI luôn hiển thị dưới dạng text, không dùng `innerHTML`/`dangerouslySetInnerHTML`, không render markdown thành HTML thô; link trong kết quả không tự mở.

### Nhà cung cấp (`src/core/llm/`)

- Interface chung `LLMProvider`: `id`, `label`, `defaultModel`, `complete(request, { signal })` trả về text, tuỳ chọn `stream(...)`. Lỗi chuẩn hoá thành: `invalid-key`, `rate-limit`, `quota`, `context-too-long`, `network`, `cancelled`, `bad-response`, `unknown`.
- Bốn provider: **OpenAI**, **Google Gemini**, **Anthropic Claude**, **OpenAI-compatible** (người dùng nhập base URL, dùng cho Ollama/LM Studio chạy trên máy).
- Tên model gom vào một file hằng số, mỗi provider một model mặc định, người dùng gõ được model bất kỳ. Kiểm tra với tài liệu chính thức hiện tại và ghi nguồn vào `PROGRESS.md`.
- Anthropic gọi từ trình duyệt cần header `anthropic-dangerous-direct-browser-access: true`.
- Ollama cần `OLLAMA_ORIGINS` cho origin `chrome-extension://...`; viewer hiện hướng dẫn khi gặp lỗi CORS với provider này.
- `429`: thử lại tối đa 2 lần với backoff, tôn trọng `Retry-After`. Mọi request huỷ được bằng `AbortController`.

### Quyền

- `optional_host_permissions` thêm đúng: `https://api.openai.com/*`, `https://generativelanguage.googleapis.com/*`, `https://api.anthropic.com/*`, `http://localhost/*`, `http://127.0.0.1/*` (cùng `*://*/*` của tính năng tự mở PDF). Xin quyền lúc người dùng chọn provider, không xin lúc cài.
- Base URL tuỳ chỉnh khác localhost: xin quyền đúng origin tại thời điểm dùng. Quyền rộng hơn danh sách này phải dừng lại hỏi người dùng.
- Cập nhật `docs/PERMISSIONS.md` và test manifest: không có host permission bắt buộc.

### API key

- Lưu ở `chrome.storage.local` (không `storage.sync`, không IndexedDB). Tuỳ chọn "Không lưu key" dùng `chrome.storage.session`, mất khi đóng trình duyệt.
- Ô nhập dạng password, có nút hiện/ẩn và "Xoá key". Giao diện nói rõ key được lưu không mã hoá trên máy này.
- Nút **Kiểm tra kết nối** gửi request rất nhỏ, báo thành công hoặc lỗi đã chuẩn hoá.
- Lần đầu bật AI hiện hộp xác nhận: nội dung phần được tóm tắt sẽ gửi tới nhà cung cấp X theo chính sách của nhà cung cấp đó.

### Tóm tắt (`src/core/summarize/`)

- Đơn vị tóm tắt là một mục trong mục lục (T5). Mục không có văn bản (bản scan) báo không tóm tắt được.
- Ước lượng token: tiếng Việt khoảng 1 token / 3 ký tự, tiếng Anh khoảng 1 token / 4 ký tự. Hàm thuần, có test.
- Mục vượt ngân sách (mặc định khoảng 12k token đầu vào): chia theo đoạn, tóm tắt từng phần rồi gộp (map-reduce hai tầng). Giữ số trang của từng phần để trích dẫn.
- Prompt riêng theo `book | paper | slides | unknown` (T4):
  - `book`: ý chính, lập luận, ví dụ quan trọng;
  - `paper`: vấn đề, phương pháp, kết quả, hạn chế;
  - `slides`: gom ý theo chủ đề, bổ sung ngữ cảnh từ tiêu đề slide.
- Prompt có `PROMPT_VERSION`; đổi prompt thì tăng version.
- Kết quả JSON: `{ "summary": string, "keyPoints": [{ "text": string, "pages": number[] }], "terms": [{ "term": string, "definition": string }] }`. Parser chịu được JSON bọc trong ```json, JSON lỗi (fallback coi toàn bộ là `summary`) và số trang ngoài phạm vi mục (bỏ).
- Ngôn ngữ đầu ra: mặc định tiếng Việt, cài đặt được "Theo ngôn ngữ tài liệu".
- Cache trong IndexedDB: DB **version 2**, store `summaries` (key = hash của `docId + mục + providerId + model + PROMPT_VERSION + ngôn ngữ`, index `by-doc`). Migration từ version 1 giữ nguyên dữ liệu cũ, có test. `deleteDocumentData` và `clearAllData` xoá cả `summaries`.

### Giao diện

- Tab **Tóm tắt** trong thanh bên: nút "Tóm tắt mục này" cho mục đang đọc; hiện tóm tắt, ý chính có số trang bấm được, thuật ngữ; nút Tạo lại, Sao chép, Huỷ khi đang chạy; nhãn provider/model và dấu "lấy từ cache".
- "Tóm tắt toàn bộ" (giới hạn 100 trang như v0): trước khi chạy hiện ước lượng số request và token đầu vào, phải xác nhận; chạy tối đa 2 request song song, có tiến độ, huỷ được, mục nào xong hiện ngay.
- Tab Mục lục: mục đã có tóm tắt hiện dấu nhỏ.
- Cài đặt → AI: chọn provider, model, base URL (OpenAI-compatible), key, tuỳ chọn lưu key, ngôn ngữ đầu ra, nút Kiểm tra kết nối.
- Mọi chữ hiển thị nằm trong `src/i18n/vi.ts`, câu chữ tự nhiên; lỗi nói rõ cần làm gì (ví dụ "Key không hợp lệ — kiểm tra lại trong Cài đặt → AI").

### Test

- **Tuyệt đối không gọi API thật trong test hay CI, không dùng key thật.** Mock `fetch`, dùng response mẫu tự viết trong `tests/fixtures/llm/`, cả thành công lẫn từng loại lỗi.
- Logic thuần (ước lượng token, chia đoạn, dựng prompt, parse kết quả, cache key, migration, chuẩn hoá lỗi) có test Vitest.
- Phần cần key thật ghi vào "Cần người dùng thử thủ công" trong `PROGRESS.md`.

### Danh sách task v1

**Nhóm D** (T12–T13) trên `feat/v1-ai-core`, **Nhóm E** (T14–T16) trên `feat/v1-summary-ui`. Xong mỗi nhóm thì push, mở PR vào `main`, chạy `gh pr checks --watch` và sửa cho tới khi CI xanh. **Không merge, không tạo tag.**

- [x] **T12** Core: interface `LLMProvider`, chuẩn hoá lỗi, ước lượng token, chia đoạn, prompt theo loại tài liệu, parser JSON, cache key. Có test.
- [x] **T13** Bốn provider bằng `fetch`: OpenAI, Gemini, Anthropic, OpenAI-compatible; retry 429, abort, stream nếu gọn. Có test với fetch mock và fixture.
- [x] **T14a** Nền Cài đặt AI: schema tuỳ chọn AI + chuẩn hoá, helper quyền host theo provider/base URL, lưu key `local`/`session` tách khỏi tuỳ chọn, `optional_host_permissions` trong manifest, cập nhật `docs/PERMISSIONS.md` và test manifest. Có test.
- [x] **T14b** Giao diện Cài đặt AI: chọn provider/model/base URL/ngôn ngữ, ô key password + hiện/ẩn + Xoá key, tuỳ chọn "Không lưu key", Kiểm tra kết nối, hộp xác nhận lần đầu; câu chữ trong `src/i18n/vi.ts`.
- [x] **T15a** Core tóm tắt + lưu cache: map-reduce hai tầng cho mục dài (`src/core/summarize/run.ts`), ước lượng số request/token đầu vào và chạy song song có giới hạn (`work.ts`), IndexedDB **version 2** thêm store `summaries` (index `by-doc`) + migration giữ dữ liệu version 1, `deleteDocumentData`/`clearAllData` xoá cả summaries. Có test, gồm test migration.
- [x] **T15b** Giao diện tab Tóm tắt: tóm tắt mục đang đọc, tóm tắt toàn bộ có ước lượng + xác nhận, tối đa 2 request song song, huỷ được, trích dẫn trang bấm được, đánh dấu mục đã tóm tắt trong tab Mục lục, lỗi `truncated` có câu riêng và nút thử lại; kết quả chỉ hiển thị dạng text.
- [x] **T16** Hoàn thiện: rà lỗi và câu chữ, cập nhật README (phần AI, cách lấy key), `docs/PRIVACY.md` (dữ liệu nào gửi đi, gửi cho ai, khi nào, key lưu ở đâu), CHANGELOG mục `[Unreleased]`.

## Để sau (không làm ở v1)

- Chrome Side Panel API.
- Chrome built-in AI (Gemini Nano, Summarizer API).
- Bản tiếng Anh (`src/i18n/en.ts`), Firefox, đăng Chrome Web Store tự động.

(Hỏi đáp có trích dẫn, tìm kiếm ngữ nghĩa, flashcard và OCR đã chuyển sang v2.)

## v2 — OCR, tìm kiếm theo ý nghĩa, hỏi đáp, flashcard

Mục tiêu: đọc được PDF scan, tìm theo ý nghĩa, hỏi đáp có trích dẫn trang, flashcard.

### Nguyên tắc chung

- Mọi tính năng v0 và v1 vẫn chạy như cũ. Tính năng v2 nào cũng là tuỳ chọn.
- Việc nặng (OCR, tạo embedding) chạy trong Web Worker, có tiến độ, huỷ được, không chặn UI. Giới hạn 100 trang mỗi lần, giống v0.
- MV3 cấm remote code. Mọi thư viện, worker và file `.wasm` phải được bundle vào extension. Cấu hình rõ đường dẫn cục bộ cho worker, core wasm và runtime ONNX; nhiều thư viện mặc định tải từ jsdelivr/unpkg.
- CI có bước grep cấm tham chiếu CDN trong `dist/`. Nếu thư viện còn chứa sẵn chuỗi URL CDN mặc định trong bundle dù đã cấu hình đường dẫn cục bộ thì DỪNG VÀ HỎI người dùng. Không tự sửa workflow, không lách bước grep.
- Kết quả AI vẫn chỉ hiển thị dạng text, không `innerHTML`, không render markdown (PDF có thể chứa prompt injection).
- Với mỗi thư viện mới: kiểm tra phiên bản hiện tại, license (phải tương thích MIT), kích thước thêm vào file zip; ghi vào `PROGRESS.md` mục Dependency.

### OCR (`src/core/ocr/`, worker riêng)

- Dùng `tesseract.js`, bundle cục bộ worker, core wasm và dữ liệu ngôn ngữ `vie` + `eng`. Ưu tiên bộ dữ liệu "fast" để zip nhẹ. Tắt chế độ tạo worker từ blob URL nếu CSP của extension chặn.
- Kích hoạt khi T4 phát hiện bản scan, hoặc trang không có lớp chữ: hiện nút "Nhận dạng chữ (OCR)" kèm chọn khoảng trang (mặc định trang đang đọc ± vài trang, tối đa 100).
- Quy trình: render trang bằng pdf.js ra canvas (~2x) → OCR tuần tự từng trang → lưu text vào store `pages` kèm `source: 'ocr'` và độ tin cậy trung bình.
- Sau OCR chạy lại phân loại tài liệu, mục lục (không còn cỡ chữ nên dựa vào mẫu "Chương/Chapter/..." và fallback), chỉ mục tìm kiếm, thời gian đọc. Tóm tắt AI dùng được trên text OCR.
- Tìm kiếm trên trang OCR: nhảy đúng trang, tô vùng chữ bằng bounding box của từ (lớp phủ riêng, không dùng text layer của pdf.js).
- UI ghi rõ chữ trên trang là chữ nhận dạng, có thể sai; trang độ tin cậy thấp được đánh dấu.
- Test: logic thuần (chọn khoảng trang, gộp kết quả, ánh xạ bounding box sang toạ độ trang theo zoom). Tesseract thật không chạy trong unit test; tách interface để mock. Fixture PDF scan tiếng Việt nhỏ do script tự sinh để thử tay.

### Embedding và tìm kiếm theo ý nghĩa (`src/core/embed/`)

- Chia văn bản thành đoạn ~200–400 từ, gối đầu nhẹ, mỗi đoạn giữ số trang.
- Hai nguồn embedding, chọn trong Cài đặt → AI:
  1. Trên máy: `@huggingface/transformers` chạy model đa ngôn ngữ nhỏ hỗ trợ tiếng Việt (ví dụ `multilingual-e5-small` ONNX lượng tử hoá). Tên model và kích thước tra trên Hugging Face, ghi nguồn vào `PROGRESS.md`. Runtime và wasm bundle cục bộ. Trọng số tải từ Hugging Face lần đầu, có hộp xác nhận hiện dung lượng, lưu Cache API, dùng offline từ lần sau, có nút xoá model. Kiểm tra fetch tới huggingface.co từ trang extension có cần host permission (CORS); nếu cần thì thêm đúng origin vào `optional_host_permissions`, xin lúc người dùng bấm tải. Quyền rộng hơn thì hỏi người dùng.
  2. Qua API theo key v1: OpenAI và Gemini (endpoint embeddings chính thức), OpenAI-compatible (`/v1/embeddings`, ví dụ Ollama). Anthropic không có embeddings nên ẩn lựa chọn. Tra tên model embedding hiện tại trong tài liệu chính thức. Gửi theo lô; retry và huỷ dùng lại tầng http của v1.
  Với model e5 phải thêm tiền tố `query: ` / `passage: ` đúng model card.
- Lưu vector trong IndexedDB (store `embeddings`, key gồm docId + đoạn + nguồn + model). Đổi model thì không dùng lẫn vector cũ.
- Tìm kiếm: brute-force cosine (≤100 trang), hàm thuần có test. Tab Tìm kiếm thêm công tắc "Theo ý nghĩa". Kết quả hybrid giữa MiniSearch và cosine, có test thứ tự xếp hạng. Chưa có embedding thì chỉ tìm từ khoá như cũ, kèm gợi ý bật.

### Hỏi đáp (`src/core/ask/`, tab "Hỏi đáp")

- Phạm vi: tài liệu đang mở, các trang đã lập chỉ mục.
- Ngữ cảnh: top-k đoạn liên quan. Có embedding thì dùng hybrid, không thì MiniSearch (có tìm không dấu). Giới hạn ngân sách token đầu vào.
- Prompt: mỗi đoạn gắn nhãn trang. Trả JSON `{ "answer": string, "citations": [{ "page": number, "quote": string }], "found": boolean }`. Không đủ thông tin thì `found=false` và UI hiện "Tài liệu không có thông tin này".
- Kiểm tra trích dẫn: trang phải nằm trong các đoạn đã gửi; quote phải xuất hiện trong text trang đó (so sánh sau chuẩn hoá NFC, khoảng trắng, không dấu). Trích dẫn không khớp thì bỏ và đánh dấu câu trả lời có trích dẫn không kiểm chứng được.
- UI: ô hỏi; câu trả lời dạng text, trích dẫn bấm được để nhảy trang và tô đoạn quote; nút Huỷ, Sao chép, Hỏi lại; nhãn provider/model. Lịch sử theo tài liệu lưu trong IndexedDB (store `qa`), có nút xoá.
- Mỗi câu hỏi là một request. Lần đầu dùng đi qua hộp đồng ý và xin quyền host của v1 (dùng chung cơ chế).
- Lỗi dùng chung bộ lỗi đã chuẩn hoá và câu tiếng Việt của v1.

### Flashcard (`src/core/flashcard/`)

- Tạo thẻ miễn phí, không gọi API, từ cache tóm tắt: thuật ngữ → định nghĩa, ý chính → câu hỏi điền chỗ trống. Mỗi thẻ ghi trang nguồn.
- Tuỳ chọn "Tạo thêm bằng AI" cho một mục: một request, JSON `{ cards: [{ front, back, page }] }`, parser chịu lỗi như v1.
- Ôn tập kiểu Leitner 5 hộp: Nhớ / Chưa nhớ, lịch ôn theo ngày. Hàm thuần có test.
- Xuất CSV dùng được với Anki (front, back, tag là tên tài liệu và trang), test escape dấu phẩy, ngoặc kép, xuống dòng.
- Lưu trong IndexedDB (store `flashcards`).

### IndexedDB version 3

- Thêm store `embeddings`, `qa`, `flashcards` (đều có index `by-doc`). Store `pages` chấp nhận trường `source` tuỳ chọn.
- Migration từ v1 và từ v2 giữ nguyên dữ liệu cũ (gồm `summaries`, `progress`, `settings`), có test cho cả hai đường.
- `deleteDocumentData` và `clearAllData` xoá cả các store mới. Nút xoá model embedding trên máy nằm riêng trong Cài đặt.

### Quyền riêng tư và docs

- `docs/PRIVACY.md`: OCR chạy trên máy; tải model từ Hugging Face khi nào, lưu ở đâu, xoá thế nào; dữ liệu gửi đi khi dùng embeddings API và hỏi đáp.
- `docs/PERMISSIONS.md` cập nhật nếu có quyền mới. README có phần v2. CHANGELOG mục `[Unreleased]`.

### Danh sách task v2

Ba nhóm, mỗi nhóm một nhánh và một PR. Xong mỗi nhóm: tự rà soát, push, mở PR, `gh pr checks --watch` đến khi xanh, đăng bảng rà soát thành comment, rồi dừng chờ merge. Nhóm sau tạo nhánh từ `main` mới nhất. **Không merge, không tag.**

Nhóm F, nhánh `feat/v2-ocr`:

- [x] **T17** OCR core: bundle `tesseract.js` cục bộ (worker, core, vie + eng), worker OCR, interface để mock, DB v3 + migration (làm ở đây vì T18 cần trường `source`), logic thuần có test.
- [x] **T18** OCR UI: nút và chọn khoảng trang, tiến độ, huỷ, lưu text, chạy lại profile/mục lục/chỉ mục/thời gian đọc, lớp phủ tô chữ cho kết quả tìm kiếm, cảnh báo độ tin cậy, fixture scan tiếng Việt.

Nhóm G, nhánh `feat/v2-ask`:

- [x] **T19** Embedding: chia đoạn, nguồn API (OpenAI, Gemini, OpenAI-compatible), lưu vector, cosine và hybrid có test. Nguồn trên máy (`@huggingface/transformers`, tải/xoá model) hoãn sang PR riêng vì thư viện còn chuỗi CDN mặc định (người dùng quyết định 12/11/2026).
- [x] **T20** Tìm kiếm theo ý nghĩa trong tab Tìm kiếm.
- [x] **T21** Hỏi đáp: lấy ngữ cảnh, prompt, kiểm tra trích dẫn, tab Hỏi đáp, lịch sử.

Nhóm H, nhánh `feat/v2-flashcards`:

- [x] **T22** Flashcard: tạo từ cache, tạo thêm bằng AI, Leitner, xuất CSV.
- [x] **T23** Hoàn thiện v2: PRIVACY, PERMISSIONS, README, CHANGELOG, rà câu chữ toàn bộ phần mới, kiểm tra dark mode và bàn phím.

Task nào quá lớn thì tách nhỏ (T19a, T19b…) ngay trong file này.

### Danh sách tự rà soát trước mỗi PR

1. Không có request mạng ngoài ý muốn (kể cả khi huỷ, lỗi, đổi tài liệu, đóng viewer); worker dừng hẳn.
2. Đổi tài liệu/mục, unmount khi đang chạy thì abort; kết quả về muộn không đè chỗ khác.
3. Không lộ key, header auth hay body response trong log và thông báo lỗi.
4. Không `innerHTML`, markdown, link tự động; trích dẫn ngoài phạm vi bị loại.
5. `chrome.permissions.request` luôn gọi đồng bộ trong thao tác người dùng.
6. Cache và vector không dùng lẫn giữa model, nguồn, ngôn ngữ khác nhau.
7. Không tham chiếu CDN trong `dist/`, không remote code; ghi lại kích thước zip.
8. Migration giữ dữ liệu cũ; xoá tài liệu và xoá toàn bộ xoá đủ store mới.
9. Hộp thoại: `role="dialog"`, `aria-modal`, bẫy Tab, Esc, trả focus; phím tắt không chạy khi đang gõ hoặc hộp đang mở.
10. Câu chữ tiếng Việt tự nhiên, thống nhất; lỗi nói rõ người dùng cần làm gì; dark mode đúng.
11. Test kiểm hành vi thật và trượt khi hoàn tác phần sửa.

## Để sau (không làm ở v2)

- ~~Embedding chạy trên máy~~ — đã làm ở v3 nhóm L (T31); xem `PROGRESS.md`.
- Chrome Side Panel API, Chrome built-in AI (Gemini Nano, Summarizer API).
- ~~Bản tiếng Anh (`src/i18n/en.ts`), tách `App.tsx`, icon thật~~ — đã làm ở v3 (T25–T27).
- Đăng Chrome Web Store (việc của người dùng, theo `store/checklist.md`), Firefox.
- Hỏi đáp trên nhiều tài liệu.

---

## v3 — Hoàn thiện: dễ bảo trì và sẵn sàng cho Chrome Web Store

Không thêm tính năng đọc hay AI mới (trừ nhóm L, đã làm theo yêu cầu của người dùng). Luật như cũ: không merge, không tag, không phát hành, không tải gì lên Chrome Web Store, không force push, không rebase, không dùng key thật.

### Nhóm I: tách `App.tsx` (nhánh `refactor/v3-split-app`)

Mục tiêu: tách mà KHÔNG đổi hành vi.

- **T24 Lưới an toàn trước khi tách**: thêm môi trường test component (`happy-dom`, `@testing-library/preact`, devDependencies; kiểm tra version và license). Viết test "đặc tả hành vi", mock pdf.js, IndexedDB (`fake-indexeddb`), `chrome.*` và provider AI. Luồng cần phủ: mở file → hiện trang và mục lục; bấm mục → nhảy trang; tìm kiếm → kết quả; đổi tab thanh bên; mở file khác khi OCR, tóm tắt hoặc hỏi đáp đang chạy thì việc cũ bị huỷ và kết quả cũ không hiện; phím tắt không chạy khi đang gõ hoặc hộp thoại đang mở; Esc đóng hộp thoại và trả focus. Mọi test phải pass trên code hiện tại TRƯỚC khi tách.
- **T25 Tách theo miền**: hook `useDocument` (mở file, hash, tiến độ), `useExtraction`, `useOcr`, `useSearch`, `useSummaries`, `useEmbeddings`, `useAsk`, `useFlashcards`, `useFocusTimer`, `useSettings`, `useShortcuts`; phần giao diện còn trong App tách thành component riêng. Mỗi miền một commit `refactor:`, chạy lại toàn bộ test sau mỗi commit. `App.tsx` còn lại chỉ ghép các phần (mục tiêu dưới khoảng 300 dòng). Không đổi tên file công khai trong `src/core/`, không đổi schema IndexedDB, không đổi câu chữ. Logic thuần lộ ra thì chuyển vào `src/core/` kèm test.
- Tự rà soát: 11 mục cũ + **mục 12 "không đổi hành vi"**: so sánh danh sách request mạng, các key IndexedDB được ghi và chữ hiển thị trước và sau khi tách, trên cùng kịch bản test.

### Nhóm J: tiếng Anh, icon, rà giao diện (nhánh `feat/v3-i18n-icon`)

- **T26 Đa ngôn ngữ**: `src/i18n/en.ts` cùng bộ khoá với `vi.ts`; kiểu `Messages` suy ra từ `vi.ts` để thiếu khoá thì typecheck báo lỗi. Test: hai file cùng khoá, không chuỗi rỗng, tham số chèn (`{n}`, `{page}`…) giống nhau. Cài đặt có "Ngôn ngữ giao diện": Theo trình duyệt / Tiếng Việt / English (mặc định theo trình duyệt; không phải tiếng Việt thì dùng English). Tên và mô tả extension dùng `chrome.i18n` (`_locales/vi`, `_locales/en`, `__MSG_...__`, `default_locale`), cập nhật test manifest. Ngôn ngữ đầu ra của AI giữ cài đặt riêng, thêm lựa chọn "Theo ngôn ngữ giao diện". Bản tiếng Anh tự nhiên, thuật ngữ thống nhất.
- **T27 Icon thật**: tự vẽ, không dùng logo hay hình của bên thứ ba; nguồn `assets/icon.svg`, script sinh PNG 16/32/48/128; icon 16px còn nhận ra được, đủ tương phản trên thanh công cụ sáng lẫn tối; thay icon tạm, xoá script sinh icon tạm nếu không còn dùng.
- **T28 Rà giao diện** ở cả hai ngôn ngữ: dark mode, focus bàn phím và thứ tự Tab, aria, tương phản chữ WCAG AA (đo, ghi số), chữ tiếng Anh dài hơn không làm vỡ thanh bên.

### Nhóm K: hồ sơ Chrome Web Store (nhánh `docs/v3-store`)

Chỉ chuẩn bị tài liệu và hình ảnh, KHÔNG tải lên store.

- **T29 Ảnh chụp màn hình**: script Playwright chụp viewer với fixture tự tạo, đúng kích thước store yêu cầu (tra tài liệu hiện tại, ghi nguồn). Mỗi ngôn ngữ một bộ: đọc + mục lục, tìm kiếm, focus mode, tóm tắt (dữ liệu AI giả lập, ghi rõ là minh hoạ), OCR. Lưu trong `store/screenshots/`. Không dùng PDF có bản quyền.
- **T30 Hồ sơ**: `store/listing.vi.md`, `store/listing.en.md` (tên, mô tả ngắn, mô tả dài, danh mục); `store/permissions.md` (lý do từng quyền theo form store, khớp `docs/PERMISSIONS.md`); `docs/PRIVACY.en.md`; mục khai báo dữ liệu (data usage) khớp hành vi thật của code; checklist các bước người dùng tự làm trên Developer Dashboard.

### Nhóm L (tuỳ chọn, làm theo yêu cầu của người dùng, đã xong ở PR #17): embedding chạy trên máy (nhánh `feat/v3-local-embed`)

Plugin build thay chuỗi CDN mặc định của `@huggingface/transformers` (như đã làm với tesseract.js); runtime ONNX và wasm bundle cục bộ. Trọng số model tải từ Hugging Face khi người dùng đồng ý: hộp xác nhận ghi dung lượng, lưu Cache API, nút xoá model, chạy trong Web Worker. Kiểm tra cần host permission hay không; quyền rộng hơn origin của Hugging Face thì hỏi người dùng. Ghi kích thước zip trước và sau.

### Danh sách task v3

- [x] **T24** Lưới an toàn: test component cho các luồng chính, pass trên code hiện tại
- [x] **T25** Tách `App.tsx` theo miền (mỗi miền một commit)
- [x] **T26** Đa ngôn ngữ vi/en, `chrome.i18n`
- [x] **T27** Icon thật
- [x] **T28** Rà giao diện hai ngôn ngữ
- [x] **T29** Ảnh chụp màn hình store
- [x] **T30** Hồ sơ store, PRIVACY.en
- [x] **T31** (tuỳ chọn) Embedding chạy trên máy

Danh sách tự rà soát: 11 mục của v2, thêm mục 12 cho nhóm I: "không đổi hành vi".

Đối chiếu với lịch sử merge (13/11/2026): nhóm A–C = PR #4–#6, D–E = #7–#8, F = #9, G = #10, H = #11, I = #12, J = #13, K = #14, L = #17 (kèm #15 phím cho hàng tab, #16 rà `npm audit`). T1–T31 đều đã xong; không còn task mở.

---

## v4 — Ghi chú, highlight và đồng bộ tiến độ

Hai tính năng: ghi chú và highlight theo trang (nhóm M), đồng bộ tiến độ đọc giữa các máy (nhóm N). Luật như cũ: không merge, không tag, không phát hành, không force push, không rebase, không dùng key thật. Nhóm N chỉ bắt đầu sau khi nhóm M được merge.

### Nhóm M: ghi chú và highlight (nhánh `feat/v4-annotations`)

Ba loại chú thích:

1. **Highlight đoạn chữ**: bôi đen chữ trên text layer, một thanh nổi hiện ra với 4 màu và nút "Thêm ghi chú". Ghi chú là tùy chọn.
2. **Highlight vùng**: kéo khung chữ nhật trên trang. Dùng cho hình, công thức, bảng và trang scan chưa OCR. Nút bật chế độ vùng nằm trên thanh công cụ.
3. **Ghi chú trang**: gắn với cả trang, không gắn với đoạn chữ nào.

Neo vị trí (`src/core/annotate/`, logic thuần, có test):

- Highlight đoạn chữ lưu nhiều lớp neo: `page`; offset ký tự trong text của trang (`start`, `end`); `quote` kèm `prefix` và `suffix` khoảng 32 ký tự (kiểu TextQuoteSelector của W3C); danh sách rect theo tọa độ trang, chuẩn hóa về 0..1.
- Mở lại file: thử offset trước rồi kiểm tra quote; lệch thì tìm lại theo quote + prefix + suffix (so sánh sau chuẩn hóa NFC và khoảng trắng); vẫn không thấy thì đánh dấu "mồ côi": vẫn hiện trong danh sách, có nút xóa hoặc gắn lại.
- Rect chuẩn hóa nên vẽ đúng ở mọi mức zoom. Chỉ vẽ highlight cho các trang đang render (virtualize như cũ).
- Trang OCR: highlight đoạn chữ dùng hộp từ (word boxes) của OCR nếu chọn được; không chọn được thì dùng highlight vùng.
- Test bắt buộc: neo lại đúng sau khi đổi zoom; sau khi lập chỉ mục lại; quote có dấu tiếng Việt; quote xuất hiện nhiều lần trong trang (prefix/suffix chọn đúng chỗ); text thay đổi thì thành mồ côi.

Lưu trữ:

- IndexedDB lên version 4, thêm store `annotations` (index `by-doc`). Mỗi bản ghi: `id` (UUID), `docId`, `page`, `kind`, `color`, `anchor`, `note`, `createdAt`, `updatedAt`.
- Migration từ v1, v2, v3 giữ nguyên toàn bộ dữ liệu cũ, có test cho từng đường.
- Xóa dữ liệu một tài liệu: hộp xác nhận nói rõ ghi chú sẽ bị xóa, kèm số lượng.
- "Xóa toàn bộ dữ liệu đọc" KHÔNG xóa ghi chú. Có tùy chọn riêng "Xóa cả ghi chú và highlight", mặc định tắt, và phải xác nhận lần hai.

Giao diện:

- Tab mới "Ghi chú" trong thanh bên (giữ hàng tab không ngắt chữ, xem PR #14): danh sách theo trang có trích đoạn và ghi chú; lọc theo màu; tìm trong ghi chú, có dấu và không dấu (dùng lại chuẩn hóa sẵn có); bấm vào một mục thì nhảy trang và nháy highlight; sửa và xóa (xóa phải hỏi lại); khu "mồ côi" riêng.
- Bấm vào highlight trên trang thì mở popover để sửa màu, sửa ghi chú, xóa.
- Phím tắt: `H` highlight vùng chữ đang chọn; `N` thêm ghi chú trang. Không chạy khi đang gõ hoặc có hộp thoại. Cập nhật bảng phím tắt.
- Trợ năng: popover và thanh nổi dùng được bằng bàn phím; highlight có `aria-label`; tab Ghi chú là cách truy cập thay thế cho người không nhìn được highlight trên canvas.
- Màu highlight đủ tương phản với chữ ở cả chế độ sáng và tối. Dịch đủ vi và en.

Xuất và nhập:

- Xuất Markdown: tiêu đề tài liệu, nhóm theo trang, mỗi mục gồm quote dạng blockquote, ghi chú, màu.
- Xuất và nhập JSON có version schema, để sao lưu hoặc chuyển máy. Khi nhập: gộp theo `id`, giữ bản có `updatedAt` mới hơn; file lỗi hoặc sai version thì báo rõ, không ghi dở dang. Có test.
- Từ một highlight có thể "Tạo flashcard": mặt trước là ghi chú hoặc câu đã che, mặt sau là quote. Dùng lại core flashcard, không gọi API.

Task nhóm M:

- [x] **T32** Core neo vị trí + DB v4 + migration + xuất/nhập JSON và Markdown (logic thuần, có test).
- [x] **T33** Lớp highlight trên trang, thanh nổi chọn màu, highlight vùng, popover, phím tắt.
- [x] **T34** Tab Ghi chú, khu mồ côi, xóa an toàn, tạo flashcard từ highlight, i18n vi/en, docs (README, PRIVACY: ghi chú chỉ lưu trên máy).

Task nào quá lớn thì tách nhỏ ngay trong file này.

### Nhóm N: đồng bộ tiến độ (nhánh `feat/v4-sync`, tạo từ `main` SAU KHI nhóm M được merge)

Cơ chế: `chrome.storage.sync`, đi theo tài khoản Chrome của người dùng. Không có server riêng, không thêm quyền (manifest đã có `storage`). Tra giới hạn hiện tại của `chrome.storage.sync` trong tài liệu chính thức (tổng dung lượng, dung lượng mỗi mục, số mục tối đa, số lần ghi mỗi phút/giờ), ghi nguồn vào `PROGRESS.md`, rồi thiết kế dưới các giới hạn đó. Tắt mặc định; Cài đặt có công tắc "Đồng bộ tiến độ đọc qua tài khoản Chrome" kèm một câu giải thích dữ liệu đi qua Chrome Sync của Google.

Nội dung đồng bộ CHỈ gồm: khóa `p:<32 ký tự đầu của SHA-256 tài liệu>`, giá trị `{ page, pageCount, updatedAt }`. KHÔNG có tên file, văn bản, ghi chú hay key AI. Có test khẳng định giá trị đồng bộ chỉ có đúng các trường trên.

Ghi: debounce khoảng 10 giây sau lần đổi trang cuối, ghi thêm khi tab bị ẩn hoặc đóng; không vượt giới hạn số lần ghi; gần đầy số mục thì bỏ các tài liệu cũ nhất (LRU). Lỗi quota hoặc mất mạng thì im lặng thử lại sau, không làm phiền việc đọc; lỗi kéo dài thì hiện trạng thái nhỏ trong Cài đặt.

Đọc: khi mở một tài liệu, nếu bản đồng bộ mới hơn bản trên máy và khác trang thì hiện thông báo "Trên máy khác bạn đã đọc tới trang X" kèm nút "Đến trang X"; KHÔNG tự nhảy trang. Lắng nghe `storage.onChanged`: cùng tài liệu đang mở ở máy khác thì cập nhật thông báo, cũng không tự nhảy.

Xung đột: bản có `updatedAt` mới hơn thắng (last-writer-wins), viết thành hàm thuần có test (đồng hồ lệch, trùng thời điểm, dữ liệu hỏng). Tắt đồng bộ thì hỏi giữ hay xóa dữ liệu đã đồng bộ; xóa chỉ xóa các khóa `p:*`. Môi trường không có `chrome.storage.sync` (test, preview) thì tính năng tự ẩn và không lỗi.

Docs: PRIVACY (vi, en), `store/data-usage.md`, `store/permissions.md` (nhắc lại quyền `storage`), README. Test store-docs vẫn xanh.

Task nhóm N:

- [x] **T35** Core đồng bộ: LWW, chọn khóa, LRU, giới hạn ghi, mock `chrome.storage.sync` có mô phỏng quota.
- [x] **T36** Cài đặt, thông báo "đến trang X", `onChanged`, docs.

### Tự rà soát v4

12 mục cũ, cộng: 13 — nội dung người dùng không bao giờ bị xóa mà không xác nhận; 14 — dữ liệu đồng bộ chỉ có đúng các trường đã cho phép (nhóm N); 15 — neo vị trí đúng qua zoom, lập chỉ mục lại và OCR (nhóm M).

## v5 — Hoàn thiện trải nghiệm đọc (nhánh `feat/v5-reader-polish`)

Mục tiêu: sửa các lỗi hiển thị trên PDF thật và đưa thao tác đọc cơ bản lên ngang các trình xem PDF phổ biến (Chrome PDF viewer, Acrobat, Zotero, Readwise Reader). Luật như cũ: không thêm quyền, không gọi mạng mới, không thêm dependency; logic thuần trong `src/core/` có test.

- [x] **T37** Sửa hiển thị: chép `cmaps/`, `standard_fonts/`, `wasm/`, `iccs/` của `pdfjs-dist` vào `dist/pdfjs/` (plugin `vite-plugins/pdfjs-assets.ts`, bỏ quickjs) và truyền đường dẫn cho `getDocument`; trang vẽ lỗi chỉ báo lỗi tại trang đó (có Thử lại); giới hạn canvas 16M điểm ảnh; zoom ban đầu tính sau khi có thanh bên; mở PDF có mật khẩu.
- [x] **T38** Zoom và điều hướng: chế độ vừa chiều rộng / vừa trang / cố định (lưu `localStorage`), tự canh lại khi khung đọc đổi cỡ, menu zoom, Ctrl + cuộn / chụm, Ctrl + = − 0; giữ vị trí trong trang khi zoom; lịch sử nhảy trang (nút Quay lại, Alt + ←/→); Home/End/PageUp/PageDown; phím `?` mở bảng phím tắt.
- [x] **T39** Liên kết trong PDF: chú thích Link thành vùng bấm được; http/https/mailto mở tab mới, liên kết nội bộ nhảy trang (có ghi lịch sử); bỏ scheme không an toàn (`src/core/links.ts`).
- [x] **T40** Đọc gần đây: màn hình bắt đầu liệt kê tài liệu đã mở (tiến độ, thời điểm), mở lại bằng handle của File System Access API hoặc địa chỉ web; bỏ khỏi danh sách không xoá dữ liệu; nút Đóng tài liệu (`src/core/recent.ts`, trường tuỳ chọn `source`/`hidden` của store `documents`, không đổi version DB).
- [x] **T41** Giao diện: thanh công cụ dạng icon có nhãn (aria-label + title kèm phím tắt), ẩn điều khiển tài liệu khi chưa mở file, thanh tiến độ đọc, nút chế độ tập trung; màu trang PDF (giữ nguyên / giấy vàng / nền tối); thẻ Pomodoro không còn hiện "Đọc chương 00:00" khi chưa chạy.

## v6 — Công cụ đọc (nhánh `feat/v6-reader-tools`)

Tiếp v5, cùng luật: không thêm quyền, không thêm dependency, không gọi mạng mới.

- [x] **T42** Tìm kiểu Ctrl+F: Ctrl/⌘ + F mở tab Tìm kiếm (tìm được cả trang chưa vẽ, tìm của trình duyệt thì không); Enter / Shift + Enter / F3 đi qua từng kết quả (vòng ở hai đầu, `stepResult`), hiện "x / n", kết quả đang chọn được tô trong danh sách; kết quả từ khoá xếp theo thứ tự trong tài liệu (`order: 'document'`); từ khoá giữ nguyên khi đổi tab.
- [x] **T43** Hình thu nhỏ: tab Mục lục có hai cách xem Đề mục / Hình thu nhỏ (nhớ lựa chọn); ảnh chỉ vẽ khi lọt vào tầm nhìn, đánh dấu trang đang đọc và số ghi chú của trang; bấm để nhảy (có Quay lại).
- [x] **T44** Thanh bên đổi độ rộng: kéo mép trái, phím ←/→ (Shift: bước lớn), Home hoặc bấm đúp về mặc định; nhớ độ rộng; chừa ít nhất 45% cửa sổ cho trang. Cửa sổ dưới 900 px: thanh bên nổi đè lên trang và mặc định đóng.
- [x] **T45** Thanh chọn chữ: thêm Sao chép và Tìm trong tài liệu; thanh nổi đi theo vùng chọn khi cuộn và biến mất khi đóng tài liệu.

## v7 — Thử thực tế, vá lỗi và làm mượt (nhánh `fix/v7-qa-polish`)

Thử tay bằng Chrome nạp `dist/` trên PDF 180 trang có outline, PDF có mật khẩu và cửa sổ hẹp; sửa những gì thấy được.

- [x] **T46** Tìm kiếm: bấm kết quả hoặc Enter cuộn tới đúng dòng của đoạn khớp (`pickFocusSpan`) và tô đậm dòng đó, thay vì chỉ nhảy về đầu trang; tối đa 300 kết quả; con trỏ vào ô tìm ngay trong lần vẽ đầu (gõ ngay sau Ctrl+F không lọt ra phím tắt).
- [x] **T47** Phím tắt: `Space`/`Shift + Space` cuộn một màn hình; hẹn giờ chuyển sang `P` (trước đây gõ dấu cách để cuộn lại vô tình bật Pomodoro).
- [x] **T48** Tài liệu dài: nhớ khoảng trang đã lập chỉ mục của từng tài liệu (trường `indexRange` của store `documents`), mở lại tự lập chỉ mục; khoảng gợi ý lần đầu nằm quanh trang đang đọc (`src/core/index-range.ts`); tab Tìm kiếm nói rõ đang tìm trong trang nào, có "Đổi khoảng trang"; khi chưa chọn khoảng thì hướng dẫn thay vì "Đang chuẩn bị…".
- [x] **T49** Làm mượt: mục lục không còn hiện "0 phút" trước khi lập chỉ mục; màn hình mật khẩu có tiêu đề riêng và tên file; cửa sổ hẹp có nền mờ (bấm để đóng thanh bên) và thanh bên tự đóng sau khi chọn mục lục/hình thu nhỏ/ghi chú; nút điều khiển chế độ tập trung chuyển xuống góc dưới phải, không che thanh công cụ; ghi chú trang tạo bằng N mà đóng khi chưa gõ gì thì không để lại mục rỗng; nút Mở PDF có nhãn khi chỉ còn icon.

## v8 — Test ổn định, thống kê đọc và đọc thành tiếng (nhánh `fix/flaky-viewer-tests`)

- [x] **T50** Test viewer không còn trượt ngẫu nhiên khi chạy cả bộ (`tests/setup.ts`).
- [x] **T51** Thống kê đọc: "7 ngày qua" tính theo lịch; hai tab không ghi đè nhau; chuỗi ngày đọc, biểu đồ 7 ngày, mục tiêu phút mỗi ngày.
- [x] **T52** Đọc thành tiếng bằng Web Speech API: tách câu (`src/core/speech.ts`), đọc lần lượt và tự sang trang (`useReadAloud`), tô câu đang đọc bằng `reflowRects`, thanh điều khiển nổi. Chỉ nhận giọng có `localService`, vì các giọng còn lại của Chrome gửi chữ lên máy chủ. Không thêm quyền, không thêm dependency.
