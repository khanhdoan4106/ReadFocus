# Changelog

Định dạng theo [Keep a Changelog](https://keepachangelog.com/vi/1.1.0/), phiên bản theo [SemVer](https://semver.org/).

## [Unreleased]

### Thêm (v8)
- Đọc thành tiếng (phím `R` hoặc nút loa): đọc từng câu từ đoạn đang chọn hoặc đầu trang, tô câu đang đọc và tự sang trang; đổi được tốc độ và giọng. Chỉ dùng giọng cài trên máy, nội dung không gửi đi đâu.
- Thống kê đọc trong tab Tập trung có chuỗi ngày đọc liên tiếp, biểu đồ 7 ngày và mục tiêu phút mỗi ngày (tuỳ chọn, chỉ lưu trên máy).

### Đổi (v8)
- Tab Cài đặt gập theo mục, chỉ Ngôn ngữ và Giao diện mở sẵn; bấm "Mở cài đặt" từ tab khác thì phần AI tự mở.
- Lời giải thích trong tab Tập trung, Thẻ ôn tập và phần màu trang PDF nằm sau nút "?". Các lời báo nội dung nào được gửi đi vẫn luôn hiện.
- Tám tab của thanh bên xếp thành bốn cột thẳng hàng.

### Sửa (v8)
- "7 ngày qua" cộng cả những ngày đọc từ nhiều tuần trước; nay chỉ tính đúng 7 ngày theo lịch.
- Mở hai tab ReadFocus cùng lúc có thể làm mất phút đọc của một tab.
- Script chụp ảnh cửa hàng dừng giữa chừng vì tên nút và chữ trong tài liệu mẫu bị trùng.

### Đổi (v7)
- `Space` / `Shift + Space` cuộn xuống/lên một màn hình như các trình đọc PDF khác; bắt đầu/tạm dừng hẹn giờ chuyển sang phím `P`.

### Sửa (v7)
- Chọn kết quả tìm kiếm chỉ nhảy về đầu trang; nay cuộn tới đúng dòng và tô đậm dòng đó.
- Gõ ngay sau Ctrl + F có thể lọt phím ra ngoài ô tìm (dấu cách bật hẹn giờ).
- Mỗi lần mở lại tài liệu dài phải chọn lại khoảng trang để lập chỉ mục; nay nhớ khoảng cũ. Khoảng gợi ý lần đầu nằm quanh trang đang đọc.
- Tab Tìm kiếm hiện "Đang chuẩn bị chỉ mục…" mãi khi tài liệu dài chưa chọn khoảng trang.
- Mục lục hiện "0 phút" trước khi lập chỉ mục.
- Bấm N rồi đóng ngay để lại một ghi chú trang rỗng.
- Nút điều khiển chế độ tập trung che mất zoom và các nút trên thanh công cụ.
- Cửa sổ hẹp: thanh bên che trang sau khi chọn mục lục; nay tự đóng, có nền mờ để bấm ra ngoài đóng.

### Sửa
- Thanh nổi của vùng chọn chữ còn ở lại sau khi đóng tài liệu, và đứng yên khi cuộn trang.
- Một số màu chữ trong popover và thanh nổi dùng biến CSS không tồn tại (`--text`).

### Thêm (v6)
- Ctrl + F mở tìm kiếm của ReadFocus; Enter / Shift + Enter đi qua từng kết quả theo thứ tự trong tài liệu, hiện vị trí "x / n"; từ khoá còn nguyên khi đổi tab.
- Hình thu nhỏ các trang trong tab Mục lục, có đánh dấu trang có ghi chú.
- Kéo để đổi độ rộng thanh bên (nhớ giữa các lần mở); cửa sổ hẹp thì thanh bên nổi đè lên trang.
- Thanh chọn chữ có nút Sao chép và Tìm trong tài liệu.

- PDF dùng font CID (tiếng Trung/Nhật/Hàn, nhiều file xuất từ Word/LaTeX) trích ra chữ rác, font chuẩn không nhúng vẽ sai khoảng cách, ảnh JPEG 2000/JBIG2 trong bản scan hiện trắng: nay kèm sẵn cmaps, font chuẩn và bộ giải mã của pdf.js trong extension.
- Mở tài liệu lần đầu, trang bị tràn xuống dưới thanh bên vì "vừa chiều rộng" tính trước khi thanh bên hiện.
- Một trang vẽ lỗi làm đóng cả tài liệu; nay chỉ trang đó báo lỗi kèm nút Thử lại. Zoom lớn trên màn hình HiDPI không còn làm trang trắng.
- Zoom nhảy về đầu trang; nay giữ đúng chỗ đang đọc. Đóng tài liệu ghi ngay trang đang đọc.
- Thẻ Pomodoro hiện "Đọc chương 00:00" khi chưa chạy hẹn giờ.

### Thêm
- Mở PDF có mật khẩu.
- Liên kết trong PDF bấm được (liên kết web mở tab mới, liên kết nội bộ nhảy trang).
- Zoom vừa chiều rộng, vừa trang hoặc mức cố định; menu zoom; Ctrl + cuộn chuột, chụm hai ngón, Ctrl + = − 0; tự canh lại khi ẩn/hiện thanh bên hay đổi cỡ cửa sổ.
- Nút Quay lại và Alt + ←/→ sau khi nhảy trang (mục lục, tìm kiếm, liên kết, trích dẫn, ghi chú, gõ số trang); phím Home/End/PageUp/PageDown; phím `?` mở bảng phím tắt.
- Màn hình bắt đầu có danh sách **Đọc gần đây** (tiến độ, thời điểm mở), mở lại bằng một cú bấm; nút Đóng tài liệu.
- Thanh công cụ mới dạng icon, thanh tiến độ đọc, nút chế độ tập trung.
- Màu trang PDF: giữ nguyên, giấy vàng, nền tối.
- Giao diện tiếng Anh: Cài đặt → Ngôn ngữ (theo trình duyệt, Tiếng Việt, English), đổi ngay không cần tải lại; tên và mô tả extension, mục menu chuột phải theo ngôn ngữ trình duyệt (`_locales`). Ngôn ngữ đầu ra của AI thêm lựa chọn English và "Theo ngôn ngữ giao diện".
- Khung dự án, quy trình làm việc và CI.
- Tóm tắt bằng AI (tuỳ chọn, người dùng tự nhập key): OpenAI, Google Gemini, Anthropic và OpenAI-compatible (Ollama, LM Studio).
- Cài đặt → AI: chọn nhà cung cấp và model, kiểm tra kết nối, tuỳ chọn không lưu key, xoá key, hộp xác nhận gửi dữ liệu lần đầu, xin quyền truy cập đúng địa chỉ API khi cần.
- Tab Tóm tắt: tóm tắt từng mục (mục dài chạy map-reduce), ý chính có số trang bấm được, thuật ngữ, tạo lại, sao chép, huỷ; kết quả lưu cache trên máy.
- Tóm tắt toàn bộ tài liệu (tối đa 100 trang): ước lượng request/token, xác nhận trước khi chạy, tối đa 2 request song song, có tiến độ.
- Tab Mục lục đánh dấu mục đã có tóm tắt; lỗi AI có thông báo tiếng Việt nói rõ cần làm gì.
- Tài liệu: phần AI trong README và `docs/PRIVACY.md` (dữ liệu gửi đi, nơi lưu key, cách xoá).
- OCR cho PDF scan, chạy hoàn toàn trên máy (tiếng Việt và tiếng Anh): chọn khoảng trang, tiến độ, huỷ, báo trang lỗi và trang độ tin cậy thấp; mục lục, tìm kiếm, thời gian đọc và tóm tắt dùng được trên chữ nhận dạng; kết quả tìm kiếm được tô trên trang OCR.
- Tìm theo ý nghĩa (tuỳ chọn): tạo chỉ mục embeddings qua OpenAI, Gemini hoặc OpenAI-compatible, kết hợp với tìm từ khoá.
- Tab Hỏi đáp (tuỳ chọn): trả lời từ các đoạn liên quan của tài liệu, trích dẫn trang được kiểm chứng, lịch sử theo tài liệu.
- Tab Thẻ ôn tập: tạo thẻ từ bản tóm tắt hoặc bằng AI, ôn theo 5 hộp Leitner, xuất CSV cho Anki.
- Cơ sở dữ liệu IndexedDB lên phiên bản 3 (giữ nguyên dữ liệu cũ).

### Chưa có
- Embedding chạy trên máy (`@huggingface/transformers`) chưa làm vì thư viện còn chuỗi CDN mặc định trong bundle.
