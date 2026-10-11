# Đường và nhà bao quanh khối phố — 11/10/2026

Yêu cầu: nhà dựng khăng khít dọc viền các mặt bằng, vẫn chừa lề đường.
Phạm vi là hình học đường/vỉa hè, footprint và mặt tiền; giữ các thay đổi gameplay,
truyện, cầu Rồng và ánh sáng đang có trong checkout chung `codex/party-scaling`.
Phần dưới ghi bằng chứng ban đầu ở checkout chung. Phần tích hợp main ở cuối
được kiểm lại riêng trên bản đồ phía Bắc/nội thất/mặt tiền hiện hành.

## Cách dựng mới

- Ghép các tuyến OSM thành mặt đường liên tục, có nối góc và bịt đầu đoạn. Vỉa hè
  là phần ngoài mặt đường, rộng 3 m; bó vỉa chạy theo biên mặt đường đã ghép,
  không cắt ngang miệng giao lộ. UV theo tọa độ thế giới để texture không khởi
  động lại ở mỗi đoạn. Lát vỉa hè được cắt tại hành lang cầu; footway qua cầu
  tiếp tục dùng vạch qua đường theo cao độ cầu.
- Trừ lòng đường + khoảng lùi 3,25 m khỏi nhà OSM bằng phép cắt đa giác, thay
  cách đẩy từng đỉnh. Những mảnh còn lại đủ diện tích dùng chung cho render,
  va chạm, tầm nhìn và đặt đồ. Giữ APEC/bảo tàng theo mô hình chuyên biệt.
- Dùng mạng đường chia khối đất, lấy dải sâu 12 m dọc viền phía trong. Loại
  sông, công viên, lối đi, đất công trình công cộng, bảo tàng và hành lang cầu;
  khối đất giáp sông được giữ mở để bảo vệ công viên/lối đi ven sông.
- Chia dải mặt tiền thành nhà rộng khoảng 7 m, không có khoảng hở ngẫu nhiên.
  Cắt từng nhà theo ranh lô và footprint đã có; gộp khe nhỏ/góc nhọn vào nhà
  bên cạnh. Giữ sân trong. Chiều cao bổ sung 3–5 tầng là ước lượng có chủ đích.
- Tường chung được xử lý cả khi cạnh bị chia nhỏ và hai nhà khác chiều cao:
  bỏ phần bị che, giữ tường trên mái nhà thấp. Nhà bổ sung tập trung cửa/chi
  tiết ở mặt phố, dùng chung chunk/LOD để hạn chế chi phí dựng hình.

`public/assets/data/danang-map.json` gốc không thay đổi. Layout dẫn xuất nằm ở
`public/assets/data/danang-streets.json`, kèm hash nguồn và hash layout.
`MAP_VERSION` chứa hash mới để peer cũ không dùng collision khác. Phép cắt đa
giác chạy **offline**, không chạy mỗi frame hoặc mỗi lần tạo round.

## Tái tạo và kiểm tra

```sh
npm run bake:streets
npm run verify:streets
npm run verify:map
node tools/verify-quest-logic.mjs
npm run build
```

Visual: chạy Vite, rồi `node tools/verify-visual-streets.mjs`. Cấu hình Playwright/Chromium theo `docs/DANANG_MAP.md`, qua
`DANANG_URL`, `PLAYWRIGHT_MODULE`, `DANANG_CHROMIUM`; script dùng seed 48271,
time 12, cùng camera cho High/Low. `STREETS_PHASE=before` ghi baseline.
Lượt chơi đầy đủ dùng `tools/verify-gameplay-solo.mjs` (ma đóng băng được ghi
rõ trong driver), desktop và viewport cảm ứng. Production smoke dùng
`tools/verify-built.mjs` với URL preview.

Bằng chứng local nằm trong `raw/verification/streets-before/` và
`raw/verification/streets-after/`: ảnh cùng camera, report số tam giác/draw call,
kiểm tra hình học và sơ đồ footprint. Thư mục raw được gitignore.

## Giới hạn

