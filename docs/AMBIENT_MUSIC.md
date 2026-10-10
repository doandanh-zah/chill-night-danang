# Nhạc nền thưa giữa đêm

Ba đoạn nhạc nguyên bản bằng phím mềm và hợp âm nền ấm, không có trống,
không lặp liên tục. Giai điệu/âm thanh được tổng hợp bằng Web Audio trong
`src/ambient-music.js`, không cần tải thêm file hoặc dịch vụ bên ngoài.

- Lần đầu: sau 35–65 giây trong ván. Nếu đang nguy hiểm thì hoãn.
- Mỗi đoạn: 68, 72 hoặc 76 giây, vào nhẹ trong 7 giây và ra dần.
- Khoảng nghỉ: 110–200 giây tính từ cuối đoạn, không phát lại ngay đoạn vừa nghe.
- Khi bị phát hiện/rượt, bị bắt, jumpscare, chết hoặc thoát: nhạc nhường chỗ
  cho cảnh báo. Nguy hiểm gần người chơi (`fear > 0.28`) cũng hoãn nhạc.
- Sau nguy hiểm: ít nhất 65 giây yên tĩnh; vẫn giữ khoảng nghỉ dài hơn đã hẹn.
- Kết thúc/thoát ván: hủy mọi nốt đã hẹn. Chơi lại có lịch mới, không chồng bản cũ.
- Dùng thanh Âm thanh môi trường và âm lượng chính hiện có. Tạm dừng ứng dụng
  sẽ dừng đồng hồ AudioContext, không dùng timer chạy ngầm.

Không thay tiếng khóc, tiếng cười, nhịp tim, voice chat, quest hoặc giao thức
multiplayer. Không tăng GAMEPLAY_VERSION vì dữ liệu ván/phòng không đổi.

Kiểm tra bằng `tools/verify-ambient-music.mjs`: render âm thanh thật trong
Chromium, đo khoảng lặng/các đoạn, ngắt khi nguy hiểm, mute, kết thúc và chơi lại.
File nghe thử và báo cáo nằm trong `raw/verification/` (không commit).

## Kết quả kiểm tra 11/10/2026

- Build, diff check, render nhạc và kiểm tra âm thanh kinh dị: đạt.
- Trong game thật: chặn nhạc khi bị rượt/chết, giữ lớp cảnh báo: đạt.
- Bài test 3 context PeerJS: cảnh báo, tiếng ma và spectator desktop đạt;
  hai client mất kết nối ở lần đầu quay lại lobby, nên chưa đạt replay đầy đủ.
  Thử bỏ chụp/render spectator vẫn gặp lại. Đối chứng tắt riêng module nhạc
  bị ngắt bởi `route.fetch ECONNRESET` ở dev server, chưa kết luận nguyên nhân.
  PR để nháp; chưa merge/deploy. Đây không phải bằng chứng chơi trên thiết bị thật.
