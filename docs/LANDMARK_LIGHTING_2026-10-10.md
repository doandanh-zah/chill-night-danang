# Cầu Rồng và cờ M Landmark — 10/10/2026

## Tích hợp main

Bản tích hợp giữ các model Novotel và Trung tâm Hành chính đã có trên main
(footprint/building:part mới hơn), thay vì thêm `skyline-landmarks.js` từ checkout
cũ. Novotel thân 155 m, khung mái 166 m; Trung tâm Hành chính 166,8 m.
M Landmark được cập nhật tại `buildHanTowers` trong `src/landmarks.js`, dùng
texture sao giữa đã duyệt; không thay bản đồ/interiors/gameplay trên main.
Footprint mới trên main chia mặt chính thành 5 đoạn OSM; cả 5 dùng chung
một phép chiếu UV theo toàn chiều rộng/chiều cao tòa nhà, không lặp sao.

Kiểm chứng tích hợp: `npm run build`, `npm run verify:map` và
`node tools/verify-quest-logic.mjs` đều PASS. Browser harness High/Low PASS,
48 ảnh và `raw/verification/A-dragon-after/report.json`: LED không chiếu gầm,
không còn tam giác thân kéo ngang, sáu chân cổ riêng, đủ 3 đợt lửa/3 đợt nước,
sao tâm 75 m và hai tòa phía sau vẫn hiện diện. Đây là Chromium headless
trên máy local; chưa đo hiệu năng GPU/thiết bị thật.

Các ghi chép dưới đây mô tả cả quá trình dựng/kiểm chứng ở checkout ban đầu.

## Thay đổi

- `src/dragon.js`: giữ sơn vàng, giảm emissive từ 0,55 xuống 0,14. LED chỉ chạy
  vàng → xanh lá → xanh biển, giữ 12 giây và chuyển mềm 3 giây mỗi màu.
  Phun lửa không đổi LED sang đỏ nữa; đầu và thân dùng chung màu LED.
- Mỗi vertex thân rồng có cao độ tương đối với mặt đường. Shader chặn emission
  dưới mặt đường, chuyển mềm trong khoảng 0,25–0,7 m phía trên. Không sửa cached
  GLB; geometry bổ sung thuộc vòng đời World và được dispose theo World.
- `src/city.js`, `src/textures.js`: sửa đúng M Landmark, footprint OSM
  `way/754677605` (tên dữ liệu: Courtyard Danang Han River, cao 150 m).
  Bám ảnh và đính chính chủ dự án: LED đỏ dọc thân, sao vàng lớn ở chính giữa, viền mái trắng,
  khối kỹ thuật mái tối. Dùng chung phép chiếu UV cho các đoạn cùng mặt đứng,
  tránh lặp sao ở chỗ OSM chia một mặt thành hai cạnh.
- Theo đính chính tiếp theo: **chỉ một ngôi sao trên mặt chính rộng hướng về
  cầu Sông Hàn**. Hai cạnh OSM của mặt này dùng chung phép chiếu sao; bên hông
  và phía sau chỉ có LED đỏ, không có sao.
- Tâm sao nằm ở cao độ 75 m (giữa tòa 150 m). Tâm hình sao trong texture ở
  50% chiều cao; UV tính theo toàn chiều cao tòa nhà, không theo riêng dải LED
  từ 10–146 m, để không đẩy sao lệch lên trên.