Đường giữ tọa độ OSM và tỷ lệ 1:1; chiều rộng thiếu tag vẫn là ước lượng từ
pipeline cũ. Nhà bổ sung là bố trí procedural để hoàn thiện khối phố, không
phải bản đo từng nhà thật. Không lấp công viên, khoảng sân công trình công cộng,
lối đi hoặc mọi khoảng trống ở sâu giữa lô. Một số khe không đủ kích thước xây
vẫn được giữ. Mật độ hình học tăng; headless Chromium không chứng minh FPS,
nhiệt hoặc trải nghiệm trên điện thoại thật.

## Kiểm chứng trước tích hợp main

Layout `f6ad839a3605…`: 308 khối đất phù hợp, 6.636 nhà bổ sung, lấp 95,06%
**diện tích dải mặt tiền còn có thể xây** (không phải 95% diện tích toàn bản đồ).
Lề đo từ tim các đoạn đường OSM sau khi trừ nửa bề rộng còn tối thiểu 3,094 m;
nhà bổ sung không chiếm vùng lòng đường + vỉa hè 3 m. Kiểm tra 277 điểm trong
nhà và 178 điểm đi bộ trên vỉa hè. Phép cắt dùng lưới 1 mm; các tiếp giáp với
footprint cũ có tổng sai số diện tích ~1,03 m² trên 448.404 m², bề rộng trung
bình của mảnh sai số lớn nhất ~1,2 mm.

`verify:map` qua ba
seed; `verify-quest-logic` qua năm seed, vị trí nhiệm vụ/xe/8 spawn, reducer và
snapshot. Visual High/Low qua năm camera cùng seed/time, không lỗi JavaScript
hoặc shader. Lượt scripted seed 48271 hoàn tất dawn: đi bộ 384 m, đạp xe 2.235 m,
không crash/teleport; ma đóng băng. Driver có thêm hai waypoint chạy thật qua
hết dốc Đông rồi rẽ về bến: điều khiển nhìn trước 12 m cũ từng cắt góc vào lan
can và lượn vòng. Đây là thay đổi **harness kiểm thử**, không đổi physics hoặc AI.

Số tam giác tại góc cao bờ Tây: High 462.689 → 655.042, Low 437.529 → 600.152;
đây là số lệnh dựng hình của toàn bộ postprocess, không phải phép đo FPS/GPU.
Mật độ tăng có chi phí thật. Phép cắt không có trong bundle runtime; vẫn dùng
chunk/LOD và bỏ phần tường chung bị che. Chưa xác nhận nhiệt/FPS điện thoại thật.

Kiểm tra từng cặp nhà phát hiện và sửa 4 footprint ở góc lô sau bước gộp khe;
2 mảnh trùng không còn được dựng. Tổng residual giữa hàng xóm ~1,88 m²,
bề rộng tối đa ~1 mm trên lưới cắt 1 mm; không còn phần chồng có bề rộng sử dụng.
Production smoke đã tải layout mới, mở solo/HUD/bản đồ, không có dev hook/lỗi JS;
503 của bản đồ gốc hoặc layout đều hiển thị lỗi boot đúng.

Lượt desktop/touch tiêu chuẩn trên layout cuối cũng đã qua: đi bộ 561 m,
đạp xe 2.339 m, hoàn tất “TRỜI ĐÃ SÁNG”, không crash/bump/teleport. Viewport
cảm ứng dùng sự kiện touch thật để giữ tương tác, thuê/lên xe, đi 9 m, phanh về 0
và mở nhật ký; không lỗi JavaScript. Ma đóng băng trong route scripted, không
phải lượt sinh tồn với người thật. Báo cáo: `raw/verification/B-gameplay-solo-report.json`.


## Bản tích hợp main — kết quả cuối

Tích hợp trên `main` `2258024`, trong worktree `codex/streets-perimeter`.
Giữ database gốc gồm 4.629 footprint OSM, phần bản đồ phía Bắc, Novotel/
Trung tâm Hành chính/M Landmark và các cầu nhỏ hiện hành. Giữ atlas mặt tiền
nhà ống, nội thất bắt buộc, ghép thư/dây chuông, lifecycle round, TURN, Android,
voice và nhạc của main. Không đưa WIP gameplay/cinematic của checkout chung
vào lần merge này.

