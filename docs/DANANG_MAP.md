# Map Đà Nẵng 1:1 — 2026-10-08

Nhánh: `codex/danang-real-map`. Chủ dự án đã cho phép tải dữ liệu OSM và chọn
tỷ lệ 1:1. Đây là bản dựng địa lý trung tâm quanh Cầu Rồng để xem local; chưa
deploy. Không xem bản này là bản sao ảnh thực tế của toàn thành phố.

## Dữ liệu và phạm vi

- 2.021 đoạn đường, 4.173 footprint công trình, 122 polygon công viên/đất xanh,
  198 địa danh và 2 footprint bến/cầu đi bộ từ OSM. Bổ sung 1.120 node
  crossing/traffic_signals từ cùng bản gốc đã được cho phép tải, không tải thêm.
- Bbox khảo sát: 108.216–108.241°E, 16.044–16.077°N. Đường bao sông Hàn lấy thêm
  toàn bộ relation 1891359, gồm 7 đảo/lỗ polygon; không khép đường bờ bằng tọa độ đoán.
- Tọa độ đổi sang mét: x hướng đông, z hướng nam. Tâm tham chiếu
  16.0611°N, 108.22735°E → (800,600). Làm tròn dữ liệu xuất tới 0,1 m.
- Khu vực đi bộ 1.600 × 1.200 m, lưới điều hướng/collision 4 m. Cảnh quan,
  sông và hai cầu phụ tiếp tục bên ngoài khu vực đi bộ.
