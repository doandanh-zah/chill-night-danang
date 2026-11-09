# Phase 2 — gameplay “Đêm chưa qua”

10/10/2026 · `gameplay-5-dream`. Nối tiếp [Phase 0–1](OPENING_PHASE_0_1.md).
Truyện hiện hành: [STORY_BIBLE.md](STORY_BIBLE.md). Không publish/deploy ở bước này.

## Hành trình đã triển khai

1. Opening 54 giây: cả nhóm thuê căn nhà số 17, thấy ảnh cô gái năm 1998,
   nghe tiếng ngoài sông lúc 02:17, đi ra ngoài và thấy túi gần ghế ven sông.
2. Gameplay bắt đầu sát mặt tiền nhà, trên component đường đi được. Túi không
   nằm ngay dưới chân hay bị buộc phải trong LOS. Chỉ dẫn đến nơi vừa thấy trong phim.
3. Giữ mở túi: lấy vé đò/kẹp tóc, đèn thành phố tắt; đồng hồ nguy hiểm và 30 giây
   grace bắt đầu ở chính sự kiện host này. Đợi trước túi không làm ma tự thức.
4. Mục tiêu mới `home`: quay lại thử cửa nhà (giữ 1,2 giây), thấy cửa khóa và
   nghe tiếng cả nhóm đang ngủ trong nhà. Không thể bỏ qua bằng cách tới bến sớm.
5. Đến bến đò bờ Đông, đọc sổ thấy Thu và địa chỉ căn nhà số 17, tìm đèn giấy;
   về am của má Thu, trả kẹp, gọi tên, mang đèn xuống nước để phá vòng lặp.

`arrive → home → bike → search → shrine → call → release → dawn`

Không thêm gameplay di chuyển tự do trong nội thất: opening dựng phòng 3D riêng;
điểm chơi thật là cửa ngoài căn nhà OSM. Film set là bố cục điện ảnh thu nhỏ,
không tuyên bố cửa sổ/địa chỉ hư cấu này đúng địa lý Đà Nẵng.

## Tiền và tiện ích có ngữ cảnh

- Mỗi người mang 10.000đ, góp vào ví chung do host quản lý; không rải cash pickup
  trên đường hoặc dưới chân máy nước. Bến cũ vẫn có 10.000đ trong ngăn đồ.
- Ba máy nước và ba trạm xe có mặt tiền, footprint và lối tiếp cận, phân bố hai bờ.
  Máy gần nhất khoảng 132 m, trạm khoảng 152 m theo route ở 5 seed đã kiểm.
- Mỗi máy bán một suất nước 5.000đ, hồi thể lực cho người mua. Mua hết/hết tiền
  có nhãn phản hồi; host chặn mua trùng, sai ID và mua từ xa.
- Ba trạm, mỗi trạm 4 xe thật (12 xe). Thuê 10.000đ, trả 5.000đ cọc tại bất kỳ
  trạm nào còn slot. Xe mở khóa dùng chung, rời mạng/bị bắt thì xe đỗ tại chỗ.
- Đi bộ vẫn hoàn thành được nếu thiếu tiền/xe. Người đang đạp không bị chỉ dẫn
  quay lại trạm thuê nữa. Vị trí spawn local/remote dùng cùng offset cho 8 người.

`dreamAt`, stage, ví, stock máy, chủ đồ và xe nằm trong snapshot host; client bỏ
lỡ event tự sửa. Client nhận snapshot sau khi túi đã mở cũng bật đúng blackout.
Version handshake chặn gameplay cũ có layout/snapshot không tương thích.

## Hai kết hoạt cảnh 20 giây

- Thắng: cả nhóm tỉnh lúc 06:12, kể cả người đã bị giữ trong giấc mơ; ánh sáng
  ban mai, nhìn ra sông, chiếc kẹp tóc còn ướt nằm trên gối. Thống kê riêng số
  người trụ tới nghi lễ cuối, không gọi người đã chết là còn mắc kẹt sau thắng.
- Thua: giật mình tỉnh lúc 02:17, cho rằng vừa gặp ác mộng, ngủ tiếp; tiếng gọi
  ngoài sông lặp lại. Sang bảng kết quả, không tự khởi động ván khác.
- Có nút Tiếp tục/Menu, phụ đề VI/EN, giảm chuyển động. HUD, hide/death/escape
  overlay cũ được dọn; sau phim giữ frame cuối, không chạy lại thế giới đêm.
- Chưa có diễn viên lồng tiếng hay animation nhân vật nằm dậy. Phòng, chăn nệm
  theo số người, camera, ánh sáng, SFX và phụ đề kể hành động của cả nhóm.

## Kiểm chứng local

| Bài kiểm | Kết quả / giới hạn |
|---|---|
| `npm run build` | Build Vite thành công |
| `tools/verify-built.mjs` | Bản build thật trên port 5182: opening trước HUD, skip vào game, route/map, không có dev hook; lỗi tải dữ liệu bản đồ hiển thị đúng; 0 lỗi browser |
| `node tools/verify-quest-logic.mjs` | 5 seed deterministic; route, 8 spawn cách nhau ≥0,6 m, cả 3 máy có stock, thuê/đổi trạm/hoàn cọc, snapshot, death/drop/quest, physics/AI |
| `npm run verify:map` | 3 seed; route, collision, props, địa lý OSM và bridge contracts |
| `tools/verify-opening.mjs` | Xem hết 54 giây không tăng đồng hồ game; 7 shot; replay/leave/skip; reduced motion; viewport 375×812, 844×390, 768×1024; hai context PeerJS chờ ready, bỏ ready cũ, người rời không chặn host |
| `tools/verify-gameplay-solo.mjs` | Driver đi 448 m, đạp 2.223 m, mở túi → thử cửa → bến → am → thả đèn; không teleport; touch tương tác/đạp/phanh/nhật ký. AI đóng băng để kiểm route và input, chưa chứng minh độ khó/survival bằng người chơi |
| `tools/verify-gameplay-coop.mjs` | Ba context PeerJS thật; race tiền/thuê, xe client di chuyển, snapshot chữa event rơi, chết/rời mạng đỗ xe và rơi/nhặt lại đồ. Có fixture teleport được liệt kê trong report; không phải toàn bộ vòng co-op đi tự nhiên |
| `tools/verify-dream-endings.mjs` | Không có danger clock trước túi; blackout chỉ sau mở túi; hình hai kết, wet keepsake, natural completion kết thua, không auto replay, frame cuối đứng yên. Dùng host escape/kill fixture; đường thắng riêng được test solo |

Báo cáo/ảnh ignored: `raw/verification/opening/report.json`,
`raw/verification/B-gameplay-solo-report.json`,
`raw/verification/B-gameplay-coop-report.json`, `raw/verification/dream/report.json`.
Kiểm bản build: `raw/verification/production-report.json`.

Checkout được phiên map sửa đồng thời. Browser test chạy bản sao source cố định
tại `raw/verification/opening/snapshot` trên port 5181; asset/dependency dùng
symlink local. Đây là Chromium nhiều context trên một máy, không chứng minh
voice, âm thanh thực nghe, FPS/nhiệt hay kết nối trên điện thoại/hai máy thật.
