# ReadFocus

Extension Chrome giúp đọc PDF dễ chịu hơn: tự lập mục lục, tìm kiếm trong tài liệu, ước tính thời gian đọc, hẹn giờ theo chương và chế độ tập trung. Phù hợp với sách, bài báo khoa học và slide bài giảng.

![Đọc PDF trong ReadFocus, mục lục tự lập ở thanh bên](store/screenshots/vi/01-reading-toc.png)

> Chưa có trên Chrome Web Store nên không có bản demo mở ngay. Muốn dùng thử, làm theo mục [Cài đặt](#cài-đặt), mất vài phút.

| Tìm trong tài liệu | Chế độ tập trung |
|---|---|
| ![Kết quả tìm kiếm được tô vàng trên trang](store/screenshots/vi/02-search.png) | ![Trang mờ đi, chỉ dòng đang đọc sáng](store/screenshots/vi/04-focus-mode.png) |

## Tính năng

- **Đọc PDF ngay trong extension**: chọn file, kéo thả hoặc mở PDF từ web. Cuộn liên tục, chỉ render những trang đang nhìn thấy nên tài liệu dài vẫn mượt. Zoom vừa chiều rộng, vừa trang hoặc theo mức tuỳ chọn (Ctrl + cuộn chuột, chụm hai ngón, Ctrl + = − 0) và tự canh lại khi ẩn/hiện thanh bên; giữ đúng chỗ đang đọc khi zoom. Liên kết trong PDF bấm được; nhảy trang bằng mục lục, tìm kiếm hay liên kết đều **Quay lại** được (Alt + ←). Mở được PDF có mật khẩu; font CJK, font chuẩn không nhúng và ảnh JPEG 2000/JBIG2 trong bản scan hiển thị đúng.
- **Đọc gần đây**: màn hình bắt đầu liệt kê tài liệu đã mở kèm trang đang đọc dở; bấm để mở lại ngay (file chọn bằng nút Mở PDF hoặc kéo thả, và PDF từ web).
- **Màu trang**: giữ nguyên, giấy vàng hoặc nền tối để đọc đêm (chỉ đổi cách hiển thị).
- **Mục lục tự động**: lấy bookmark của PDF trước, sau đó đoán tiêu đề theo cỡ chữ và từ khoá, gom slide cùng chủ đề, cuối cùng chia mỗi 10 trang. Bấm một mục để nhảy tới.
- **Tìm kiếm**: Ctrl + F hoặc `/`, tìm theo đoạn trong toàn tài liệu (kể cả trang chưa cuộn tới), có tuỳ chọn bỏ dấu tiếng Việt (“chuong” khớp “chương”); Enter / Shift + Enter đi qua từng kết quả, tô vàng trên trang. Bôi đen chữ rồi bấm biểu tượng kính lúp để tìm đoạn đó.
- **Hình thu nhỏ và thanh bên co giãn**: xem các trang dạng ảnh nhỏ (đánh dấu trang có ghi chú); kéo mép thanh bên để mở rộng khi đọc tóm tắt hay ghi chú.
- **Ước tính thời gian đọc**: thời gian còn lại của mục đang đọc và của cả tài liệu; tốc độ đọc tự điều chỉnh theo nhịp đọc thực tế, có thể chỉnh tay trong Cài đặt.
- **Tập trung**: hẹn giờ theo chương hoặc Pomodoro 25/5, focus mode làm mờ trang và giữ một dải sáng quanh dòng đang đọc, thống kê phút và số trang theo ngày kèm biểu đồ 7 ngày, chuỗi ngày đọc và mục tiêu mỗi ngày. Phím `P` bật/tạm dừng hẹn giờ, `F` bật chế độ tập trung, `Space` cuộn trang, `?` xem mọi phím tắt.
- **Đọc thành tiếng**: phím `R` hoặc nút loa đọc từng câu, tô câu đang đọc trên trang, tự sang trang; chọn tốc độ 0,75× đến 2,5× và giọng. Chỉ dùng giọng cài trên máy (Windows: Cài đặt → Thời gian và ngôn ngữ → Giọng nói), không dùng giọng phải gửi chữ lên máy chủ.
- **Nhận diện tài liệu**: phân loại sách, bài báo, slide; cảnh báo bản scan không có lớp chữ.
- **Tóm tắt bằng AI (tuỳ chọn)**: tóm tắt từng mục hoặc cả tài liệu (tối đa 100 trang), có ý chính kèm số trang bấm được và thuật ngữ. Dùng key của chính bạn; mặc định tắt.
- **Nhận dạng chữ (OCR)**: PDF scan được nhận dạng ngay trên máy (tiếng Việt và tiếng Anh), không gửi gì ra mạng; sau đó mục lục, tìm kiếm và tóm tắt dùng được như PDF thường. Chữ nhận dạng có thể sai nên trang được đánh dấu "OCR".
- **Tìm theo ý nghĩa (tuỳ chọn)**: tìm theo ý chứ không chỉ theo từ khoá, kết hợp với tìm từ khoá. Dùng API embeddings của nhà cung cấp bạn đã cấu hình.
- **Hỏi đáp (tuỳ chọn)**: hỏi về nội dung tài liệu, câu trả lời kèm trích dẫn trang đã được kiểm chứng với văn bản của trang; bấm trích dẫn để nhảy tới trang và tô đoạn.
- **Ghi chú và highlight**: bôi đen chữ để tô 4 màu và thêm ghi chú, kéo khung để đánh dấu hình, công thức, bảng hay trang scan, hoặc ghi chú cả trang (phím H và N). Tab Ghi chú liệt kê theo trang, lọc theo màu, tìm có dấu và không dấu, xuất Markdown, sao lưu và nhập JSON, tạo thẻ ôn tập từ highlight. Tất cả chỉ lưu trên máy bạn, không gọi mạng.
- **Đồng bộ tiến độ đọc (tuỳ chọn, tắt mặc định)**: qua tài khoản Chrome, chỉ gồm trang đang đọc của mỗi tài liệu (khóa là mã băm một chiều, không có tên file, văn bản hay ghi chú). Mở tài liệu ở máy khác thì hiện thông báo "Trên máy khác bạn đã đọc tới trang X" và nút nhảy tới; không tự nhảy.
- **Thẻ ôn tập**: tạo thẻ từ các bản tóm tắt (không gọi AI) hoặc nhờ AI tạo thêm cho một mục, ôn theo 5 hộp Leitner, xuất CSV nhập vào Anki.
- **Cài đặt**: giao diện sáng/tối/theo hệ thống, tốc độ đọc, tự mở PDF trên web, xoá dữ liệu đã lưu.

Giao diện có tiếng Việt và English; chọn ở Cài đặt → Ngôn ngữ (mặc định theo trình duyệt).

## Cài đặt

Cần Node 22 và Chrome có hỗ trợ Manifest V3.

```bash
npm ci
npm run build
```

Mở `chrome://extensions`, bật **Developer mode**, chọn **Load unpacked** và trỏ tới thư mục `dist/`.

Bấm icon ReadFocus trên toolbar để mở viewer. Để mở PDF trên máy theo địa chỉ `file://`, bật **Cho phép truy cập URL tệp** trong trang chi tiết của extension; nếu không, hãy dùng nút **Mở PDF** hoặc kéo thả file.

### PDF trên web

- Chuột phải vào trang hoặc link PDF rồi chọn **Mở bằng ReadFocus**.
- Hoặc bấm icon ReadFocus khi đang ở tab PDF.
- Muốn mọi link `.pdf` tự mở bằng ReadFocus, bật **Tự mở PDF bằng ReadFocus** trong tab Cài đặt. Tính năng này mặc định tắt và chỉ xin quyền truy cập trang web khi bạn bật.

## Tóm tắt bằng AI

Tính năng này **tuỳ chọn** và mặc định tắt; mọi tính năng khác vẫn chạy khi không cấu hình AI. ReadFocus không có máy chủ riêng: bạn tự nhập API key và extension gọi thẳng tới nhà cung cấp bạn chọn.

1. Mở tab **Cài đặt → AI**, chọn nhà cung cấp, nhập key và tên model (có sẵn model mặc định).
2. Bấm **Kiểm tra kết nối**. Lần đầu, ReadFocus hỏi xác nhận việc gửi dữ liệu và Chrome xin quyền truy cập đúng địa chỉ API của nhà cung cấp.
3. Mở tab **Tóm tắt**, bấm **Tóm tắt mục này** hoặc **Tóm tắt toàn bộ** (hiện ước lượng số request và token trước, bạn xác nhận mới chạy).

Kết quả được lưu trên máy nên mở lại file sẽ thấy ngay (nhãn “Lấy từ cache”). Lấy key ở đâu:

| Nhà cung cấp | Lấy key tại |
|---|---|
| OpenAI | <https://platform.openai.com/api-keys> |
| Google Gemini | <https://aistudio.google.com/apikey> |
| Anthropic | <https://console.anthropic.com/settings/keys> |
| OpenAI-compatible | Không cần key nếu chạy cục bộ (Ollama, LM Studio); với dịch vụ khác, dùng key do dịch vụ cấp |

Key mặc định được lưu trong `chrome.storage.local` trên máy này. Tắt **Lưu key trên máy này** để chỉ giữ key đến khi đóng trình duyệt; bấm **Xoá key** để xoá hẳn. Chi tiết ở [`docs/PRIVACY.md`](docs/PRIVACY.md).

### Dùng Ollama (hoặc LM Studio) chạy cục bộ

Dữ liệu không rời khỏi máy bạn.

1. Cài Ollama và tải một model, ví dụ `ollama pull llama3.2`.
2. Cho phép extension gọi Ollama. Mặc định Ollama chỉ chấp nhận request từ `127.0.0.1` và `0.0.0.0`; với extension trình duyệt, theo [FAQ của Ollama](https://docs.ollama.com/faq) bạn phải cho phép origin của extension một cách rõ ràng bằng biến môi trường `OLLAMA_ORIGINS`, ví dụ `chrome-extension://*` (mọi extension Chrome) hoặc đúng origin `chrome-extension://<ID extension>` hiện ở `chrome://extensions`. Thiếu bước này, trình duyệt chặn request (CORS) và ReadFocus báo không kết nối được.
   - **Windows:** thoát Ollama (bấm biểu tượng Ollama ở khay hệ thống rồi chọn Quit) → mở Cài đặt (Windows 11) hoặc Control Panel (Windows 10), tìm "environment variables" và chọn **Edit environment variables for your account** → thêm hoặc sửa biến `OLLAMA_ORIGINS` với giá trị `chrome-extension://*` → bấm OK → mở lại Ollama từ menu Start.
   - macOS và Linux: xem mục đặt biến môi trường trong FAQ trên, rồi khởi động lại Ollama.
3. Trong **Cài đặt → AI** chọn **OpenAI-compatible**, đặt base URL `http://localhost:11434/v1`, nhập tên model, để trống key và bấm **Kiểm tra kết nối**.

LM Studio làm tương tự, với base URL `http://localhost:1234/v1`.

Để tìm theo ý nghĩa với Ollama, tải thêm một model embedding (ví dụ `ollama pull nomic-embed-text`) rồi điền tên đó vào ô **Model embedding** trong Cài đặt → AI. Embeddings đi qua `/v1/embeddings` của Ollama nên dữ liệu vẫn không rời khỏi máy.

## Phát triển

| Lệnh | Việc |
|---|---|
| `npm run dev` | chạy dev, build ra `dist/` để load unpacked |
| `npm run build` | build production ra `dist/` |
| `npm run typecheck` | kiểm tra kiểu TypeScript |
| `npm run lint` | ESLint và kiểm tra Prettier |
| `npm test` | chạy unit test một lần |
| `npm run package` | nén `dist/` thành `release/readfocus-v<version>.zip` |
| `npm run fixtures` | tạo lại các PDF mẫu trong `tests/fixtures/` |
| `npm run fixtures:scan` | tạo lại `scanned-vi.pdf` (bản scan tiếng Việt không có lớp chữ, để thử OCR) |

Các PDF mẫu (`book.pdf`, `paper.pdf`, `slides.pdf`, `scanned.pdf`, `vietnamese.pdf`) do script tự sinh, không chứa nội dung có bản quyền.

Quy trình nhánh, commit và PR: [`docs/WORKFLOW.md`](docs/WORKFLOW.md). Danh sách quyền và lý do: [`docs/PERMISSIONS.md`](docs/PERMISSIONS.md).

## Giới hạn

- OCR chạy theo khoảng trang bạn chọn (tối đa 100 trang mỗi lần) và chỉ có tiếng Việt, tiếng Anh. Chữ nhận dạng có thể sai với trang mờ hoặc chữ nhỏ.
- Chỉ lập chỉ mục tối đa 100 trang mỗi lần. Tài liệu dài hơn vẫn xem bình thường; viewer sẽ hỏi khoảng trang cần lập chỉ mục.
- PDF trên web khác origin có thể bị CORS chặn; khi đó hãy tải file về máy rồi mở bằng nút **Mở PDF**.
- Tóm tắt AI chỉ chạy tối đa 100 trang mỗi lần “Tóm tắt toàn bộ”; chất lượng và chi phí phụ thuộc vào nhà cung cấp bạn chọn. PDF scan không tóm tắt được vì không có văn bản.
- Tìm theo ý nghĩa và hỏi đáp cần key của nhà cung cấp có API embeddings (OpenAI, Gemini, hoặc OpenAI-compatible như Ollama); Anthropic không có embeddings nên không dùng được tìm theo ý nghĩa (hỏi đáp vẫn dùng được, tìm đoạn liên quan theo từ khoá).
- **Embedding chạy trên máy là tuỳ chọn:** cần tải model khoảng 129 MB từ Hugging Face một lần (có hộp xác nhận), chạy một luồng nên tài liệu dài có thể mất vài phút; chất lượng tìm tiếng Việt chưa được đánh giá. Xem `docs/PRIVACY.md`.

## Quyền riêng tư

Mọi dữ liệu được xử lý và lưu ngay trên máy. Không có analytics, telemetry hay thư viện tải từ CDN. OCR chạy hoàn toàn trên máy. Chỉ khi bạn bật AI và chủ động bấm (tóm tắt, tạo chỉ mục theo ý nghĩa, tìm theo ý nghĩa, hỏi, tạo thẻ bằng AI), phần văn bản liên quan mới được gửi tới nhà cung cấp bạn đã chọn. Chi tiết ở [`docs/PRIVACY.md`](docs/PRIVACY.md).

## Giấy phép

[MIT](LICENSE)
