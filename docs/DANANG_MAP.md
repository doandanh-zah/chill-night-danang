# Map Đà Nẵng 1:1 — 2026-10-08

> **Cập nhật 09/10/2026 (`codex/map-landmarks`):** bbox mở về bắc tới 16.085° N
> (dải OSM thứ hai, đã duyệt; 4.629 footprint, 2.430 đường); database v2 thêm nhà
> ống infill giả lập (30.663 lô, tách khỏi footprint OSM), Novotel, `buildingParts`
> (thân tháp Trung tâm Hành chính 166,8 m), sửa đường quanh cầu và hai landmark
> Cầu Sông Hàn. `MAP_VERSION` có hậu tố `-db2`. Chi tiết, nguồn và giới hạn:
> [LANDMARKS_HAN.md](LANDMARKS_HAN.md). Các mục “nhà theo footprint thật”,
> “unmapped land là đất trống” bên dưới là trạng thái trước bản cập nhật này.

Nhánh: `codex/danang-real-map`. Chủ dự án đã cho phép tải dữ liệu OSM và chọn
tỷ lệ 1:1. Đây là bản dựng địa lý trung tâm quanh Cầu Rồng để xem local; chưa
deploy. Không xem bản này là bản sao ảnh thực tế của toàn thành phố.

## Dữ liệu và phạm vi

- 2.021 đoạn đường, 4.173 footprint công trình, 122 polygon công viên/đất xanh,
  198 địa danh và 2 footprint bến/cầu đi bộ từ OSM. Bổ sung 1.120 node
  crossing/traffic_signals từ cùng bản gốc đã được cho phép tải, không tải thêm. Bản rút gọn hiện còn có 972 điểm kinh doanh có tên;
  302 tên được gắn với mặt nhà gần nhất trong renderer.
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

Cầu Trần Thị Lý chỉnh lại theo ảnh đêm chụp từ Cầu Rồng: dây phía đông
(22 dây) bám thân trụ từ 55–137 m, rải xuống mặt cầu tới ~255 m; dây phía tây
(2 × 12 dây) chỉ bám phần trên trụ (95–137 m), neo cách chân trụ 85–240 m, để
lộ khoảng tam giác trống giữa trụ và dây như ảnh thật. Trước đây dây quá dày
và neo sát chân trụ nên đọc thành một khối tam giác kín. Màu theo ảnh: dây đỏ,
trụ cam đỏ, đèn xanh trên đỉnh, dải LED trắng xanh mép mặt cầu, đèn đường cam.
Khoảng cách neo đo từ ảnh, không phải bản vẽ kết cấu; ảnh chỉ cho một cảnh màu đỏ,
đèn thật có đổi màu.

Vòng quay Sun Wheel (Asia Park / Sun World) đặt theo OSM `node/12319954780`,
cao 115 m, 64 cabin (cổng thông tin Đà Nẵng). Đường kính vành 100 m và khung
chân chữ A là ước lượng. Mặt vòng quay hướng bắc vì từ Cầu Rồng nó hiện gần như
tròn trong ảnh. Vành đỏ hồng, nan xanh, cabin trắng. Chỉ là scenery ngoài vùng
chơi, không quay, không có collision. Công viên đã ngừng đón khách từ 3/9/2025;
chưa xác minh hiện trạng vòng quay.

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
phải mô phỏng điều khiển giao thông. Biển hiệu dùng tên kinh doanh trong extract OSM, không chọn ngẫu nhiên từ atlas
16 biển cũ. Gắn với công trình gần nhất trong 14 m hoặc chứa điểm; đây là suy luận
địa chỉ/mặt nhà, chưa phải ảnh biển hiệu hay danh sách cơ sở đang hoạt động. Mỗi
nhà chỉ có một mặt tiền kinh doanh; nhà dân có cửa/cửa sổ thay vì biến mọi mặt
thành cửa hàng. Bỏ quảng cáo khoan cắt bê tông/thông cống và số điện thoại lặp
trong texture cửa cuốn. Mặt tiền gần camera có mái hiên, ban công,
lan can và máy lạnh; sửa hướng normal để chi tiết nằm ngoài tường.

### Xe máy, tìm bàn thờ và vật phẩm (cập nhật cùng ngày)

- Xe tay ga mới có thân bo viền, yên, khoảng để chân, lốp và nan bánh, gương,
  pô và đèn tắt. Đây là model procedural, chưa phải model đo theo một dòng xe.
- Tối đa 120 xe. Đỗ song song mặt nhà; kiểm tra cả footprint 0,9 × 2,12 m với
  polygon nhà OSM, bảo tàng, chân APEC và navigation trước khi đặt. Collider dùng
  kích thước toàn xe. Không dùng mỗi tâm ô/radius 0,36 m như trước.
- Vị trí bàn thờ/chỗ trốn cũng được kiểm tra toàn khối và lối tiếp cận với nhà thật.
  Bàn thờ đầu tiên có đường đi khoảng 60 m từ spawn trong các seed đã thử.
- HUD luôn chỉ tới bàn thờ chưa thắp gần nhất **theo đường đi**, hiện số thứ tự,
  bờ sông, phố gần đó và khoảng cách theo lưới. M / nút Bản đồ bật/tắt minimap
  bắc ở trên, vị trí người chơi và lộ trình vòng qua ô nhà/nước. Sau đủ nhang,
  chỉ hướng tới lối thoát ở đầu Rồng. Không đánh dấu vị trí ma.