Layout cuối: `883bdd56fb9ab6f3dc0cd801f1c903dfff11c992dc170adc7d2febeb89f11502`.
Nguồn: `696160cf03feb1478fae96de0da8e5a3dc3d292b8ad3d074b775d0c4a3e877bb`.
`MAP_VERSION`: `danang-4-696160cf03fe-883bdd56fb9a`.
Sau cắt còn 4.604 mảnh nhà OSM; thêm 6.636 nhà trong 308 khối phố,
giữ 23.020 nhà cảnh nền cũ hoàn toàn bên ngoài vùng bake. Tổng 34.260 ID
độc nhất. Hai phần hợp lệ của relation OSM `16552436` giữ đủ hình khối;
phần thứ hai có ID component riêng và giữ `sourceId` để truy nguồn.

Dải mặt tiền xây được phủ 95,0617%; lề tối thiểu 3,094 m. Kiểm 305 điểm
va chạm nhà và 188 điểm đi bộ trên vỉa hè. Tổng residual với OSM/đất mở
~0,724 m², giữa hàng xóm ~0,380 m²; bề rộng trung bình lớn nhất khoảng 1 mm.
Bước làm sạch đa giác ở ngưỡng 2 mm loại nhánh đi-về có diện tích gần bằng 0:
trước sửa, một nhánh như vậy tạo vách va chạm trước cửa nhà phía Tây.
Regression kiểm lối vào vật lý trên seed 42 và 48271 đã qua.

Lưới tìm đường 4 m còn có thể nối hai tâm ô mở xuyên qua một footprint hẹp.
`Level.navigationEdge` nay kiểm giao đoạn nối với footprint thật; cache danh
sách solid cản để không lặp phép hình học mỗi lần BFS, và tôn trọng solid
đã tắt khi mở nội thất. Không thay physics xe hoặc người. Driver kiểm thử
bám cửa phòng trước khi rẽ và dùng phép gói góc xe hiện hành; thêm waypoint
đi hết dốc Đông trước khi quay về bến, không teleport.

Kiểm chứng trên bản tích hợp cuối:

- `npm run bake:streets`, `verify:streets`, `verify:map` (3 seed),
  `verify-quest-logic` (5 seed + nội thất), audit 23.020 nhà cảnh nền đều PASS.
- `npm run build` PASS. Bundle JS 1.209,44 kB / gzip 349,61 kB; còn cảnh báo
  kích thước chunk vượt ngưỡng 1.200 kB của dự án.
- 10 ảnh phố/khối nhà High/Low và 66 ảnh địa danh/plan/ánh sáng chẩn đoán PASS,
  không lỗi JS/shader. Cả ba kiểu descriptor cửa nhà vẫn tạo đủ cửa ở High/Low;
  chiều cao/vị trí các tháp hiện hành giữ đúng contract.
- Solo desktop seed 42 hoàn tất “TRỜI ĐÃ SÁNG”: đi bộ 565 m, đạp xe 6.702 m,
  không crash/bump/teleport/recovery. Đã đi vật lý qua các cửa nhà bắt buộc,
  tìm bằng chứng, ghép thư, giữ dây chuông và hoàn tất nghi lễ. Ma đóng băng
  trong harness; đây không phải lượt sinh tồn do người thật chơi.
- Viewport cảm ứng dùng sự kiện touch thật: giữ tương tác, thuê xe, joystick
  đi 8,2 m, phanh về ~0, xuống xe và mở nhật ký; không lỗi JS.
- Production smoke tải cả hai JSON, vào solo/HUD/bản đồ, không có dev hook;
  lỗi 503 ở mỗi JSON đều hiện lỗi boot đúng. Chưa phát hành APK mới hoặc
  kiểm FPS/nhiệt/voice trên thiết bị thật trong lần merge này.

Báo cáo nằm ở `raw/verification/streets-after/`, `landmarks-after/`,
`B-gameplay-solo-report.json` và `production-report.json` trong worktree tích hợp.
