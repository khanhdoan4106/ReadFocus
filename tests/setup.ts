import { configure } from '@testing-library/preact';

// Mặc định findBy*/waitFor chỉ chờ 1 giây; khi chạy song song cả bộ test, máy bận nên
// test lập chỉ mục 100 trang có lúc không kịp dù viewer vẫn đúng.
configure({ asyncUtilTimeout: 10_000 });