- `src/dragon-head.js`, `src/dragon-head-profiles.js`: thay riêng đầu CAD bằng
  các tấm thép cắt có chiều dày. Đường cong được vẽ theo tọa độ trên ảnh minh họa
  mặt ngang cuối cùng chủ dự án gửi: nền đầu bo tròn, chỏm trên, bờm cuộn phía
  sau, các dải bờm rộng chồng nhau, má răng cưa lớn nhỏ không đều, chân mày cong,
  mõm cuộn và hốc miệng. Mắt nhạt hình tim nằm trong vành tròn; năm lỗ má được
  cắt xuyên tấm, có lớp thép màu đất lùi phía sau.
  Ảnh thật nhìn từ dưới xác định ba tấm hàm bên trong cộng hai mặt má ngoài,
  các nắp cuộn trên trán, ống cổ và vòi phun treo giữa miệng. Các lớp không dùng
  mặt phẳng trùng nhau. Không đưa chữ, watermark hay ảnh bitmap vào game.
  Giữ thân/đường/trụ của model gốc; chỉ loại tam giác thuộc đầu từ mốc 268,1 m
  trên bản sao geometry của World. Đầu mới gộp thành 5 mesh theo vật liệu,
  tổng 28.928 tam giác. Điểm phát lửa nằm trong miệng mới.
  Bốn vật liệu có emission ở đầu mới dùng cùng shader giới hạn phía trên mặt
  đường; mép thấp gần cổ không phát sáng vào phía gầm cầu.
- **Thu đầu sau phản hồi playtest mới nhất:** hình vẽ phủ kín khung CAD cũ nên
  trông lớn hơn phần đầu CAD thưa. Giảm đồng đều cả ba chiều còn 72%:
  19,430 × 9,844 × 7,018 m. Giữ tâm ngang.
  Sau phản hồi cổ/đuôi quá thẳng và dài: hạ cả hai khoảng 3,026 m so với
  bản nâng đầu tiên. Đầu nâng 9,927 m so với khung thu nhỏ, đáy 18,603 m,
  đỉnh 28,448 m. Theo ảnh mẫu mới: đầu nhô ra trước thêm 10 m; sáu ống cổ dùng cung Bézier
  nghiêng đều từ chân bệ cũ lên đầu, thoải dần phía trên và không uốn ngược
  thành móc/cổ dựng đứng. Hình vẽ và kích thước đầu giữ nguyên.
  Sửa gốc cổ bị xẹp: hai hàng ống có chân riêng cách dọc cầu 2,6 m, thay vì
  mỗi cặp cùng nhập vào một điểm. Giữ bán kính 0,5 m suốt cổ, tăng tiết diện
  từ 8 lên 16 cạnh và bịt đáy; sáu ống không bóp/chồng vào nhau tại bệ.
  Đuôi nâng tối đa 4,023 m, trải độ nâng theo chiều cao gốc thay vì kéo
  đồng loạt phần trên; ngọn ngả ra 2,8 m với chuyển tiếp trơn về chân.
  Tâm đầu và đỉnh đuôi ở 50% độ vồng cung thân (30,256 m) tính từ mặt đường
  tại mỗi đầu cầu. Không phóng to
  đầu đã duyệt hay thay đường viền các lớp. Miệng/vòi phun đi cùng đầu.
- Sửa dải vàng thẳng dưới các cung: position của GLB là số nguyên normalized.
  Chỉnh đuôi vượt phạm vi lượng tử làm tọa độ wrap sang đầu cầu bên kia,
  tạo tam giác dài ~533 m. Geometry thuộc World nay được đổi position sang
  Float32 trước khi biến dạng; cached GLB giữ nguyên. Không xóa dầm/mặt cầu
  để che lỗi. Tam giác vàng dài nhất sau sửa ~25,84 m, không còn dải xuyên cầu.
- Ba vật liệu thép vàng ở đầu nhận cùng palette và mức emissive gần thân
  (0,14 cho vàng, 0,11 cho lớp tối), để đầu sáng nhẹ và đổi màu đồng bộ.
