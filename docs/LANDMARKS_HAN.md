# Khu Cầu Sông Hàn, mật độ nhà và sửa đường — 09/10/2026

Branch `codex/map-landmarks` (từ `origin/main` `3a77510`). Phạm vi: `city.js`,
`frontages.js`, `landmarks.js`, `landmark-data.js`, `sky.js`, `textures.js`,
pipeline OSM (`tools/fetch-danang.mjs`, `tools/infill.mjs`, `src/map-data.js`,
`MAP_VERSION` trong `src/geography.js`) và database. Không sửa `level.js`,
`game.js`, `quest*.js`. Không tải asset/dữ liệu mới: mọi thứ lấy từ bản OSM
`raw/danang-osm.json` đã được phép tải ngày 08/10/2026.

## 1. Hai tòa nhà chủ dự án nhắc tới

### Tòa “bắp ngô” = Trung tâm Hành chính TP Đà Nẵng

| Mục | Giá trị | Nguồn |
|---|---|---|
| Tên | Trung tâm Hành chính Thành phố Đà Nẵng, 24 Trần Phú | OSM [way/295178275](https://www.openstreetmap.org/way/295178275) (`amenity=townhall`) |
| Thân tháp | OSM [way/1101626174](https://www.openstreetmap.org/way/1101626174), `building:part`, `height=166.8`, `building:levels=34` | OSM |
| Chiều cao, tầng | 166,8 m; 34 tầng nổi + 2 tầng hầm | [Viettimes](https://viettimes.vn/bo-xay-dung-yeu-cau-da-nang-bao-cao-ve-trung-tam-hanh-chinh-tap-trung-post36098.html), [PLO/Tuổi Trẻ](https://tuoitre.vn/plo/khanh-thanh-toa-nha-trung-tam-hanh-chinh-cao-nhat-mien-trung-tay-nguyen-post297643.html); [giaoduc.net.vn](https://giaoduc.net.vn/gdvn-post149618.gd) cũng 166,8 m |
| Hình khối | “hình dáng của ngọn hải đăng”, đế như con thuyền; 4 phần: ngầm, đế, thân, đỉnh; **đỉnh tháp kết cấu thép phủ kính** | Viettimes, PLO |
| Tọa độ (tâm thân tháp) | 16.076979 N, 108.222916 E → game (325,7 ; −1.167,7) | Tính từ OSM |
| Vị trí so với khu chơi | 1.168 m phía bắc mép bắc khu đi bộ (z = 0) | Tính từ OSM |

Biệt danh “bắp ngô”: **chưa tìm được nguồn chính thức** dùng tên này; bài báo
mô tả là “ngọn hải đăng”. Xác định tòa này dựa trên: tên OSM, cao nhất khu sông
Hàn (166,8 m), thân tròn ~40 m kính dày ô sáng, gần đầu tây Cầu Sông Hàn — khớp
mô tả của chủ dự án. Nếu chủ dự án muốn chỉ tòa khác, báo lại tên/địa chỉ.

Chủ dự án gửi 2 ảnh tham chiếu ngày 09/10/2026 (ảnh đêm từ bờ đông qua sông Hàn;
ảnh ngày tháp hành chính cạnh Novotel). Ảnh xác nhận dáng “bắp ngô” là **một khối
kính liền**, phình nhẹ phía dưới rồi thon dần thành đỉnh nhọn hơi lệch về phía bắc,
có các gân trắng cong theo thân; ban đêm kính tối, ít ô sáng.

Model (`landmarks.js::buildHanTowers`): đế đùn từ outline OSM; thân là loft liên
tục từ mặt bằng `building:part`, đỉnh đúng 166,8 m. **Ước lượng theo ảnh, không
có bản vẽ:** chiều cao đế 17 m; profile rộng nhất ~42 % chiều cao, ~73 % bề rộng ở
80 %, ~43 % ở 92 %, đỉnh nhọn; độ lệch đỉnh 0,22 bán kính; 4 gân trắng và kính
xanh tối (`adminGlassTexture`).

### Tòa chiếu cờ = Courtyard by Marriott Danang Han River

| Mục | Giá trị | Nguồn |
|---|---|---|
| Tên, địa chỉ | Courtyard by Marriott Danang Han River, 58 Bạch Đằng | OSM [way/754677605](https://www.openstreetmap.org/way/754677605); [A79](https://a79.vn/du-an-a79/courtyard-by-marriott-and-executive-apartments-da-nang/) (chủ đầu tư Foodinco) |
| Tầng, chiều cao | 45 tầng nổi; OSM `height=150`, `building:levels=45` | [Thanh Niên 29/05/2025](https://thanhnien.vn/tap-doan-marriot-khai-truong-khach-san-dau-tien-tai-da-nang-185250529154351717.htm) (45 tầng, hệ LED); [VietnamFinance](https://vietnamfinance.vn/la-co-to-quoc-to-nhat-da-nang-gay-chu-y-dip-le-2-9-d115479.html) (5 hầm + 45 tầng) |
| Mặt dựng | “hệ thống đèn LED rực rỡ” giúp tòa nổi bật về đêm | Thanh Niên |
| Lá cờ | 02/09/2024: “lá cờ đỏ sao vàng chiếm gần hết toà nhà”, nhìn **từ phía Cầu Rồng** | VietnamFinance (bài ghi chủ tòa là Alphanam, công ty mẹ Foodinco) |
| Tọa độ (tâm outline) | 16.072185 N, 108.224234 E → game (466,6 ; −634,0) | Tính từ OSM |
| Vị trí | 634 m phía bắc mép bắc khu đi bộ; ngay bắc đầu tây Cầu Sông Hàn | Tính từ OSM |

Ảnh của chủ dự án xác nhận lá cờ là **màn LED** (sọc LED dọc) phủ mặt rộng từ
trên đế tới dưới vương miện sáng trắng; sao rộng ~42 % mặt, tâm ~37 % từ trên
xuống. Game: cờ trên mặt nam (mặt rộng 85 m, nhìn từ phía Cầu Rồng), mặt đông
đỏ nối tiếp (không sao), hai mặt còn lại ánh vàng; đế 12 m và dải vương miện 6 m
ước lượng từ ảnh; nhấp nháy nhẹ bằng màu vật liệu. **Chưa xác nhận:** mặt bắc có
cờ hay không, và cờ hiển thị thường xuyên hay theo dịp. Chiều cao 150 m lấy từ
tag OSM; nguồn báo chỉ ghi số tầng.

### Novotel Danang Premier Han River (thêm 09/10/2026)

Chủ dự án duyệt tải thêm dải OSM phía bắc ngày 09/10/2026:
`https://api.openstreetmap.org/api/0.6/map?bbox=108.216,16.077,108.241,16.085`
→ `raw/danang-osm-north.xml` (1,79 MB, ODbL, local/ignored). Database gộp bằng
`tools/osm-xml-to-json.py` (loại phần tử trùng, bbox là hợp các `<bounds>`);
footprint OSM 4.173 → 4.629, đường 2.021 → 2.430. Bản gốc phía nam vẫn là bản
tải 08/10, nên hai dải có mốc thời gian khác nhau một ngày.

| Mục | Giá trị | Nguồn |
|---|---|---|
| Footprint | đế OSM [way/295178280](https://www.openstreetmap.org/way/295178280) (`name=Novotel`), thân [way/1101626317](https://www.openstreetmap.org/way/1101626317) (`building:part`, `building:levels=36`, `height=166`) | OSM |
| Chiều cao | 155 m | [Skyscraper Center](https://skyscrapercenter.com/city/da-nang) |
| Hình khối | Khối tấm màu kem, lưới ban công, dải kính đứng giữa, đế kính, khung + biển trên mái | Ảnh chủ dự án |

Game dựng thân tới 155 m (Skyscraper Center) và khung mái + dải biển sáng tới
166 m (tag OSM), cho khớp cả hai nguồn và ảnh (đỉnh khung thấp hơn đỉnh tháp hành
chính một chút). Không dùng chữ thương hiệu. Đế 16 m ước lượng từ ảnh. Số tầng
nguồn không thống nhất (31/36/37) nên không dùng để suy chiều cao.

Kiểm chứng tự động (`tools/verify-visual-landmarks.mjs`): đỉnh tháp hành chính
166,80 m, tâm lệch part OSM < 0,5 m; Courtyard cao 150 m (+0,65 m viền LED),
bao đúng outline OSM; Novotel đỉnh khung 166 m, tâm trùng part OSM. Cả ba **không bị dời**; group đặt ở gốc tọa độ thế giới.

## 2. Ngoài vùng chơi: scenery, và đề xuất mở rộng (chưa làm)

Cả hai tòa và Cầu Sông Hàn nằm ngoài khu đi bộ 1.600 × 1.200 m (z = 0…1.200).
Đã dựng thành landmark nhìn thấy từ bờ sông/cầu Rồng (sương mù exp² 0,00054: còn
~89 % ở 640 m, ~66 % ở 1.200 m). Không dời về gần Cầu Rồng.

Đề xuất nếu chủ dự án muốn đi bộ tới Cầu Sông Hàn (cần bên B vì `level.js`,
`config.js` là của B):

| Phương án | Khu chơi | Ô lưới 4 m | Ghi chú |
|---|---|---|---|
| Giữ nguyên (đang dùng) | 1.600 × 1.200 m | 120.000 | Hai tòa + Cầu Sông Hàn là scenery |
| Mở tới Cầu Sông Hàn | 1.600 × 1.900 m (z −700…1.200) | 190.000 (+58 %) | Gồm Courtyard, đầu cầu, công viên Bạch Đằng. Phải dời gốc lưới (z âm), bump `MAP_VERSION`, đo lại tải/BFS/lightmap trên điện thoại |
| Mở tới Trung tâm Hành chính | 1.600 × 2.450 m | 245.000 (+104 %) | Không khuyến nghị cho điện thoại |

## 3. Mật độ nhà

Trong khu đi bộ OSM chỉ có **369** footprint nằm trọn; nhiều khối phố trống.
`tools/infill.mjs` (chạy trong `fetch-danang.mjs --offline`) sinh **nhà ống giả
lập** dọc mặt phố chưa vẽ: lô rộng 4–8,5 m, sâu 8–20 m, 1–7 tầng (một số lô
khách sạn mini 7–11 tầng trên phố lớn), chừa kiệt 2,5–3,5 m sau mỗi 8–16 lô.

- Database v2: `buildings` vẫn đúng 4.173 bản ghi OSM; `infill.rows` tách riêng,
  ghi rõ “procedural, not OSM survey data”. `map-data.js` mở rộng thành lô
  (`kind: 'infill'`, `heightSource: 'infill'`, id `infill/<row>/<lot>`) và nối vào
  `CITY.buildings` lúc tải để collision/minimap/kiểm tra chỗ đặt đồ thấy chúng.
- Kết quả hiện tại (sau dải phía bắc): **30.663 lô**, 4.261 lô trong khu đi bộ. Ô đi được giảm
  67.661 → ~50.300 (khối phố không còn là bãi trống đi xuyên được).
- Không đặt lô lên: hành lang đường + vỉa hè 3 m (kiểm tra hình học chính xác),
  nước, công viên, bến, footprint OSM (chính xác), bãi xe/trường/bệnh viện/nơi thờ
  tự/sân thể thao/công trường… (tag OSM), bảo tàng Chăm, tượng cá chép, và **giữa
  đường ven sông với bờ sông** (Bạch Đằng/Trần Hưng Đạo giữ dải đi bộ).
  `tools/verify-visual-infill.mjs` kiểm toàn bộ: 0 lô chạm đường/nước/công viên/
  footprint OSM/lô khác.
- 170 tên quán OSM chưa có footprint giờ gắn biển lên lô gần nhất (≤ 12 m).
- Mặt tiền: atlas `tubeHouseTextures()` 8 kiểu tầng trệt (cửa cuốn, cửa xếp, cửa
  gỗ, kính…) + 8 kiểu tầng trên (song sắt, ban công, bông gió, kính khách sạn
  mini…), sơn màu theo lô; mái hiên tôn, ban công, bồn nước inox trên mái ở gần.
  Ngoài khu đi bộ: tầng trên dùng texture cửa sổ sáng (quận khác còn điện).
- Bất định: vị trí, kích thước, chiều cao, màu từng lô là **sáng tác**, không phải
  khảo sát. Không coi là đúng địa chỉ thật.

Hiệu năng (Chromium headless trên máy dev, cùng camera/seed, render scene không
hậu kỳ; `raw/verification/landmarks-{before,after}/report.json`):

| Cảnh | Draw call (low) | Tam giác hiển thị (low) | Tam giác (high) |
|---|---|---|---|
| Phố/cầu trong khu chơi (13 camera) | ±5 % (617→624 … 723→737) | +3 … +9 % (~1,01 M → 1,08–1,12 M) | +4 … +15 % |
| Khu Cầu Sông Hàn (3 camera) | −2 … +8 % | +51 … +57 % (khu này trước gần như trống) | +52 … +61 % |

Gộp mái vào mesh tường (−1 call/chunk), lô ở xa không có mesh mặt tiền riêng,
low quality vẽ lô ngoài khu chơi chỉ mặt tiền + mái, khe khúc cua dùng wedge thay
đĩa tròn. Thời gian ms headless dao động theo tải máy; không phải số đo GPU điện
thoại. Database 1,77 → 2,65 MB (gzip 0,31 → ~0,49 MB).

## 4. Đường, vỉa hè và ramp

- Cầu Rồng: dải đường/vỉa hè/kerb mặt đất bị cắt đúng mép ramp/deck (123 đoạn), có
  tường chắn từ mặt đất lên mép ramp. Trước đó vỉa hè ven sông chạy xuyên chân ramp.
- Kerb và vạch kẻ dừng ở chỗ đường khác cắt ngang (5.510 đoạn kerb bị cắt), không
  còn vạch trắng chạy xuyên giao lộ.
- Khe hở tam giác ở khúc cua: lấp bằng tam giác “wedge”; nắp tròn chỉ ở giao lộ
  hai way OSM gặp nhau lệch góc.
- Cầu Sông Hàn, Trần Thị Lý, Nguyễn Văn Trỗi: mặt cầu không còn là hộp phẳng lơ
  lửng 6–10 m trên đường dẫn; chạy từ 0 m tại điểm cuối way OSM lên cao độ cầu tại
  bờ sông (theo đường bao sông OSM), lan can/đèn/trụ theo profile. Cao độ mặt cầu
  7 / 10 / 6 m vẫn là ước lượng cũ, chưa có hồ sơ cao độ.
- 10 way OSM `bridge=yes` không có model (2 nhánh cầu vượt 2/9, cầu bộ hành,
  bậc thang, cầu nhỏ Đảo Xanh) trước đây **không được vẽ** → lỗ trên đường. Nay có mặt cầu: cầu vượt
  6,5 m, qua nước 1,6 m, trên cạn ngang kerb (ước lượng).

## 5. Contract cho bên E/B: `level.interiors`

`city.js` đọc `level.interiors` (nếu có) khi dựng World. Mỗi phần tử:

```js
'way/123456'                                    // id footprint OSM hoặc 'infill/<row>/<lot>'
{ id: 'way/…', door: { x, z } | [x, z], doorWidth: 1.6, edge: 2 }
{ id: 0, osmId: 'way/…', door: { x, z, edge, width } }   // dạng interiors.js của E
```

Id lấy theo thứ tự `osmId` → `buildingId` → `id` (nếu là chuỗi); `edge`/`width`
lấy ở cấp ngoài hoặc trong `door`. Lưu ý cho E: `CITY.buildings` giờ có thêm
~24k lô infill (`b.infill`, `kind: 'infill'`); vòng lặp toàn mảng theo từng ô
(vd. `CITY.buildings.some(...)` trong `interiors.js`) nên dùng spatial hash hoặc
lọc `!b.infill` nếu chỉ muốn nhà OSM.

Footprint trong danh sách có **lỗ cửa thật** (rộng mặc định 1,6 m, cao 2,6 m) trên
cạnh mặt phố (hoặc cạnh gần `door` nhất / `edge`); không vẽ cửa cuốn, cửa sổ tầng
trệt hay biển tên qua lỗ đó. Phần còn lại của mặt tiền giữ nguyên. Nội thất, sàn,
collision bên trong và việc mở ô BUILDING trong `level.js` là việc của bên E/B.
Kiểm chứng: `verify-visual-landmarks` dựng World với 2 footprint OSM (id thường và
dạng `osmId` của E) + 1 lô infill trong `interiors` → 3 lỗ cửa; ảnh `raw/verification/landmarks-after/interior-door-check.png`.

## 6. Kiểm chứng và giới hạn

- `npm run verify:map` (3 seed), `tools/verify-browser.mjs` high + low (solo tới
  `dawn`, 0 teleport, replay sau dispose, 0 lỗi console), `verify-quest-logic`,
  `verify-multiplayer` (2 context PeerJS, từ chối version khác), `verify-visual-
  infill`, `verify-visual-landmarks` high + low, `npm run build`: pass.
- Ảnh trước–sau cùng camera/seed 48271: `raw/verification/landmarks-before/`,
  `landmarks-after/`, ghép trái = trước, phải = sau ở `landmarks-compare/`. Ảnh
  `*-lit` thêm đèn ambient chẩn đoán để nhìn hình học, không phải ánh sáng game.
- Chưa: điện thoại thật; chiều cao/hình dáng đỉnh tháp hành chính theo bản vẽ;
  xác nhận lá cờ LED; mở rộng khu chơi; nội thất bên E. Lần chạy đầu tiên sau khi
  khởi động dev server đôi khi timeout do Vite tối ưu lại dependency; chạy lại pass.

## 7. Dữ liệu nhà thật thay cho infill (đề xuất, **chưa tải**, cần chủ dự án duyệt)

| Nguồn | Licence | Dung lượng | Lưu ý |
|---|---|---|---|
| [Microsoft GlobalMLBuildingFootprints](https://github.com/microsoft/globalmlbuildingfootprints) | Nguồn mâu thuẫn: repo ghi CDLA-Permissive-2.0, tài liệu cũ ghi ODbL | Chưa rõ; tải theo ô quadkey, phải đọc `dataset-links.csv` | Footprint máy học, không có chiều cao/tên |
| [Google Open Buildings v3](https://developers.google.com/earth-engine/datasets/catalog/GOOGLE_Research_open-buildings_v3_polygons) | CC BY 4.0 (một số bản sao ghi kép CC BY 4.0 / ODbL) | Ô S2 lớn, toàn bộ 178 GB nén; phải cắt theo bbox | Có độ tin cậy từng polygon |

Trước khi tải cần: đọc LICENSE hiện hành, kiểm tương thích ODbL khi trộn với OSM,
đo dung lượng ô chứa bbox, ghi CREDITS. Infill hiện tại có thể bị thay bằng nguồn
này mà không đổi renderer (chỉ thay bước sinh `infill.rows`).
