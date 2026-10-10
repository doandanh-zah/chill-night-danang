# Gameplay giấc mơ — tạm bỏ cinematic

10/10/2026 · `gameplay-7-dream-direct`. Tích hợp trên `main` tại `25adb9b` (giữ cả công viên và các bản sửa landmark mới).

## Hành vi hiện tại

- Loading → gameplay ngay trước mặt tiền nhà số 17. Không có video, opening,
  cutscene kết hoặc nút skip. Bối cảnh tiếng gọi 02:17 nằm trong feed/nhật ký VI/EN.
- Túi ở mép sông, cách nhà khoảng 100–116 m trong 5 seed kiểm. Mở túi mới gây
  blackout và bắt đầu grace 30 giây. Chưa mở túi thì đồng hồ nguy hiểm bằng 0.
- Quay về thử cửa khóa (giữ 1,2 s), thấy tiếng chính nhóm vẫn ở trong nhà; vé đò
  dẫn đến bến bờ Đông. Vẫn giữ khám 2–4 nhà, chìa/đồ rơi, ghép thư, giữ dây chuông
  đồng thời và các luật scaling/quorum đã có trên main.
- Mỗi người mang 10.000đ vào ví chung. Không có tiền rải ngoài phố/cạnh máy.
  Ba máy nước có stock riêng, giá 5.000đ; ba trạm/12 xe tương tác thật trên hai bờ.
  Thuê 10.000đ, trả trạm còn chỗ hoàn 5.000đ. Đi bộ vẫn hoàn thành được.
- Kết thắng: chữ kể tỉnh lúc 06:12, cả nhóm được cứu, kẹp tóc ướt còn trên gối.
  Kết thua: tỉnh 02:17, ngủ tiếp, tiếng gọi lặp lại. Hiện bảng kết quả ngay;
  không tự khởi động ván mới. Thống kê tách người trụ tới nghi lễ cuối.
- Ready/go gắn seed và roster; chỉ bắt đầu khi tất cả dựng xong Game. Menu/replay
  dọn input và chặn callback vòng cũ; round kết thúc đứng yên phía sau bảng kết.

## Ranh giới tích hợp

Giữ TURN `/api/ice`, Android/download, foreground audio/voice, đồ họa và collision,
steering, khám nội thất hiện có trên main. Không chép nguyên checkout cũ đè main.
Giữ công viên, phố đi bộ và các landmark đã merge trên main; không gộp WIP
chưa commit từ checkout chung. Source cinematic cũ
vẫn giữ trong checkout làm việc ban đầu để có thể tiếp tục sau; không được import,
đóng gói hoặc đưa vào commit gameplay này.

Các conflict với phần nội thất được ghép theo contract hiện hành:
`arrive → home → bike → search → interiors → assemble → vigil → shrine → call → release → dawn`.
Snapshot giữ playerCount/evidenceBudget/keys/rooms/vigil và thêm dreamAt/stock máy;
version mới chặn peer cũ không có schema này.

## Kiểm chứng

- `npm run build`: build production, không có dependency cinematic.
- `node tools/verify-quest-logic.mjs`: 5 seed, route/clearance, 8 spawn tách nhau,
  ví/stock máy, đổi trạm hoàn xe, snapshot/death/drop; giữ full interior/scaling,
  budget và quorum tests của main.
- `npm run verify:map`: 3 seed, OSM/bridge/quest và collision/doorway contracts.
- `node tools/verify-dream-direct.mjs`: vào thẳng game, không có video/opening UI,
  blackout/home/amenities, kết bằng chữ, replay/menu. Host escape/kill và vị trí
  setup là fixture, được liệt kê trong report.
- `node tools/verify-gameplay-solo.mjs`: đi bộ/đạp xe xuyên chuỗi nhiệm vụ thật,
  qua các phòng/cửa, ghép thư, giữ dây, thả đèn; touch và nhật ký. AI đóng băng
  để test route/input, không chứng minh cân bằng sống sót bằng người chơi.
- `node tools/verify-gameplay-coop.mjs`: ba context PeerJS thật, tiền/stock/xe,
  snapshot tự sửa, chết/rời mạng rơi đồ; setup teleport ghi trong report.
- `node tools/verify-built.mjs`: bản build local, baked map/route UI, không dev
  hook, không cinematic UI và lỗi tải map hiển thị đúng.

Báo cáo/ảnh nằm trong `raw/verification/` (ignored) của worktree tích hợp,
bao gồm `dream-direct/report.json`, `B-gameplay-solo-report.json`,
`B-gameplay-coop-report.json`, `production-report.json`.
Browser chạy Chromium trên một máy; chưa chứng minh voice, nhiệt/FPS hoặc
kết nối qua điện thoại/hai máy thật. Playtest độ khó vẫn cần người chơi thật.