- 17 vật phẩm seeded (12 nước, 5 bản đồ) trong các seed kiểm tra. Một bản đồ
  cách spawn dưới 24 m. Icon chỉ hiện gần 18 m; nhặt bằng E/nút tương tác.
- Nước dùng ngay, hồi đầy thể lực và hết trạng thái kiệt sức cho người nhặt.
  Mảnh bản đồ đánh dấu cả 6 bàn thờ trên minimap cho cả nhóm trong 90 giây;
  hết hạn vẫn giữ hướng tới mục tiêu gần nhất. Bàn thờ đã thắp chuyển màu.
- Host kiểm tra người còn sống, không trốn, khoảng cách và LOS; chỉ tiêu thụ
  vật phẩm một lần. Client gửi yêu cầu, host phát sự kiện và snapshot sửa lệch
  trạng thái đồ đã nhặt/timer. Không có inventory, bán đồ hay respawn vật phẩm.
- Cầu Sông Hàn: kiểm tra toàn scene khi solo và chơi lại đều có **một** group
  cầu. Hai khung hai bên được nối giằng ngang; trụ xoay đặt tại giữa đoạn nhịp
  trung tâm trong OSM, thay vì giữa toàn bộ đường cầu. Không tìm thấy hai bản sao
  cầu trong scene kiểm tra; chưa có ảnh góc nhìn cụ thể từ chủ dự án để đối chiếu.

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
- Tủ, bàn, xe và cây dùng instancing; xe được giới hạn 120 chiếc.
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
chặn đúng collision; xe/vật phẩm không xuyên footprint nhà,
vật phẩm được sinh đồng nhất và có đường tiếp cận. Route spawn→đầu rồng khoảng 632–652 m
trong các seed được kiểm tra; không coi đó là chiều dài model cầu.

`tools/verify-browser.mjs` dùng Chromium/Playwright: tải title/solo, chụp 11 góc (thêm xe và cận cầu Sông Hàn),
chạy yêu cầu host thắp đủ 6 nhang → power → escape, ghi lỗi console và frame
timing, rồi quay về menu và chơi ván mới để kiểm tra giải phóng/tạo lại World.
`DANANG_QUALITY=low` dùng viewport touch 844×390. Đây là kiểm tra trình
duyệt/emulation, không phải điện thoại thật; objective flow dùng teleport hook,
chưa đo một ván đi bộ tự nhiên 10–20 phút.

`tools/verify-multiplayer.mjs`: hai context độc lập kết nối PeerJS thật, so sánh
map/objective, thao tác nhang từ client và nhận cùng trạng thái trên host/client.
Thử client nhặt nước/bản đồ, chỉ người nhặt nhận hồi stamina, cả nhóm nhận
bản đồ và không thể nhặt lại để kéo dài timer. Cũng thử từ chối client có version
map khác (`danang-3`). Không bật mic/voice.

`tools/browser-gameplay-checks.js` đi khoảng 59 m tới bàn thờ đầu tiên bằng
controller/collision thật (input mô phỏng), kiểm tra route gần nhất, một cầu
Sông Hàn trong scene, nhặt đồ qua interaction thật, từ chối nhặt từ xa/nhặt lặp,
hồi stamina và timer bản đồ hết hạn. Browser test còn bấm M/nút Map thật.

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

Build đã tách database khỏi JavaScript: main bundle khoảng 1,01 MB / gzip 280 KB,
so với bản trước 2,44 MB / gzip 541 KB. JSON khoảng 1,76 MB vẫn tải riêng trước
boot; đây là giảm JavaScript phải parse, không phải giảm toàn bộ dung lượng tải.
Chưa chia chunk theo khu phố hoặc chuyển tải dữ liệu ra sau title.

Kết quả 2026-10-08: build + 3 seed map + high/low solo/replay + hai context PeerJS
và bản preview production local. Frame timing high/low ở Chromium headless được
ghi trong JSON (median khoảng 16,7 ms, khoảng 60 FPS); không so sánh trực tiếp
với con số 30 FPS của lượt trước vì không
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

Output: `public/assets/data/danang-map.json`, ODbL 1.0. Từ v2, bước cuối chạy
`tools/infill.mjs` (deterministic, không mạng) để sinh `infill.rows`; mảng
`buildings` vẫn chỉ chứa OSM. Kiểm tra hình học: `node tools/verify-visual-infill.mjs`. Game tải database local
này; không gọi OSM khi chơi. Database được tải trực tiếp trong How-to, có ghi công
liên tục ở góc màn hình, đầy đủ ở CREDITS.md. Giữ CC BY 4.0 của model Cầu Rồng.
Không tải thêm model 3D, không sửa bản gốc `raw/cau-rong/`, chưa deploy production.


## Checkpoint visual A sau `296f569`

Không đổi extract OSM/địa lý/tỷ lệ/version. Ánh hắt/fog/VHS mới, chi tiết mặt
tiền theo footprint và model am/đồ thờ đã gắn vào World. Bóng ma ngoại vi là
visual riêng người nhìn, không đổi navigation/ma thật/quest. Miếu lớn có contract
riêng nhưng chưa đặt vào map. Hồ sơ hiện hành và giới hạn tích hợp:
[A_CHECKPOINT.md](A_CHECKPOINT.md), [A_VISUAL_EVIDENCE.md](A_VISUAL_EVIDENCE.md),
[A_SHRINES.md](A_SHRINES.md), [A_AUDIO.md](A_AUDIO.md).