- `src/dragon-show.js`: chu kỳ trong game bắt đầu sau 45 giây, lặp mỗi 180
  giây: lửa 3 đợt × 3 giây, nghỉ 2 giây giữa các đợt; nước 3 đợt × 5 giây,
  nghỉ 3 giây giữa các đợt. Có khoảng chuyển 5 giây từ hết lửa sang nước.
  Bật power cũng có thể bắt đầu một show; không giữ lửa cháy liên tục.
  Đây là nhịp 3 + 3 theo yêu cầu chủ dự án, rút ngắn cho thời lượng chơi.
  [Da Nang Fantasticity](https://danangfantasticity.com/en/cau-rong-phun-lua-va-nuoc)
  được tham khảo cho thứ tự lửa → nước và nước dạng sương áp lực.
- `src/dragon-water.js`: pool tia giọt và sương, sinh hạt rải đều từ miệng,
  có trọng lực, không dùng ánh sáng lửa. High có tối đa 192 giọt/40 sương;
  Low 96/24. Pool tái sử dụng, thuộc World để dispose khi replay.
  `src/audio.js`/`src/main.js`: tiếng nước không gian một lần mỗi đợt;
  tiếng lửa dùng hook sẵn có. Không đổi luật chơi hoặc collision.
- `src/skyline-landmarks.js`: phục hồi Novotel và Trung tâm Hành chính phía sau
  M Landmark. Novotel bị thiếu trong database đã bake; footprint lấy từ
  `way/295178280` trong bản OSM north XML đã tải sẵn. Trung tâm Hành chính
  `way/295178275` có footprint nhưng không có height, trước đây bị fallback
  thành nhà thấp. Hai model riêng dùng footprint đúng địa điểm; khối đế cũ
  của Trung tâm Hành chính được thay, không chồng thêm nhà trùng vị trí.
  Novotel có tháp 155 m, cửa sổ/LED dọc và biển tên trên mái. Trung tâm Hành
  chính có tháp kính tròn thuôn 166,8 m. Hình khối/chiếu sáng dựng ước lượng,
  chiều cao đối chiếu nguồn; không phải bản vẽ kiến trúc đầy đủ.
  Hai tòa nằm ngoài vùng chơi, không đổi collision/quest; không phụ thuộc
  culling các chunk nhà thông thường ở Low, vẫn chịu fog/frustum/depth.
- Mặt cờ tự sáng, không phụ thuộc đèn pin/hướng đèn. Vẫn chịu fog, depth test và
  cùng culling với tòa nhà; công trình khác có thể che khuất nó bình thường.
  M Landmark giữ footprint, chiều cao và collision hiện có.

Nhận diện được đối chiếu với [Marriott: địa chỉ 58 Bạch Đằng](https://www.marriott.com/vi/hotels/dadcy-courtyard-danang-han-river/overview/)
và [Alphanam: M Landmark gồm Courtyard và khu căn hộ](https://alphanam.com.vn/?du-an-bat-dong-san=m-landmark-da-nang).
Hình thức chiếu sáng bám ảnh người dùng; không tải hoặc đưa ảnh đó vào game.
Chi tiết mái, LED và đầu rồng được dựng ước lượng theo ảnh, chưa phải model
kiến trúc đo đạc hoặc bản quét 3D.

Nguồn bổ sung: [Novotel: tọa độ chính thức](https://www.novotel-danang-premier.com/official-site/location/),
[CTBUH/CVU: Novotel 155 m](https://www.skyscrapercenter.com/da-nang/novotel-da-nang-premier-han-river/15949/),
[Cổng thông tin Đà Nẵng: Trung tâm Hành chính 166,8 m](https://cttdt.danangportal.gov.vn/vi/web/dng/w/-tham-quan-trung-tam-hanh-chinh-thanh-pho-i).

## Kiểm chứng

- `npm run build`: PASS.
- `node tools/verify-visual-dragon.mjs`: PASS, seed 48271, High/Low, không ghi nhận
  lỗi JS hoặc shader.
- 48 ảnh: mỗi quality có 6 ảnh cầu (bên hông/mặt cầu/gầm, đèn pin bật/tắt),
  1 ảnh cận cung thân, 2 ảnh LED xanh lá/xanh biển, 8 góc đầu rồng (ngang hai bên/nghiêng/chính diện/từ mặt
  đường/từ dưới/phun lửa/phun nước), 5 góc hướng M Landmark (hai bờ/cầu/phía bắc/góc cao), 2 góc cụm cao tầng
  phục hồi (panorama/bờ Đông).
- Palette, khoảng giữ/chuyển màu, vòng lặp, màu sơn cố định, LED khi phun lửa và
  cached geometry đều qua kiểm tra. 3.011 vertex thân rồng dưới mặt đường được
  đánh dấu không phát sáng. Lightmap giữa cầu vẫn `[0,0,0]` ở cả vàng và xanh biển.
- Kiểm tra đầu CAD đã được thay, đầu mới có 5 mesh, LED đầu theo cùng palette,
  tọa độ miệng đúng geometry mới, các hạt lửa đi về phía trước. Cờ chỉ có một
  mesh mặt chính với hai quad chung UV, không gắn sao vào các mặt khác.
- Cả 6 biên bounding box khớp khung đã thu 72% trong sai số dưới 1 cm;
  tỷ lệ cả ba chiều, độ nhô đầu 10 m và tâm ngang đều qua High/Low.
  Kiểm tra cổ tiến đều về trước, không bẻ ngược; không còn tam giác thân
  kéo dài xuyên cầu do tọa độ lượng tử bị tràn.
  Tâm đầu và đỉnh đuôi ở nửa độ vồng cung thân, sai số dưới 1 cm ở cả hai quality.
  Kiểm tra chu kỳ đủ ba lửa rồi ba nước, giọt rơi, và đèn lửa tắt khi phun nước.
  Hai tòa phục hồi đều có geometry và đúng chiều cao trong cả hai quality. Tâm sao texture ~49,965%, cao độ tâm trên mặt đứng ~75 m.
- Bốn ảnh `head-studio-profile.png`, `head-studio-oblique.png`,
  `head-studio-underside.png`, `head-studio-front.png` dùng ánh sáng trung tính
  để xem đường viền và thứ tự lớp ở cao độ preview ban đầu; đây không phải
  cao độ mới hoặc ánh sáng ban đêm trong game.
  Tạo lại bằng `node tools/verify-visual-dragon-studio.mjs`.
- Đã xem ảnh cờ từ bờ Tây, trên cầu và góc cao: sao rõ, có nền đỏ/viền mái.
  Một số góc bờ Đông bị tòa nhà phía trước che; không làm cờ xuyên vật cản.
- Ảnh và report local: `raw/verification/A-dragon-after/`. Ảnh kiểm tra:
  `high-flag-reference.png`, `high-flag-west-bank.png`, `high-flag-bridge.png`.

Đây là kiểm chứng Chromium local; chưa kiểm tra điện thoại thật hoặc bản online.

## Tăng lực phun — 11/10/2026

Theo phản hồi bản xem trước: lửa/nước quá nhỏ và thiếu lực. Thêm
`src/dragon-jet.js`: lõi luồng phun liền gồm ba ribbon giao nhau, noise chuyển
động và mép mềm; lửa cuộn lên, nước cong xuống theo quỹ đạo áp lực. Lõi lửa
dài tối đa 36 m, nước 54 m trong game — đây là cân chỉnh hình ảnh, không phải
số đo thực địa. Mỗi lõi thêm một draw, dùng lại geometry/uniform trong update.

Lửa tăng tốc hạt từ 13–20 lên 24–32 m/s; hạt có thời gian sống riêng, nở lớn
hơn và texture alpha nhiều thùy thay cho quầng đèn tròn. Tăng sáng cục bộ ở
miệng nhưng giảm opacity hạt để tránh cháy trắng cả luồng. Nước có lõi đặc,
giọt lớn và sương cuối luồng rộng hơn; vẫn không phát sáng như lửa. Pool
High/Low có giới hạn riêng và tái sử dụng hạt, không sinh object mỗi frame.

Không đổi đầu/cổ/đuôi/LED hoặc timeline ba đợt lửa rồi ba đợt nước.
Kiểm chứng bản cập nhật: build PASS; xem trực tiếp lửa/nước ở góc ngang và
góc chéo trong browser local. Chưa đo FPS hay nhiệt trên điện thoại thật.
Bản xem nhanh nằm ở `raw/previews/dragon-fire.html` (ignored/local), có nút
Xem lửa, Xem nước và chạy toàn bộ show.
