# Cầu Rồng và cờ M Landmark — 10/10/2026

## Thay đổi

- `src/dragon.js`: giữ sơn vàng, giảm emissive từ 0,55 xuống 0,14. LED chỉ chạy
  vàng → xanh lá → xanh biển, giữ 12 giây và chuyển mềm 3 giây mỗi màu.
  Phun lửa không đổi LED sang đỏ nữa; cơ chế phun lửa vẫn giữ.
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
- `src/dragon-head.js`: thay riêng đầu CAD bằng hình khối thép vàng nhiều lớp
  theo ảnh góc rộng thứ hai chủ dự án gửi. Các dải râu cong được dựng riêng,
  có khoảng hở, ba lớp thép ở dưới má và các lỗ tròn cắt thật xuyên tấm má.
  Có sừng cuộn phía trán, chân mày nổi, mắt
  nhạt hình tim, hàng nút/lỗ tròn, má/râu dạng tấm thép cắt và miệng mở.
  Giữ thân/đường/trụ của model gốc; chỉ loại tam giác thuộc đầu từ mốc 268,1 m
  trên bản sao geometry của World. Đầu mới gộp thành 5 mesh theo vật liệu.
  Điểm phát lửa nằm trong miệng mới, không còn suy từ vertex cao nhất ở đầu.
  Bốn vật liệu có emission ở đầu mới dùng cùng shader giới hạn phía trên mặt
  đường; mép thấp gần cổ không phát sáng vào phía gầm cầu.
- **Giữ đúng tỷ lệ và cao độ đầu gốc:** lấy bounding box của các tam giác đầu
  CAD trước khi bỏ chúng, rồi fit artwork vào đúng cả ba chiều và vị trí đó.
  Kích thước đầu gốc/mới cùng 26,986 × 13,673 × 9,748 m (dài × cao × rộng).
  Cao độ đáy/đỉnh cùng 8,676 / 22,349 m theo datum game; không nâng hoặc phóng
  to đầu. Thân, cổ và trụ gốc ngoài phần đầu bị thay vẫn giữ nguyên.
- Mặt cờ tự sáng, không phụ thuộc đèn pin/hướng đèn. Vẫn chịu fog, depth test và
  cùng culling với tòa nhà; công trình khác có thể che khuất nó bình thường.
  Không dựng thêm Novotel. Giữ footprint, chiều cao và collision hiện có.

Nhận diện được đối chiếu với [Marriott: địa chỉ 58 Bạch Đằng](https://www.marriott.com/vi/hotels/dadcy-courtyard-danang-han-river/overview/)
và [Alphanam: M Landmark gồm Courtyard và khu căn hộ](https://alphanam.com.vn/?du-an-bat-dong-san=m-landmark-da-nang).
Hình thức chiếu sáng bám ảnh người dùng; không tải hoặc đưa ảnh đó vào game.
Chi tiết mái, LED và đầu rồng được dựng ước lượng theo ảnh, chưa phải model
kiến trúc đo đạc hoặc bản quét 3D.

## Kiểm chứng

- `npm run build`: PASS.
- `node tools/verify-visual-dragon.mjs`: PASS, seed 48271, High/Low, không ghi nhận
  lỗi JS hoặc shader.
- 36 ảnh: mỗi quality có 6 ảnh cầu (bên hông/mặt cầu/gầm, đèn pin bật/tắt),
  2 ảnh LED xanh lá/xanh biển, 5 góc đầu rồng (nghiêng/ngang/chính diện/từ mặt
  đường/phun lửa), 5 góc hướng M Landmark (hai bờ/cầu/phía bắc/góc cao).
- Palette, khoảng giữ/chuyển màu, vòng lặp, màu sơn cố định, LED khi phun lửa và
  cached geometry đều qua kiểm tra. 3.011 vertex thân rồng dưới mặt đường được
  đánh dấu không phát sáng. Lightmap giữa cầu vẫn `[0,0,0]` ở cả vàng và xanh biển.
- Kiểm tra đầu CAD đã được thay, đầu mới có 5 mesh, LED đầu theo cùng palette,
  tọa độ miệng đúng geometry mới, các hạt lửa đi về phía trước. Cờ chỉ có một
  mesh mặt chính với hai quad chung UV, không gắn sao vào các mặt khác.
- Cả 6 biên bounding box của đầu mới khớp đầu gốc trong sai số dưới 1 cm,
  High/Low đều qua. Tâm sao texture ~49,965%, cao độ tâm trên mặt đứng ~75 m.
- Hai ảnh `head-studio-profile.png` / `head-studio-oblique.png` dùng ánh sáng
  trung tính để xem hình khối; đây không phải ánh sáng ban đêm trong game.
- Đã xem ảnh cờ từ bờ Tây, trên cầu và góc cao: sao rõ, có nền đỏ/viền mái.
  Một số góc bờ Đông bị tòa nhà phía trước che; không làm cờ xuyên vật cản.
- Ảnh và report local: `raw/verification/A-dragon-after/`. Ảnh kiểm tra:
  `high-flag-reference.png`, `high-flag-west-bank.png`, `high-flag-bridge.png`.

Đây là kiểm chứng Chromium local; chưa kiểm tra điện thoại thật hoặc bản online.