- Nguồn: [OSM API](https://api.openstreetmap.org/api/0.6/map?bbox=108.216,16.044,108.241,16.077)
  và [relation sông Hàn](https://www.openstreetmap.org/relation/1891359).
  Metadata và SHA-256 bản gốc nằm trong JSON xuất.

Overpass trả lỗi 406/500/504 trong phiên này. API OSM chính thức dùng được sau
khi giải quyết lỗi DNS bằng tra cứu DNS-over-HTTPS rồi giữ nguyên hostname/TLS
khi kết nối. Không đổi DNS hệ thống. Không dùng Google Maps hoặc ảnh có bản quyền
làm texture.

## Thay đổi trong game

### Địa lý

`src/map-data.js` tải JSON local một lần; `src/geography.js` đọc database này và tính trục các cầu từ các carriageway OSM.
Sông có đường bờ cong, các đảo và bến; phố theo tuyến đường thật, nhà theo
footprint thật. Nhà được gom geometry thành chunk 200 m, chi tiết mặt tiền chỉ
hiện gần camera. Bỏ skyline các tháp ngẫu nhiên và hai hàng sprite giả cầu.

Từ dữ liệu này: sông tại trục Cầu Rồng rộng khoảng 566 m; Cầu Sông Hàn cách
khoảng 1,2 km về bắc, Cầu Trần Thị Lý khoảng 1,2 km về nam. Cá Chép Hóa Rồng
và bến Tình Yêu đều ở phía bắc đầu cầu đông. Footprint bến chứa đúng điểm tượng
OSM; không còn đặt tượng trên ô nước.

### Cầu Rồng và cao độ

- `k = kz = 1`: giữ kích thước model gốc, không ép bề ngang.
- Model gốc dài khoảng 593 m; deck profile dài 590 m. Công trình thực tế được
  [WSP mô tả dài 666 m](https://www.wsp.com/en-gb/projects/fire-breathing-dragon-bridge-vietnam).
  Chưa có model đầy đủ 666 m; không kéo giãn con rồng để làm giả đủ chiều dài.
- Căn giữa phần model trên đoạn sông đo từ OSM, xoay theo trục đường. Hai đoạn
  tiếp cận bổ sung nối profile model tới các đầu đường OSM. Tổng đoạn từ hai
  đầu đường trong extract khoảng 760,8 m, gồm đường tiếp cận; không đồng nhất
  con số này với chiều dài kết cấu cầu.
- Giữ profile CAD, đặt đầu deck phía tây bằng cao độ đường của game. Đây là
  quy ước cao độ chơi, chưa phải khảo sát cao độ địa hình thực tế.
- Player, ghost, remote player, camera spectator/attract, điểm sáng, vật thể
  và âm thanh dùng chung `heightAt`.
- Fog được giảm theo quy mô kilometre, far plane tăng để thấy hai cầu và Sơn Trà.
- Hướng phun lửa và vị trí miệng lấy theo model đã xoay.

### Hai cầu phụ và cảnh phố

Cầu Sông Hàn được sửa thành hai khung thép trên trụ xoay trung tâm, dây văng
về hai phía và khe nhịp xoay tổng 122,7 m; bề rộng 12,9 m. Cầu Trần Thị Lý dùng
trụ cao 145 m nghiêng 12° về tây, bề rộng 35,5 m, dây phía đông một mặt phẳng
giữa và phía tây hai mặt phẳng. Đối chiếu mô tả của cổng thông tin Đà Nẵng:
[Cầu Sông Hàn](https://cttdt.danangportal.gov.vn/vi/web/dng/w/cau-song-han-niem-tu-hao-cua-nguoi-dan-da-nang-i),
[Cầu Trần Thị Lý](https://cttdt.danangportal.gov.vn/vi/web/dng/w/cau-tran-thi-ly-canh-buom-cang-gio-ra-bien-lon-i).
Chúng vẫn là scenery procedural, chưa có chuyển động xoay hoặc hồ sơ kết cấu.
Có hình khối Cầu Nguyễn Văn Trỗi bên cạnh. Sơn Trà là silhouette ước lượng theo
hướng GPS, chưa dùng dữ liệu địa hình DEM.

Mái APEC dùng đường bao OSM, khung thép lưới chéo cong và bốn chân đỡ. Đi được
bên dưới; collision chỉ chặn chân đỡ thay vì biến toàn mái thành nhà đặc.
Đối chiếu hình ảnh [nhà thầu HGPT](https://hgpt.vn/ket-cau-thep-mai-vom-apec-diem-nhan-khong-gian-kien-truc-phia-tay-cau-rong/).
Độ cong, cao độ, vị trí chân và sân được ước lượng; sân đang ở một tầng để giữ
điều hướng hiện tại. Bảo tàng Chăm có ba khối chữ U, tường vàng, mái ngói, cửa
xanh và biển riêng, theo mô tả
[cổng thông tin thành phố](https://cttdt.danangportal.gov.vn/vi/web/dng/w/bao-tang-dieu-khac-cham-luu-giu-ca-mot-qua-khu-vang-son-i).
Kích thước/phòng là khối dựng ước lượng; rendering và collision dùng chung dữ liệu.

Cá Chép Hóa Rồng thay bằng tượng procedural có vảy, đầu, sừng cong, râu, vây,
bệ và dòng nước hướng ra sông. Tọa độ lấy từ OSM, hình điêu khắc chưa đo đạc.
Bờ kè/lan can theo đường bao sông; bến Tình Yêu có đèn trái tim trên footprint OSM.
Phố có carriageway, vỉa hè, kerb, vạch đường và biển tên phố xoay theo tuyến đường.
Thêm 136 vạch qua đường và 23 cột đèn tín hiệu trong khu vực chơi, dựa trên node
OSM lọc theo đường xe chạy. Bề rộng/vị trí cột bên đường là suy luận; đây chưa
phải mô phỏng điều khiển giao thông. Mặt tiền gần camera có mái hiên, ban công,
lan can và máy lạnh; sửa hướng normal để chi tiết nằm ngoài tường.

### Âm thanh

- Bỏ ba oscillator cao tần giả tiếng dế (3,9 / 4,3 / 4,75 kHz), có âm giống
  chuông điện thoại kéo dài. Không còn chuông lặp báo vị trí bàn thờ/cửa thoát.
- Chuông chỉ xác nhận sự kiện, giảm âm lượng và reverb; giữ bước chân, tiếng ma,
  nhịp tim và cảnh báo truy đuổi.
- **Cài đặt → Âm nền / Ambience** điều chỉnh riêng gió, sông và âm trầm liên tục,
  mặc định 60%; có thể tắt hẳn mà vẫn nghe cảnh báo truy đuổi. Cài đặt được lưu.
- Sửa âm nền không bật lại khi chơi ván tiếp theo; tái sử dụng graph Web Audio.

### Gameplay và tải xử lý

- Địa lý cố định; seed điều khiển 6 bàn thờ, 50 chỗ trốn, đồ phố và mất điện.
- Chỉ chọn objective/chỗ trốn trong component đi được từ cầu; 3 bàn thờ mỗi bờ.
- Ghost chỉ chọn ô đi được. Giữ khoảng cách xuất hiện tối đa 180 m, roaming
  trong khu lân cận, tránh xuất hiện/đi lang thang cách người chơi nhiều kilometre.
- Tủ, bàn, xe và cây dùng instancing; xe được giới hạn 320 chiếc.
- Lightmap có cao độ nền trong kênh alpha. Chỉ cập nhật nguồn sáng và lân cận,
  15 Hz; texture nước vẫn cập nhật từng frame. Drain lights chọn đúng các ô có đèn.
- Hủy World giải phóng geometry/material/texture do World tạo, giữ geometry
  model cầu và texture dùng chung để chơi ván tiếp theo.
- Hello/lobby/start kiểm tra `MAP_VERSION`. Host đợi mọi peer ready; bỏ cơ chế
  tự phát `go` sau 12 giây khi có máy chưa dựng xong cảnh.

## Độ giống thực tế còn thiếu

1. **4.139/4.173 công trình thiếu chiều cao:** 26 có `building:levels`, 8 có
   `height`; phần còn lại dùng ước lượng. Màu sơn, cửa, biển quán và mặt tiền
   procedural; không phải đúng từng địa chỉ thật.
2. Bề rộng đường không có tag dùng suy luận từ loại đường/làn xe. Vỉa hè, loại
   cột đèn, cây và mặt tiền chưa đo từng địa chỉ. Chưa có mô hình riêng cho mọi
   địa danh (ví dụ nhà thờ Con Gà, chợ Hàn, vòng quay phía nam).
3. Collision là raster 4 m, có sai số tại mép footprint và lối rất hẹp. Chưa có
   điều hướng nhiều tầng cho đường chạy dưới cầu. Cao độ bank và approach là
   quy ước để game hoạt động, không phải DEM.
4. APEC, bảo tàng, hai cầu phụ và tượng cá chép đã có kiến trúc riêng nhưng là
   hình dựng procedural. Độ cong/chiều cao mái APEC, khối phòng bảo tàng, chi tiết
   tượng và kết cấu cầu vẫn cần bản vẽ/model đo đạc để đạt đúng kiến trúc. Sơn Trà
   vẫn là ba khối núi đơn giản. Không gọi bản hiện tại là giống hệt ảnh thực tế.
5. Chưa thử điện thoại thật, hai thiết bị thật hoặc voice/NAT. Timing Chromium
   headless là bằng chứng máy test, không đảm bảo FPS trên điện thoại hay laptop khác.

## Chạy và kiểm chứng

```sh
npm run dev -- --port 5179 --strictPort
npm run verify:map
npm run build
# Bản build local, dùng với tools/verify-built.mjs:
npm run preview -- --port 5181 --strictPort
```

`tools/verify-map.mjs` kiểm tra 3 seed: determinism, 6 bàn thờ có đường đi,
50 lối thoát chỗ trốn không kẹt, hai carriageway nối qua toàn bộ profile/ramp,
ghost xuất hiện/roam trên đất đi được; mái APEC mở, chân đỡ/phòng bảo tàng
chặn đúng collision. Route spawn→đầu rồng khoảng 632–652 m
trong các seed được kiểm tra; không coi đó là chiều dài model cầu.

`tools/verify-browser.mjs` dùng Chromium/Playwright: tải title/solo, chụp 9 góc (gồm APEC, bảo tàng, tượng và mặt phố),
chạy yêu cầu host thắp đủ 6 nhang → power → escape, ghi lỗi console và frame
timing, rồi quay về menu và chơi ván mới để kiểm tra giải phóng/tạo lại World.
`DANANG_QUALITY=low` dùng viewport touch 844×390. Đây là kiểm tra trình
duyệt/emulation, không phải điện thoại thật; objective flow dùng teleport hook,
chưa đo một ván đi bộ tự nhiên 10–20 phút.

`tools/verify-multiplayer.mjs`: hai context độc lập kết nối PeerJS thật, so sánh
map/objective, thao tác nhang từ client và nhận cùng trạng thái trên host/client.
Cũng thử từ chối client có version map khác. Không bật mic/voice.

`tools/browser-audio-checks.js` dùng OfflineAudioContext render graph thật: dải
âm cao cũ không còn tone liên tục, mute âm nền ra silence, chase vẫn nghe được,
stop/start bật lại âm nền. Gọi `Game.updateAudio` qua 240 giây mô phỏng gần bàn
thờ/cửa thoát để xác nhận không có bell lặp. Không thay thế việc nghe trực tiếp
trên loa/tai nghe của chủ dự án.

`tools/verify-built.mjs` kiểm tra bản build qua preview local: JSON riêng tải 200,
title/solo hiện đúng, không có dev hook; giả lập JSON lỗi 503 có thông báo tải lại.

Các script browser cần Playwright; nếu dùng runtime bundled, đặt
`PLAYWRIGHT_MODULE` trỏ tới `playwright/index.mjs` và `DANANG_CHROMIUM` trỏ tới
Chromium đã cài. Có thể đặt `DANANG_URL` để chọn server; `verify-built.mjs` mặc định preview
ở port 5181, hai script khác mặc định dev ở port 5179. Evidence local trong
`raw/verification/` gồm PNG và JSON; không đưa vào bản deploy.

Build đã tách database khỏi JavaScript: main bundle khoảng 995 KB / gzip 273 KB,
so với bản trước 2,44 MB / gzip 541 KB. JSON khoảng 1,68 MB vẫn tải riêng trước
boot; đây là giảm JavaScript phải parse, không phải giảm toàn bộ dung lượng tải.
Chưa chia chunk theo khu phố hoặc chuyển tải dữ liệu ra sau title.

Kết quả 2026-10-08: build + 3 seed map + high/low solo/replay + hai context PeerJS
và bản preview production local. Frame timing high/low ở Chromium headless được
ghi trong JSON (hai lượt cuối median 16,7 ms, khoảng 60 FPS; p95 high 18,2 ms,
low 18,4 ms); không so sánh trực tiếp với con số 30 FPS của lượt trước vì không
có benchmark cố định, cùng seed/camera/môi trường.

## Tái tạo dữ liệu và giấy phép

```sh
# Không truy cập mạng, dùng đúng bản gốc local:
node tools/fetch-danang.mjs --offline

# Lấy lại từ API OSM chính thức (chỉ khi được chủ dự án cho phép):
node tools/fetch-danang.mjs --api

# Hoặc Overpass; DANANG_OVERPASS_URL chọn endpoint khác:
node tools/fetch-danang.mjs
```

Output: `public/assets/data/danang-map.json`, ODbL 1.0. Game tải database local
này; không gọi OSM khi chơi. Database được tải trực tiếp trong How-to, có ghi công
liên tục ở góc màn hình, đầy đủ ở CREDITS.md. Giữ CC BY 4.0 của model Cầu Rồng.
Không tải thêm model 3D, không sửa bản gốc `raw/cau-rong/`, chưa deploy production.
